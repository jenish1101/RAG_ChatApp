import { useEffect, useState } from "react";
import {
  loadActiveChatId,
  loadChatSessions,
  saveActiveChatId,
  saveChatSessions,
  titleFromMessages,
} from "../storage/chatStorage";
import type { ChatMessage, ChatSession } from "../types";

function createEmptyChat(): ChatSession {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: "New chat",
    customTitle: false,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function useChats() {
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatReady, setChatReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const storedSessions = await loadChatSessions();
      const storedActiveId = await loadActiveChatId();
      if (cancelled) return;

      if (storedSessions.length) {
        setChats(storedSessions);
        const activeExists = storedSessions.some((c) => c.id === storedActiveId);
        setActiveChatId(activeExists ? storedActiveId : storedSessions[0].id);
      } else {
        const initial = createEmptyChat();
        setChats([initial]);
        setActiveChatId(initial.id);
      }
      setChatReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!chatReady) return;
    void saveChatSessions(chats);
  }, [chats, chatReady]);

  useEffect(() => {
    if (!chatReady || !activeChatId) return;
    void saveActiveChatId(activeChatId);
  }, [activeChatId, chatReady]);

  const activeChat = chats.find((c) => c.id === activeChatId) ?? null;

  function updateMessages(chatId: string, updater: (prev: ChatMessage[]) => ChatMessage[]) {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        const nextMessages = updater(c.messages);
        return {
          ...c,
          messages: nextMessages,
          updatedAt: new Date().toISOString(),
          title: c.customTitle ? c.title : titleFromMessages(nextMessages),
        };
      })
    );
  }

  function createChat() {
    const chat = createEmptyChat();
    setChats((prev) => [chat, ...prev]);
    setActiveChatId(chat.id);
  }

  function switchChat(id: string) {
    setActiveChatId(id);
  }

  function deleteChat(id: string) {
    const remaining = chats.filter((c) => c.id !== id);
    if (remaining.length) {
      setChats(remaining);
      if (id === activeChatId) {
        const mostRecent = [...remaining].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt)
        )[0];
        setActiveChatId(mostRecent.id);
      }
    } else {
      const fresh = createEmptyChat();
      setChats([fresh]);
      setActiveChatId(fresh.id);
    }
  }

  function renameChat(id: string, title: string) {
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title, customTitle: true } : c)));
  }

  function togglePinChat(id: string) {
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)));
  }

  function clearChat(id: string) {
    updateMessages(id, () => []);
  }

  function moveChatToFolder(chatId: string, folderId: string | null) {
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, folderId: folderId ?? undefined } : c))
    );
  }

  /** Removes a folder from any chats filed under it, without deleting the chats. */
  function clearChatsFolder(folderId: string) {
    setChats((prev) =>
      prev.map((c) => (c.folderId === folderId ? { ...c, folderId: undefined } : c))
    );
  }

  function toggleDocumentScope(chatId: string, docId: string, validDocumentIds: string[]) {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        // Only count ids that still exist, so a stale/deleted doc can't
        // prevent the "all checked" state from collapsing back to "search all".
        const currentIds = (c.documentIds ?? validDocumentIds).filter((id) =>
          validDocumentIds.includes(id)
        );
        const nextIds = currentIds.includes(docId)
          ? currentIds.filter((id) => id !== docId)
          : [...currentIds, docId];
        return {
          ...c,
          documentIds: nextIds.length === validDocumentIds.length ? undefined : nextIds,
        };
      })
    );
  }

  return {
    chats,
    activeChatId,
    activeChat,
    chatReady,
    updateMessages,
    createChat,
    switchChat,
    deleteChat,
    renameChat,
    togglePinChat,
    clearChat,
    moveChatToFolder,
    clearChatsFolder,
    toggleDocumentScope,
  };
}
