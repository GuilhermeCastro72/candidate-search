import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { LIMITS } from "@cs/shared";
import { AiQuotaError } from "./errors.js";
import { createFakeProvider } from "./fake.js";
import { buildUserPrompt } from "./prompt.js";

const judgeSchema = z.object({
  match: z.boolean(),
  reason: z.string(),
  citations: z.array(z.object({ chunkId: z.string(), quote: z.string() })),
});

const run = <T>(task: "judge" | "name" | "candidateAnswer", question: string, chunks: { id: string; text: string }[], schema: z.ZodType<T>) =>
  createFakeProvider().generateJson({ task, system: "sys", user: buildUserPrompt("Do it.", { question, chunks }), schema });

afterEach(() => {
  delete process.env.FAKE_AI_QUOTA;
});

describe("fake embed", () => {
  it("returns unit-length vectors of the configured dimension", async () => {
    const [vector] = await createFakeProvider().embed(["React developer"]);
    expect(vector).toHaveLength(LIMITS.embeddingDim);
    const norm = Math.sqrt(vector!.reduce((sum, x) => sum + x * x, 0));
    expect(Math.abs(norm - 1)).toBeLessThan(1e-6);
  });

  it("is deterministic and differs between texts", async () => {
    const provider = createFakeProvider();
    const [a1, b] = await provider.embed(["React developer", "Go engineer"]);
    const [a2] = await provider.embed(["React developer"]);
    expect(a1).toEqual(a2);
    expect(a1).not.toEqual(b);
  });

  it("ignores the embedding kind", async () => {
    const provider = createFakeProvider();
    await expect(provider.embed(["React developer"], "query")).resolves.toEqual(await provider.embed(["React developer"], "document"));
  });

  it("gives a zero vector when there are no tokens, and [] for no input", async () => {
    const provider = createFakeProvider();
    const [empty] = await provider.embed(["  ...  "]);
    expect(empty).toHaveLength(LIMITS.embeddingDim);
    expect(empty!.every((x) => x === 0)).toBe(true);
    await expect(provider.embed([])).resolves.toEqual([]);
  });
});

describe("fake generateJson", () => {
  it("judge cites the sentence containing the keyword", async () => {
    const result = await run("judge", "Who knows React?", [{ id: "c1", text: "Led a team of 5. Built React apps." }], judgeSchema);
    expect(result).toEqual({ match: true, reason: "Mentions react", citations: [{ chunkId: "c1", quote: "Built React apps." }] });
  });

  it("judge cites every matching chunk and skips the others", async () => {
    const result = await run(
      "judge",
      "Who used Postgres?",
      [
        { id: "a", text: "Wrote SQL on Postgres." },
        { id: "b", text: "Painted houses." },
        { id: "c", text: "Tuned postgres indexes. Shipped." },
      ],
      judgeSchema,
    );
    expect(result.citations).toEqual([
      { chunkId: "a", quote: "Wrote SQL on Postgres." },
      { chunkId: "c", quote: "Tuned postgres indexes." },
    ]);
  });

  it("judge reports no match when no keyword appears", async () => {
    const result = await run("judge", "Who knows Kubernetes?", [{ id: "c1", text: "Built React apps." }], judgeSchema);
    expect(result).toEqual({ match: false, reason: "No passage mentions the question's keywords", citations: [] });
  });

  it("name returns the first non-empty line of the first chunk", async () => {
    const schema = z.object({ name: z.string().nullable() });
    await expect(run("name", "", [{ id: "c1", text: "\n  Ada Lovelace  \nEngineer" }], schema)).resolves.toEqual({ name: "Ada Lovelace" });
    await expect(run("name", "", [], schema)).resolves.toEqual({ name: null });
  });

  it("candidateAnswer summarises and cites the first chunk", async () => {
    const schema = z.object({ answer: z.string(), citations: z.array(z.object({ chunkId: z.string(), quote: z.string() })) });
    const text = "x".repeat(120);
    await expect(run("candidateAnswer", "Why?", [{ id: "c1", text }, { id: "c2", text: "y" }], schema)).resolves.toEqual({
      answer: "Summary based on 2 passages",
      citations: [{ chunkId: "c1", quote: "x".repeat(80) }],
    });
    await expect(run("candidateAnswer", "Why?", [], schema)).resolves.toEqual({ answer: "Summary based on 0 passages", citations: [] });
  });

  it("validates output with the caller's schema", async () => {
    await expect(run("name", "", [{ id: "c1", text: "Ada" }], z.object({ other: z.string() }))).rejects.toThrow();
  });
});

describe("FAKE_AI_QUOTA", () => {
  it("is read on every call, not at construction", async () => {
    const provider = createFakeProvider();
    await expect(provider.embed(["ok"])).resolves.toHaveLength(1);
    process.env.FAKE_AI_QUOTA = "1";
    await expect(provider.embed(["ok"])).rejects.toBeInstanceOf(AiQuotaError);
    await expect(
      provider.generateJson({ task: "name", system: "", user: buildUserPrompt("", { question: "", chunks: [] }), schema: z.unknown() }),
    ).rejects.toBeInstanceOf(AiQuotaError);
    delete process.env.FAKE_AI_QUOTA;
    await expect(provider.embed(["ok"])).resolves.toHaveLength(1);
  });
});
