import { execFile } from "node:child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "node:util";
import mammoth from "mammoth";
import pdfParse from "pdf-parse/lib/pdf-parse.js";

const execFileAsync = promisify(execFile);
const TEXT_EXTENSIONS = new Set([".txt", ".md", ".csv", ".log", ".json"]);

export async function extractTextFromFile(
  filePath: string,
  mimeType: string,
  originalName: string
): Promise<string> {
  const ext = path.extname(originalName).toLowerCase();
  const buffer = await fs.readFile(filePath);

  try {
    if (ext === ".pdf" || mimeType === "application/pdf") {
      return await extractPdfText(filePath, buffer, originalName);
    }

    if (
      ext === ".docx" ||
      mimeType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const result = await mammoth.extractRawText({ buffer });
      const text = cleanText(result.value);
      if (!text) {
        throw new Error("DOCX had no extractable text.");
      }
      return text;
    }

    if (
      TEXT_EXTENSIONS.has(ext) ||
      mimeType.startsWith("text/") ||
      mimeType === "application/csv" ||
      mimeType === "application/json"
    ) {
      const text = cleanText(decodeTextBuffer(buffer));
      if (!text) {
        throw new Error("File is empty or unreadable as text.");
      }
      return text;
    }

    throw new Error(
      `Unsupported file type: ${ext || mimeType}. Use PDF, DOCX, TXT, MD, or CSV.`
    );
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("extractable") ||
        error.message.includes("Unsupported") ||
        error.message.includes("empty") ||
        error.message.includes("Failed to parse")
      ) {
        throw error;
      }
      throw new Error(`Failed to parse ${originalName}: ${error.message}`);
    }
    throw new Error(`Failed to parse ${originalName}`);
  }
}

async function extractPdfText(
  filePath: string,
  buffer: Buffer,
  originalName: string
): Promise<string> {
  // Primary: pdf-parse
  try {
    const parsed = await pdfParse(buffer);
    const text = cleanText(parsed.text);
    if (text) return text;
  } catch (error) {
    console.warn(
      `pdf-parse failed for ${originalName}, trying pdftotext fallback:`,
      error instanceof Error ? error.message : error
    );
  }

  // Fallback: poppler pdftotext (more robust for many PDFs)
  try {
    const { stdout } = await execFileAsync(
      "pdftotext",
      ["-layout", "-enc", "UTF-8", filePath, "-"],
      { maxBuffer: 20 * 1024 * 1024 }
    );
    const text = cleanText(stdout);
    if (text) return text;
  } catch (error) {
    console.warn(
      `pdftotext fallback failed for ${originalName}:`,
      error instanceof Error ? error.message : error
    );
  }

  throw new Error(
    `Failed to parse ${originalName}: could not extract text (file may be scanned/image-only or corrupted).`
  );
}

function decodeTextBuffer(buffer: Buffer): string {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    return buffer.subarray(3).toString("utf-8");
  }
  return buffer.toString("utf-8");
}

function cleanText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
