import { COPY } from "@cs/shared";
import type { ErrorRequestHandler, RequestHandler } from "express";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export type ErrorBody = { error: { code: string; message: string } };

const body = (code: string, message: string): ErrorBody => ({ error: { code, message } });

const isMalformedJson = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "type" in error && error.type === "entity.parse.failed";

/** The status of a client error the body parser (or another middleware) marked safe to show, else undefined. */
const exposedClientStatus = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null || !("expose" in error) || error.expose !== true) return undefined;
  const status = "status" in error ? error.status : "statusCode" in error ? error.statusCode : undefined;
  return typeof status === "number" && status >= 400 && status < 500 ? status : undefined;
};

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(body("NOT_FOUND", COPY.notFound));
};

export const createErrorHandler = (): ErrorRequestHandler => (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json(body(error.code, error.message));
    return;
  }
  if (isMalformedJson(error)) {
    res.status(400).json(body("VALIDATION", COPY.malformedJson));
    return;
  }
  const clientStatus = exposedClientStatus(error);
  if (clientStatus === 413) {
    res.status(413).json(body("PAYLOAD_TOO_LARGE", COPY.payloadTooLarge));
    return;
  }
  if (clientStatus !== undefined) {
    res.status(clientStatus).json(body("VALIDATION", COPY.invalidBody));
    return;
  }
  console.error("Unhandled error:", error);
  res.status(500).json(body("INTERNAL", COPY.internalError));
};
