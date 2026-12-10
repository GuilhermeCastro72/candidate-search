import { PROCESS_RESUME_QUEUE_OPTIONS, QUEUE } from "@cs/core";
import type { AiProvider, Db, PgBoss } from "@cs/core";
import { z } from "zod";
import { cleanupGuests } from "./cleanupGuests.js";
import { handleProcessResumeJob } from "./processResumeJob.js";

export type WorkerDeps = { db: Db; ai: AiProvider; boss: PgBoss };

const CLEANUP_CRON = "0 3 * * *";

const processResumeData = z.object({ resumeId: z.uuid() });

export const startWorker = async ({ db, ai, boss }: WorkerDeps): Promise<void> => {
  await boss.createQueue(QUEUE.processResume, PROCESS_RESUME_QUEUE_OPTIONS);
  await boss.createQueue(QUEUE.cleanupGuests);

  await boss.work(QUEUE.processResume, { includeMetadata: true, batchSize: 1 }, async (jobs) => {
    for (const job of jobs) {
      const data = processResumeData.safeParse(job.data);
      if (!data.success) {
        // Completing the job (not throwing) keeps pg-boss from retrying data that can never be valid.
        console.error(`Dropping ${QUEUE.processResume} job ${job.id} with invalid data`);
        continue;
      }
      await handleProcessResumeJob(
        { db, ai },
        { resumeId: data.data.resumeId, retryCount: job.retryCount, retryLimit: job.retryLimit },
      );
    }
  });

  await boss.work(QUEUE.cleanupGuests, async () => {
    const deleted = await cleanupGuests(db);
    console.log(`Deleted ${deleted} expired guest account(s)`);
  });
  await boss.schedule(QUEUE.cleanupGuests, CLEANUP_CRON);
};
