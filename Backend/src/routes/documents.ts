import { randomUUID } from "node:crypto";
import fs from "fs/promises";
import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import path from "path";
import { config } from "../config.js";
import {
  deleteDocument,
  ingestDocument,
  listDocuments,
} from "../services/rag.js";

const router = Router();

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".md", ".csv"]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, config.uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || "";
    cb(null, `${randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true);
      return;
    }
    cb(
      new Error(
        `Unsupported file type "${ext || file.mimetype}". Allowed: PDF, DOCX, TXT, MD, CSV.`
      )
    );
  },
});

function uploadSingle(req: Request, res: Response, next: NextFunction) {
  upload.single("file")(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ error: "File too large. Max size is 20MB." });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }

    const message = err instanceof Error ? err.message : "Upload failed";
    res.status(400).json({ error: message });
  });
}

router.get("/", async (_req: Request, res: Response) => {
  try {
    const docs = await listDocuments();
    res.json({ documents: docs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list documents";
    res.status(500).json({ error: message });
  }
});

router.post("/", uploadSingle, async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res
        .status(400)
        .json({ error: "No file uploaded. Use form field name 'file'." });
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
    const message = error instanceof Error ? error.message : "Upload failed";
    console.error("Upload error:", message);
    res.status(500).json({ error: message });
  }
});

router.delete("/:id", async (req: Request, res: Response) => {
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
});

export default router;
