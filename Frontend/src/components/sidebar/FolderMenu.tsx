import { createPortal } from "react-dom";
import type { ChatFolder } from "../../types";

interface FolderMenuProps {
  position: { top: number; left: number };
  folders: ChatFolder[];
  currentFolderId: string | undefined;
  onSelect: (folderId: string | null) => void;
  onCreateFolder: () => void;
  onClose: () => void;
}

/** Rendered via a portal so it escapes the sidebar panel's backdrop-filter containing block. */
export default function FolderMenu({
  position,
  folders,
  currentFolderId,
  onSelect,
  onCreateFolder,
  onClose,
}: FolderMenuProps) {
  return createPortal(
    <>
      <div className="folder-menu-overlay" onClick={onClose} />
      <div
        className="folder-menu"
        role="menu"
        style={{ top: position.top, left: position.left }}
      >
        <button type="button" className="folder-menu-item" onClick={() => onSelect(null)}>
          {!currentFolderId && <span className="folder-menu-check">✓</span>}
          No folder
        </button>
        {folders.map((f) => (
          <button
            key={f.id}
            type="button"
            className="folder-menu-item"
            onClick={() => onSelect(f.id)}
          >
            {currentFolderId === f.id && <span className="folder-menu-check">✓</span>}
            {f.name}
          </button>
        ))}
        <button
          type="button"
          className="folder-menu-item folder-menu-new"
          onClick={() => {
            onClose();
            onCreateFolder();
          }}
        >
          + New folder
        </button>
      </div>
    </>,
    document.body
  );
}
