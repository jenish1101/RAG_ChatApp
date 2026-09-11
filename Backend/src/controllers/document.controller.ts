import fs from "fs/promises";
import type { Request, Response } from "express";
import { deleteDocument, ingestDocument, listDocuments } from "../services/rag.service.js";
import { describeHfError } from "../utils/hf-errors.js";

export async function getDocuments(_req: Request, res: Response) {
  try {
    const docs = await listDocuments();
    res.json({ documents: docs });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list documents";
    res.status(500).json({ error: message });
  }
}

export async function uploadDocument(req: Request, res: Response) {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded. Use form field name 'file'." });
      return;
    }

    const doc = await ingestDocument({
      filePath: req.file.path,
      storedFilename: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype || "application/octet-stream",
      size: req.file.size,
    });

    res.status(201).json({ document: doc });
  } catch (error) {
    // Clean up failed upload file
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => undefined);
    }
    const { message, retryable } = describeHfError(error);
    console.error("Upload error:", message);
    res.status(retryable ? 429 : 500).json({ error: message, retryable });
  }
}

export async function removeDocument(req: Request, res: Response) {
  try {
    const id = String(req.params.id);
    const deleted = await deleteDocument(id);
    if (!deleted) {
      res.status(404).json({ error: "Document not found" });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Delete failed";
    res.status(500).json({ error: message });
  }
}
