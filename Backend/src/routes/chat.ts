import { Router, type Request, type Response } from "express";
import { askQuestion } from "../services/rag.js";
import type { ChatCredentials, ChatMessage, UserProfile } from "../types/index.js";

const router = Router();

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

// Cap the payload here; rag.ts trims further to what actually fits the prompt.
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

router.post("/", async (req: Request, res: Response) => {
  try {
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
        }
      : undefined;

    const history = toHistory(req.body?.history);

    const result = await askQuestion(question, { profile, credentials, history });
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat failed";
    res.status(500).json({ error: message });
  }
});

export default router;
