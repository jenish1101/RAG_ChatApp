import type { ReactNode } from "react";
import type { ChatFolder, ChatSession } from "../../types";

interface FolderGroupProps {
  folder: ChatFolder;
  chats: ChatSession[];
  isCollapsed: boolean;
  onToggleExpanded: () => void;
  asking: boolean;
  isEditingName: boolean;
  editingName: string;
  onEditingNameChange: (value: string) => void;
  onStartRename: () => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onTogglePin: () => void;
  onDeleteRequest: () => void;
  renderChatItem: (chat: ChatSession) => ReactNode;
}

export default function FolderGroup({
  folder,
  chats,
  isCollapsed,
  onToggleExpanded,
  asking,
  isEditingName,
  editingName,
  onEditingNameChange,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onTogglePin,
  onDeleteRequest,
  renderChatItem,
}: FolderGroupProps) {
  return (
    <div className={`folder-group ${folder.pinned ? "pinned" : ""}`}>
      <div
        className="folder-header"
        role="button"
        tabIndex={0}
        onClick={onToggleExpanded}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggleExpanded();
          }
        }}
      >
        <svg className={`folder-chevron ${isCollapsed ? "" : "open"}`} viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M9 6l6 6-6 6" />
        </svg>
        <svg className="folder-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
        </svg>
        {isEditingName ? (
          <input
            className="folder-name-input"
            value={editingName}
            onChange={(e) => onEditingNameChange(e.target.value)}
            onClick={(e) => e.stopPropagation()}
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
            aria-label="Folder name"
          />
        ) : (
          <span className="folder-name">{folder.name}</span>
        )}
        <span className="folder-count">{chats.length}</span>
        <button
          type="button"
          className={`icon-btn-sm ${folder.pinned ? "pinned" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePin();
          }}
          disabled={asking}
          aria-label={folder.pinned ? `Unpin folder ${folder.name}` : `Pin folder ${folder.name}`}
          aria-pressed={!!folder.pinned}
          title={folder.pinned ? "Unpin folder" : "Pin folder"}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 17v5" />
            <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
          </svg>
        </button>
        <button
          type="button"
          className="icon-btn-sm"
          onClick={(e) => {
            e.stopPropagation();
            onStartRename();
          }}
          disabled={asking}
          aria-label={`Rename folder ${folder.name}`}
          title="Rename folder"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
          </svg>
        </button>
        <button
          type="button"
          className="ghost"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteRequest();
          }}
          disabled={asking}
          aria-label={`Delete folder ${folder.name}`}
        >
          Remove
        </button>
      </div>
      {!isCollapsed && (
        <ul className="chat-list folder-chats">
          {chats.length === 0 && <li className="empty">No chats here yet</li>}
          {chats.map((chat) => renderChatItem(chat))}
        </ul>
      )}
    </div>
  );
}
