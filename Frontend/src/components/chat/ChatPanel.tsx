import { useEffect, useRef, type FormEvent } from "react";
import type { ChatMessage } from "../../types";
import MessageBubble from "./MessageBubble";

interface ChatPanelProps {
  messages: ChatMessage[];
  streamingMessageId: string | null;
  asking: boolean;
  question: string;
  onQuestionChange: (value: string) => void;
  onAsk: (e: FormEvent) => void;
  onNewChat: () => void;
  onClearChat: () => void;
  hasDocuments: boolean;
}

export default function ChatPanel({
  messages,
  streamingMessageId,
  asking,
  question,
  onQuestionChange,
  onAsk,
  onNewChat,
  onClearChat,
  hasDocuments,
}: ChatPanelProps) {
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  return (
    <section className="chat-panel">
      <div className="chat-header">
        <div className="chat-header-row">
          <div>
            <h1>Chat with your files</h1>
            <p>Answers are grounded in uploaded document context.</p>
          </div>
          <div className="chat-actions">
            {messages.length > 0 && (
              <button
                type="button"
                className="clear-chat"
                onClick={onClearChat}
                disabled={asking}
              >
                Clear chat
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onNewChat}
              disabled={asking}
              aria-label="Start a new chat"
              title="New chat"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div className="messages">
        {messages.length === 0 && (
          <div className="welcome">
            <h2>Start a conversation</h2>
            <p>
              Upload a document, then ask something like “Summarize the main points” or “What
              does it say about X?”
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} isStreaming={msg.id === streamingMessageId} />
        ))}
        <div ref={chatEndRef} />
      </div>

      <form className="composer" onSubmit={onAsk}>
        <input
          type="text"
          value={question}
          onChange={(e) => onQuestionChange(e.target.value)}
          placeholder={hasDocuments ? "Ask a question about your documents…" : "Upload a document first…"}
          disabled={asking}
          aria-label="Question"
        />
        <button type="submit" disabled={asking || !question.trim()}>
          {asking ? "…" : "Ask"}
        </button>
      </form>
    </section>
  );
}
