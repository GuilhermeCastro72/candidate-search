export const CHAT_TIMEOUT_MS = 30_000;
export const EMBED_TIMEOUT_MS = 60_000;

const isAbort = (error: unknown): boolean => error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

/** fetch with a deadline; a timeout becomes a clear error naming the provider and target (never the full URL). */
export const fetchWithTimeout = async (provider: string, target: string, url: string, init: RequestInit, timeoutMs: number): Promise<Response> => {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (isAbort(error)) throw new Error(`${provider} request to ${target} timed out after ${timeoutMs / 1000}s`);
    throw error;
  }
};
