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

export interface ChatResponse {
  answer: string;
  sources: SourceChunk[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceChunk[];
}

async function handleResponse<T>(res: Response): Promise<T> {
  const raw = await res.text();
  let data: { error?: string } & Record<string, unknown> = {};

  if (raw) {
    try {
      data = JSON.parse(raw) as { error?: string } & Record<string, unknown>;
    } catch {
      throw new Error(
        res.ok
          ? "Server returned an invalid response. Please try again."
          : `Upload failed (${res.status}). Is the backend running?`
      );
    }
  } else if (!res.ok) {
    throw new Error(
      `Request failed (${res.status}). Backend may have crashed — check Backend terminal.`
    );
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  return data as T;
}

export async function fetchDocuments(): Promise<DocumentMeta[]> {
  try {
    const res = await fetch("/api/documents");
    const data = await handleResponse<{ documents: DocumentMeta[] }>(res);
    return data.documents;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        "Cannot reach backend on port 3001. Start it with: cd Backend && npm run dev"
      );
    }
    throw err;
  }
}

export async function uploadDocument(file: File): Promise<DocumentMeta> {
  const form = new FormData();
  form.append("file", file);

  try {
    const res = await fetch("/api/documents", {
      method: "POST",
      body: form,
    });
    const data = await handleResponse<{ document: DocumentMeta }>(res);
    return data.document;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        "Upload failed — backend connection dropped. Ensure Backend is running and try again."
      );
    }
    throw err;
  }
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
  await handleResponse<{ success: boolean }>(res);
}

export interface AskQuestionOptions {
  profile?: { name?: string; details?: string };
  credentials?: { hfToken?: string; chatModel?: string };
  /** Prior messages in this chat, oldest first, excluding the current question. */
  history?: { role: "user" | "assistant"; content: string }[];
}

export async function askQuestion(
  question: string,
  options: AskQuestionOptions = {}
): Promise<ChatResponse> {
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        profile: options.profile,
        credentials: options.credentials,
        history: options.history,
      }),
    });
    return await handleResponse<ChatResponse>(res);
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        "Request failed (often a timeout). Free-tier inference can take a little while on a cold start — wait and try again, or keep the question short."
      );
    }
    throw err;
  }
}
