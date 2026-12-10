import { createFakeProvider } from "@cs/core";
import type { Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { COPY } from "@cs/shared";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { twoPagePdf } from "../test/pdfs.js";
import { loadResume, seedResume } from "../test/seed.js";
import { handleProcessResumeJob } from "./processResumeJob.js";

let db: Db;
const ai = createFakeProvider();

beforeEach(async () => {
  db = await resetTestDb();
});

afterAll(closeTestDb);

describe("handleProcessResumeJob", () => {
  it("processes the resume", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    await handleProcessResumeJob({ db, ai }, { resumeId: id, retryCount: 0, retryLimit: 3 });
    expect((await loadResume(db, id)).status).toBe("ready");
  });

  it("puts the resume back in the queue with the quota message and rethrows on a non-final quota failure", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    vi.stubEnv("FAKE_AI_QUOTA", "1");

    await expect(handleProcessResumeJob({ db, ai }, { resumeId: id, retryCount: 2, retryLimit: 3 })).rejects.toMatchObject({
      name: "AiQuotaError",
    });

    expect(await loadResume(db, id)).toMatchObject({ status: "queued", failureReason: COPY.aiQuota });
  });

  it("fails the resume and rethrows on the final quota failure", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    vi.stubEnv("FAKE_AI_QUOTA", "1");

    await expect(handleProcessResumeJob({ db, ai }, { resumeId: id, retryCount: 3, retryLimit: 3 })).rejects.toMatchObject({
      name: "AiQuotaError",
    });

    expect(await loadResume(db, id)).toMatchObject({ status: "failed", failureReason: COPY.processingFailed });
  });
});
