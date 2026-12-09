import { assertEmbeddingDims } from "./embeddings.js";
import { generateJsonWithRetry } from "./json.js";
import type { AiProvider } from "./provider.js";

export type OllamaConfig = { url: string; chatModel: string; embedModel: string };

const post = async (config: OllamaConfig, path: string, body: unknown): Promise<unknown> => {
  const response = await fetch(`${config.url.replace(/\/+$/, "")}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`ollama request to ${path} failed with HTTP ${response.status}`);
  return response.json();
};

const chatContent = (data: unknown): string => {
  const content = (data as { message?: { content?: unknown } } | null)?.message?.content;
  if (typeof content !== "string") throw new Error("ollama chat response had no message content");
  return content;
};

export const createOllamaProvider = (config: OllamaConfig): AiProvider => ({
  embed: async (texts) => {
    if (texts.length === 0) return [];
    const data = (await post(config, "/api/embed", { model: config.embedModel, input: texts })) as { embeddings?: unknown };
    return assertEmbeddingDims("ollama", data.embeddings, texts.length);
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
      });
      return chatContent(data);
    }, schema),
});
