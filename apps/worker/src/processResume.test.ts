import { AiFormatError, AiQuotaError, chunks, createFakeProvider, resumeFiles, resumes } from "@cs/core";
import type { AiProvider, Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { COPY, LIMITS } from "@cs/shared";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptedPdf, imageOnlyPdf, manyPagesPdf, twoPagePdf } from "../test/pdfs.js";
import { loadResume, seedResume } from "../test/seed.js";
import { processResume } from "./processResume.js";

let db: Db;
const ai = createFakeProvider();

beforeEach(async () => {
  db = await resetTestDb();
});

afterAll(closeTestDb);

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const withSlowInserts = (target: Db): Db =>
  new Proxy(target, {
    get: (obj, prop, receiver) => {
      if (prop !== "transaction") return Reflect.get(obj, prop, receiver);
      return (run: (tx: Tx) => Promise<unknown>) =>
        obj.transaction(async (tx) =>
          run(
            new Proxy(tx, {
              get: (txObj, txProp, txReceiver) => {
                if (txProp !== "insert") return Reflect.get(txObj, txProp, txReceiver);
                return (...args: Parameters<Db["insert"]>) => {
                  const query = txObj.insert(...args);
                  return new Proxy(query, {
                    get: (q, qProp) =>
                      qProp === "values"
                        ? async (...values: unknown[]) => {
                            await new Promise((resolve) => setTimeout(resolve, 300));
                            return (q.values as (...a: unknown[]) => unknown)(...values);
                          }
                        : Reflect.get(q, qProp),
                  });
                };
              },
            }),
          ),
        );
    },
  });

const chunkCount = async (resumeId: string): Promise<number> => {
  const [row] = await db.select({ value: count() }).from(chunks).where(eq(chunks.resumeId, resumeId));
  return row?.value ?? 0;
};

