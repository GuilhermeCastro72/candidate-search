import { COPY, LIMITS } from "@cs/shared";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import type { Request, Response } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createErrorHandler } from "../errors.js";
import { pdfBytes } from "../test/pdfs.js";
import { DRAIN_LIMIT_BYTES, MAX_REQUEST_BYTES, MAX_REQUEST_FILE_BYTES, inspectUpload, parseUpload, sanitizeFileName, uploadedFiles } from "./upload.js";

describe("sanitizeFileName", () => {
  it.each([
    ["resume.pdf", "resume.pdf"],
    ["  Ada Lovelace.pdf  ", "Ada Lovelace.pdf"],
    ["a/b/c.pdf", "c.pdf"],
    ["..\\..\\evil.pdf", "evil.pdf"],
    ["C:\\Users\\ada\\cv.pdf", "cv.pdf"],
    ["/etc/passwd", "passwd"],
    ["mixed/dir\\cv.pdf", "cv.pdf"],
    ["a\r\nSet-Cookie: x=1.pdf", "aSet-Cookie: x=1.pdf"],
    ["tab\there\u0000.pdf", "tabhere.pdf"],
    ["résumé 履歴書.pdf", "résumé 履歴書.pdf"],
  ])("turns %j into %j", (raw, expected) => {
    expect(sanitizeFileName(raw)).toBe(expected);
  });

  it.each(["", "   ", "dir/", "\\\\", "..", ".", "\r\n"])("falls back to resume.pdf for %j", (raw) => {
    expect(sanitizeFileName(raw)).toBe("resume.pdf");
  });

  it("caps the name at 255 characters and keeps the extension", () => {
    const name = sanitizeFileName(`${"x".repeat(400)}.pdf`);
    expect(name).toHaveLength(255);
    expect(name).toBe(`${"x".repeat(251)}.pdf`);
  });

  it("caps a name without an extension, and counts characters outside the BMP once", () => {
    expect(sanitizeFileName("y".repeat(400))).toBe("y".repeat(255));
    expect(Array.from(sanitizeFileName("😀".repeat(300)))).toHaveLength(255);
  });
});

describe("inspectUpload", () => {
  const file = (buffer: Buffer, originalname = "cv.pdf") => ({ originalname, buffer, size: buffer.length });

  it("accepts a PDF and names the sanitised file", () => {
    const result = inspectUpload(file(pdfBytes("a"), "x/cv.pdf"));
    expect(result).toMatchObject({ ok: true, fileName: "cv.pdf" });
  });

  it("rejects bytes that do not start with the PDF magic, whatever the name", () => {
    expect(inspectUpload(file(Buffer.from("just some text"), "cv.pdf"))).toEqual({
      ok: false,
      fileName: "cv.pdf",
      message: COPY.onlyPdf,
    });
    expect(inspectUpload(file(Buffer.alloc(0)))).toMatchObject({ ok: false, message: COPY.onlyPdf });
  });

  it("rejects a file over 5 MB, and accepts one of exactly 5 MB", () => {
    const exact = Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(LIMITS.maxFileBytes - 5)]);
    expect(inspectUpload(file(exact)).ok).toBe(true);
    const over = Buffer.concat([exact, Buffer.alloc(1)]);
    expect(inspectUpload(file(over))).toMatchObject({ ok: false, message: COPY.fileTooLarge });
  });

  it("reports the size problem first for a big non-PDF", () => {
    expect(inspectUpload(file(Buffer.alloc(LIMITS.maxFileBytes + 1)))).toMatchObject({ message: COPY.fileTooLarge });
  });
});

