import { useEffect, useState } from "react";
import type { UserCredentials, UserProfile } from "../../types";

interface SettingsModalProps {
  open: boolean;
  profile: UserProfile;
  credentials: UserCredentials;
  onSave: (profile: UserProfile, credentials: UserCredentials) => void;
  onClose: () => void;
}

// Ungated, widely-available chat models — kept short and deliberately excludes
// license-gated models (e.g. meta-llama) that need manual approval on HF and
// would just add friction here. "Default" already covers Qwen2.5-7B-Instruct.
const KNOWN_CHAT_MODELS = [
  { id: "Qwen/Qwen2.5-72B-Instruct", label: "Qwen 2.5 72B Instruct (larger, slower)" },
  { id: "mistralai/Mistral-7B-Instruct-v0.3", label: "Mistral 7B Instruct v0.3" },
  { id: "microsoft/Phi-3-mini-4k-instruct", label: "Phi-3 Mini 4K Instruct (small, fast)" },
  { id: "HuggingFaceH4/zephyr-7b-beta", label: "Zephyr 7B Beta" },
  { id: "google/gemma-2-9b-it", label: "Gemma 2 9B Instruct" },
];
const CUSTOM_MODEL_VALUE = "__custom__";

// A subset of Hugging Face's inference providers most relevant to chat models.
const PROVIDER_OPTIONS = [
  { id: "", label: "Auto (recommended)" },
  { id: "hf-inference", label: "Hugging Face (hf-inference)" },
  { id: "together", label: "Together AI" },
  { id: "fireworks-ai", label: "Fireworks AI" },
  { id: "novita", label: "Novita" },
  { id: "groq", label: "Groq" },
  { id: "cerebras", label: "Cerebras" },
];

function isKnownModel(id: string): boolean {
  return !id || KNOWN_CHAT_MODELS.some((m) => m.id === id);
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
  const [modelMode, setModelMode] = useState<"preset" | "custom">(
    isKnownModel(credentials.chatModel) ? "preset" : "custom"
  );
  const [provider, setProvider] = useState(credentials.provider);

  useEffect(() => {
    if (!open) return;
    setName(profile.name);
    setDetails(profile.details);
    setHfToken(credentials.hfToken);
    setChatModel(credentials.chatModel);
    setModelMode(isKnownModel(credentials.chatModel) ? "preset" : "custom");
    setProvider(credentials.provider);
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
      { hfToken: hfToken.trim(), chatModel: chatModel.trim(), provider }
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
            Optional. By default, DocChat uses the app's own Hugging Face token,
            model, and provider. Add your own to override them — stored only in
            this browser.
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
            <select
              value={modelMode === "custom" ? CUSTOM_MODEL_VALUE : chatModel}
              onChange={(e) => {
                if (e.target.value === CUSTOM_MODEL_VALUE) {
                  setModelMode("custom");
                  setChatModel("");
                } else {
                  setModelMode("preset");
                  setChatModel(e.target.value);
                }
              }}
            >
              <option value="">Default (Qwen 2.5 7B Instruct)</option>
              {KNOWN_CHAT_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              <option value={CUSTOM_MODEL_VALUE}>Custom model ID…</option>
            </select>
            {modelMode === "custom" && (
              <input
                type="text"
                className="settings-subfield"
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value)}
                placeholder="e.g. org/model-name"
                spellCheck={false}
              />
            )}
          </label>
          <label className="settings-field">
            <span>Provider</span>
            <select value={provider} onChange={(e) => setProvider(e.target.value)}>
              {PROVIDER_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <p className="settings-hint settings-hint-tight">
            Not every model is available on every provider — if a combination
            fails, try "Auto" or a different provider.
          </p>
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
