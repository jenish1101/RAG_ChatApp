import type { ChatFolder, ChatSession } from "../../types";
import FolderMenu from "./FolderMenu";
import RadialActionMenu, { type RadialAction } from "./RadialActionMenu";

interface ActionsAnchor {
  center: { x: number; y: number };
  openUpward: boolean;
}

interface ChatListItemProps {
  chat: ChatSession;
  isActive: boolean;
  asking: boolean;
  isEditing: boolean;
  editingTitle: string;
  onEditingTitleChange: (value: string) => void;
  onStartRename: () => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onSwitch: () => void;
  isActionsOpen: boolean;
  actionsAnchor: ActionsAnchor | null;
  onOpenActions: (anchor: HTMLElement) => void;
  onCloseActions: () => void;
  isMenuOpen: boolean;
  menuPosition: { top: number; left: number } | null;
  folders: ChatFolder[];
  onOpenMenu: (anchor: HTMLElement) => void;
  onCloseMenu: () => void;
  onMoveToFolder: (folderId: string | null) => void;
  onCreateFolder: () => void;
  onExport: () => void;
  onTogglePin: () => void;
  onDeleteRequest: () => void;
}

const PIN_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M12 17v5" />
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
  </svg>
);

const FOLDER_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
  </svg>
);

const EXPORT_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M12 3v12" />
    <path d="M7 10l5 5 5-5" />
    <path d="M5 21h14" />
  </svg>
);

const RENAME_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
  </svg>
);

const MORE_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <circle cx="12" cy="6" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="12" cy="18" r="1.6" />
  </svg>
);

export default function ChatListItem({
  chat,
  isActive,
  asking,
  isEditing,
  editingTitle,
  onEditingTitleChange,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onSwitch,
  isActionsOpen,
  actionsAnchor,
  onOpenActions,
  onCloseActions,
  isMenuOpen,
  menuPosition,
  folders,
  onOpenMenu,
  onCloseMenu,
  onMoveToFolder,
  onCreateFolder,
  onExport,
  onTogglePin,
  onDeleteRequest,
}: ChatListItemProps) {
  const radialActions: RadialAction[] = [
    {
      key: "pin",
      label: chat.pinned ? "Unpin chat" : "Pin chat",
      icon: PIN_ICON,
      active: !!chat.pinned,
      onClick: onTogglePin,
    },
    {
      key: "folder",
      label: "Move to folder",
      icon: FOLDER_ICON,
      onClick: (anchor) => onOpenMenu(anchor),
    },
    {
      key: "export",
      label: "Export as Markdown",
      icon: EXPORT_ICON,
      disabled: chat.messages.length === 0,
      onClick: onExport,
    },
    {
      key: "rename",
      label: "Rename chat",
      icon: RENAME_ICON,
      onClick: onStartRename,
    },
  ];

  return (
    <li className={[isActive ? "active" : "", chat.pinned ? "pinned" : ""].join(" ").trim()}>
      <div
        className={`chat-item-btn ${asking ? "disabled" : ""}`}
        role="button"
        tabIndex={asking ? -1 : 0}
        onClick={onSwitch}
        onDoubleClick={onStartRename}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSwitch();
          }
        }}
        aria-current={isActive}
      >
        {isEditing ? (
          <input
            className="chat-title-input"
            value={editingTitle}
            onChange={(e) => onEditingTitleChange(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onBlur={onCommitRename}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                onCommitRename();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onCancelRename();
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
          className={`icon-btn-sm radial-trigger ${isActionsOpen ? "open" : ""}`}
          onClick={(e) => {
            if (isActionsOpen) {
              onCloseActions();
              return;
            }
            onOpenActions(e.currentTarget);
          }}
          disabled={asking}
          aria-label={`More actions for chat ${chat.title}`}
          aria-expanded={isActionsOpen}
          title="More actions"
        >
          {MORE_ICON}
        </button>
        {isActionsOpen && actionsAnchor && (
          <RadialActionMenu
            center={actionsAnchor.center}
            openUpward={actionsAnchor.openUpward}
            actions={radialActions}
            onClose={onCloseActions}
          />
        )}
        {isMenuOpen && menuPosition && (
          <FolderMenu
            position={menuPosition}
            folders={folders}
            currentFolderId={chat.folderId}
            onSelect={onMoveToFolder}
            onCreateFolder={onCreateFolder}
            onClose={onCloseMenu}
          />
        )}
        <button
          type="button"
          className="ghost"
          onClick={onDeleteRequest}
          disabled={asking}
          aria-label={`Delete chat ${chat.title}`}
        >
          Remove
        </button>
      </div>
    </li>
  );
}
