import type { ChatSession } from "../types";

export function exportChat(chat: ChatSession) {
  const lines: string[] = [`# ${chat.title}`, ""];
  for (const msg of chat.messages) {
    const speaker = msg.role === "user" ? "You" : "Assistant";
    lines.push(`**${speaker}:** ${msg.content}`, "");
    if (msg.sources && msg.sources.length > 0) {
      lines.push(
        "---",
        `Sources: ${msg.sources
          .map((s) => `${s.filename} (${Math.round(s.score * 100)}% match)`)
          .join(", ")}`,
        ""
      );
    }
  }

  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const filename = `${chat.title.replace(/[/\\:*?"<>|]+/g, "").trim() || "chat"}.md`;
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
