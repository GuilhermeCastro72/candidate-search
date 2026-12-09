import { LIMITS } from "@cs/shared";
import { assertEmbeddings, l2Normalize } from "./embeddings.js";
import { AiQuotaError } from "./errors.js";
import { CHAT_TIMEOUT_MS, EMBED_TIMEOUT_MS, fetchWithTimeout } from "./http.js";
import { generateJsonWithRetry } from "./json.js";
import type { ModelReply } from "./json.js";
import type { AiProvider } from "./provider.js";

export type GeminiConfig = { apiKey: string; chatModel: string; embedModel: string; timeoutMs?: number };

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const EMBED_BATCH_SIZE = 100;

const isQuotaBody = async (response: Response): Promise<boolean> => {
  try {
    const body = (await response.json()) as { error?: { status?: unknown } } | null;
    return body?.error?.status === "RESOURCE_EXHAUSTED";
  } catch {
    return false;
  }
};

const post = async (config: GeminiConfig, path: string, body: unknown, defaultTimeoutMs: number): Promise<unknown> => {
  const response = await fetchWithTimeout(
    "gemini",
    path,
    `${BASE_URL}/${path}`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": config.apiKey },
      body: JSON.stringify(body),
    },
    config.timeoutMs ?? defaultTimeoutMs,
  );
  if (!response.ok) {
    if (response.status === 429 || (await isQuotaBody(response))) throw new AiQuotaError("Gemini quota exhausted");
    throw new Error(`gemini request failed with HTTP ${response.status}`);
  }
  return response.json();
};

const embedBatch = async (config: GeminiConfig, texts: string[]): Promise<number[][]> => {
  const data = (await post(config, `models/${config.embedModel}:batchEmbedContents`, {
    requests: texts.map((text) => ({
      model: `models/${config.embedModel}`,
      content: { parts: [{ text }] },
      outputDimensionality: LIMITS.embeddingDim,
    })),
  }, EMBED_TIMEOUT_MS)) as { embeddings?: { values?: unknown }[] };
  const vectors = assertEmbeddings(
    "gemini",
    data.embeddings?.map((embedding) => embedding.values),
    texts.length,
  );
  return vectors.map(l2Normalize);
};

type GenerateResponse = {
  candidates?: { content?: { parts?: { text?: unknown }[] }; finishReason?: unknown }[];
  promptFeedback?: { blockReason?: unknown };
} | null;

const replyText = (data: unknown): ModelReply => {
  const response = data as GenerateResponse;
  const candidate = response?.candidates?.[0];
  const text = candidate?.content?.parts?.[0]?.text;
  if (typeof text === "string" && text !== "") return text;
  const reasons = [
    response?.promptFeedback?.blockReason === undefined ? "" : `blockReason ${String(response.promptFeedback.blockReason)}`,
    candidate?.finishReason === undefined ? "" : `finishReason ${String(candidate.finishReason)}`,
  ].filter((reason) => reason !== "");
  return { noText: reasons.join(", ") || "no candidates" };
};

export const createGeminiProvider = (config: GeminiConfig): AiProvider => ({
  embed: async (texts) => {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += EMBED_BATCH_SIZE) {
      vectors.push(...(await embedBatch(config, texts.slice(start, start + EMBED_BATCH_SIZE))));
    }
    return vectors;
  },
  generateJson: ({ system, user, schema }) =>
    generateJsonWithRetry(async () => {
      const data = await post(config, `models/${config.chatModel}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json" },
      }, CHAT_TIMEOUT_MS);
      return replyText(data);
    }, schema),
});
