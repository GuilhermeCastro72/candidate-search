import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { LIMITS } from "@cs/shared";
import { AiFormatError, AiQuotaError } from "./errors.js";
import { createGeminiProvider } from "./gemini.js";

const KEY = "secret-key-123";
const provider = createGeminiProvider({ apiKey: KEY, chatModel: "chat-m", embedModel: "embed-m" });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const reply = (text: string) => json({ candidates: [{ content: { parts: [{ text }] } }] });
const schema = z.object({ ok: z.boolean() });
const request = { task: "judge" as const, system: "sys", user: "usr", schema };
const embedding = (length: number = LIMITS.embeddingDim) => ({ values: new Array<number>(length).fill(3) });

const hangingFetch = () =>
  vi.fn().mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );

afterEach(() => vi.unstubAllGlobals());

describe("gemini embed", () => {
  it("batches 150 texts into 2 requests and returns unit-length vectors", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const { requests } = JSON.parse(init.body as string) as { requests: unknown[] };
      return json({ embeddings: requests.map(() => embedding()) });
    });
    vi.stubGlobal("fetch", fetchMock);
    const vectors = await provider.embed(Array.from({ length: 150 }, (_, i) => `text ${i}`));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(vectors).toHaveLength(150);
    for (const vector of vectors) {
      expect(vector).toHaveLength(LIMITS.embeddingDim);
      expect(Math.abs(Math.hypot(...vector) - 1)).toBeLessThan(1e-6);
    }
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/embed-m:batchEmbedContents");
    const body = JSON.parse(init.body as string) as { requests: Record<string, unknown>[] };
    expect(body.requests).toHaveLength(100);
    expect(body.requests[0]).toMatchObject({
      model: "models/embed-m",
      content: { parts: [{ text: "text 0" }] },
      outputDimensionality: LIMITS.embeddingDim,
    });
  });

  it("sends the key in a header, never in the URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ embeddings: [embedding()] }));
    vi.stubGlobal("fetch", fetchMock);
    await provider.embed(["a"]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain(KEY);
    expect(url).not.toContain("?");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
  });

  it("rejects a non-numeric element", async () => {
    const bad = { values: [...embedding().values.slice(1), "x"] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ embeddings: [bad] })));
    await expect(provider.embed(["a"])).rejects.toThrow(/gemini.*finite/i);
  });

  it("rejects a batch that returns the wrong number of vectors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ embeddings: [embedding()] })));
    await expect(provider.embed(["a", "b"])).rejects.toThrow(/gemini.*1.*2/i);
  });

  it("makes no request for empty input", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.embed([])).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("names the provider and actual length for a wrong dimension", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ embeddings: [embedding(3072)] })));
    await expect(provider.embed(["a"])).rejects.toThrow(/gemini.*3072.*768/i);
  });
});

describe("gemini embedding kinds", () => {
  const sentTaskTypes = async (kind?: "document" | "query") => {
    const fetchMock = vi.fn().mockResolvedValue(json({ embeddings: [embedding()] }));
    vi.stubGlobal("fetch", fetchMock);
    await provider.embed(["a"], kind);
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string) as { requests: { taskType: string }[] };
    return body.requests.map((request) => request.taskType);
  };

  it("uses RETRIEVAL_DOCUMENT by default and RETRIEVAL_QUERY for queries", async () => {
    await expect(sentTaskTypes()).resolves.toEqual(["RETRIEVAL_DOCUMENT"]);
    await expect(sentTaskTypes("document")).resolves.toEqual(["RETRIEVAL_DOCUMENT"]);
    await expect(sentTaskTypes("query")).resolves.toEqual(["RETRIEVAL_QUERY"]);
  });
});

describe("gemini errors", () => {
  it("maps HTTP 429 to AiQuotaError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, 429)));
    await expect(provider.generateJson(request)).rejects.toBeInstanceOf(AiQuotaError);
  });

  it("maps a RESOURCE_EXHAUSTED body on a non-429 status to AiQuotaError without retrying", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json({ error: { status: "RESOURCE_EXHAUSTED", message: "quota" } }, 400));
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.embed(["a"])).rejects.toBeInstanceOf(AiQuotaError);
    await expect(provider.generateJson(request)).rejects.toBeInstanceOf(AiQuotaError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws a plain error with the status and no key on a 500", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: { message: `bad key ${KEY}` } }, 500)));
    const failure = await provider.generateJson(request).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(AiQuotaError);
    const { message } = failure as Error;
    expect(message).toMatch(/HTTP 500/);
    expect(message).not.toContain(KEY);
  });
});

describe("gemini error details", () => {
  it("includes the model and Google's error message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => json({ error: { status: "NOT_FOUND", message: "model is not found" } }, 404)));
    await expect(provider.generateJson(request)).rejects.toThrow("gemini request for chat-m failed with HTTP 404: model is not found");
    await expect(provider.embed(["a"])).rejects.toThrow("gemini request for embed-m failed with HTTP 404: model is not found");
  });

  it("omits the detail when the body has no message and redacts the key if echoed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("<html>", { status: 502 })));
    await expect(provider.generateJson(request)).rejects.toThrow(/^gemini request for chat-m failed with HTTP 502$/);
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => json({ error: { message: `key ${KEY} invalid` } }, 403)));
    const failure = (await provider.generateJson(request).catch((error: unknown) => error)) as Error;
    expect(failure.message).toMatch(/HTTP 403: key \[redacted\] invalid/);
  });
});

describe("gemini generateJson", () => {
  it("sends system instruction, user content and JSON mime type, and parses the reply", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply('{"ok":true}'));
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.generateJson(request)).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/chat-m:generateContent");
    expect(JSON.parse(init.body as string)).toEqual({
      systemInstruction: { parts: [{ text: "sys" }] },
      contents: [{ role: "user", parts: [{ text: "usr" }] }],
      generationConfig: { responseMimeType: "application/json" },
    });
  });

  it("retries once when the first output is invalid JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply("not json")).mockResolvedValueOnce(reply('{"ok":true}'));
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.generateJson(request)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries once when the reply has no candidates, then resolves", async () => {
    const blocked = json({ promptFeedback: { blockReason: "SAFETY" } });
    const fetchMock = vi.fn().mockResolvedValueOnce(blocked).mockResolvedValueOnce(reply('{"ok":true}'));
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.generateJson(request)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws AiFormatError naming the block reason when there is never any text", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json({ promptFeedback: { blockReason: "SAFETY" } }));
    vi.stubGlobal("fetch", fetchMock);
    const failure = provider.generateJson(request);
    await expect(failure).rejects.toBeInstanceOf(AiFormatError);
    await expect(failure).rejects.toThrow(/no text.*SAFETY/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws AiFormatError after invalid JSON twice", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => reply("not json")));
    await expect(provider.generateJson(request)).rejects.toBeInstanceOf(AiFormatError);
  });
});

describe("gemini timeouts", () => {
  it("fails with a clear error and no key when a request hangs past the deadline", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const quick = createGeminiProvider({ apiKey: KEY, chatModel: "chat-m", embedModel: "embed-m", timeoutMs: 20 });
    const failure = (await quick.embed(["a"]).catch((error: unknown) => error)) as Error;
    expect(failure.message).toBe("gemini request to models/embed-m:batchEmbedContents timed out after 0.02s");
    expect(failure.message).not.toContain(KEY);
    await expect(quick.generateJson(request)).rejects.toThrow(/chat-m:generateContent timed out/);
  });
});
