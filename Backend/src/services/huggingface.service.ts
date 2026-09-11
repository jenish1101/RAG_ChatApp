import { InferenceClient, type InferenceProviderOrPolicy } from "@huggingface/inference";
import { Embeddings } from "@langchain/core/embeddings";
import { PineconeStore } from "@langchain/pinecone";
import { config } from "../config/index.js";
import { ensurePineconeIndex, getIndex } from "./pinecone.service.js";

let hfClient: InferenceClient | null = null;

function getDefaultClient(): InferenceClient {
  if (!config.hfToken) {
    throw new Error(
      "Missing HF_TOKEN. Copy .env.example to .env and add your free Hugging Face access token from https://hf.co/settings/tokens, or add your own token in Settings."
    );
  }
  if (!hfClient) {
    hfClient = new InferenceClient(config.hfToken);
  }
  return hfClient;
}

/** Mean-pool per-token vectors down to a single sentence embedding. */
function meanPool(tokenVectors: number[][]): number[] {
  const dim = tokenVectors[0].length;
  const pooled = new Array<number>(dim).fill(0);
  for (const vec of tokenVectors) {
    for (let i = 0; i < dim; i++) pooled[i] += vec[i];
  }
  return pooled.map((v) => v / tokenVectors.length);
}

/**
 * HF feature-extraction returns either an already-pooled sentence vector or
 * raw per-token vectors, depending on the model. Normalize to one vector.
 */
function toVector(value: number[] | number[][]): number[] {
  return typeof value[0] === "number"
    ? (value as number[])
    : meanPool(value as number[][]);
}

class HuggingFaceEmbeddings extends Embeddings {
  constructor() {
    super({});
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    if (!texts.length) return [];
    const result = await getDefaultClient().featureExtraction({
      model: config.embedModel,
      inputs: texts,
      provider: config.hfProvider as InferenceProviderOrPolicy,
    });
    return (result as unknown as (number[] | number[][])[]).map(toVector);
  }

  async embedQuery(text: string): Promise<number[]> {
    const result = await getDefaultClient().featureExtraction({
      model: config.embedModel,
      inputs: text,
      provider: config.hfProvider as InferenceProviderOrPolicy,
    });
    return toVector(result as unknown as number[] | number[][]);
  }
}

let embeddings: HuggingFaceEmbeddings | null = null;
let vectorStore: PineconeStore | null = null;

export function getEmbeddings(): HuggingFaceEmbeddings {
  if (!embeddings) {
    embeddings = new HuggingFaceEmbeddings();
  }
  return embeddings;
}

export async function getVectorStore(): Promise<PineconeStore> {
  if (vectorStore) return vectorStore;

  await ensurePineconeIndex();
  vectorStore = await PineconeStore.fromExistingIndex(getEmbeddings(), {
    pineconeIndex: getIndex(),
    textKey: "text",
  });
  return vectorStore;
}

/** Clear cached store after deletes so state stays fresh. */
export function resetVectorStoreCache(): void {
  vectorStore = null;
}

export interface ChatModelOverrides {
  /** User-supplied Hugging Face token. Falls back to the server's HF_TOKEN when empty. */
  token?: string;
  /** User-chosen chat model id. Falls back to config.chatModel when empty. */
  model?: string;
  /** User-chosen inference provider (e.g. "hf-inference", "together"). Falls back to config.hfProvider when empty. */
  provider?: string;
}

export interface HFChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
  [property: string]: unknown;
}

function resolveChatClient(overrides?: ChatModelOverrides): {
  client: InferenceClient;
  model: string;
  provider: InferenceProviderOrPolicy;
} {
  const token = overrides?.token?.trim();
  const client = token ? new InferenceClient(token) : getDefaultClient();
  const model = overrides?.model?.trim() || config.chatModel;
  const provider = (overrides?.provider?.trim() ||
    config.hfProvider) as InferenceProviderOrPolicy;
  return { client, model, provider };
}

/** Single-shot, non-streaming completion — used for reranking and other internal calls. */
export async function chatCompletionOnce(
  messages: HFChatMessage[],
  overrides?: ChatModelOverrides,
  params?: { temperature?: number; maxTokens?: number }
): Promise<string> {
  const { client, model, provider } = resolveChatClient(overrides);
  const response = await client.chatCompletion({
    model,
    provider,
    messages,
    temperature: params?.temperature ?? 0.1,
    max_tokens: params?.maxTokens ?? config.answerMaxTokens,
  });
  return response.choices[0]?.message?.content?.trim() ?? "";
}

/** Streams completion text deltas as they arrive from Hugging Face. */
export async function* streamChatCompletion(
  messages: HFChatMessage[],
  overrides?: ChatModelOverrides
): AsyncGenerator<string> {
  const { client, model, provider } = resolveChatClient(overrides);
  const stream = client.chatCompletionStream({
    model,
    provider,
    messages,
    temperature: 0.1,
    max_tokens: config.answerMaxTokens,
  });

  for await (const chunk of stream) {
    const delta = chunk.choices?.[0]?.delta?.content;
    if (delta) yield delta;
  }
}
