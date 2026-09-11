/** Thrown for non-ok API responses; carries the backend's `retryable` hint (set for
 * transient Hugging Face free-tier issues like rate limits) so callers can style
 * the error differently from a hard failure. */
export class ApiError extends Error {
  retryable: boolean;

  constructor(message: string, retryable = false) {
    super(message);
    this.name = "ApiError";
    this.retryable = retryable;
  }
}

export async function handleResponse<T>(res: Response): Promise<T> {
  const raw = await res.text();
  let data: { error?: string; retryable?: boolean } & Record<string, unknown> = {};

  if (raw) {
    try {
      data = JSON.parse(raw) as { error?: string; retryable?: boolean } & Record<string, unknown>;
    } catch {
      throw new Error(
        res.ok
          ? "Server returned an invalid response. Please try again."
          : `Upload failed (${res.status}). Is the backend running?`
      );
    }
  } else if (!res.ok) {
    throw new Error(
      `Request failed (${res.status}). Backend may have crashed — check Backend terminal.`
    );
  }

  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, Boolean(data.retryable));
  }

  return data as T;
}

export function connectionError(): Error {
  return new Error(
    "Cannot reach backend on port 3001. Start it with: cd Backend && npm run dev"
  );
}
