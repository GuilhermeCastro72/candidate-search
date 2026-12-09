import type { z } from "zod";
import { AiFormatError } from "./errors.js";

const parseOnce = <T>(raw: string, schema: z.ZodType<T>): { value: T } | { problem: string } => {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    return { problem: `invalid JSON (${error instanceof Error ? error.message : "parse error"})` };
  }
  const result = schema.safeParse(json);
  if (result.success) return { value: result.data };
  const issues = result.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
  return { problem: `schema mismatch (${issues.join("; ")})` };
};

/** The model's text, or a description of why it produced none (e.g. a safety block). */
export type ModelReply = string | { noText: string };

/** Calls the model, parses and validates; retries once on bad or missing output. Errors thrown by callModel (e.g. quota) propagate untouched. */
export const generateJsonWithRetry = async <T>(callModel: () => Promise<ModelReply>, schema: z.ZodType<T>): Promise<T> => {
  let problem = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const reply = await callModel();
    const outcome = typeof reply === "string" ? parseOnce(reply, schema) : { problem: `model returned no text (${reply.noText})` };
    if ("value" in outcome) return outcome.value;
    problem = outcome.problem;
  }
  throw new AiFormatError(`Model output failed validation after retry: ${problem}`);
};
