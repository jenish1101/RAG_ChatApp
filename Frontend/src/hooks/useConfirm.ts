import { useState } from "react";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

/** Shared state for a single app-wide confirm dialog, so callers just describe what to ask. */
export function useConfirm() {
  const [confirmState, setConfirmState] = useState<ConfirmRequest | null>(null);

  function requestConfirm(request: ConfirmRequest) {
    setConfirmState(request);
  }

  function handleConfirm() {
    confirmState?.onConfirm();
    setConfirmState(null);
  }

  function handleCancel() {
    setConfirmState(null);
  }

  return { confirmState, requestConfirm, handleConfirm, handleCancel };
}
