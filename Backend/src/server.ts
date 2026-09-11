import fs from "fs/promises";
import { createApp } from "./app.js";
import { config } from "./config/index.js";
import { ensurePineconeIndex } from "./services/pinecone.service.js";

async function bootstrap() {
  await fs.mkdir(config.uploadsDir, { recursive: true });
  await fs.mkdir(config.dataDir, { recursive: true });

  const app = createApp();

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
