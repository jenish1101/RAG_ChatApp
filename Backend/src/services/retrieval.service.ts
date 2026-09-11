import type { Document } from "@langchain/core/documents";
import { config } from "../config/index.js";
import type { ChatMessage } from "../types/index.js";
import { extractTerms, textSimilarity } from "../utils/text.js";
import { chatCompletionOnce, type ChatModelOverrides } from "./huggingface.service.js";
import { needsHistoryContext } from "./prompt.service.js";

/**
 * Follow-up questions ("what about the second one?") often lack the keywords
 * needed for good vector search on their own, so fold in the last user turn —
 * but only when the question actually looks like it depends on one.
 */
export function buildSearchQuery(question: string, history?: ChatMessage[]): string {
  if (!needsHistoryContext(question)) return question;
  const lastUser = [...(history ?? [])].reverse().find((m) => m.role === "user");
  return lastUser ? `${lastUser.content} ${question}` : question;
}

// Common question wrappers ("tell me about", "who is", "explain") embed as
// filler that dilutes the entity/keyword the user actually cares about —
// verified live: embedding "tell me about karna" surfaces far fewer of the
// document's actual Karna passages in the top candidates than embedding
// "karna" alone does. Stripping the wrapper and searching with the bare
// subject too (merged with the original results) recovers those passages
// without changing behavior for questions that aren't a simple lookup.
const QUESTION_WRAPPER_RE =
  /^(please\s+)?(can|could)\s+you\s+|^(tell me (more )?about|tell me|what(?:'s| is)|who(?:'s| is)|explain|describe|give me (?:information|details|info) (?:about|on)|what do you know about|i want to know about)\s+/i;

/** Returns the bare subject with a leading question-wrapper phrase stripped, or null if none was found. */
export function extractKeywordQuery(query: string): string | null {
  if (!QUESTION_WRAPPER_RE.test(query)) return null;
  const stripped = query.replace(QUESTION_WRAPPER_RE, "").replace(/[?!.]+$/g, "").trim();
  return stripped.length >= 2 && stripped.toLowerCase() !== query.toLowerCase()
    ? stripped
    : null;
}

function candidateKey(doc: Document): string {
  return `${doc.metadata.documentId}_${doc.metadata.chunkIndex}`;
}

/** Merges two candidate sets, deduping by chunk identity and keeping the higher score for overlaps. */
export function mergeCandidates(
  a: [Document, number][],
  b: [Document, number][]
): [Document, number][] {
  const merged = new Map<string, [Document, number]>();
  for (const [doc, score] of [...a, ...b]) {
    const key = candidateKey(doc);
    const existing = merged.get(key);
    if (!existing || score > existing[1]) merged.set(key, [doc, score]);
  }
  return [...merged.values()];
}

/**
 * Weights each query term by how *distinctive* it is within this candidate
 * pool: a term present in almost every candidate (generic vocabulary for
 * this document/topic, e.g. "friend"/"enemy"/"Lord" in a Gita) contributes
 * little; a term present in only a few (a proper noun like "Karna") gets
 * near-full weight. Without this, a coincidental generic-word match can
 * outscore a passage that's actually about the thing being asked.
 */
function computeTermWeights(
  questionTerms: string[],
  candidateTexts: string[]
): Map<string, number> {
  const weights = new Map<string, number>();
  const n = candidateTexts.length;
  if (!n) return weights;

  for (const term of questionTerms) {
    const docFreq = candidateTexts.filter((t) => t.includes(term)).length;
    weights.set(term, Math.log((n + 1) / (docFreq + 1)) / Math.log(n + 1));
  }
  return weights;
}

/** Distinctiveness-weighted fraction of the question's terms that appear in the chunk. */
function lexicalScore(
  questionTerms: string[],
  chunkText: string,
  termWeights: Map<string, number>
): number {
  if (!questionTerms.length) return 0;
  const chunkLower = chunkText.toLowerCase();

  let scoreSum = 0;
  let weightSum = 0;
  for (const term of questionTerms) {
    const weight = termWeights.get(term) ?? 1;
    weightSum += weight;
    if (chunkLower.includes(term)) scoreSum += weight;
  }
  return weightSum > 0 ? scoreSum / weightSum : 0;
}

// Dense cosine similarity is great at paraphrase/semantic matches but middling at
// exact proper-noun/keyword lookups (e.g. a character name in a huge narrative
// document). Blending in a free, local keyword-overlap score fixes that without
// needing a separate sparse index or extra API calls.
const COSINE_WEIGHT = 0.7;
const LEXICAL_WEIGHT = 0.3;

