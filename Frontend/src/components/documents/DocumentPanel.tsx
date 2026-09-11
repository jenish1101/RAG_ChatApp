import { useState, type RefObject } from "react";
import type { DocumentMeta } from "../../types";
import { formatBytes } from "../../utils/format";

interface DocumentPanelProps {
  documents: DocumentMeta[];
  uploading: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onUpload: (files: FileList | File[]) => void;
  onDeleteRequest: (id: string, name: string) => void;
  scopedDocumentIds: string[] | undefined;
  onToggleScope: (docId: string) => void;
}

export default function DocumentPanel({
  documents,
  uploading,
  fileInputRef,
  onUpload,
  onDeleteRequest,
  scopedDocumentIds,
  onToggleScope,
}: DocumentPanelProps) {
  const [dragOver, setDragOver] = useState(false);

  return (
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
          onUpload(e.dataTransfer.files);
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
            if (e.target.files) onUpload(e.target.files);
          }}
        />
        <strong>{uploading ? "Indexing…" : "Drop files or browse"}</strong>
        <span>Vectors are stored in Pinecone</span>
      </div>

      {documents.length > 0 && (
        <p className={`scope-hint ${scopedDocumentIds ? "scoped" : ""}`}>
          {scopedDocumentIds
            ? `This chat searches ${scopedDocumentIds.length} of ${documents.length} documents`
            : "This chat searches all documents — check to narrow it down"}
        </p>
      )}

      <ul className="doc-list">
        {documents.length === 0 && <li className="empty">No documents yet</li>}
        {documents.map((doc) => {
          const included = !scopedDocumentIds || scopedDocumentIds.includes(doc.id);
          return (
            <li key={doc.id}>
              <input
                type="checkbox"
                className="doc-scope-check"
                checked={included}
                onChange={() => onToggleScope(doc.id)}
                aria-label={`${included ? "Exclude" : "Include"} ${doc.originalName} in this chat's search`}
                title="Include in this chat's search"
              />
              <div>
                <p className="doc-name">{doc.originalName}</p>
                <p className="doc-meta">
                  {formatBytes(doc.size)} · {doc.chunkCount} chunks
                </p>
              </div>
              <button
                type="button"
                className="ghost"
                onClick={() => onDeleteRequest(doc.id, doc.originalName)}
                aria-label={`Delete ${doc.originalName}`}
              >
                Remove
              </button>
            </li>
          );
        })}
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
  );
}
