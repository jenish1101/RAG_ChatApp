import { randomUUID } from "node:crypto";
import { Document } from "@langchain/core/documents";
import { StringOutputParser } from "@langchain/core/output_parsers";
import {
  ChatPromptTemplate,
  PromptTemplate,
} from "@langchain/core/prompts";
import { createStuffDocumentsChain } from "langchain/chains/combine_documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { config } from "../config.js";
import type {
  ChatCredentials,
  ChatMessage,
  ChatResponse,
  DocumentMeta,
  SourceChunk,
  UserProfile,
} from "../types/index.js";
import { extractTextFromFile } from "./documentParser.js";
import {
  getDocument,
  listDocuments,
  removeDocument,
  saveDocument,
} from "./documentStore.js";
import {
  getChatModel,
  getVectorStore,
  resetVectorStoreCache,
} from "./langchain.js";
import { deleteByDocumentId } from "./pinecone.js";

const GREETING_RE =
  /^(hi+|hello+|hey+|yo+|hiya|howdy|greetings|good\s?(morning|afternoon|evening|day|night)|what'?s\s?up|sup|thanks?|thank\s?you|thx|ok(ay)?|cool|nice|test|bye+|goodbye|good\s?bye|see\s?(you|ya)|farewell|later|take\s?care)[\s!.,?]*$/i;

function isGreeting(text: string): boolean {
  return GREETING_RE.test(text.trim());
}

/** Appends a personalization note to the RAG system prompt, if the user set a profile. */
function buildProfileLine(profile?: UserProfile): string {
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
function recentHistory(history?: ChatMessage[]): ChatMessage[] {
  if (!history?.length) return [];
  return history.slice(-HISTORY_TURNS * 2);
}

/** Formats recent history as a transcript block for the generation prompt. */
function buildHistoryBlock(history?: ChatMessage[]): string {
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

/**
 * Follow-up questions ("what about the second one?") often lack the keywords
 * needed for good vector search on their own, so fold in the last user turn.
 */
function buildSearchQuery(question: string, history?: ChatMessage[]): string {
  const lastUser = [...(history ?? [])].reverse().find((m) => m.role === "user");
  return lastUser ? `${lastUser.content} ${question}` : question;
}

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

export interface AskQuestionOptions {
  profile?: UserProfile;
  credentials?: ChatCredentials;
  /** Prior messages in this chat, oldest first, excluding the current question. */
  history?: ChatMessage[];
}

export async function askQuestion(
  question: string,
  options: AskQuestionOptions = {}
): Promise<ChatResponse> {
  const { profile, credentials, history } = options;
  const chatModel = getChatModel({
    token: credentials?.hfToken,
    model: credentials?.chatModel,
  });
  const docs = await listDocuments();

  if (isGreeting(question)) {
    const name = profile?.name?.trim();
    const greetingPrompt = ChatPromptTemplate.fromMessages([
      [
        "system",
        `You are the assistant for DocChat, a document Q&A app. The user just sent a
greeting or small talk, not a real question. Reply in ONE short, natural, friendly
sentence (max ~20 words) — no long explanations. ${
          name ? `Greet them by name — their name is ${name}. ` : ""
        }${
          docs.length
            ? "The user already has a document uploaded, so do NOT tell them to upload one; just invite them to ask a question about it."
            : "No document is uploaded yet, so briefly invite them to upload one."
        }`,
      ],
      ["human", "{input}"],
    ]);

    const greetingChain = greetingPrompt
      .pipe(chatModel)
      .pipe(new StringOutputParser());

    const answer = await greetingChain.invoke({ input: question });
    return { answer: answer.trim(), sources: [] };
  }

  if (!docs.length) {
    return {
      answer:
        "No documents uploaded yet. Please upload a PDF, DOCX, TXT, MD, or CSV file first.",
      sources: [],
    };
  }

  const store = await getVectorStore();
  const searchQuery = buildSearchQuery(question, history);
  const scored = await store.similaritySearchWithScore(searchQuery, config.topK);
  const useful = scored.filter(([, score]) => score >= config.minScore);

  if (!useful.length) {
    return {
      answer:
        "I couldn't find relevant information in your uploaded documents for that question.",
      sources: [],
    };
  }

  const retrievedDocs = useful.map(([doc]) => doc);

  const prompt = ChatPromptTemplate.fromMessages([
    [
      "system",
      `You are a careful RAG assistant. Answer using ONLY the provided context, but you MUST
reason over and synthesize the context, not just look for a literal sentence that already
answers the question. If the question is evaluative, comparative, or asks for reasons/opinions
("why", "should I", "what makes it good"), and the context describes relevant facts, features,
or claims, build an answer from those facts instead of refusing.
Only say you don't have enough information if the context truly contains nothing relevant to
the question. Be concise, accurate, and do not invent facts not supported by the context, and
never rely on outside or general knowledge beyond what is given here — only the provided
context is a valid source, even if you already know the answer from elsewhere.
If the user's message is a greeting or small talk rather than a real question about the
documents, reply with a brief, friendly greeting instead of summarizing or dumping context.
The conversation may include earlier turns for context — use them only to resolve references
("the second one", "that", "it"), never as a source of facts instead of the Context below.${buildProfileLine(
          profile
        )}`,
    ],
    [
      "human",
      `{history}Context:
{context}

Question: {input}

Answer:`,
    ],
  ]);

  const documentPrompt = PromptTemplate.fromTemplate(
    "[Source: {filename}]\n{page_content}"
  );

  const combineDocsChain = await createStuffDocumentsChain({
    llm: chatModel,
    prompt,
    documentPrompt,
    outputParser: new StringOutputParser(),
  });

  const answer = await combineDocsChain.invoke({
    input: question,
    context: retrievedDocs,
    history: buildHistoryBlock(history),
  });

  const sources: SourceChunk[] = useful.map(([doc, score]) => ({
    text: doc.pageContent,
    filename: String(doc.metadata.filename ?? "document"),
    score,
    documentId: String(doc.metadata.documentId ?? ""),
  }));

  return {
    answer: typeof answer === "string" ? answer.trim() : String(answer),
    sources,
  };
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
