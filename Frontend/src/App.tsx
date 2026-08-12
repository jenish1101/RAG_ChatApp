import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  askQuestion,
  deleteDocument,
  fetchDocuments,
  uploadDocument,
  type ChatMessage,
  type DocumentMeta,
} from "./api";
import {
  loadActiveChatId,
  loadChatSessions,
  saveActiveChatId,
  saveChatSessions,
  titleFromMessages,
  type ChatSession,
} from "./chatStorage";
import ConfirmDialog from "./ConfirmDialog";
import SettingsModal from "./SettingsModal";
import {
  emptyCredentials,
  emptyProfile,
  loadCredentials,
  loadProfile,
  saveCredentials,
  saveProfile,
  type UserCredentials,
  type UserProfile,
} from "./settingsStorage";
import "./App.css";

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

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

function App() {
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatReady, setChatReady] = useState(false);
  const [question, setQuestion] = useState("");
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [profile, setProfile] = useState<UserProfile>(emptyProfile);
  const [credentials, setCredentials] = useState<UserCredentials>(emptyCredentials);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeChat = chats.find((c) => c.id === activeChatId) ?? null;
  const messages = activeChat?.messages ?? [];

  const loadDocuments = useCallback(async () => {
    try {
      const docs = await fetchDocuments();
      setDocuments(docs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents");
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [storedProfile, storedCredentials] = await Promise.all([
        loadProfile(),
        loadCredentials(),
      ]);
      if (cancelled) return;
      setProfile(storedProfile);
      setCredentials(storedCredentials);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  function updateMessages(
    chatId: string,
    updater: (prev: ChatMessage[]) => ChatMessage[]
  ) {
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

  async function handleFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;

    setUploading(true);
    setError(null);

    try {
      for (const file of list) {
        await uploadDocument(file);
      }
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function performDelete(id: string) {
    setError(null);
    try {
      await deleteDocument(id);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  function requestDelete(id: string, name: string) {
    setConfirmState({
      title: "Remove document?",
      message: `Remove "${name}"? This will delete the file and its vectors from Pinecone.`,
      confirmLabel: "Remove",
      onConfirm: () => void performDelete(id),
    });
  }

  function performClearChat() {
    if (!activeChatId) return;
    updateMessages(activeChatId, () => []);
  }

  function requestClearChat() {
    if (!messages.length) return;
    setConfirmState({
      title: "Clear chat?",
      message: "Clear all messages in this chat?",
      confirmLabel: "Clear chat",
      onConfirm: performClearChat,
    });
  }

  function handleNewChat() {
    if (asking) return;
    if (activeChat && activeChat.messages.length === 0) return;
    const chat = createEmptyChat();
    setChats((prev) => [chat, ...prev]);
    setActiveChatId(chat.id);
  }

  function switchChat(id: string) {
    if (asking || id === activeChatId) return;
    setActiveChatId(id);
  }

  function performDeleteChat(id: string) {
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

  function requestDeleteChat(id: string, title: string) {
    setConfirmState({
      title: "Delete chat?",
      message: `Delete "${title}"? This can't be undone.`,
      confirmLabel: "Delete",
      onConfirm: () => performDeleteChat(id),
    });
  }

  function startRename(chat: ChatSession) {
    if (asking) return;
    setEditingChatId(chat.id);
    setEditingTitle(chat.title);
  }

  function cancelRename() {
    setEditingChatId(null);
    setEditingTitle("");
  }

  function commitRename() {
    if (!editingChatId) return;
    const trimmed = editingTitle.trim();
    const id = editingChatId;
    if (trimmed) {
      setChats((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, title: trimmed, customTitle: true } : c
        )
      );
    }
    cancelRename();
  }

  function handleSaveSettings(
    nextProfile: UserProfile,
    nextCredentials: UserCredentials
  ) {
    setProfile(nextProfile);
    setCredentials(nextCredentials);
    void saveProfile(nextProfile);
    void saveCredentials(nextCredentials);
    setSettingsOpen(false);
  }

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking || !activeChatId) return;
    const chatId = activeChatId;
    const history = messages.slice(-12).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setAsking(true);
    setError(null);
    setQuestion("");
    updateMessages(chatId, (prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: q },
    ]);

    try {
      const result = await askQuestion(q, {
        profile: { name: profile.name, details: profile.details },
        credentials: {
          hfToken: credentials.hfToken,
          chatModel: credentials.chatModel,
        },
        history,
      });
      updateMessages(chatId, (prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.answer,
          sources: result.sources,
        },
      ]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Chat failed";
      setError(message);
      updateMessages(chatId, (prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Sorry — ${message}`,
        },
      ]);
    } finally {
      setAsking(false);
    }
  }

  const sortedChats = [...chats].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          <div>
            <p className="brand-name">DocChat</p>
            <p className="brand-sub">
              Ask your documents · LangChain + Hugging Face + Pinecone
            </p>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="model-pills">
            <span>{credentials.chatModel || "Qwen2.5-7B"}</span>
            <span>bge-base-en</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            title="Settings"
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          </button>
        </div>
      </header>

      {error && (
        <div className="banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <main className="layout">
        <aside className="sidebar">
          <section className="panel">
            <h2>Documents</h2>
            <p className="hint">PDF, DOCX, TXT, MD, CSV · max 15MB</p>

            <div
              className={`dropzone ${dragOver ? "active" : ""} ${uploading ? "busy" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  fileInputRef.current?.click();
                }
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) void handleFiles(e.target.files);
                }}
              />
              <strong>{uploading ? "Indexing…" : "Drop files or browse"}</strong>
              <span>Vectors are stored in Pinecone</span>
            </div>

            <ul className="doc-list">
              {documents.length === 0 && (
                <li className="empty">No documents yet</li>
              )}
              {documents.map((doc) => (
                <li key={doc.id}>
                  <div>
                    <p className="doc-name">{doc.originalName}</p>
                    <p className="doc-meta">
                      {formatBytes(doc.size)} · {doc.chunkCount} chunks
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => requestDelete(doc.id, doc.originalName)}
                    aria-label={`Delete ${doc.originalName}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>

            {uploading && (
              <div className="index-flow-wrap">
                <div className="index-flow" aria-hidden>
                  <div className="if-doc">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="if-track">
                    <span className="if-particle" style={{ animationDelay: "0s" }} />
                    <span className="if-particle" style={{ animationDelay: "0.5s" }} />
                    <span className="if-particle" style={{ animationDelay: "1s" }} />
                    <span className="if-particle" style={{ animationDelay: "1.5s" }} />
                  </div>
                  <div className="if-db">
                    <span className="if-db-top" />
                    <span className="if-db-body" />
                  </div>
                </div>
                <p className="index-caption" role="status" aria-live="polite">
                  Splitting into chunks, embedding, and storing in Pinecone…
                </p>
              </div>
            )}
          </section>
        </aside>

        <section className="chat-panel">
          <div className="chat-header">
            <div className="chat-header-row">
              <div>
                <h1>Chat with your files</h1>
                <p>Answers are grounded in uploaded document context.</p>
              </div>
              <div className="chat-actions">
                {messages.length > 0 && (
                  <button
                    type="button"
                    className="clear-chat"
                    onClick={requestClearChat}
                    disabled={asking}
                  >
                    Clear chat
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleNewChat}
                  disabled={asking}
                  aria-label="Start a new chat"
                  title="New chat"
                >
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <div className="messages">
            {messages.length === 0 && (
              <div className="welcome">
                <h2>Start a conversation</h2>
                <p>
                  Upload a document, then ask something like “Summarize the main
                  points” or “What does it say about X?”
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <article
                key={msg.id}
                className={`bubble ${msg.role === "user" ? "user" : "assistant"}`}
              >
                <p className="role">{msg.role === "user" ? "You" : "Assistant"}</p>
                <div className="content">{msg.content}</div>
                {msg.sources && msg.sources.length > 0 && (
                  <details className="sources">
                    <summary>Sources ({msg.sources.length})</summary>
                    <ul>
                      {msg.sources.map((src, i) => (
                        <li key={`${msg.id}-${i}`}>
                          <p className="src-file">
                            {src.filename}{" "}
                            <span>{(src.score * 100).toFixed(0)}% match</span>
                          </p>
                          <p className="src-text">{src.text}</p>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            ))}

            {asking && (
              <article className="bubble assistant pending">
                <p className="role">Assistant</p>
                <div className="content">
                  <span className="typing-indicator" aria-hidden>
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className="typing-caption" role="status" aria-live="polite">
                    Thinking… free-tier inference can take a little while on a
                    cold start.
                  </span>
                </div>
              </article>
            )}
            <div ref={chatEndRef} />
          </div>

          <form className="composer" onSubmit={(e) => void handleAsk(e)}>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                documents.length
                  ? "Ask a question about your documents…"
                  : "Upload a document first…"
              }
              disabled={asking}
              aria-label="Question"
            />
            <button type="submit" disabled={asking || !question.trim()}>
              {asking ? "…" : "Ask"}
            </button>
          </form>
        </section>

        <aside className="sidebar">
          <section className="panel">
            <h2>Chats</h2>
            <p className="hint">
              {chats.length} conversation{chats.length === 1 ? "" : "s"}
            </p>

            <ul className="chat-list">
              {sortedChats.map((chat) => {
                const isEditing = editingChatId === chat.id;
                return (
                  <li
                    key={chat.id}
                    className={chat.id === activeChatId ? "active" : ""}
                  >
                    <div
                      className={`chat-item-btn ${asking ? "disabled" : ""}`}
                      role="button"
                      tabIndex={asking ? -1 : 0}
                      onClick={() => switchChat(chat.id)}
                      onDoubleClick={() => startRename(chat)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          switchChat(chat.id);
                        }
                      }}
                      aria-current={chat.id === activeChatId}
                    >
                      {isEditing ? (
                        <input
                          className="chat-title-input"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === "Enter") {
                              e.preventDefault();
                              commitRename();
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              cancelRename();
                            }
                          }}
                          autoFocus
                          aria-label="Chat title"
                        />
                      ) : (
                        <p className="chat-title">{chat.title}</p>
                      )}
                      <p className="chat-meta">
                        {chat.messages.length} message
                        {chat.messages.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="chat-item-actions">
                      <button
                        type="button"
                        className="icon-btn-sm"
                        onClick={() => startRename(chat)}
                        disabled={asking}
                        aria-label={`Rename chat ${chat.title}`}
                        title="Rename chat"
                      >
                        <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => requestDeleteChat(chat.id, chat.title)}
                        disabled={asking}
                        aria-label={`Delete chat ${chat.title}`}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </main>

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ""}
        message={confirmState?.message ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        danger
        onConfirm={() => {
          confirmState?.onConfirm();
          setConfirmState(null);
        }}
        onCancel={() => setConfirmState(null)}
      />

      <SettingsModal
        open={settingsOpen}
        profile={profile}
        credentials={credentials}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
