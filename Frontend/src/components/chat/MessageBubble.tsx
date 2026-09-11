import { useRef, useState, type ReactNode } from "react";
import type { ChatMessage } from "../../types";

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming: boolean;
}

const CITATION_RE = /\[(\d+)\]/g;

/** Splits answer text on "[n]" citation markers, turning valid ones into clickable badges. */
function renderWithCitations(
  content: string,
  sourceCount: number,
  onCiteClick: (n: number) => void
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  CITATION_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = CITATION_RE.exec(content)) !== null) {
    if (match.index > lastIndex) nodes.push(content.slice(lastIndex, match.index));

    const n = Number(match[1]);
    if (n >= 1 && n <= sourceCount) {
      nodes.push(
        <button
          key={`cite-${key++}`}
          type="button"
          className="citation-marker"
          onClick={() => onCiteClick(n)}
          aria-label={`Jump to source ${n}`}
        >
          {n}
        </button>
      );
    } else {
      // Out-of-range or malformed — leave as plain text rather than a dead link.
      nodes.push(match[0]);
    }
    lastIndex = CITATION_RE.lastIndex;
  }
  if (lastIndex < content.length) nodes.push(content.slice(lastIndex));
  return nodes;
}

export default function MessageBubble({ message, isStreaming }: MessageBubbleProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const sourceCount = message.sources?.length ?? 0;

  function jumpToSource(n: number) {
    if (detailsRef.current) detailsRef.current.open = true;
    const el = document.getElementById(`source-${message.id}-${n}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlighted(n);
    window.setTimeout(() => setHighlighted((cur) => (cur === n ? null : cur)), 1400);
  }

  return (
    <article className={`bubble ${message.role === "user" ? "user" : "assistant"}`}>
      <p className="role">{message.role === "user" ? "You" : "Assistant"}</p>
      <div className="content">
        {isStreaming && !message.content ? (
          <>
            <span className="typing-indicator" aria-hidden>
              <span />
              <span />
              <span />
            </span>
            <span className="typing-caption" role="status" aria-live="polite">
              Thinking… free-tier inference can take a little while on a cold start.
            </span>
          </>
        ) : (
          <>
            {sourceCount > 0
              ? renderWithCitations(message.content, sourceCount, jumpToSource)
              : message.content}
            {isStreaming && <span className="stream-cursor" aria-hidden />}
          </>
        )}
      </div>
      {message.sources && message.sources.length > 0 && (
        <details className="sources" ref={detailsRef}>
          <summary>Sources ({message.sources.length})</summary>
          <ul>
            {message.sources.map((src, i) => (
              <li
                key={`${message.id}-${i}`}
                id={`source-${message.id}-${i + 1}`}
                className={highlighted === i + 1 ? "src-highlight" : ""}
              >
                <p className="src-file">
                  <span className="src-index">{i + 1}</span>
                  {src.filename} <span>{(src.score * 100).toFixed(0)}% match</span>
                </p>
                <p className="src-text">{src.text}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
