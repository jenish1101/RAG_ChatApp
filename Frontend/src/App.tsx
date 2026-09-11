import { useCallback, useState } from "react";
import ChatPanel from "./components/chat/ChatPanel";
import ConfirmDialog from "./components/common/ConfirmDialog";
import DocumentPanel from "./components/documents/DocumentPanel";
import Header from "./components/layout/Header";
import SettingsModal from "./components/settings/SettingsModal";
import ChatSidebar from "./components/sidebar/ChatSidebar";
import { useChatStream } from "./hooks/useChatStream";
import { useChats } from "./hooks/useChats";
import { useConfirm } from "./hooks/useConfirm";
import { useDocuments } from "./hooks/useDocuments";
import { useFolders } from "./hooks/useFolders";
import { useSettings } from "./hooks/useSettings";
import type { AppError, ChatSession } from "./types";
import { exportChat } from "./utils/exportChat";
import "./styles/App.css";

function App() {
  const [error, setError] = useState<AppError | null>(null);
  const clearError = useCallback(() => setError(null), []);

  const { documents, uploading, fileInputRef, handleFiles, removeDocument } = useDocuments(
    setError,
    clearError
  );
  const {
    chats,
    activeChatId,
    activeChat,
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
  } = useChats();
  const {
    folders,
    expandedFolders,
    createFolder,
    renameFolder,
    deleteFolder,
    togglePinFolder,
    toggleFolderExpanded,
  } = useFolders();
  const { profile, credentials, settingsOpen, setSettingsOpen, saveSettings } = useSettings();
  const { confirmState, requestConfirm, handleConfirm, handleCancel } = useConfirm();

  const messages = activeChat?.messages ?? [];
  const { question, setQuestion, asking, streamingMessageId, handleAsk } = useChatStream({
    activeChatId,
    messages,
    documentIds: activeChat?.documentIds,
    profile,
    credentials,
    updateMessages,
    onError: setError,
    clearError,
  });

  function requestDeleteDocument(id: string, name: string) {
    requestConfirm({
      title: "Remove document?",
      message: `Remove "${name}"? This will delete the file and its vectors from Pinecone.`,
      confirmLabel: "Remove",
      onConfirm: () => void removeDocument(id),
    });
  }

  function requestClearChat() {
    if (!messages.length || !activeChatId) return;
    requestConfirm({
      title: "Clear chat?",
      message: "Clear all messages in this chat?",
      confirmLabel: "Clear chat",
      onConfirm: () => clearChat(activeChatId),
    });
  }

  function handleNewChat() {
    if (asking) return;
    if (activeChat && activeChat.messages.length === 0) return;
    createChat();
  }

  function requestDeleteChat(id: string, title: string) {
    requestConfirm({
      title: "Delete chat?",
      message: `Delete "${title}"? This can't be undone.`,
      confirmLabel: "Delete",
      onConfirm: () => deleteChat(id),
    });
  }

  function requestDeleteFolder(id: string, name: string) {
    requestConfirm({
      title: "Delete folder?",
      message: `Delete "${name}"? Chats inside will move back to no folder — they won't be deleted.`,
      confirmLabel: "Delete",
      onConfirm: () => {
        deleteFolder(id);
        clearChatsFolder(id);
      },
    });
  }

  function handleToggleDocumentScope(docId: string) {
    if (!activeChatId) return;
    toggleDocumentScope(
      activeChatId,
      docId,
      documents.map((d) => d.id)
    );
  }

  function handleExportChat(chat: ChatSession) {
    exportChat(chat);
  }

  return (
    <div className="app">
      <Header chatModel={credentials.chatModel} onOpenSettings={() => setSettingsOpen(true)} />

      {error && (
        <div className={`banner ${error.retryable ? "warning" : ""}`} role="alert">
          <div className="banner-body">
            <span className="banner-icon" aria-hidden>
              {error.retryable ? (
                <svg viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3.5 2" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" />
                  <line x1="12" y1="8" x2="12" y2="13" />
                  <circle cx="12" cy="16.2" r="0.6" fill="currentColor" stroke="none" />
                </svg>
              )}
            </span>
            <span>{error.message}</span>
          </div>
          <button type="button" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <main className="layout">
        <aside className="sidebar">
          <DocumentPanel
            documents={documents}
            uploading={uploading}
            fileInputRef={fileInputRef}
            onUpload={handleFiles}
            onDeleteRequest={requestDeleteDocument}
            scopedDocumentIds={activeChat?.documentIds}
            onToggleScope={handleToggleDocumentScope}
          />
        </aside>

        <ChatPanel
          messages={messages}
          streamingMessageId={streamingMessageId}
          asking={asking}
          question={question}
          onQuestionChange={setQuestion}
          onAsk={handleAsk}
          onNewChat={handleNewChat}
          onClearChat={requestClearChat}
          hasDocuments={documents.length > 0}
        />

        <aside className="sidebar">
          <ChatSidebar
            chats={chats}
            activeChatId={activeChatId}
            folders={folders}
            expandedFolders={expandedFolders}
            asking={asking}
            onSwitchChat={switchChat}
            onCreateFolder={createFolder}
            onRenameFolder={renameFolder}
            onDeleteFolderRequest={requestDeleteFolder}
            onToggleFolderExpanded={toggleFolderExpanded}
            onRenameChat={renameChat}
            onTogglePinChat={togglePinChat}
            onTogglePinFolder={togglePinFolder}
            onDeleteChatRequest={requestDeleteChat}
            onExportChat={handleExportChat}
            onMoveChatToFolder={moveChatToFolder}
          />
        </aside>
      </main>

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ""}
        message={confirmState?.message ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        danger
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />

      <SettingsModal
        open={settingsOpen}
        profile={profile}
        credentials={credentials}
        onSave={saveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
