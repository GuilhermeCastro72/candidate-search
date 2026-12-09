import { LIMITS } from "@cs/shared";
import { AiQuotaError } from "./errors.js";
import { parsePromptPayload } from "./prompt.js";
import type { PromptChunk } from "./prompt.js";
import type { AiProvider } from "./provider.js";

const STOPWORDS = new Set([
  "who", "what", "which", "when", "where", "with", "have", "has", "that", "this", "from",
  "years", "year", "worked", "work", "experience", "knows", "used", "uses", "using",
]);

const words = (text: string): string[] => text.toLowerCase().match(/\w+/g) ?? [];

const fnv1a = (token: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
};

const embedText = (text: string): number[] => {
  const vector = new Array<number>(LIMITS.embeddingDim).fill(0);
  for (const token of words(text)) {
    const bucket = fnv1a(token) % LIMITS.embeddingDim;
    vector[bucket] = (vector[bucket] ?? 0) + 1;
  }
  const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0));
  return norm === 0 ? vector : vector.map((x) => x / norm);
};

const keywordsOf = (question: string): string[] => [
  ...new Set(words(question).filter((word) => word.length >= 4 && !STOPWORDS.has(word))),
];

const hasWord = (text: string, keyword: string): boolean => words(text).includes(keyword);

const quoteFor = (text: string, keyword: string): string => {
  const sentences = text.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim());
  return sentences.find((sentence) => hasWord(sentence, keyword)) ?? text.trim();
};

const judge = (question: string, chunks: PromptChunk[]) => {
  const keywords = keywordsOf(question);
  const firstKeyword = keywords.find((keyword) => chunks.some((chunk) => hasWord(chunk.text, keyword)));
  if (firstKeyword === undefined) {
    return { match: false, reason: "No passage mentions the question's keywords", citations: [] };
  }
  const citations = chunks.flatMap((chunk) => {
    const keyword = keywords.find((candidate) => hasWord(chunk.text, candidate));
    return keyword === undefined ? [] : [{ chunkId: chunk.id, quote: quoteFor(chunk.text, keyword) }];
  });
  return { match: true, reason: `Mentions ${firstKeyword}`, citations };
};

const extractName = (chunks: PromptChunk[]) => {
  const lines = (chunks[0]?.text ?? "").split("\n").map((line) => line.trim());
  return { name: lines.find((line) => line !== "") ?? null };
};

const candidateAnswer = (chunks: PromptChunk[]) => {
  const first = chunks[0];
  return {
    answer: `Summary based on ${chunks.length} passages`,
    citations: first === undefined ? [] : [{ chunkId: first.id, quote: first.text.slice(0, 80) }],
  };
};

const assertQuotaAvailable = (): void => {
  if (process.env.FAKE_AI_QUOTA === "1") throw new AiQuotaError("Fake AI quota exhausted (FAKE_AI_QUOTA=1)");
};

export const createFakeProvider = (): AiProvider => ({
  embed: async (texts) => {
    assertQuotaAvailable();
    return texts.map(embedText);
  },
  generateJson: async ({ task, user, schema }) => {
    assertQuotaAvailable();
    const { question, chunks } = parsePromptPayload(user);
    const output = task === "judge" ? judge(question, chunks) : task === "name" ? extractName(chunks) : candidateAnswer(chunks);
    return schema.parse(output);
  },
});
