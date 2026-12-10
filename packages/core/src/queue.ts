import { PgBoss } from "pg-boss";

export type { PgBoss };

export const QUEUE = { processResume: "process-resume", cleanupGuests: "cleanup-guests" } as const;

/** Applied when the queue is created, so every job sent to it inherits them. */
export const PROCESS_RESUME_RETRY = { retryLimit: 3, retryDelay: 600 } as const;

/** Returns an unstarted PgBoss. The caller starts and stops it. */
export const createQueue = (databaseUrl: string): PgBoss => {
  const boss = new PgBoss(databaseUrl);
  // PgBoss is an EventEmitter that throws on an "error" event nobody listens to.
  boss.on("error", (error) => console.error("pg-boss error:", error));
  return boss;
};

export const enqueueProcessResume = (boss: PgBoss, resumeId: string): Promise<string | null> =>
  boss.send(QUEUE.processResume, { resumeId });
