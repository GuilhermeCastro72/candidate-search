import type { z } from "zod";

export type JsonTask = "judge" | "name" | "candidateAnswer";

export type GenerateJsonRequest<T> = {
  task: JsonTask;
  system: string;
  user: string;
  schema: z.ZodType<T>;
};

export type EmbedKind = "document" | "query";

export type AiProvider = {
  /**
   * Each returned vector has exactly LIMITS.embeddingDim numbers.
   * `kind` says whether the texts are stored passages ("document", the default) or search queries ("query"),
   * for models that embed the two differently.
   */
  embed(texts: string[], kind?: EmbedKind): Promise<number[][]>;
  generateJson<T>(req: GenerateJsonRequest<T>): Promise<T>;
};
