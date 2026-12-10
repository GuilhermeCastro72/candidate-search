import { AiQuotaError, resumes } from "@cs/core";
import { COPY } from "@cs/shared";
import { eq } from "drizzle-orm";
import { markFailed, processResume } from "./processResume.js";
import type { ProcessDeps } from "./processResume.js";

export type ProcessResumeAttempt = { resumeId: string; retryCount: number; retryLimit: number };

/**
 * Runs one queue attempt. A rejection tells pg-boss to retry, or to mark the job failed on the last attempt.
 * pg-boss has no final-failure hook, so the resume's status is settled here: back to queued while a retry
 * is coming, failed once none is left.
 */
export const handleProcessResumeJob = async (deps: ProcessDeps, attempt: ProcessResumeAttempt): Promise<void> => {
  const { resumeId, retryCount, retryLimit } = attempt;
  try {
    await processResume(deps, resumeId);
  } catch (error) {
    const isFinalAttempt = retryCount >= retryLimit;
    if (isFinalAttempt) {
      await markFailed(deps.db, resumeId, COPY.processingFailed);
    } else {
      // The reason tells the UI why the resume is still waiting.
      const failureReason = error instanceof AiQuotaError ? COPY.aiQuota : null;
      await deps.db.update(resumes).set({ status: "queued", failureReason }).where(eq(resumes.id, resumeId));
    }
    throw error;
  }
};
