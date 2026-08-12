import { useEffect, useState } from "react";
import type { UserCredentials, UserProfile } from "./settingsStorage";

interface SettingsModalProps {
  open: boolean;
  profile: UserProfile;
  credentials: UserCredentials;
  onSave: (profile: UserProfile, credentials: UserCredentials) => void;
  onClose: () => void;
}

export default function SettingsModal({
  open,
  profile,
  credentials,
  onSave,
  onClose,
}: SettingsModalProps) {
  const [name, setName] = useState(profile.name);
  const [details, setDetails] = useState(profile.details);
  const [hfToken, setHfToken] = useState(credentials.hfToken);
  const [chatModel, setChatModel] = useState(credentials.chatModel);

  useEffect(() => {
    if (!open) return;
    setName(profile.name);
    setDetails(profile.details);
    setHfToken(credentials.hfToken);
    setChatModel(credentials.chatModel);
  }, [open, profile, credentials]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleSave() {
    onSave(
      { name: name.trim(), details: details.trim() },
      { hfToken: hfToken.trim(), chatModel: chatModel.trim() }
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-panel settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="settings-title">Settings</h3>

        <section className="settings-section">
          <h4>Profile</h4>
          <p className="settings-hint">
            Shared with the assistant so it can personalize answers and greetings.
          </p>
          <label className="settings-field">
            <span>Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Jenish"
              maxLength={80}
            />
          </label>
          <label className="settings-field">
            <span>About you</span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="e.g. I'm a full-stack developer reviewing this challenge doc."
              rows={3}
              maxLength={500}
            />
          </label>
        </section>

        <section className="settings-section">
          <h4>Credentials</h4>
          <p className="settings-hint">
            Optional. By default, DocChat uses the app's own Hugging Face token and
            model. Add your own to use them instead — stored only in this browser.
          </p>
          <label className="settings-field">
            <span>Hugging Face token</span>
            <input
              type="password"
              value={hfToken}
              onChange={(e) => setHfToken(e.target.value)}
              placeholder="hf_… (leave blank to use the default)"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="settings-field">
            <span>Chat model</span>
            <input
              type="text"
              value={chatModel}
              onChange={(e) => setChatModel(e.target.value)}
              placeholder="e.g. Qwen/Qwen2.5-7B-Instruct (leave blank to use the default)"
              spellCheck={false}
            />
          </label>
        </section>

        <div className="modal-actions">
          <button type="button" className="modal-btn ghost-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="modal-btn primary-btn"
            onClick={handleSave}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
