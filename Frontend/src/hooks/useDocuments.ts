import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { deleteDocument, fetchDocuments, uploadDocument } from "../api/documents.api";
import type { AppError, DocumentMeta } from "../types";

function toAppError(err: unknown, fallback: string): AppError {
  if (err instanceof ApiError) return { message: err.message, retryable: err.retryable };
  return { message: err instanceof Error ? err.message : fallback };
}

export function useDocuments(onError: (error: AppError) => void, clearError: () => void) {
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    try {
      setDocuments(await fetchDocuments());
    } catch (err) {
      onError(toAppError(err, "Failed to load documents"));
    }
  }, [onError]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  async function handleFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;

    setUploading(true);
    clearError();
    try {
      for (const file of list) {
        await uploadDocument(file);
      }
      await loadDocuments();
    } catch (err) {
      onError(toAppError(err, "Upload failed"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function removeDocument(id: string) {
    clearError();
    try {
      await deleteDocument(id);
      await loadDocuments();
    } catch (err) {
      onError(toAppError(err, "Delete failed"));
    }
  }

  return { documents, uploading, fileInputRef, handleFiles, removeDocument };
}
