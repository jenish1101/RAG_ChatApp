export interface DocumentMeta {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  chunkCount: number;
  uploadedAt: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface SourceChunk {
  text: string;
  filename: string;
  score: number;
  documentId: string;
}

export interface ChatResponse {
  answer: string;
  sources: SourceChunk[];
}

export interface UserProfile {
  name?: string;
  details?: string;
}

export interface ChatCredentials {
  hfToken?: string;
  chatModel?: string;
  /** Hugging Face inference provider, e.g. "auto", "hf-inference", "together". */
  provider?: string;
}
