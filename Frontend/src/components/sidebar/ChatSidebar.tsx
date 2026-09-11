import { useState } from "react";
import type { ChatFolder, ChatSession } from "../../types";
import ChatListItem from "./ChatListItem";
import FolderGroup from "./FolderGroup";

interface ChatSidebarProps {
  chats: ChatSession[];
  activeChatId: string | null;
  folders: ChatFolder[];
  expandedFolders: Set<string>;
  asking: boolean;
  onSwitchChat: (id: string) => void;
  onCreateFolder: () => ChatFolder;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolderRequest: (id: string, name: string) => void;
  onToggleFolderExpanded: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onTogglePinChat: (id: string) => void;
  onTogglePinFolder: (id: string) => void;
  onDeleteChatRequest: (id: string, title: string) => void;
  onExportChat: (chat: ChatSession) => void;
  onMoveChatToFolder: (chatId: string, folderId: string | null) => void;
}

interface FolderMenuState {
  chatId: string;
  position: { top: number; left: number };
}

interface ActionsMenuState {
  chatId: string;
  center: { x: number; y: number };
  openUpward: boolean;
}

// Rough footprint of the fanned-out radial menu, used to decide whether it
// has room to open upward from the trigger before flipping it downward.
const ACTIONS_MENU_CLEARANCE = 130;

export default function ChatSidebar({
  chats,
  activeChatId,
  folders,
  expandedFolders,
  asking,
  onSwitchChat,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolderRequest,
  onToggleFolderExpanded,
  onRenameChat,
  onTogglePinChat,
  onTogglePinFolder,
  onDeleteChatRequest,
  onExportChat,
  onMoveChatToFolder,
}: ChatSidebarProps) {
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [openMenu, setOpenMenu] = useState<FolderMenuState | null>(null);
  const [openActions, setOpenActions] = useState<ActionsMenuState | null>(null);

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
    if (trimmed) onRenameChat(editingChatId, trimmed);
    cancelRename();
  }

  function startRenameFolder(folder: ChatFolder) {
    if (asking) return;
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
  }

  function cancelRenameFolder() {
    setEditingFolderId(null);
    setEditingFolderName("");
  }

  function commitRenameFolder() {
    if (!editingFolderId) return;
    const trimmed = editingFolderName.trim();
    if (trimmed) onRenameFolder(editingFolderId, trimmed);
    cancelRenameFolder();
  }

  function handleCreateFolder() {
    if (asking) return;
    const folder = onCreateFolder();
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
  }

  function closeMenu() {
    setOpenMenu(null);
  }

  function closeActions() {
    setOpenActions(null);
  }

  function openActionsFor(chatId: string, anchor: HTMLElement) {
    closeMenu();
    const rect = anchor.getBoundingClientRect();
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const openUpward = rect.top >= ACTIONS_MENU_CLEARANCE;
    setOpenActions({ chatId, center, openUpward });
  }

  function openMenuFor(chatId: string, anchor: HTMLElement) {
    closeActions();
    const rect = anchor.getBoundingClientRect();
    const estimatedHeight = Math.min(220, 44 + folders.length * 36);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const top =
      spaceBelow >= estimatedHeight ? rect.bottom + 4 : Math.max(8, rect.top - estimatedHeight - 4);
    setOpenMenu({ chatId, position: { top, left: Math.max(8, rect.right - 180) } });
  }

  const sortedChats = [...chats].sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  const sortedFolders = [...folders].sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  const chatsInFolder = (folderId: string) => sortedChats.filter((c) => c.folderId === folderId);
  const ungroupedChats = sortedChats.filter(
    (c) => !c.folderId || !folders.some((f) => f.id === c.folderId)
  );

  function renderChatItem(chat: ChatSession) {
    return (
      <ChatListItem
        key={chat.id}
        chat={chat}
        isActive={chat.id === activeChatId}
        asking={asking}
        isEditing={editingChatId === chat.id}
        editingTitle={editingTitle}
        onEditingTitleChange={setEditingTitle}
        onStartRename={() => startRename(chat)}
        onCommitRename={commitRename}
        onCancelRename={cancelRename}
        onSwitch={() => {
          if (!asking && chat.id !== activeChatId) onSwitchChat(chat.id);
        }}
        isActionsOpen={openActions?.chatId === chat.id}
        actionsAnchor={
          openActions?.chatId === chat.id
            ? { center: openActions.center, openUpward: openActions.openUpward }
            : null
        }
        onOpenActions={(anchor) => openActionsFor(chat.id, anchor)}
        onCloseActions={closeActions}
        isMenuOpen={openMenu?.chatId === chat.id}
        menuPosition={openMenu?.chatId === chat.id ? openMenu.position : null}
        folders={sortedFolders}
        onOpenMenu={(anchor) => openMenuFor(chat.id, anchor)}
        onCloseMenu={closeMenu}
        onMoveToFolder={(folderId) => {
          onMoveChatToFolder(chat.id, folderId);
          closeMenu();
        }}
        onCreateFolder={handleCreateFolder}
        onExport={() => onExportChat(chat)}
        onTogglePin={() => onTogglePinChat(chat.id)}
        onDeleteRequest={() => onDeleteChatRequest(chat.id, chat.title)}
      />
    );
  }

  return (
    <section className="panel">
      <div className="panel-header-row">
        <h2>Chats</h2>
        <button
          type="button"
          className="icon-btn-sm"
          onClick={handleCreateFolder}
          disabled={asking}
          aria-label="New folder"
          title="New folder"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
            <line x1="12" y1="10" x2="12" y2="15" />
            <line x1="9.5" y1="12.5" x2="14.5" y2="12.5" />
          </svg>
        </button>
      </div>
      <p className="hint">
        {chats.length} conversation{chats.length === 1 ? "" : "s"}
      </p>

      <div
        className="chat-tree"
        onScroll={() => {
          if (openMenu) closeMenu();
          if (openActions) closeActions();
        }}
      >
        {sortedFolders.map((folder) => (
          <FolderGroup
            key={folder.id}
            folder={folder}
            chats={chatsInFolder(folder.id)}
            isCollapsed={!expandedFolders.has(folder.id)}
            onToggleExpanded={() => onToggleFolderExpanded(folder.id)}
            asking={asking}
            isEditingName={editingFolderId === folder.id}
            editingName={editingFolderName}
            onEditingNameChange={setEditingFolderName}
            onStartRename={() => startRenameFolder(folder)}
            onCommitRename={commitRenameFolder}
            onCancelRename={cancelRenameFolder}
            onTogglePin={() => onTogglePinFolder(folder.id)}
            onDeleteRequest={() => onDeleteFolderRequest(folder.id, folder.name)}
            renderChatItem={renderChatItem}
          />
        ))}

        {folders.length > 0 && ungroupedChats.length > 0 && (
          <p className="folder-group-label">No folder</p>
        )}
        <ul className="chat-list">{ungroupedChats.map(renderChatItem)}</ul>
      </div>
    </section>
  );
}
