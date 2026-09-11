import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// This file lives at src/config/index.ts, so the project root is two levels up.
const rootDir = path.resolve(__dirname, "../..");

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
  // Larger chunks keep narrative/technical passages more intact, which matters
  // for large documents where a fact can otherwise get sliced across chunks.
  chunkSize: 1500,
  chunkOverlap: 300,
  // Final number of chunks used to answer. Raised from 8 so broad questions
  // ("tell me about X") pull in more of a large document's scattered mentions
  // of the subject instead of stopping at the first few matches.
  topK: 10,
  // Candidates fetched from Pinecone before reranking = topK * this. Raised
  // from 4 so a subject that recurs across a large document (e.g. a character
  // in a 1000+ chunk book) has a real chance of surfacing enough of its
  // mentions before the diversity/rerank narrowing happens.
  rerankCandidateMultiplier: 6,
  // How many diverse candidates survive to the LLM reranker, expressed as a
  // multiple of topK. Wider than 2x so the reranker chooses among a richer
  // set instead of an already-narrow shortlist.
  diversityPoolMultiplier: 3,
  // Pinecone cosine similarity; filter weak matches
  minScore: 0.15,
  // Generation length cap — raised so answers aren't cut short.
  answerMaxTokens: 1200,
};
