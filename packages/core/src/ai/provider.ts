import type { z } from "zod";

export type JsonTask = "judge" | "name" | "candidateAnswer";

export type GenerateJsonRequest<T> = {
  task: JsonTask;
  system: string;
  user: string;
  schema: z.ZodType<T>;
};

export type AiProvider = {
  /** Each returned vector has exactly LIMITS.embeddingDim numbers. */
  embed(texts: string[]): Promise<number[][]>;
  generateJson<T>(req: GenerateJsonRequest<T>): Promise<T>;
};
