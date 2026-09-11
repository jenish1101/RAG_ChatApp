import { Pinecone } from "@pinecone-database/pinecone";
import { config } from "../config/index.js";

let pinecone: Pinecone | null = null;
let indexReady = false;

function getClient(): Pinecone {
  if (!config.pineconeApiKey || config.pineconeApiKey === "your_pinecone_api_key_here") {
    throw new Error(
      "Missing PINECONE_API_KEY. Copy .env.example to .env and add your free Pinecone API key."
    );
  }
  if (!pinecone) {
    pinecone = new Pinecone({ apiKey: config.pineconeApiKey });
  }
  return pinecone;
}

export async function ensurePineconeIndex(): Promise<void> {
  if (indexReady) return;

  const pc = getClient();
  const existing = await pc.listIndexes();
  const found = existing.indexes?.some((i) => i.name === config.pineconeIndexName);

  if (!found) {
    await pc.createIndex({
      name: config.pineconeIndexName,
      dimension: config.embedDimension,
      metric: "cosine",
      spec: {
        serverless: {
          cloud: config.pineconeCloud,
          region: config.pineconeRegion,
        },
      },
    });

    for (let i = 0; i < 30; i++) {
      const desc = await pc.describeIndex(config.pineconeIndexName);
      if (desc.status?.ready) break;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  indexReady = true;
}

export function getIndex() {
  return getClient().index(config.pineconeIndexName);
}

export async function deleteByDocumentId(documentId: string): Promise<void> {
  await ensurePineconeIndex();
  const index = getIndex();
  await index.deleteMany({ documentId });
}
