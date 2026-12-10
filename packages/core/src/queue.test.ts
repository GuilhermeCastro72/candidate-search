import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PROCESS_RESUME_QUEUE_OPTIONS, QUEUE, createQueue, enqueueProcessResume } from "./queue.js";

const boss = createQueue(process.env.DATABASE_URL_TEST!);

beforeAll(async () => {
  await boss.start();
  await boss.deleteQueue(QUEUE.processResume);
  await boss.createQueue(QUEUE.processResume, PROCESS_RESUME_QUEUE_OPTIONS);
});

afterAll(async () => {
  await boss.deleteQueue(QUEUE.processResume);
  await boss.stop();
});

describe("enqueueProcessResume", () => {
  it("queues one job per resume while it is waiting", async () => {
    const resumeId = randomUUID();
    expect(await enqueueProcessResume(boss, resumeId)).toEqual(expect.any(String));
    expect(await enqueueProcessResume(boss, resumeId)).toBeNull();
  });

  it("queues jobs for different resumes", async () => {
    expect(await enqueueProcessResume(boss, randomUUID())).toEqual(expect.any(String));
    expect(await enqueueProcessResume(boss, randomUUID())).toEqual(expect.any(String));
  });
});
