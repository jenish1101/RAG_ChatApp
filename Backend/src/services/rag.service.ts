import { randomUUID } from "node:crypto";
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { config } from "../config/index.js";
import type {
  ChatCredentials,
  DocumentMeta,
  SourceChunk,
  UserProfile,
} from "../types/index.js";
import { extractTextFromFile } from "./document-parser.service.js";
import {
  getDocument,
  listDocuments,
  removeDocument,
  saveDocument,
} from "./document-store.service.js";
import {
  getVectorStore,
  resetVectorStoreCache,
  streamChatCompletion,
  type ChatModelOverrides,
} from "./huggingface.service.js";
import { deleteByDocumentId } from "./pinecone.service.js";
import {
  buildAnswerSystemPrompt,
  buildAnswerUserPrompt,
  buildGreetingSystemPrompt,
  isGreeting,
} from "./prompt.service.js";
import {
  buildSearchQuery,
  candidateFetchSize,
  diversityPoolSize,
  extractKeywordQuery,
  mergeCandidates,
  rankByHybridScore,
  rerank,
  selectDiverse,
} from "./retrieval.service.js";
import type { ChatMessage } from "../types/index.js";

function buildSplitter() {
  return new RecursiveCharacterTextSplitter({
    chunkSize: config.chunkSize,
    chunkOverlap: config.chunkOverlap,
    separators: ["\n\n", "\n", ". ", " ", ""],
  });
}

export async function ingestDocument(params: {
  filePath: string;
  storedFilename: string;
  originalName: string;
  mimeType: string;
  size: number;
}): Promise<DocumentMeta> {
  const text = await extractTextFromFile(
    params.filePath,
    params.mimeType,
    params.originalName
  );

  if (!text) {
    throw new Error("No readable text found in the uploaded file");
  }

  const documentId = randomUUID();
  const splitter = buildSplitter();
  const docs = await splitter.createDocuments(
    [text],
    [
      {
        documentId,
        filename: params.originalName,
      },
    ]
  );

  if (!docs.length) {
    throw new Error("Document produced no chunks after processing");
  }

  const prepared = docs.map((doc, i) => {
    const pageContent = doc.pageContent.slice(0, 3500);
    return new Document({
      pageContent,
      metadata: {
        documentId,
        filename: params.originalName,
        chunkIndex: i,
        text: pageContent,
      },
    });
  });

  const ids = prepared.map((_, i) => `${documentId}_${i}`);
  const store = await getVectorStore();
  await store.addDocuments(prepared, { ids });

  const meta: DocumentMeta = {
    id: documentId,
    filename: params.storedFilename,
    originalName: params.originalName,
    mimeType: params.mimeType,
    size: params.size,
    chunkCount: prepared.length,
    uploadedAt: new Date().toISOString(),
  };

  await saveDocument(meta);
  return meta;
}

export type ChatStreamEvent =
  | { type: "sources"; sources: SourceChunk[] }
  | { type: "chunk"; text: string }
  | { type: "done" }
  | { type: "error"; message: string; retryable?: boolean };

export interface AskQuestionOptions {
  profile?: UserProfile;
  credentials?: ChatCredentials;
  /** Prior messages in this chat, oldest first, excluding the current question. */
  history?: ChatMessage[];
  /** Restrict retrieval to these document ids. Omit/undefined to search all documents. */
  documentIds?: string[];
}

export async function* streamAnswer(
  question: string,
  options: AskQuestionOptions = {}
): AsyncGenerator<ChatStreamEvent> {
  const { profile, credentials, history, documentIds } = options;
  const overrides: ChatModelOverrides = {
    token: credentials?.hfToken,
    model: credentials?.chatModel,
    provider: credentials?.provider,
  };
  const docs = await listDocuments();

  if (isGreeting(question)) {
    yield { type: "sources", sources: [] };
    for await (const piece of streamChatCompletion(
      [
        { role: "system", content: buildGreetingSystemPrompt(profile, docs.length > 0) },
        { role: "user", content: question },
      ],
      overrides
    )) {
      yield { type: "chunk", text: piece };
    }
    yield { type: "done" };
    return;
  }

  if (!docs.length) {
    yield { type: "sources", sources: [] };
    yield {
      type: "chunk",
      text: "No documents uploaded yet. Please upload a PDF, DOCX, TXT, MD, or CSV file first.",
    };
    yield { type: "done" };
    return;
  }

  const store = await getVectorStore();
  const searchQuery = buildSearchQuery(question, history);
  const filter =
    documentIds !== undefined ? { documentId: { $in: documentIds } } : undefined;

  // Simple lookups ("tell me about X", "who is X") embed better without the
  // wrapper phrase, so search with both and merge — recovers passages the
  // full-sentence embedding alone would miss.
  const keywordQuery = extractKeywordQuery(searchQuery);
  const scored = keywordQuery
    ? mergeCandidates(
        await store.similaritySearchWithScore(searchQuery, candidateFetchSize(), filter),
        await store.similaritySearchWithScore(keywordQuery, candidateFetchSize(), filter)
      )
    : await store.similaritySearchWithScore(searchQuery, candidateFetchSize(), filter);

  // Hybrid scoring: blend vector similarity with local keyword overlap so exact
  // proper-noun/term lookups aren't at the mercy of embedding similarity alone.
  const hybrid = rankByHybridScore(searchQuery, scored);
  let useful = hybrid.filter(([, score]) => score >= config.minScore);

  if (!useful.length) {
    yield { type: "sources", sources: [] };
    yield {
      type: "chunk",
      text: "I couldn't find relevant information in your uploaded documents for that question.",
    };
    yield { type: "done" };
    return;
  }

  // Thin out near-duplicate passages before reranking, so the LLM reranker is
  // choosing among genuinely different candidates instead of copies of each other.
  const shortlist = selectDiverse(useful, diversityPoolSize());
  useful =
    shortlist.length > config.topK
      ? await rerank(question, shortlist, overrides)
      : shortlist;
  useful = useful.slice(0, config.topK);

  const retrievedDocs = useful.map(([doc]) => doc);
  const sources: SourceChunk[] = useful.map(([doc, score]) => ({
    text: doc.pageContent,
    filename: String(doc.metadata.filename ?? "document"),
    score,
    documentId: String(doc.metadata.documentId ?? ""),
  }));
  yield { type: "sources", sources };

  for await (const piece of streamChatCompletion(
    [
      { role: "system", content: buildAnswerSystemPrompt(profile) },
      { role: "user", content: buildAnswerUserPrompt(question, history, retrievedDocs) },
    ],
    overrides
  )) {
    yield { type: "chunk", text: piece };
  }
  yield { type: "done" };
}

export async function deleteDocument(id: string): Promise<boolean> {
  const existing = await getDocument(id);
  if (!existing) return false;

  await deleteByDocumentId(id);
  await removeDocument(id);
  resetVectorStoreCache();
  return true;
}

export { listDocuments };
