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
  console.error("Unhandled error:", error);
  res.status(500).json(body("INTERNAL", COPY.internalError));
};
