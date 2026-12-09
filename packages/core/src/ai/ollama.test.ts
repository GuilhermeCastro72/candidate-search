import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { LIMITS } from "@cs/shared";
import { AiFormatError } from "./errors.js";
import { createOllamaProvider } from "./ollama.js";

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const provider = createOllamaProvider({ url: "http://ollama.test:11434", chatModel: "chat-m", embedModel: "embed-m" });
const vector = (length: number = LIMITS.embeddingDim) => new Array<number>(length).fill(0.5);

const hangingFetch = () =>
  vi.fn().mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );

afterEach(() => vi.unstubAllGlobals());

describe("ollama embed", () => {
  it("posts texts to /api/embed and returns the embeddings", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ embeddings: [vector(), vector()] }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await provider.embed(["a", "b"]);
    expect(result).toHaveLength(2);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://ollama.test:11434/api/embed");
    expect(JSON.parse(init.body as string)).toEqual({ model: "embed-m", input: ["a", "b"] });
  });

  it("makes no request for empty input", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.embed([])).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("names the provider and actual length for a wrong dimension", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ embeddings: [vector(512)] })));
    await expect(provider.embed(["a"])).rejects.toThrow(/ollama.*512.*768/i);
  });

  it("throws when the number of vectors differs from the number of texts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ embeddings: [vector()] })));
    await expect(provider.embed(["a", "b"])).rejects.toThrow(/ollama.*1.*2/i);
  });

  it("throws a plain error with provider and status on HTTP failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("boom", { status: 503 })));
    await expect(provider.embed(["a"])).rejects.toThrow(/ollama.*503/i);
  });
});

describe("ollama embedding kinds", () => {
  const sentInput = async (embedModel: string, kind?: "document" | "query") => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ embeddings: [vector()] }));
    vi.stubGlobal("fetch", fetchMock);
    await createOllamaProvider({ url: "http://ollama.test:11434", chatModel: "c", embedModel }).embed(["hello"], kind);
    return (JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string) as { input: string[] }).input;
  };

  it("prefixes nomic-embed-text inputs, defaulting to documents", async () => {
    await expect(sentInput("nomic-embed-text")).resolves.toEqual(["search_document: hello"]);
    await expect(sentInput("nomic-embed-text:v1.5", "document")).resolves.toEqual(["search_document: hello"]);
    await expect(sentInput("nomic-embed-text", "query")).resolves.toEqual(["search_query: hello"]);
  });

  it("sends texts unchanged for other embed models", async () => {
    await expect(sentInput("mxbai-embed-large", "query")).resolves.toEqual(["hello"]);
  });
});

describe("ollama generateJson", () => {
  const schema = z.object({ ok: z.boolean() });
  const request = { task: "judge" as const, system: "sys", user: "usr", schema };

  it("sends system and user messages with json format and parses the reply", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ message: { content: '{"ok":true}' } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.generateJson(request)).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://ollama.test:11434/api/chat");
    expect(JSON.parse(init.body as string)).toEqual({
      model: "chat-m",
      messages: [
        { role: "system", content: "sys" },
        { role: "user", content: "usr" },
      ],
      format: "json",
      stream: false,
    });
  });

  it("retries when the reply has no message content, then throws AiFormatError if it persists", async () => {
    const empty = async () => jsonResponse({ message: {} });
    const fetchMock = vi.fn().mockImplementationOnce(empty).mockResolvedValueOnce(jsonResponse({ message: { content: '{"ok":true}' } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.generateJson(request)).resolves.toEqual({ ok: true });
    const always = vi.fn().mockImplementation(empty);
    vi.stubGlobal("fetch", always);
    await expect(provider.generateJson(request)).rejects.toBeInstanceOf(AiFormatError);
    expect(always).toHaveBeenCalledTimes(2);
  });

  it("throws AiFormatError after malformed JSON twice", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse({ message: { content: "nope" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(provider.generateJson(request)).rejects.toBeInstanceOf(AiFormatError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("ollama timeouts", () => {
  it("fails with a clear error when a request hangs past the deadline", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const quick = createOllamaProvider({ url: "http://ollama.test:11434", chatModel: "c", embedModel: "e", timeoutMs: 20 });
    await expect(quick.embed(["a"])).rejects.toThrow("ollama request to /api/embed timed out after 0.02s");
    await expect(quick.generateJson({ task: "name", system: "", user: "", schema: z.unknown() })).rejects.toThrow(/\/api\/chat timed out/);
  });
});
