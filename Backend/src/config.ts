import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

export const config = {
  port: Number(process.env.PORT) || 3001,
  hfToken: process.env.HF_TOKEN || "",
  // "auto" lets Hugging Face route to the fastest available free provider
  hfProvider: process.env.HF_PROVIDER || "auto",
  chatModel: process.env.HF_CHAT_MODEL || "Qwen/Qwen2.5-7B-Instruct",
  embedModel: process.env.HF_EMBED_MODEL || "BAAI/bge-base-en-v1.5",
  // BAAI/bge-base-en-v1.5 output dimension
  embedDimension: 768,
  pineconeApiKey: process.env.PINECONE_API_KEY || "",
  pineconeIndexName: process.env.PINECONE_INDEX_NAME || "rag-docs",
  pineconeCloud: (process.env.PINECONE_CLOUD || "aws") as "aws" | "gcp" | "azure",
  pineconeRegion: process.env.PINECONE_REGION || "us-east-1",
  uploadsDir: path.join(rootDir, "uploads"),
  dataDir: path.join(rootDir, "data"),
  documentsFile: path.join(rootDir, "data", "documents.json"),
  chunkSize: 1000,
  chunkOverlap: 200,
  topK: 5,
  // Pinecone cosine similarity; filter weak matches
  minScore: 0.15,
};
