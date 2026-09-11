import type { ChatStreamEvent } from "../types";
import { connectionError } from "./client";

export interface AskQuestionOptions {
  profile?: { name?: string; details?: string };
  credentials?: { hfToken?: string; chatModel?: string; provider?: string };
  /** Prior messages in this chat, oldest first, excluding the current question. */
  history?: { role: "user" | "assistant"; content: string }[];
  /** Restrict search to these document ids. Omit to search all documents. */
  documentIds?: string[];
}

export async function* streamQuestion(
  question: string,
  options: AskQuestionOptions = {}
): AsyncGenerator<ChatStreamEvent> {
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        profile: options.profile,
        credentials: options.credentials,
        history: options.history,
        documentIds: options.documentIds,
      }),
    });
  } catch {
    throw connectionError();
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}) as { error?: string });
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  if (!res.body) {
    throw new Error("Streaming isn't supported by this browser.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIndex: number;
    while ((sepIndex = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, sepIndex);
      buffer = buffer.slice(sepIndex + 2);

      const line = rawEvent.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;

      try {
        yield JSON.parse(jsonStr) as ChatStreamEvent;
      } catch {
        // Ignore a malformed frame rather than breaking the whole stream
      }
    }
  }
}