describe("parseUpload", () => {
  const app = express();
  app.post("/upload", parseUpload, (req: Request, res: Response) => {
    res.json(uploadedFiles(req).map((file) => ({ name: file.originalname, size: file.size })));
  });
  app.use(createErrorHandler());

  it("collects files from the files field and keeps UTF-8 names", async () => {
    const response = await request(app)
      .post("/upload")
      .attach("files", pdfBytes("a"), "résumé.pdf")
      .attach("files", pdfBytes("b"), "b.pdf");
    expect(response.status).toBe(200);
    expect(response.body.map((file: { name: string }) => file.name)).toEqual(["résumé.pdf", "b.pdf"]);
  });

  it("answers 400 VALIDATION when a multipart request carries no files", async () => {
    const response = await request(app).post("/upload").field("note", "hi");
    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({ code: "VALIDATION", message: COPY.noFilesUploaded });
  });

  it("answers 400 VALIDATION when the request is not multipart", async () => {
    const response = await request(app).post("/upload").send({ files: [] });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(COPY.noFilesUploaded);
  });

  it("answers 400 VALIDATION for more files than one request may carry", async () => {
    const req = request(app).post("/upload");
    for (let i = 0; i <= LIMITS.maxFilesPerUpload; i++) req.attach("files", pdfBytes(String(i)), `${i}.pdf`);
    const response = await req;
    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({ code: "VALIDATION", message: COPY.tooManyFiles });
  });

  it("takes exactly the most files one request may carry", async () => {
    const req = request(app).post("/upload");
    for (let i = 0; i < LIMITS.maxFilesPerUpload; i++) req.attach("files", pdfBytes(String(i)), `${i}.pdf`);
    expect((await req).status).toBe(200);
  });

  it("answers 413 from Content-Length alone, before reading any file", async () => {
    const chunk = Buffer.alloc(MAX_REQUEST_FILE_BYTES, 1);
    const req = request(app).post("/upload");
    for (let i = 0; i <= LIMITS.maxFilesPerUpload; i++) req.attach("files", chunk, `${i}.pdf`);
    const response = await req;
    expect(MAX_REQUEST_BYTES).toBeLessThan(chunk.length * (LIMITS.maxFilesPerUpload + 1));
    expect(response.status).toBe(413);
    expect(response.body.error).toEqual({ code: "PAYLOAD_TOO_LARGE", message: COPY.payloadTooLarge });
  }, 20_000);

  it("stops reading a client that declares a huge body and keeps streaming", async () => {
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    const chunk = Buffer.alloc(1024 * 1024, 1);
    const sendCeiling = DRAIN_LIMIT_BYTES * 3;
    let sent = 0;

    const status = await new Promise<number | "closed">((resolve) => {
      const req = http.request({
        port,
        method: "POST",
        path: "/upload",
        headers: { "content-type": "multipart/form-data; boundary=x", "content-length": 4 * 1024 * 1024 * 1024 },
      });
      req.on("response", (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      req.on("error", () => resolve("closed"));
      req.on("close", () => resolve("closed"));
      const pump = () => {
        while (!req.destroyed && sent < sendCeiling) {
          sent += chunk.length;
          if (!req.write(chunk)) {
            req.once("drain", pump);
            return;
          }
        }
        req.destroy();
      };
      pump();
    });
    await new Promise((resolve) => server.close(resolve));

    expect([413, "closed"]).toContain(status);
    expect(sent).toBeLessThan(sendCeiling);
  }, 60_000);

  it("answers 400 VALIDATION for a file in the wrong field", async () => {
    const response = await request(app).post("/upload").attach("resume", pdfBytes("a"), "a.pdf");
    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({ code: "VALIDATION", message: COPY.unexpectedFile });
  });

  it("lets a 6 MB file through for the route to reject, but answers 413 beyond the request cap", async () => {
    const sixMb = Buffer.alloc(6 * 1024 * 1024, 1);
    expect((await request(app).post("/upload").attach("files", sixMb, "big.pdf")).status).toBe(200);
    const response = await request(app)
      .post("/upload")
      .attach("files", Buffer.alloc(MAX_REQUEST_FILE_BYTES + 1, 1), "huge.pdf");
    expect(response.status).toBe(413);
    expect(response.body.error).toEqual({ code: "PAYLOAD_TOO_LARGE", message: COPY.fileTooLarge });
  });

  it("answers 400 for a malformed multipart body", async () => {
    const response = await request(app)
      .post("/upload")
      .set("content-type", "multipart/form-data; boundary=xyz")
      .send("--xyz\r\nbroken");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION");
  });
});
