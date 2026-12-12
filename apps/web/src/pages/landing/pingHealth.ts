import { apiFetch } from "../../api/client";

/** Long enough for the free host to wake (up to a minute), short enough not to hang forever. */
export const HEALTH_TIMEOUT_MS = 90_000;

/**
 * Ask the API whether it is up. Any outcome, an answer, an error or the timeout, resolves:
 * the ping only exists to start a sleeping server waking, and guest login proceeds either way.
 */
export const pingHealth = (timeoutMs = HEALTH_TIMEOUT_MS): Promise<true> =>
  apiFetch("/api/health", { signal: AbortSignal.timeout(timeoutMs) }).then(
    () => true,
    () => true,
  );
