import type { Document } from "@langchain/core/documents";
import type { ChatMessage, UserProfile } from "../types/index.js";

const GREETING_RE =
  /^(hi+|hello+|hey+|yo+|hiya|howdy|greetings|good\s?(morning|afternoon|evening|day|night)|what'?s\s?up|sup|thanks?|thank\s?you|thx|ok(ay)?|cool|nice|test|bye+|goodbye|good\s?bye|see\s?(you|ya)|farewell|later|take\s?care)[\s!.,?]*$/i;

export function isGreeting(text: string): boolean {
  return GREETING_RE.test(text.trim());
}

/** Appends a personalization note to the RAG system prompt, if the user set a profile. */
export function buildProfileLine(profile?: UserProfile): string {
  const name = profile?.name?.trim();
  const details = profile?.details?.trim();
  if (!name && !details) return "";

  const bits: string[] = [];
  if (name) bits.push(`Their name is ${name}.`);
  if (details) bits.push(`About them: ${details}.`);

  return `\n\nThe person asking is a known user of this app. ${bits.join(" ")} You may use
these details to personalize tone or address them by name when it fits naturally, but this
never overrides the rules above — still answer strictly from the document context and never
fabricate facts about the user or the documents.`;
}

// How many prior exchanges (user+assistant pairs) to carry into a follow-up question.
const HISTORY_TURNS = 4;
const HISTORY_MSG_CHAR_LIMIT = 500;

/** Trims conversation history to the last few turns for prompt injection. */
export function recentHistory(history?: ChatMessage[]): ChatMessage[] {
  if (!history?.length) return [];
  return history.slice(-HISTORY_TURNS * 2);
}

/** Formats recent history as a transcript block for the generation prompt. */
export function buildHistoryBlock(history?: ChatMessage[]): string {
  const recent = recentHistory(history);
  if (!recent.length) return "";

  const lines = recent.map((m) => {
    const speaker = m.role === "assistant" ? "Assistant" : "User";
    const content =
      m.content.length > HISTORY_MSG_CHAR_LIMIT
        ? `${m.content.slice(0, HISTORY_MSG_CHAR_LIMIT)}…`
        : m.content;
    return `${speaker}: ${content}`;
  });

  return `Conversation so far:
${lines.join("\n")}

IMPORTANT: if the new question refers to something by position or pronoun — "the second
one", "the third item", "that", "it" — that reference is to the ASSISTANT'S OWN numbered
list or claim in the conversation above, not to the order the Context passages happen to
appear in below. Re-read the assistant's last message, find the exact item at that
position, and answer about THAT item specifically. Still pull the actual facts from the
Context below, not from memory of the earlier answer.

`;
}

// Only fold in the previous turn when the question actually contains a
// reference to it — "what about the second one?", "explain that more".
// A short-but-complete question ("who is karna?") is standalone; judging by
// word count alone (an earlier version of this check) wrongly caught those
// too, polluting the search query with an unrelated previous turn.
const CONTINUATION_RE =
  /\b(it|that|this|these|those|they|them|he|she|his|her|the\s+(first|second|third|fourth|fifth|last|next|previous|other)\b|previous(ly)?|above|earlier|again|more\b)/i;

export function needsHistoryContext(question: string): boolean {
  return CONTINUATION_RE.test(question);
}

// Numbered 1..N in the same order the frontend receives `sources`, so a
// citation the model writes as "[2]" always lines up with sources[1] there.
export function buildContextText(docs: Document[]): string {
  return docs
    .map((doc, i) => `[${i + 1}] Source: ${doc.metadata.filename}\n${doc.pageContent}`)
    .join("\n\n");
}

/** System prompt for small talk / greetings — short, no document dump. */
export function buildGreetingSystemPrompt(profile: UserProfile | undefined, hasDocuments: boolean): string {
  const name = profile?.name?.trim();
  return `You are the assistant for DocChat, a document Q&A app. The user just sent a
greeting or small talk, not a real question. Reply in ONE short, natural, friendly
sentence (max ~20 words) — no long explanations. ${
    name ? `Greet them by name — their name is ${name}. ` : ""
  }${
    hasDocuments
      ? "The user already has a document uploaded, so do NOT tell them to upload one; just invite them to ask a question about it."
      : "No document is uploaded yet, so briefly invite them to upload one."
  }`;
}

/** System prompt for real, document-grounded questions. */
export function buildAnswerSystemPrompt(profile?: UserProfile): string {
  return `You are a careful RAG assistant. Answer using ONLY the provided context, but you MUST
reason over and synthesize the context, not just look for a literal sentence that already
answers the question. If the question is evaluative, comparative, or asks for reasons/opinions
("why", "should I", "what makes it good"), and the context describes relevant facts, features,
or claims, build an answer from those facts instead of refusing.
The context passages may repeat or extend the same subject across several separate excerpts —
read all of them as one combined picture of the subject before answering, not just the first
excerpt that mentions it, so a broad question ("tell me about X", "who is X") gets the fullest
answer the context actually supports.
Only say you don't have enough information if the context truly contains nothing relevant to
the question. Be concise, accurate, and do not invent facts not supported by the context, and
never rely on outside or general knowledge beyond what is given here — only the provided
context is a valid source, even if you already know the answer from elsewhere.
If the user's message is a greeting or small talk rather than a real question about the
documents, reply with a brief, friendly greeting instead of summarizing or dumping context.
The conversation may include earlier turns for context — use them only to resolve references
("the second one", "that", "it"), never as a source of facts instead of the Context below.
If the question has multiple parts and the Context only actually covers some of them,
answer the parts it covers and plainly say the rest isn't covered — never stretch an
unrelated passage to sound like it addresses a part it doesn't. A passage that merely
shares a word or phrase with the question is not automatically about the question; judge
relevance by what the passage is actually about, not by word overlap alone.
Each Context passage below is labeled with a number like "[1]". After a sentence or claim
that draws on a specific passage, cite it inline by writing that exact bracketed number
right after the claim, e.g. "Karna's death was preordained [3]." Cite every passage number
you actually rely on at least once somewhere in the answer. Use more than one bracket
(e.g. "[1][2]") if a claim draws on multiple passages. Only ever use numbers that appear in
the Context below — never invent a citation number that wasn't given to you. General framing
sentences that don't state a specific fact ("Here's what the context covers:") don't need a
citation.${buildProfileLine(profile)}`;
}

export function buildAnswerUserPrompt(
  question: string,
  history: ChatMessage[] | undefined,
  contextDocs: Document[]
): string {
  return `${buildHistoryBlock(history)}Context:
${buildContextText(contextDocs)}

Question: ${question}

Answer:`;
}
