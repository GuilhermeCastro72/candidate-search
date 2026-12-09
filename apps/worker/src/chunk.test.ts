import { describe, expect, it } from "vitest";
import { chunkPages, type TextUnit } from "./chunk.js";

const words = (length: number, seed = "lorem"): string => {
  let text = "";
  for (let i = 0; text.length < length; i++) text += `${seed}${i} `;
  return text.slice(0, length);
};
const unit = (text: string, page: number | null = 1, paragraph: number | null = null): TextUnit => ({ page, paragraph, text });

describe("chunkPages", () => {
  it("splits a 2000 char page into 3 chunks of at most 800 chars", () => {
    const units = [unit(words(2000))];
    const chunks = chunkPages(units);
    expect(chunks).toHaveLength(3);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(800);
  });

  it("keeps the slice identity and overlaps consecutive chunks by at most 100 chars", () => {
    const units = [unit(words(2000))];
    const chunks = chunkPages(units);
    for (const c of chunks) expect(units[0]?.text.slice(c.charStart, c.charEnd)).toBe(c.text);
    for (let i = 1; i < chunks.length; i++) {
      const overlap = (chunks[i - 1]?.charEnd ?? 0) - (chunks[i]?.charStart ?? 0);
      expect(overlap).toBeLessThanOrEqual(100);
      expect(overlap).toBeGreaterThanOrEqual(0);
    }
  });

  it("starts chunks on word boundaries", () => {
    const text = words(2000);
    for (const c of chunkPages([unit(text)])) {
      expect(text[c.charStart - 1] ?? " ").toMatch(/\s/);
      expect(c.text).toMatch(/^\S/);
    }
  });

  it("returns one chunk for a short page", () => {
    const chunks = chunkPages([unit("Short resume text.", 3)]);
    expect(chunks).toEqual([{ ordinal: 0, page: 3, paragraph: null, charStart: 0, charEnd: 18, text: "Short resume text." }]);
  });

  it("never crosses units and numbers ordinals across them", () => {
    const units = [unit(words(1000, "a"), 1), unit(words(1000, "b"), 2, 4)];
    const chunks = chunkPages(units);
    expect(chunks.map((c) => c.ordinal)).toEqual(chunks.map((_, i) => i));
    expect(chunks.some((c) => c.page === 1)).toBe(true);
    expect(chunks.some((c) => c.page === 2 && c.paragraph === 4)).toBe(true);
    for (const c of chunks) {
      const source = units.find((u) => u.page === c.page);
      expect(source?.text.slice(c.charStart, c.charEnd)).toBe(c.text);
    }
  });

  it("skips empty and whitespace-only units", () => {
    expect(chunkPages([unit(""), unit("  \n\t "), unit("real text here", 3)]).map((c) => c.page)).toEqual([3]);
  });

  it("hard-cuts text without whitespace and terminates", () => {
    const text = "x".repeat(2000);
    const chunks = chunkPages([unit(text)]);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) {
      expect(c.text.length).toBeLessThanOrEqual(800);
      expect(text.slice(c.charStart, c.charEnd)).toBe(c.text);
    }
    expect(chunks.at(-1)?.charEnd).toBe(2000);
  });

  it("covers the whole text", () => {
    const text = words(5000);
    const chunks = chunkPages([unit(text)]);
    expect(chunks[0]?.charStart).toBe(0);
    expect(chunks.at(-1)?.charEnd).toBe(text.trimEnd().length);
  });

  it("honors custom size and overlap", () => {
    const chunks = chunkPages([unit(words(300))], { size: 100, overlap: 20 });
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(100);
    expect(chunks.length).toBeGreaterThan(2);
  });

  it.each([
    { size: 0, overlap: 0 },
    { size: -5, overlap: 0 },
    { size: 100, overlap: -1 },
    { size: 100, overlap: 100 },
    { size: 100, overlap: 150 },
    { size: Number.NaN, overlap: 0 },
  ])("rejects invalid options %j", (opts) => {
    expect(() => chunkPages([unit("text")], opts)).toThrow();
  });

  it("does not emit a duplicate fragment when the first word is shorter than the overlap", () => {
    const run = "x".repeat(900);
    const chunks = chunkPages([unit("ab " + run)]);
    expect(chunks.map((c) => c.text)).toEqual(["ab", ...chunks.slice(1).map((c) => c.text)]);
    expect(chunks[1]?.charStart).toBe(3);
    expect(chunks.some((c) => c.text === "b")).toBe(false);
  });

  it("starts at the next word when the previous chunk ends on a word longer than the overlap", () => {
    const text = "a".repeat(700) + " " + "w".repeat(150) + " tail words follow here";
    const chunks = chunkPages([unit(text)], { size: 800, overlap: 100 });
    for (const c of chunks.slice(1)) expect(text[c.charStart - 1]).toBe(" ");
    expect(chunks[1]?.text.startsWith("w")).toBe(true);
  });

  it("always advances and starts on word starts for generated texts", () => {
    const lengths = [1, 3, 7, 40, 100];
    for (let seed = 1; seed <= 40; seed++) {
      let text = "";
      for (let i = 0; text.length < 3000; i++) text += "q".repeat(lengths[(seed * 7 + i * 3) % lengths.length] ?? 1) + (i % 5 === 0 ? "  " : " ");
      const chunks = chunkPages([unit(text)], { size: 120, overlap: 30 });
      for (let i = 1; i < chunks.length; i++) {
        const c = chunks[i];
        const prev = chunks[i - 1];
        expect(c && prev && c.charStart > prev.charStart).toBe(true);
        expect(text[(c?.charStart ?? 0) - 1]).toMatch(/\s/);
      }
      for (const c of chunks) expect(text.slice(c.charStart, c.charEnd)).toBe(c.text);
    }
  });
});
