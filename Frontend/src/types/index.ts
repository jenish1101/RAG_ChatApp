export interface DocumentMeta {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  chunkCount: number;
  uploadedAt: string;
}

export interface SourceChunk {
  text: string;
  filename: string;
  score: number;
  documentId: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceChunk[];
}

export interface ChatSession {
  id: string;
  title: string;
  /** True once the user manually renames the chat, so auto-titling stops overwriting it. */
  customTitle?: boolean;
  /** Restrict this chat's search to these document ids. Undefined = search all documents. */
  documentIds?: string[];
  /** Folder this chat is filed under. Undefined = ungrouped. */
  folderId?: string;
  /** Pinned chats sort to the top of whatever list they're in. */
  pinned?: boolean;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatFolder {
  id: string;
  name: string;
  createdAt: string;
  /** Pinned folders sort to the top of the folder list. */
  pinned?: boolean;
}

export interface UserProfile {
  name: string;
  details: string;
}

export interface UserCredentials {
  hfToken: string;
  chatModel: string;
  /** Hugging Face inference provider, e.g. "hf-inference", "together". Empty = auto. */
  provider: string;
}

export type ChatStreamEvent =
  | { type: "sources"; sources: SourceChunk[] }
  | { type: "chunk"; text: string }
  | { type: "done" }
  | { type: "error"; message: string; retryable?: boolean };

/** A user-facing error, e.g. surfaced in the top banner. `retryable` marks
 * transient free-tier issues (rate limits, quota, cold starts) that are
 * worth a distinct "try again shortly" treatment instead of a hard failure. */
export interface AppError {
  message: string;
  retryable?: boolean;
}
