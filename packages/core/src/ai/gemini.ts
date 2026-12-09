import { LIMITS } from "@cs/shared";
import { assertEmbeddings, l2Normalize } from "./embeddings.js";
import { AiQuotaError } from "./errors.js";
import { CHAT_TIMEOUT_MS, EMBED_TIMEOUT_MS, fetchWithTimeout } from "./http.js";
import { generateJsonWithRetry } from "./json.js";
import type { ModelReply } from "./json.js";
import type { AiProvider, EmbedKind } from "./provider.js";

export type GeminiConfig = { apiKey: string; chatModel: string; embedModel: string; timeoutMs?: number };

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const EMBED_BATCH_SIZE = 100;

type ErrorBody = { error?: { status?: unknown; message?: unknown } } | null;

const readErrorBody = async (response: Response): Promise<ErrorBody> => {
  try {
    return (await response.json()) as ErrorBody;
  } catch {
    return null;
  }
};

const failureMessage = (config: GeminiConfig, model: string, status: number, body: ErrorBody): string => {
  const detail = body?.error?.message;
  const base = `gemini request for ${model} failed with HTTP ${status}`;
  return typeof detail === "string" && detail !== "" ? `${base}: ${detail.replaceAll(config.apiKey, "[redacted]")}` : base;
};

const post = async (config: GeminiConfig, model: string, action: string, body: unknown, defaultTimeoutMs: number): Promise<unknown> => {
  const path = `models/${model}:${action}`;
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
    const errorBody = await readErrorBody(response);
    if (response.status === 429 || errorBody?.error?.status === "RESOURCE_EXHAUSTED") throw new AiQuotaError("Gemini quota exhausted");
    throw new Error(failureMessage(config, model, response.status, errorBody));
  }
  return response.json();
};

const embedBatch = async (config: GeminiConfig, texts: string[], kind: EmbedKind): Promise<number[][]> => {
  const data = (await post(config, config.embedModel, "batchEmbedContents", {
    requests: texts.map((text) => ({
      model: `models/${config.embedModel}`,
      content: { parts: [{ text }] },
      outputDimensionality: LIMITS.embeddingDim,
      taskType: kind === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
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
  embed: async (texts, kind = "document") => {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += EMBED_BATCH_SIZE) {
      vectors.push(...(await embedBatch(config, texts.slice(start, start + EMBED_BATCH_SIZE), kind)));
    }
    return vectors;
  },
  generateJson: ({ system, user, schema }) =>
    generateJsonWithRetry(async () => {
      const data = await post(config, config.chatModel, "generateContent", {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json" },
      }, CHAT_TIMEOUT_MS);
      return replyText(data);
    }, schema),
});
