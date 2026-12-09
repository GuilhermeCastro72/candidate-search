export type TextUnit = { page: number | null; paragraph: number | null; text: string };

export type ChunkDraft = {
  ordinal: number;
  page: number | null;
  paragraph: number | null;
  charStart: number;
  charEnd: number;
  text: string;
};

type ChunkOptions = { size?: number; overlap?: number };

const DEFAULT_SIZE = 800;
const DEFAULT_OVERLAP = 100;

const isSpace = (char: string | undefined): boolean => char !== undefined && /\s/.test(char);

const skipSpaces = (text: string, from: number): number => {
  let i = from;
  while (i < text.length && isSpace(text[i])) i++;
  return i;
};

const lastSpaceIn = (text: string, from: number, to: number): number => {
  for (let i = to; i > from; i--) if (isSpace(text[i])) return i;
  return -1;
};

const chunkEnd = (text: string, start: number, size: number): number => {
  const limit = start + size;
  if (limit >= text.length) {
    let end = text.length;
    while (isSpace(text[end - 1])) end--;
    return end;
  }
  const space = lastSpaceIn(text, start, limit);
  return space === -1 ? limit : space;
};

const nextStart = (text: string, start: number, end: number, overlap: number): number => {
  const afterChunk = skipSpaces(text, end);
  const from = end - overlap;
  if (from <= start) return afterChunk;
  if (isSpace(text[from - 1])) return skipSpaces(text, from);
  for (let i = from; i < end; i++) {
    if (isSpace(text[i])) return skipSpaces(text, i);
  }
  // No word start in the overlap window. Unbroken text is cut mid-word; otherwise continue without overlap.
  return isSpace(text[end]) ? afterChunk : from;
};

export const chunkPages = (units: TextUnit[], opts: ChunkOptions = {}): ChunkDraft[] => {
  const size = opts.size ?? DEFAULT_SIZE;
  const overlap = opts.overlap ?? DEFAULT_OVERLAP;
  if (!(size > 0)) throw new Error("Chunk size must be greater than 0");
  if (!(overlap >= 0 && overlap < size)) throw new Error("Chunk overlap must be at least 0 and less than size");

  const chunks: ChunkDraft[] = [];
  for (const { page, paragraph, text } of units) {
    let start = skipSpaces(text, 0);
    while (start < text.length) {
      const end = chunkEnd(text, start, size);
      chunks.push({ ordinal: chunks.length, page, paragraph, charStart: start, charEnd: end, text: text.slice(start, end) });
      if (end >= text.length) break;
      start = nextStart(text, start, end, overlap);
    }
  }
  return chunks;
};
