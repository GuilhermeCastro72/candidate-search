import { assertEmbeddings } from "./embeddings.js";
import { CHAT_TIMEOUT_MS, EMBED_TIMEOUT_MS, fetchWithTimeout } from "./http.js";
import { generateJsonWithRetry } from "./json.js";
import type { ModelReply } from "./json.js";
import type { AiProvider, EmbedKind } from "./provider.js";

export type OllamaConfig = { url: string; chatModel: string; embedModel: string; timeoutMs?: number };

const post = async (config: OllamaConfig, path: string, body: unknown, defaultTimeoutMs: number): Promise<unknown> => {
  const response = await fetchWithTimeout(
    "ollama",
    path,
    `${config.url.replace(/\/+$/, "")}${path}`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    config.timeoutMs ?? defaultTimeoutMs,
  );
  if (!response.ok) throw new Error(`ollama request to ${path} failed with HTTP ${response.status}`);
  return response.json();
};

const chatContent = (data: unknown): ModelReply => {
  const content = (data as { message?: { content?: unknown } } | null)?.message?.content;
  return typeof content === "string" && content !== "" ? content : { noText: "empty message content" };
};

const NOMIC_PREFIXES = { document: "search_document: ", query: "search_query: " } as const;

const withTaskPrefix = (embedModel: string, texts: string[], kind: EmbedKind): string[] =>
  embedModel.startsWith("nomic-embed-text") ? texts.map((text) => `${NOMIC_PREFIXES[kind]}${text}`) : texts;

export const createOllamaProvider = (config: OllamaConfig): AiProvider => ({
  embed: async (texts, kind = "document") => {
    if (texts.length === 0) return [];
    const data = (await post(config, "/api/embed", { model: config.embedModel, input: withTaskPrefix(config.embedModel, texts, kind) }, EMBED_TIMEOUT_MS)) as { embeddings?: unknown };
    return assertEmbeddings("ollama", data.embeddings, texts.length);
  },
  generateJson: ({ system, user, schema }) =>
    generateJsonWithRetry(async () => {
      const data = await post(config, "/api/chat", {
        model: config.chatModel,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        format: "json",
        stream: false,
      }, CHAT_TIMEOUT_MS);
      return chatContent(data);
    }, schema),
});
