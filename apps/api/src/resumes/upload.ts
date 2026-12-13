import { COPY, LIMITS } from "@cs/shared";
import type { Request, RequestHandler } from "express";
import multer from "multer";
import { HttpError } from "../errors.js";

const FALLBACK_NAME = "resume.pdf";
const MAX_NAME_LENGTH = 255;
const PDF_MAGIC = Buffer.from("%PDF-");
// Control characters, line and paragraph separators, and the bidi overrides that can disguise a file name.
const UNSAFE_CHARACTERS = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]/gu;

/** Multer aborts the whole request past this size, so a file just over 5 MB is still rejected on its own. */
export const MAX_REQUEST_FILE_BYTES = LIMITS.maxFileBytes + 1024 * 1024;

/** What one request may carry: every file at its hard cap, plus room for the multipart framing. */
export const MAX_REQUEST_BYTES = LIMITS.maxFilesPerUpload * MAX_REQUEST_FILE_BYTES + 1024 * 1024;
/** How much of a refused body is read and discarded so the client can see the 413; past it the connection is cut. */
export const DRAIN_LIMIT_BYTES = 2 * MAX_REQUEST_BYTES;

/** At most 255 characters, cutting the stem so the extension survives. */
const capLength = (name: string): string => {
  const characters = Array.from(name);
  if (characters.length <= MAX_NAME_LENGTH) return name;
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 ? Array.from(name.slice(dot)) : [];
  const keepExtension = extension.length < MAX_NAME_LENGTH / 2;
  const suffix = keepExtension ? extension : [];
  const stem = keepExtension ? Array.from(name.slice(0, dot)) : characters;
  return [...stem.slice(0, MAX_NAME_LENGTH - suffix.length), ...suffix].join("").trim();
};

/** Only the base name of a client-sent name, without control characters, at most 255 characters. */
export const sanitizeFileName = (raw: string): string => {
  const withoutControls = raw.replace(UNSAFE_CHARACTERS, "");
  const base = withoutControls.slice(Math.max(withoutControls.lastIndexOf("/"), withoutControls.lastIndexOf("\\")) + 1);
  const name = capLength(base.trim());
  return name === "" || name === "." || name === ".." ? FALLBACK_NAME : name;
};

type UploadedFile = { originalname: string; buffer: Buffer; size: number };

export type Inspection = { ok: true; fileName: string; bytes: Buffer } | { ok: false; fileName: string; message: string };

/** Decides per file whether it is storable. The server, not the client's content type, says it is a PDF. */
export const inspectUpload = (file: UploadedFile): Inspection => {
  const fileName = sanitizeFileName(file.originalname);
  if (file.size > LIMITS.maxFileBytes) return { ok: false, fileName, message: COPY.fileTooLarge };
  if (!file.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) return { ok: false, fileName, message: COPY.onlyPdf };
  return { ok: true, fileName, bytes: file.buffer };
};

const receive = multer({
  storage: multer.memoryStorage(),
  limits: { files: LIMITS.maxFilesPerUpload, fileSize: MAX_REQUEST_FILE_BYTES, fields: 10 },
  defParamCharset: "utf8",
}).array("files", LIMITS.maxFilesPerUpload);

const multerFailure = (error: unknown): HttpError => {
  if (!(error instanceof multer.MulterError)) return new HttpError(400, "VALIDATION", COPY.invalidBody);
  switch (error.code) {
    case "LIMIT_FILE_COUNT":
      return new HttpError(400, "VALIDATION", COPY.tooManyFiles);
    case "LIMIT_UNEXPECTED_FILE":
      return new HttpError(400, "VALIDATION", COPY.unexpectedFile);
    case "LIMIT_FILE_SIZE":
      return new HttpError(413, "PAYLOAD_TOO_LARGE", COPY.fileTooLarge);
    default:
      return new HttpError(400, "VALIDATION", COPY.invalidBody);
  }
};

/** Refuses an oversized request from its declared length, before multer buffers any of it. */
const limitRequestSize: RequestHandler = (req, res, next) => {
  const length = Number(req.headers["content-length"]);
  if (!Number.isFinite(length) || length <= MAX_REQUEST_BYTES) {
    next();
    return;
  }
  const refusal = new HttpError(413, "PAYLOAD_TOO_LARGE", COPY.payloadTooLarge);
  let drained = 0;
  let answered = false;
  const answer = () => {
    if (answered) return;
    answered = true;
    req.off("data", onData);
    next(refusal);
  };
  // Reading and discarding the body lets the client see the 413 instead of a reset connection, up to a point.
  const onData = (chunk: Buffer) => {
    drained += chunk.length;
    if (drained > DRAIN_LIMIT_BYTES) {
      res.set("Connection", "close");
      res.once("finish", () => req.socket.destroy());
      answer();
    }
  };
  req.on("data", onData);
  req.once("end", answer);
};

const readMultipart: RequestHandler = (req, res, next) => {
  receive(req, res, (error?: unknown) => next(error === undefined ? undefined : multerFailure(error)));
};

const requireFiles: RequestHandler = (req, _res, next) => {
  if (uploadedFiles(req).length === 0) throw new HttpError(400, "VALIDATION", COPY.noFilesUploaded);
  next();
};

export const uploadedFiles = (req: Request): Express.Multer.File[] => (Array.isArray(req.files) ? req.files : []);

/** Reads the multipart `files` field into memory; answers 400 or 413 for anything it cannot take. */
export const parseUpload: RequestHandler[] = [limitRequestSize, readMultipart, requireFiles];
