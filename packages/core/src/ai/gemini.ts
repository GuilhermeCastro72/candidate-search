import { LIMITS } from "@cs/shared";
import { assertEmbeddingDims, l2Normalize } from "./embeddings.js";
import { AiQuotaError } from "./errors.js";
import { generateJsonWithRetry } from "./json.js";
import type { AiProvider } from "./provider.js";

export type GeminiConfig = { apiKey: string; chatModel: string; embedModel: string };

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

const post = async (config: GeminiConfig, path: string, body: unknown): Promise<unknown> => {
  const response = await fetch(`${BASE_URL}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": config.apiKey },
    body: JSON.stringify(body),
  });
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
  })) as { embeddings?: { values?: unknown }[] };
  const vectors = assertEmbeddingDims(
    "gemini",
    data.embeddings?.map((embedding) => embedding.values),
    texts.length,
  );
  return vectors.map(l2Normalize);
};

const replyText = (data: unknown): string => {
  const text = (data as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] } | null)?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== "string") throw new Error("gemini response had no text candidate");
  return text;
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
      });
      return replyText(data);
    }, schema),
});
