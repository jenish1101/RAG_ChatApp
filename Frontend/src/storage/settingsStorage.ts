import type { UserCredentials, UserProfile } from "../types";

const DB_NAME = "docchat-rag";
const DB_VERSION = 1;
const STORE = "kv";
const PROFILE_KEY = "user-profile";
const CREDENTIALS_KEY = "user-credentials";

export const emptyProfile: UserProfile = { name: "", details: "" };
export const emptyCredentials: UserCredentials = {
  hfToken: "",
  chatModel: "",
  provider: "",
};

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

export async function loadProfile(): Promise<UserProfile> {
  try {
    const stored = await idbGet<UserProfile>(PROFILE_KEY);
    return stored ?? emptyProfile;
  } catch {
    return emptyProfile;
  }
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  try {
    await idbSet(PROFILE_KEY, profile);
  } catch {
    // Storage full or blocked — ignore
  }
}

export async function loadCredentials(): Promise<UserCredentials> {
  try {
    const stored = await idbGet<UserCredentials>(CREDENTIALS_KEY);
    // Merge so credentials saved before "provider" existed don't end up undefined.
    return stored ? { ...emptyCredentials, ...stored } : emptyCredentials;
  } catch {
    return emptyCredentials;
  }
}

export async function saveCredentials(credentials: UserCredentials): Promise<void> {
  try {
    await idbSet(CREDENTIALS_KEY, credentials);
  } catch {
    // Storage full or blocked — ignore
  }
}
