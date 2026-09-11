import { useEffect, useState } from "react";
import { loadFolders, saveFolders } from "../storage/chatStorage";
import type { ChatFolder } from "../types";

export function useFolders() {
  const [folders, setFolders] = useState<ChatFolder[]>([]);
  const [foldersReady, setFoldersReady] = useState(false);
  // Empty = every folder starts closed; a folder's id is added here once expanded.
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await loadFolders();
      if (cancelled) return;
      setFolders(stored);
      setFoldersReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!foldersReady) return;
    void saveFolders(folders);
  }, [folders, foldersReady]);

  function createFolder(): ChatFolder {
    const folder: ChatFolder = {
      id: crypto.randomUUID(),
      name: "New folder",
      createdAt: new Date().toISOString(),
    };
    setFolders((prev) => [...prev, folder]);
    return folder;
  }

  function renameFolder(id: string, name: string) {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
  }

  function deleteFolder(id: string) {
    setFolders((prev) => prev.filter((f) => f.id !== id));
  }

  function togglePinFolder(id: string) {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, pinned: !f.pinned } : f)));
  }

  function toggleFolderExpanded(folderId: string) {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }

  return {
    folders,
    expandedFolders,
    createFolder,
    renameFolder,
    deleteFolder,
    togglePinFolder,
    toggleFolderExpanded,
  };
}