describe("processResume", () => {
  it("turns a PDF into ready, embedded chunks", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });

    await processResume({ db, ai }, id);

    const resume = await loadResume(db, id);
    expect(resume).toMatchObject({ status: "ready", pageCount: 2, candidateName: "Ada Lovelace", failureReason: null });
    const rows = await db.select().from(chunks).where(eq(chunks.resumeId, id));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect([1, 2]).toContain(row.page);
      expect(row.embedding).toHaveLength(LIMITS.embeddingDim);
    }
  });

  it("leaves the same chunks when run twice", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });

    await processResume({ db, ai }, id);
    const first = await chunkCount(id);
    await processResume({ db, ai }, id);

    expect(first).toBeGreaterThan(0);
    expect(await chunkCount(id)).toBe(first);
  });

  it("leaves the same chunks when two runs overlap", async () => {
    const bytes = await twoPagePdf();
    const single = await seedResume(db, { bytes });
    await processResume({ db, ai }, single);
    const expected = await chunkCount(single);
    const id = await seedResume(db, { bytes });

    // Each insert waits, so without a lock the second run's delete would find nothing to remove.
    const slow = withSlowInserts(db);
    await Promise.all([processResume({ db: slow, ai }, id), processResume({ db: slow, ai }, id)]);

    expect(await chunkCount(id)).toBe(expected);
  });

  it("embeds the chunks as documents in batches of 32", async () => {
    const id = await seedResume(db, { bytes: await manyPagesPdf(40) });
    const embed = vi.fn(ai.embed);

    await processResume({ db, ai: { ...ai, embed } }, id);

    expect(embed.mock.calls.length).toBeGreaterThan(1);
    for (const [texts, kind] of embed.mock.calls) {
      expect(texts.length).toBeLessThanOrEqual(32);
      expect(kind).toBe("document");
    }
    expect((await loadResume(db, id)).status).toBe("ready");
  });

  it("fails an image-only PDF with the no-text message", async () => {
    const id = await seedResume(db, { bytes: await imageOnlyPdf() });
    await processResume({ db, ai }, id);
    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.noText });
  });

  it("fails an encrypted PDF with the encrypted message", async () => {
    const id = await seedResume(db, { bytes: await encryptedPdf() });
    await processResume({ db, ai }, id);
    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.encrypted });
  });

  it("fails a PDF with too many pages", async () => {
    const id = await seedResume(db, { bytes: await manyPagesPdf(LIMITS.maxPdfPages + 1) });
    await processResume({ db, ai }, id);
    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.tooManyPages });
  });

  it("fails an unsupported file type with the generic message", async () => {
    const id = await seedResume(db, { bytes: new Uint8Array([1, 2, 3]), mimeType: "text/plain" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await processResume({ db, ai }, id);
    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.processingFailed });
  });

  it("fails a resume whose bytes are missing", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    await db.delete(resumeFiles).where(eq(resumeFiles.resumeId, id));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await processResume({ db, ai }, id);
    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.processingFailed });
  });

  it("fails a corrupt PDF, logging the id but not the contents", async () => {
    const id = await seedResume(db, { bytes: new TextEncoder().encode("not a pdf, secret words") });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await processResume({ db, ai }, id);
    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.processingFailed });
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toContain(id);
  });

  it("clears an earlier failure reason while processing and after success", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    await db.update(resumes).set({ status: "failed", failureReason: COPY.processingFailed }).where(eq(resumes.id, id));
    let reasonWhileProcessing: string | null | undefined;
    const spy: AiProvider = {
      ...ai,
      generateJson: async (request) => {
        reasonWhileProcessing = (await loadResume(db, id)).failureReason;
        return ai.generateJson(request);
      },
    };

    await processResume({ db, ai: spy }, id);

    expect(reasonWhileProcessing).toBeNull();
    expect(await loadResume(db, id)).toMatchObject({ status: "ready", failureReason: null });
  });

  it("returns quietly when the resume no longer exists", async () => {
    await expect(processResume({ db, ai }, "00000000-0000-4000-8000-000000000000")).resolves.toBeUndefined();
  });

  describe("candidate name", () => {
    const withName = (generateJson: AiProvider["generateJson"]): AiProvider => ({ ...ai, generateJson });

    it("falls back to the file name without its extension when the AI answer is malformed", async () => {
      const id = await seedResume(db, { bytes: await twoPagePdf(), fileName: "ada.v2.pdf" });
      const failing = withName(async () => {
        throw new AiFormatError("not json");
      });
      await processResume({ db, ai: failing }, id);
      expect(await loadResume(db, id)).toMatchObject({ status: "ready", candidateName: "ada.v2" });
    });

    it("falls back to the file name when the AI finds no name", async () => {
      const id = await seedResume(db, { bytes: await twoPagePdf(), fileName: "grace-hopper.pdf" });
      const stub = withName(async ({ schema }) => schema.parse({ name: null }));
      await processResume({ db, ai: stub }, id);
      expect(await loadResume(db, id)).toMatchObject({ status: "ready", candidateName: "grace-hopper" });
    });

    it("falls back to the file name when the AI returns an over-long name", async () => {
      const id = await seedResume(db, { bytes: await twoPagePdf(), fileName: "grace-hopper.pdf" });
      // Providers validate against the schema and throw AiFormatError once their retry fails.
      const stub = withName(async ({ schema }) => {
        const result = schema.safeParse({ name: "A".repeat(200) });
        if (!result.success) throw new AiFormatError("name failed validation");
        return result.data;
      });
      await processResume({ db, ai: stub }, id);
      expect(await loadResume(db, id)).toMatchObject({ status: "ready", candidateName: "grace-hopper" });
    });

    it("asks about the first 1500 characters only", async () => {
      const id = await seedResume(db, { bytes: await manyPagesPdf(40) });
      const requests: { task: string; user: string }[] = [];
      const recording = withName((request) => {
        requests.push(request);
        return ai.generateJson(request);
      });
      await processResume({ db, ai: recording }, id);
      expect(requests).toHaveLength(1);
      expect(requests[0]?.task).toBe("name");
      const payload = JSON.parse(requests[0]!.user.split("\n").at(-1)!) as { chunks: { text: string }[] };
      expect(payload.chunks[0]?.text.length).toBeLessThanOrEqual(1500);
    });
  });

  it("rejects with the quota error and leaves the status to the caller", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    vi.stubEnv("FAKE_AI_QUOTA", "1");
    try {
      await expect(processResume({ db, ai }, id)).rejects.toMatchObject({ name: "AiQuotaError" });
    } finally {
      vi.unstubAllEnvs();
    }
    expect((await loadResume(db, id)).status).toBe("processing");
  });

  it("does not embed anything when the name request hits the quota", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    let embedCalls = 0;
    const stub: AiProvider = {
      embed: async (texts) => {
        embedCalls += 1;
        return ai.embed(texts);
      },
      generateJson: async () => {
        throw new AiQuotaError();
      },
    };

    await expect(processResume({ db, ai: stub }, id)).rejects.toBeInstanceOf(AiQuotaError);

    expect(embedCalls).toBe(0);
  });

  it("leaves no partial chunks when storing them fails", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    await processResume({ db, ai }, id);
    const before = await chunkCount(id);
    // pgvector rejects NaN, so the insert fails after the old chunks were deleted in the same transaction.
    const broken: AiProvider = {
      ...ai,
      embed: async (texts) => texts.map(() => new Array<number>(LIMITS.embeddingDim).fill(Number.NaN)),
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await processResume({ db, ai: broken }, id);

    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.processingFailed });
    expect(await chunkCount(id)).toBe(before);
  });
});
