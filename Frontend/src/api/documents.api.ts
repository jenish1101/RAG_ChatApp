import type { DocumentMeta } from "../types";
import { connectionError, handleResponse } from "./client";

export async function fetchDocuments(): Promise<DocumentMeta[]> {
  try {
    const res = await fetch("/api/documents");
    const data = await handleResponse<{ documents: DocumentMeta[] }>(res);
    return data.documents;
  } catch (err) {
    if (err instanceof TypeError) throw connectionError();
    throw err;
  }
}

export async function uploadDocument(file: File): Promise<DocumentMeta> {
  const form = new FormData();
  form.append("file", file);

  try {
    const res = await fetch("/api/documents", {
      method: "POST",
      body: form,
    });
    const data = await handleResponse<{ document: DocumentMeta }>(res);
    return data.document;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        "Upload failed — backend connection dropped. Ensure Backend is running and try again."
      );
    }
    throw err;
  }
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
  await handleResponse<{ success: boolean }>(res);
}
