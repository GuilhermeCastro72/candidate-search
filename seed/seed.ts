import { AiQuotaError, resumeFiles, resumes, roles, users } from "@cs/core";
import type { AiProvider, Db } from "@cs/core";
import { and, eq, inArray, sql } from "drizzle-orm";
import { processResume } from "worker/processResume";
import { loadResumes, renderResumePdf, resumeFileName } from "./makePdfs.js";

const DEMO_ROLE_TITLE = "Senior Frontend Engineer";

export type SeedDeps = { db: Db; ai: AiProvider };
export type SeedResult = { processed: number; total: number; failed: string[] };

export class SeedQuotaError extends Error {
  override name = "SeedQuotaError";

  constructor(ready: number, total: number) {
    super(`The AI quota ran out with ${ready} of ${total} resumes ready. Run \`npm run seed\` again later to finish.`);
  }
}

/** Creates whatever is missing of the system user, the demo role and its resumes, then returns the role's resume ids. */
const createMissingRows = (db: Db): Promise<string[]> =>
  db.transaction(async (tx) => {
    // Held until commit, so a second seed starting now waits and then finds these rows.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cs:seed-demo'))`);

    let [system] = await tx.select({ id: users.id }).from(users).where(eq(users.isSystem, true));
    system ??= (await tx.insert(users).values({ isSystem: true }).returning({ id: users.id }))[0]!;

    let [role] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.ownerId, system.id), eq(roles.isDemo, true)));
    role ??= (
      await tx.insert(roles).values({ ownerId: system.id, title: DEMO_ROLE_TITLE, isDemo: true }).returning({ id: roles.id })
    )[0]!;

    const rows = await tx
      .select({ id: resumes.id, fileName: resumes.fileName })
      .from(resumes)
      .where(and(eq(resumes.roleId, role.id), eq(resumes.ownerId, system.id)));
    const idsByFileName = new Map(rows.map((row) => [row.fileName, row.id]));

    const ids: string[] = [];
    for (const data of loadResumes()) {
      const fileName = resumeFileName(data);
      let id = idsByFileName.get(fileName);
      if (id === undefined) {
        const [row] = await tx
          .insert(resumes)
          .values({ roleId: role.id, ownerId: system.id, fileName, mimeType: "application/pdf" })
          .returning({ id: resumes.id });
        id = row!.id;
        await tx.insert(resumeFiles).values({ resumeId: id, bytes: Buffer.from(await renderResumePdf(data)) });
      }
      ids.push(id);
    }
    return ids;
  });

const statusesOf = (db: Db, ids: string[]) =>
  db.select({ id: resumes.id, fileName: resumes.fileName, status: resumes.status }).from(resumes).where(inArray(resumes.id, ids));

/**
 * Creates the read-only demo role and processes its resumes here rather than through the queue.
 * Safe to run again: only resumes that are missing or not ready cost anything.
 */
export const seedDemo = async ({ db, ai }: SeedDeps): Promise<SeedResult> => {
  const ids = await createMissingRows(db);
  const result: SeedResult = { processed: 0, total: ids.length, failed: [] };

  for (const id of ids) {
    // Read one at a time: another seed may have finished this resume in the meantime.
    const [before] = await statusesOf(db, [id]);
    if (before?.status === "ready") continue;

    try {
      await processResume({ db, ai }, id);
    } catch (error) {
      if (!(error instanceof AiQuotaError)) throw error;
      // No job will retry it, so it must not be left looking busy.
      await db.update(resumes).set({ status: "queued" }).where(and(eq(resumes.id, id), eq(resumes.status, "processing")));
      const ready = (await statusesOf(db, ids)).filter((row) => row.status === "ready").length;
      throw new SeedQuotaError(ready, ids.length);
    }

    const [after] = await statusesOf(db, [id]);
    if (after?.status === "ready") result.processed += 1;
    else result.failed.push(after?.fileName ?? id);
  }
  return result;
};
