import { useState, type FormEvent } from "react";
import { streamQuestion } from "../api/chat.api";
import type { AppError, ChatMessage, UserCredentials, UserProfile } from "../types";

// How many recent messages to send as conversation history per request.
const HISTORY_MESSAGE_LIMIT = 12;

interface UseChatStreamParams {
  activeChatId: string | null;
  messages: ChatMessage[];
  documentIds: string[] | undefined;
  profile: UserProfile;
  credentials: UserCredentials;
  updateMessages: (chatId: string, updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onError: (error: AppError) => void;
  clearError: () => void;
}

/** Retryable messages are already phrased as friendly, standalone sentences —
 * an apologetic "Sorry —" prefix reads oddly on "please try again in a moment". */
function bubbleErrorText(message: string, retryable?: boolean): string {
  return retryable ? message : `Sorry — ${message}`;
}

export function useChatStream(params: UseChatStreamParams) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking || !params.activeChatId) return;
    const chatId = params.activeChatId;
    const history = params.messages.slice(-HISTORY_MESSAGE_LIMIT).map((m) => ({
      role: m.role,
      content: m.content,
    }));
    const documentIds = params.documentIds;

    setAsking(true);
    params.clearError();
    setQuestion("");
    params.updateMessages(chatId, (prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: q },
    ]);

    const assistantId = crypto.randomUUID();
    params.updateMessages(chatId, (prev) => [
      ...prev,
      { id: assistantId, role: "assistant", content: "" },
    ]);
    setStreamingMessageId(assistantId);

    try {
      for await (const event of streamQuestion(q, {
        profile: { name: params.profile.name, details: params.profile.details },
        credentials: {
          hfToken: params.credentials.hfToken,
          chatModel: params.credentials.chatModel,
          provider: params.credentials.provider,
        },
        history,
        documentIds,
      })) {
        if (event.type === "sources") {
          params.updateMessages(chatId, (prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, sources: event.sources } : m))
          );
        } else if (event.type === "chunk") {
          params.updateMessages(chatId, (prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + event.text } : m
            )
          );
        } else if (event.type === "error") {
          params.onError({ message: event.message, retryable: event.retryable });
          params.updateMessages(chatId, (prev) =>
            prev.map((m) =>
              m.id === assistantId && !m.content
                ? { ...m, content: bubbleErrorText(event.message, event.retryable) }
                : m
            )
          );
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Chat failed";
      params.onError({ message });
      params.updateMessages(chatId, (prev) =>
        prev.map((m) =>
          m.id === assistantId && !m.content ? { ...m, content: bubbleErrorText(message) } : m
        )
      );
    } finally {
      setAsking(false);
      setStreamingMessageId(null);
    }
  }

  return { question, setQuestion, asking, streamingMessageId, handleAsk };
}
