import cors from "cors";
import express from "express";
import fs from "fs/promises";
import { config } from "./config.js";
import chatRouter from "./routes/chat.js";
import documentsRouter from "./routes/documents.js";
import { ensurePineconeIndex } from "./services/pinecone.js";

async function bootstrap() {
  await fs.mkdir(config.uploadsDir, { recursive: true });
  await fs.mkdir(config.dataDir, { recursive: true });

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      framework: "langchain",
      chatModel: config.chatModel,
      embedModel: config.embedModel,
      pineconeIndex: config.pineconeIndexName,
    });
  });

  app.use("/api/documents", documentsRouter);
  app.use("/api/chat", chatRouter);

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      res.status(500).json({ error: err.message || "Internal server error" });
    }
  );

  const server = app.listen(config.port, async () => {
    console.log(`RAG backend running on http://localhost:${config.port}`);
    console.log(`Framework: LangChain + Hugging Face + Pinecone`);
    console.log(`Chat model: ${config.chatModel}`);
    console.log(`Embed model: ${config.embedModel}`);
    if (!config.hfToken) {
      console.warn(
        "HF_TOKEN not set. Add it to Backend/.env before chatting or uploading documents."
      );
    }

    try {
      if (config.pineconeApiKey && config.pineconeApiKey !== "your_pinecone_api_key_here") {
        await ensurePineconeIndex();
        console.log(`Pinecone index ready: ${config.pineconeIndexName}`);
      } else {
        console.warn(
          "PINECONE_API_KEY not set. Add it to Backend/.env before uploading documents."
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`Pinecone init warning: ${message}`);
    }
  });

  // Allow long Hugging Face inference responses (free-tier cold starts)
  server.setTimeout(600_000);
}

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
