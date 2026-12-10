import { LIMITS } from "@cs/shared";
import { describe, expect, it } from "vitest";
import { encryptedPdf, imageOnlyPdf, manyPagesPdf, twoPagePdf } from "../../test/pdfs.js";
import { EncryptedPdfError, NoTextError, TooManyPagesError, extractPdf, pdfPagesToUnits } from "./pdf.js";

describe("extractPdf", () => {
  it("returns one entry per page with 1-based page numbers", async () => {
    const pages = await extractPdf(await twoPagePdf());
    expect(pages.map((p) => p.page)).toEqual([1, 2]);
    expect(pages[0]?.text).toContain("Ada Lovelace");
    expect(pages[1]?.text).toContain("Kubernetes");
  });

  it("keeps page text on its own page", async () => {
    const pages = await extractPdf(await twoPagePdf());
    expect(pages[0]?.text).not.toContain("Kubernetes");
  });

  it("puts separate lines on separate lines without stray spaces", async () => {
    const pages = await extractPdf(await twoPagePdf());
    const lines = (pages[0]?.text ?? "").split("\n");
    expect(lines[0]).toBe("Ada Lovelace");
    for (const line of lines) expect(line).toBe(line.replace(/\s+/g, " ").trim());
  });

  it("does not double line breaks", async () => {
    const pages = await extractPdf(await twoPagePdf());
    expect(pages[0]?.text).not.toContain("\n\n");
  });

  it("does not detach the caller's bytes", async () => {
    const bytes = await twoPagePdf();
    await extractPdf(bytes);
    expect(bytes.byteLength).toBeGreaterThan(0);
  });

  it("throws NoTextError for a PDF with no text", async () => {
    await expect(extractPdf(await imageOnlyPdf())).rejects.toBeInstanceOf(NoTextError);
  });

  it("throws EncryptedPdfError for a password protected PDF", async () => {
    await expect(extractPdf(await encryptedPdf())).rejects.toBeInstanceOf(EncryptedPdfError);
  });

  it("rejects a PDF with more pages than the limit", async () => {
    const error = await extractPdf(await manyPagesPdf(LIMITS.maxPdfPages + 1)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TooManyPagesError);
    expect((error as Error).message).toContain(String(LIMITS.maxPdfPages));
  });

  it("accepts a PDF at the page limit", async () => {
    const pages = await extractPdf(await manyPagesPdf(LIMITS.maxPdfPages));
    expect(pages).toHaveLength(LIMITS.maxPdfPages);
  });

  it("throws a plain Error for a corrupt file", async () => {
    const junk = new Uint8Array(512).map((_, i) => (i * 37 + 11) % 256);
    const error = await extractPdf(junk).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(NoTextError);
    expect(error).not.toBeInstanceOf(EncryptedPdfError);
    expect((error as Error).message).toMatch(/^Could not read PDF: /);
  });
});

describe("pdfPagesToUnits", () => {
  it("maps pages to units with no paragraph", () => {
    expect(pdfPagesToUnits([{ page: 2, text: "hi" }])).toEqual([{ page: 2, paragraph: null, text: "hi" }]);
  });
});