/** Blends vector similarity with local keyword overlap; falls back to pure cosine when the question has no usable terms. */
function hybridScore(cosine: number, lexical: number, hasTerms: boolean): number {
  return hasTerms ? COSINE_WEIGHT * cosine + LEXICAL_WEIGHT * lexical : cosine;
}

/**
 * Re-scores raw Pinecone matches by blending cosine similarity with local,
 * distinctiveness-weighted keyword overlap, and sorts by the blended score.
 */
export function rankByHybridScore(
  searchQuery: string,
  scored: [Document, number][]
): [Document, number][] {
  const questionTerms = extractTerms(searchQuery);
  const hasTerms = questionTerms.length > 0;
  const termWeights = computeTermWeights(
    questionTerms,
    scored.map(([doc]) => doc.pageContent.toLowerCase())
  );

  return scored
    .map(([doc, cosine]): [Document, number] => [
      doc,
      hybridScore(cosine, lexicalScore(questionTerms, doc.pageContent, termWeights), hasTerms),
    ])
    .sort((a, b) => b[1] - a[1]);
}

const DIVERSITY_SIMILARITY_THRESHOLD = 0.5;
const DIVERSITY_PENALTY = 0.4;

/**
 * Large documents tend to repeat near-identical passages (e.g. the same
 * "list of warriors" mention appearing many times), and those can crowd out
 * genuinely different, more informative passages purely because each one
 * individually scores well. Greedily pick the best-scoring candidate, then
 * discount anything textually too similar to it before picking the next —
 * a text-overlap version of Maximal Marginal Relevance — so the final set
 * covers more distinct ground instead of K copies of the same passage.
 */
export function selectDiverse(
  candidates: [Document, number][],
  k: number
): [Document, number][] {
  if (candidates.length <= k) return candidates;

  const pool = candidates.map(([doc, score]) => ({ doc, score, adjusted: score }));
  const selected: [Document, number][] = [];

  while (selected.length < k && pool.length) {
    pool.sort((a, b) => b.adjusted - a.adjusted);
    const picked = pool.shift();
    if (!picked) break;
    selected.push([picked.doc, picked.score]);

    for (const item of pool) {
      const sim = textSimilarity(picked.doc.pageContent, item.doc.pageContent);
      if (sim >= DIVERSITY_SIMILARITY_THRESHOLD) {
        item.adjusted -= DIVERSITY_PENALTY * sim;
      }
    }
  }

  return selected;
}

const RERANK_EXCERPT_CHARS = 500;

/**
 * Raw cosine similarity is a blunt filter, so ask the chat model to reorder
 * the retrieved chunks by true relevance to the question before using them.
 * Never throws — any failure (bad JSON, model/network error) falls back to
 * the original cosine-similarity order so a broken rerank can never break
 * the actual answer.
 */
export async function rerank(
  question: string,
  candidates: [Document, number][],
  overrides?: ChatModelOverrides
): Promise<[Document, number][]> {
  if (candidates.length <= 1) return candidates;

  try {
    const listText = candidates
      .map(([doc], i) => `[${i}] ${doc.pageContent.slice(0, RERANK_EXCERPT_CHARS)}`)
      .join("\n\n");

    const raw = await chatCompletionOnce(
      [
        {
          role: "system",
          content:
            "You rank passages by relevance to a question. Respond with ONLY a JSON array of the passage index numbers, most relevant first, including every index exactly once. No other text.",
        },
        {
          role: "user",
          content: `Question: ${question}\n\nPassages:\n${listText}`,
        },
      ],
      overrides,
      { temperature: 0, maxTokens: 150 }
    );

    const match = raw.match(/\[[\d,\s]*\]/);
    if (!match) return candidates;

    const order: unknown = JSON.parse(match[0]);
    const isValidPermutation =
      Array.isArray(order) &&
      order.length === candidates.length &&
      new Set(order).size === candidates.length &&
      order.every((i) => Number.isInteger(i) && i >= 0 && i < candidates.length);

    if (!isValidPermutation) return candidates;

    return (order as number[]).map((i) => candidates[i]);
  } catch {
    return candidates;
  }
}

/** Candidates fetched from Pinecone before any scoring/reranking narrows them down. */
export function candidateFetchSize(): number {
  return config.topK * config.rerankCandidateMultiplier;
}

/** How many diverse candidates survive to the LLM reranker. */
export function diversityPoolSize(): number {
  return config.topK * config.diversityPoolMultiplier;
}
