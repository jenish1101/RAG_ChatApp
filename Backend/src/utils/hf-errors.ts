/**
 * Hugging Face's inference errors (via @huggingface/inference) carry an
 * `httpResponse: { status, body }` on the thrown error rather than a typed
 * error code, so free-tier capacity issues surface as raw HTTP status/JSON
 * that isn't fit to show a user. This translates the ones worth calling out
 * specifically into a friendly message, and flags them as `retryable` so the
 * UI can suggest "try again shortly" instead of treating it as a hard failure.
 */

export interface HfErrorInfo {
  message: string;
  retryable: boolean;
}

function getHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("httpResponse" in error)) return undefined;
  const response = (error as { httpResponse?: { status?: unknown } }).httpResponse;
  return typeof response?.status === "number" ? response.status : undefined;
}

export function describeHfError(error: unknown): HfErrorInfo {
  const status = getHttpStatus(error);

  if (status === 429) {
    return {
      message:
        "You're sending requests a little faster than Hugging Face's free tier allows right now. Please wait a few seconds and try again.",
      retryable: true,
    };
  }

  if (status === 402) {
    return {
      message:
        "The Hugging Face free-tier usage limit has been reached for now. Try again later, or add your own Hugging Face token in Settings to keep going.",
      retryable: true,
    };
  }

  if (status === 503) {
    return {
      message:
        "The model is warming up or briefly overloaded on Hugging Face's free tier. Please try again in a few seconds.",
      retryable: true,
    };
  }

  return {
    message: error instanceof Error ? error.message : "Something went wrong. Please try again.",
    retryable: false,
  };
}
