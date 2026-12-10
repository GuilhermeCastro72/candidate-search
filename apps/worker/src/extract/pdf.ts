import { createRequire } from "node:module";
import path from "node:path";
import { LIMITS } from "@cs/shared";
import { VerbosityLevel, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { TextUnit } from "../chunk.js";

export type PageText = { page: number; text: string };

export class NoTextError extends Error {
  override name = "NoTextError";
}

export class EncryptedPdfError extends Error {
  override name = "EncryptedPdfError";
}

export class TooManyPagesError extends Error {
  override name = "TooManyPagesError";
}

const MIN_TEXT_LENGTH = 20;

// pdfjs in Node wants a plain directory path ending in "/" (even on Windows), not a file URL.
const STANDARD_FONT_DATA_URL = `${path
  .dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"))
  .replaceAll("\\", "/")}/standard_fonts/`;

type TextItem = { str: string; transform: number[]; hasEOL?: boolean };

const isTextItem = (item: unknown): item is TextItem =>
  typeof item === "object" && item !== null && "str" in item && "transform" in item;

const itemsToText = (items: readonly unknown[]): string => {
  let raw = "";
  let lastY: number | null = null;
  for (const item of items) {
    if (!isTextItem(item)) continue;
    const y = item.transform[5] ?? 0;
    if (lastY !== null && y !== lastY && !raw.endsWith("\n")) raw += "\n";
    raw += item.str;
    if (item.hasEOL && !raw.endsWith("\n")) raw += "\n";
    lastY = y;
  }
  return raw
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
};

export const extractPdf = async (bytes: Uint8Array): Promise<PageText[]> => {
  const task = getDocument({
    data: new Uint8Array(bytes),
    disableFontFace: true,
    useSystemFonts: false,
    standardFontDataUrl: STANDARD_FONT_DATA_URL,
    verbosity: VerbosityLevel.ERRORS,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > LIMITS.maxPdfPages) {
      throw new TooManyPagesError(`PDF has ${doc.numPages} pages, the limit is ${LIMITS.maxPdfPages}`);
    }
    const pages: PageText[] = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent();
      pages.push({ page, text: itemsToText(content.items) });
    }
    const total = pages.reduce((sum, p) => sum + p.text.trim().length, 0);
    if (total < MIN_TEXT_LENGTH) throw new NoTextError("PDF has no extractable text");
    return pages;
  } catch (error) {
    if (error instanceof NoTextError || error instanceof TooManyPagesError) throw error;
    if (error instanceof Error && error.name === "PasswordException") throw new EncryptedPdfError("PDF is password protected");
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read PDF: ${reason}`, { cause: error });
  } finally {
    try {
      await task.destroy();
    } catch {
      // Cleanup failures must not hide the extraction result or its error.
    }
  }
};

export const pdfPagesToUnits = (pages: PageText[]): TextUnit[] =>
  pages.map(({ page, text }) => ({ page, paragraph: null, text }));
