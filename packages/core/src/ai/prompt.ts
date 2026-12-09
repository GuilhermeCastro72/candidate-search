export type PromptChunk = { id: string; text: string };
export type PromptPayload = { question: string; chunks: PromptChunk[] };

export const buildUserPrompt = (instructions: string, payload: PromptPayload): string =>
  `${instructions}\n\n${JSON.stringify(payload)}`;

export const parsePromptPayload = (user: string): PromptPayload => {
  const lastLine = user.trimEnd().split("\n").at(-1) ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(lastLine);
  } catch {
    throw new Error("Prompt does not end with a JSON payload line");
  }
  if (!isPayload(parsed)) {
    throw new Error("Prompt payload must be { question: string, chunks: { id, text }[] }");
  }
  return parsed;
};

const isPayload = (value: unknown): value is PromptPayload => {
  if (typeof value !== "object" || value === null) return false;
  const { question, chunks } = value as Record<string, unknown>;
  return (
    typeof question === "string" &&
    Array.isArray(chunks) &&
    chunks.every((chunk: unknown) => {
      if (typeof chunk !== "object" || chunk === null) return false;
      const { id, text } = chunk as Record<string, unknown>;
      return typeof id === "string" && typeof text === "string";
    })
  );
};
