import fs from "fs/promises";
import path from "path";
import { config } from "../config/index.js";
import type { DocumentMeta } from "../types/index.js";

async function ensureDataFile(): Promise<void> {
  await fs.mkdir(config.dataDir, { recursive: true });
  try {
    await fs.access(config.documentsFile);
  } catch {
    await fs.writeFile(config.documentsFile, "[]", "utf-8");
  }
}

export async function listDocuments(): Promise<DocumentMeta[]> {
  await ensureDataFile();
  const raw = await fs.readFile(config.documentsFile, "utf-8");
  return JSON.parse(raw) as DocumentMeta[];
}

export async function getDocument(id: string): Promise<DocumentMeta | undefined> {
  const docs = await listDocuments();
  return docs.find((d) => d.id === id);
}

export async function saveDocument(doc: DocumentMeta): Promise<void> {
  const docs = await listDocuments();
  docs.unshift(doc);
  await fs.writeFile(config.documentsFile, JSON.stringify(docs, null, 2), "utf-8");
}

export async function removeDocument(id: string): Promise<DocumentMeta | null> {
  const docs = await listDocuments();
  const idx = docs.findIndex((d) => d.id === id);
  if (idx === -1) return null;

  const [removed] = docs.splice(idx, 1);
  await fs.writeFile(config.documentsFile, JSON.stringify(docs, null, 2), "utf-8");

  const filePath = path.join(config.uploadsDir, removed.filename);
  try {
    await fs.unlink(filePath);
  } catch {
    // file may already be gone
  }

  return removed;
}
