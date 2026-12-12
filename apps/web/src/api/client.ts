import { COPY } from "@cs/shared";

/** Every failed API call surfaces as one of these, carrying the API's own code and message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const NETWORK_MESSAGE = "Can't reach the server. Check your connection and try again.";

const isErrorBody = (body: unknown): body is { error: { code: string; message: string } } => {
  if (typeof body !== "object" || body === null || !("error" in body)) return false;
  const { error } = body;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    "message" in error &&
    typeof error.message === "string"
  );
};

const toApiError = async (response: Response): Promise<ApiError> => {
  const body: unknown = await response.json().catch(() => undefined);
  if (isErrorBody(body)) return new ApiError(response.status, body.error.code, body.error.message);
  return new ApiError(response.status, "UNKNOWN", COPY.internalError);
};

const send = async (path: string, init: RequestInit | undefined): Promise<Response> => {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json");
  try {
    return await fetch(path, { ...init, headers, credentials: "include" });
  } catch {
    throw new ApiError(0, "NETWORK", NETWORK_MESSAGE);
  }
};

export const apiFetch = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await send(path, init);
  if (!response.ok) throw await toApiError(response);
  const text = await response.text();
  try {
    // An empty body (204) reads as null.
    return JSON.parse(text || "null");
  } catch {
    // A 2xx that isn't JSON (a proxy's HTML page, say) is not an answer the app can use.
    throw new ApiError(response.status, "UNKNOWN", COPY.internalError);
  }
};
