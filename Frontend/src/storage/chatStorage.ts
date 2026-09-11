import type { ChatFolder, ChatMessage, ChatSession } from "../types";

const DB_NAME = "docchat-rag";
const DB_VERSION = 1;
const STORE = "kv";
const SESSIONS_KEY = "chat-sessions";
const ACTIVE_KEY = "active-chat-id";
const LEGACY_MESSAGES_KEY = "chat-messages";
const FOLDERS_KEY = "chat-folders";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open IndexedDB"));
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const store = tx.objectStore(STORE);
    const req = store.get(key);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB get failed"));
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const req = store.put(value, key);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB set failed"));
    req.onsuccess = () => resolve();
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const req = store.delete(key);
    req.onerror = () =>
      reject(req.error ?? new Error("IndexedDB delete failed"));
    req.onsuccess = () => resolve();
  });
}

export function titleFromMessages(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user");
  const trimmed = firstUser?.content.trim();
  if (!trimmed) return "New chat";
  return trimmed.length > 42 ? `${trimmed.slice(0, 42)}…` : trimmed;
}

/** Loads saved chat sessions, migrating legacy single-conversation storage if found. */
export async function loadChatSessions(): Promise<ChatSession[]> {
  try {
    const stored = await idbGet<ChatSession[]>(SESSIONS_KEY);
    if (Array.isArray(stored) && stored.length) return stored;
  } catch {
    // fall through to legacy/localStorage recovery below
  }

  try {
    const legacy = await idbGet<ChatMessage[]>(LEGACY_MESSAGES_KEY);
    if (Array.isArray(legacy) && legacy.length) {
      const now = new Date().toISOString();
      const migrated: ChatSession = {
        id: crypto.randomUUID(),
        title: titleFromMessages(legacy),
        messages: legacy,
        createdAt: now,
        updatedAt: now,
      };
      await saveChatSessions([migrated]);
      await idbDelete(LEGACY_MESSAGES_KEY);
      return [migrated];
    }
  } catch {
    // ignore — no legacy data to migrate
  }

  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatSession[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }

  return [];
}

export async function saveChatSessions(sessions: ChatSession[]): Promise<void> {
  try {
    await idbSet(SESSIONS_KEY, sessions);
  } catch {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch {
      // Storage full or blocked — ignore
    }
  }
}

export async function loadActiveChatId(): Promise<string | null> {
  try {
    return await idbGet<string>(ACTIVE_KEY);
  } catch {
    try {
      return localStorage.getItem(ACTIVE_KEY);
    } catch {
      return null;
    }
  }
}

export async function saveActiveChatId(id: string): Promise<void> {
  try {
    await idbSet(ACTIVE_KEY, id);
  } catch {
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // ignore
    }
  }
}

export async function loadFolders(): Promise<ChatFolder[]> {
  try {
    const stored = await idbGet<ChatFolder[]>(FOLDERS_KEY);
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export async function saveFolders(folders: ChatFolder[]): Promise<void> {
  try {
    await idbSet(FOLDERS_KEY, folders);
  } catch {
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
    } catch {
      // Storage full or blocked — ignore
    }
  }
}
