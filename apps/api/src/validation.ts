import { COPY } from "@cs/shared";
import type { z } from "zod";
import { HttpError } from "./errors.js";

export const parseBody = <T extends z.ZodType>(schema: T, body: unknown): z.infer<T> => {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION", parsed.error.issues[0]?.message ?? COPY.invalidBody);
  return parsed.data;
};
