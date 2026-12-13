import { describe, expect, it } from "vitest";
import { contentDisposition } from "./fileHeaders.js";

describe("contentDisposition", () => {
  it("serves a plain name inline with both forms", () => {
    expect(contentDisposition("cv.pdf")).toBe(`inline; filename="cv.pdf"; filename*=UTF-8''cv.pdf`);
  });

  it("percent-encodes non-ASCII names and falls back to underscores", () => {
    expect(contentDisposition("résumé 履.pdf")).toBe(
      `inline; filename="r_sum_ _.pdf"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%E5%B1%A5.pdf`,
    );
  });

  it("cannot be used to inject headers or break out of the quoted name", () => {
    const header = contentDisposition('a"; filename=evil\r\nSet-Cookie: x=1\\%.pdf');
    expect(header).not.toMatch(/[\r\n]/);
    const fallback = /filename="([^"]*)"/.exec(header)![1]!;
    expect(fallback).toMatch(/^[\x20-\x7e]*$/);
    expect(fallback).not.toMatch(/["\\%]/);
    expect(header).toMatch(/filename\*=UTF-8''[A-Za-z0-9%._~!$&+^`|-]*$/);
  });

  it("encodes the characters encodeURIComponent leaves alone", () => {
    expect(contentDisposition("a'b(c)*.pdf")).toContain(`filename*=UTF-8''a%27b%28c%29%2A.pdf`);
  });
});
