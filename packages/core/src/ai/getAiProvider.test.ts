import { describe, expect, it } from "vitest";
import { getAiProvider } from "./getAiProvider.js";

const env = (values: Record<string, string>): NodeJS.ProcessEnv => values as NodeJS.ProcessEnv;

describe("getAiProvider", () => {
  it("returns the fake provider when asked for it", async () => {
    const provider = getAiProvider(env({ AI_PROVIDER: "fake" }));
    await expect(provider.embed(["x"])).resolves.toHaveLength(1);
  });

  it("defaults to fake only when NODE_ENV is test", () => {
    expect(() => getAiProvider(env({ NODE_ENV: "test" }))).not.toThrow();
    expect(() => getAiProvider(env({ NODE_ENV: "production" }))).toThrow(/AI_PROVIDER/);
    expect(() => getAiProvider(env({}))).toThrow(/AI_PROVIDER/);
  });

  it("rejects unknown providers", () => {
    expect(() => getAiProvider(env({ AI_PROVIDER: "openai" }))).toThrow(/openai/);
  });

  it("names every missing Gemini variable", () => {
    expect(() => getAiProvider(env({ AI_PROVIDER: "gemini" }))).toThrow(/GEMINI_API_KEY.*GEMINI_CHAT_MODEL.*GEMINI_EMBED_MODEL/);
    expect(() => getAiProvider(env({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_CHAT_MODEL: "c" }))).toThrow(/GEMINI_EMBED_MODEL/);
    expect(() =>
      getAiProvider(env({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_CHAT_MODEL: "c", GEMINI_EMBED_MODEL: "e" })),
    ).not.toThrow();
  });

  it("requires OLLAMA_CHAT_MODEL for ollama", () => {
    expect(() => getAiProvider(env({ AI_PROVIDER: "ollama" }))).toThrow(/OLLAMA_CHAT_MODEL/);
    expect(() => getAiProvider(env({ AI_PROVIDER: "ollama", OLLAMA_CHAT_MODEL: "m" }))).not.toThrow();
  });
});
