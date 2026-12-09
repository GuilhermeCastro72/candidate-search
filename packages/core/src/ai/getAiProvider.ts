import { createFakeProvider } from "./fake.js";
import { createGeminiProvider } from "./gemini.js";
import { createOllamaProvider } from "./ollama.js";
import type { AiProvider } from "./provider.js";

const bareModelName = (model: string): string => model.replace(/^models\//, "");

const requireVars = (env: NodeJS.ProcessEnv, names: string[]): Record<string, string> => {
  const missing = names.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Missing environment variable(s): ${missing.join(", ")}`);
  return Object.fromEntries(names.map((name) => [name, env[name] as string]));
};

export const getAiProvider = (env: NodeJS.ProcessEnv): AiProvider => {
  const name = env.AI_PROVIDER || (env.NODE_ENV === "test" ? "fake" : undefined);
  if (name === undefined) throw new Error("AI_PROVIDER is not set (expected fake, ollama or gemini)");

  switch (name) {
    case "fake":
      return createFakeProvider();
    case "ollama": {
      const vars = requireVars(env, ["OLLAMA_CHAT_MODEL"]);
      return createOllamaProvider({
        url: env.OLLAMA_URL || "http://localhost:11434",
        chatModel: vars.OLLAMA_CHAT_MODEL as string,
        embedModel: env.OLLAMA_EMBED_MODEL || "nomic-embed-text",
      });
    }
    case "gemini": {
      const vars = requireVars(env, ["GEMINI_API_KEY", "GEMINI_CHAT_MODEL", "GEMINI_EMBED_MODEL"]);
      return createGeminiProvider({
        apiKey: vars.GEMINI_API_KEY as string,
        chatModel: bareModelName(vars.GEMINI_CHAT_MODEL as string),
        embedModel: bareModelName(vars.GEMINI_EMBED_MODEL as string),
      });
    }
    default:
      throw new Error(`Unknown AI_PROVIDER "${name}" (expected fake, ollama or gemini)`);
  }
};
