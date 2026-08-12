import { InferenceClient, type InferenceProviderOrPolicy } from "@huggingface/inference";
import type { CallbackManagerForLLMRun } from "@langchain/core/callbacks/manager";
import { Embeddings } from "@langchain/core/embeddings";
import { SimpleChatModel } from "@langchain/core/language_models/chat_models";
import type { BaseMessage } from "@langchain/core/messages";
import { PineconeStore } from "@langchain/pinecone";
import { config } from "../config.js";
import { ensurePineconeIndex, getIndex } from "./pinecone.js";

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

function toHFRole(type: string): "system" | "user" | "assistant" {
  if (type === "system") return "system";
  if (type === "ai") return "assistant";
  return "user";
}

export interface ChatModelOverrides {
  /** User-supplied Hugging Face token. Falls back to the server's HF_TOKEN when empty. */
  token?: string;
  /** User-chosen chat model id. Falls back to config.chatModel when empty. */
  model?: string;
}

class HuggingFaceChatModel extends SimpleChatModel {
  private client: InferenceClient;
  private model: string;

  constructor(overrides?: ChatModelOverrides) {
    super({});
    const token = overrides?.token?.trim();
    this.client = token ? new InferenceClient(token) : getDefaultClient();
    this.model = overrides?.model?.trim() || config.chatModel;
  }

  _llmType(): string {
    return "huggingface-inference";
  }

  async _call(
    messages: BaseMessage[],
    _options: this["ParsedCallOptions"],
    _runManager?: CallbackManagerForLLMRun
  ): Promise<string> {
    const hfMessages = messages.map((m) => ({
      role: toHFRole(m._getType()),
      content: typeof m.content === "string" ? m.content : String(m.content),
    }));

    const response = await this.client.chatCompletion({
      model: this.model,
      provider: config.hfProvider as InferenceProviderOrPolicy,
      messages: hfMessages,
      temperature: 0.1,
      max_tokens: 512,
    });

    return response.choices[0]?.message?.content?.trim() ?? "";
  }
}

let embeddings: HuggingFaceEmbeddings | null = null;
let defaultChatModel: HuggingFaceChatModel | null = null;
let vectorStore: PineconeStore | null = null;

export function getEmbeddings(): HuggingFaceEmbeddings {
  if (!embeddings) {
    embeddings = new HuggingFaceEmbeddings();
  }
  return embeddings;
}

/**
 * Returns the shared default chat model, or a fresh one-off instance when the
 * caller supplies their own token/model (never cached — those are per-request).
 */
export function getChatModel(overrides?: ChatModelOverrides): HuggingFaceChatModel {
  if (!overrides?.token && !overrides?.model) {
    if (!defaultChatModel) {
      defaultChatModel = new HuggingFaceChatModel();
    }
    return defaultChatModel;
  }
  return new HuggingFaceChatModel(overrides);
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
