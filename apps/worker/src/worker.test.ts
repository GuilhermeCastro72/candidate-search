import { createFakeProvider } from "@cs/core";
import type { Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import type { PgBoss } from "pg-boss";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { twoPagePdf } from "../test/pdfs.js";
import { loadResume, seedResume } from "../test/seed.js";
import { QUEUE, createQueue, enqueueProcessResume } from "./queue.js";
import { startWorker } from "./worker.js";

const TIMEOUT_MS = 15_000;

const waitFor = async <T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> => {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (done(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
};

let db: Db;
let boss: PgBoss;

beforeEach(async () => {
  db = await resetTestDb();
  boss = createQueue(process.env.DATABASE_URL_TEST!);
  await boss.start();
  await startWorker({ db, ai: createFakeProvider(), boss });
});

afterEach(async () => {
  await boss.stop();
});

afterAll(closeTestDb);

describe("startWorker", () => {
  it("processes an enqueued resume until it is ready", async () => {
    const id = await seedResume(db, { bytes: await twoPagePdf() });
    await enqueueProcessResume(boss, id);

    const resume = await waitFor(
      () => loadResume(db, id),
      (row) => row.status === "ready",
    );

    expect(resume).toMatchObject({ status: "ready", candidateName: "Ada Lovelace" });
  }, 20_000);

  it("retries a process-resume job up to 3 times", async () => {
    const queue = await boss.getQueue(QUEUE.processResume);
    expect(queue).toMatchObject({ retryLimit: 3, retryDelay: 600 });
  });

  it("schedules the guest cleanup daily", async () => {
    const schedules = await boss.getSchedules(QUEUE.cleanupGuests);
    expect(schedules.map((schedule) => schedule.cron)).toEqual(["0 3 * * *"]);
  });

  it("completes a job with invalid data instead of retrying it", async () => {
    const jobId = await boss.send(QUEUE.processResume, { nope: true });

    const job = await waitFor(
      () => boss.getJobById(QUEUE.processResume, jobId!),
      (row) => row?.state === "completed",
    );

    expect(job?.state).toBe("completed");
  }, 20_000);
});
