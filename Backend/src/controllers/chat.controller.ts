import type { Request, Response } from "express";
import { streamAnswer } from "../services/rag.service.js";
import type { ChatCredentials, ChatMessage, UserProfile } from "../types/index.js";
import { describeHfError } from "../utils/hf-errors.js";

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

// Cap the payload here; rag.service trims further to what actually fits the prompt.
const MAX_HISTORY_MESSAGES = 20;

function toHistory(value: unknown): ChatMessage[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const parsed = value
    .map((m): ChatMessage | null => {
      if (typeof m !== "object" || m === null) return null;
      const role = (m as Record<string, unknown>).role;
      const content = (m as Record<string, unknown>).content;
      if (typeof content !== "string" || !content.trim()) return null;
      return { role: role === "assistant" ? "assistant" : "user", content };
    })
    .filter((m): m is ChatMessage => m !== null)
    .slice(-MAX_HISTORY_MESSAGES);

  return parsed.length ? parsed : undefined;
}

/** Undefined = search all documents. An array (even empty) is an explicit scope. */
function toDocumentIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

export async function postChat(req: Request, res: Response) {
  const question =
    typeof req.body?.question === "string" ? req.body.question.trim() : "";

  if (!question) {
    res.status(400).json({ error: "Please provide a non-empty 'question' field" });
    return;
  }

  const profile: UserProfile | undefined = req.body?.profile
    ? {
        name: str(req.body.profile.name),
        details: str(req.body.profile.details),
      }
    : undefined;

  const credentials: ChatCredentials | undefined = req.body?.credentials
    ? {
        hfToken: str(req.body.credentials.hfToken),
        chatModel: str(req.body.credentials.chatModel),
        provider: str(req.body.credentials.provider),
      }
    : undefined;

  const history = toHistory(req.body?.history);
  const documentIds = toDocumentIds(req.body?.documentIds);

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  try {
    for await (const event of streamAnswer(question, {
      profile,
      credentials,
      history,
      documentIds,
    })) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  } catch (error) {
    const { message, retryable } = describeHfError(error);
    res.write(`data: ${JSON.stringify({ type: "error", message, retryable })}\n\n`);
  } finally {
    res.end();
  }
}
