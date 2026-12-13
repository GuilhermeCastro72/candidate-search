import { enqueueProcessResume, resumeFiles, resumes, roles } from "@cs/core";
import type { Db, PgBoss } from "@cs/core";
import { COPY, LIMITS } from "@cs/shared";
import type { ResumeDto, UploadRejectedBody, UploadResult } from "@cs/shared";
import { asc, count, eq, sql } from "drizzle-orm";
import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import { isUuid, loadRole } from "../access.js";
import { HttpError } from "../errors.js";
import { contentDisposition } from "./fileHeaders.js";
import { inspectUpload, parseUpload, uploadedFiles } from "./upload.js";

type ResumeRow = typeof resumes.$inferSelect;

export const toResumeDto = (row: ResumeRow): ResumeDto => ({
  id: row.id,
  roleId: row.roleId,
  fileName: row.fileName,
  candidateName: row.candidateName,
  status: row.status,
  failureReason: row.failureReason,
  pageCount: row.pageCount,
});

type RoleParams = { id: string };

export const createRoleResumesRouter = (db: Db, boss: PgBoss): Router => {
  const router = Router();

  router.get("/:id/resumes", async (req: Request<RoleParams>, res) => {
    const role = await loadRole(db, req.user!, req.params.id, "read");
    const rows = await db.select().from(resumes).where(eq(resumes.roleId, role.id)).orderBy(asc(resumes.createdAt), asc(resumes.id));
    res.json(rows.map(toResumeDto));
  });

  // Checked before the body is read, so a request that cannot succeed does not buffer up to LIMITS.maxFilesPerUpload files first.
  const authorizeUpload = async (req: Request<RoleParams>, _res: Response, next: NextFunction) => {
    const user = req.user!;
    await loadRole(db, user, req.params.id, "write");
    if (user.isGuest) throw new HttpError(403, "GUEST_FORBIDDEN", COPY.guestsCannotCreate);
    next();
  };

  /**
   * Inserts what fits under the account cap. The advisory lock serialises one user's uploads, so
   * two requests cannot both count 49 resumes and both add one.
   */
  const storeFiles = (userId: string, roleId: string, files: Express.Multer.File[]) =>
    db.transaction(async (tx) => {
      const accepted: ResumeRow[] = [];
      const rejected: UploadResult["rejected"] = [];
      // A share lock keeps the role from being deleted mid-upload, and a role already gone is a 404, not a foreign-key error.
      const [role] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.id, roleId)).for("share");
      if (!role) throw new HttpError(404, "NOT_FOUND", COPY.notFound);
      const inspected = files.map(inspectUpload);
      if (inspected.some((file) => file.ok)) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
      }
      const [existing] = await tx.select({ value: count() }).from(resumes).where(eq(resumes.ownerId, userId));
      let room = LIMITS.maxResumesPerAccount - (existing?.value ?? 0);
      for (const file of inspected) {
        if (!file.ok) {
          rejected.push({ fileName: file.fileName, message: file.message });
        } else if (room <= 0) {
          rejected.push({ fileName: file.fileName, message: COPY.resumeLimit });
        } else {
          const [row] = await tx
            .insert(resumes)
            .values({ roleId, ownerId: userId, fileName: file.fileName, mimeType: "application/pdf" })
            .returning();
          await tx.insert(resumeFiles).values({ resumeId: row!.id, bytes: file.bytes });
          accepted.push(row!);
          room--;
        }
      }
      return { accepted, rejected };
    });

  /** Queues processing for a stored resume; one that cannot be queued is marked failed instead of waiting forever. */
  const enqueue = async (row: ResumeRow): Promise<ResumeRow> => {
    try {
      await enqueueProcessResume(boss, row.id);
      return row;
    } catch (error) {
      console.error(`Could not enqueue resume ${row.id}:`, error);
      const [failed] = await db
        .update(resumes)
        .set({ status: "failed", failureReason: COPY.processingFailed })
        .where(eq(resumes.id, row.id))
        .returning();
      return failed ?? row;
    }
  };

  router.post("/:id/resumes", authorizeUpload, parseUpload, async (req: Request<RoleParams>, res: Response) => {
    const { accepted, rejected } = await storeFiles(req.user!.id, req.params.id, uploadedFiles(req));
    if (accepted.length === 0) {
      const message = rejected[0]?.message ?? COPY.noFilesUploaded;
      const body: UploadRejectedBody = { error: { code: "VALIDATION", message }, rejected };
      res.status(400).json(body);
      return;
    }
    const queued = await Promise.all(accepted.map(enqueue));
    const result: UploadResult = { uploaded: queued.map(toResumeDto), rejected };
    res.json(result);
  });

  return router;
};

/** The resume if the user may act on it, 404 (also for a malformed id) or 403 READ_ONLY otherwise. */
const loadResume = async (db: Db, user: { id: string; isGuest: boolean }, id: string, mode: "read" | "write"): Promise<ResumeRow> => {
  const [row] = isUuid(id) ? await db.select().from(resumes).where(eq(resumes.id, id)) : [];
  if (!row) throw new HttpError(404, "NOT_FOUND", COPY.notFound);
  await loadRole(db, user, row.roleId, mode);
  return row;
};

export const createResumesRouter = (db: Db): Router => {
  const router = Router();

  router.get("/:id", async (req, res) => {
    const resume = await loadResume(db, req.user!, req.params.id, "read");
    res.json(toResumeDto(resume));
  });

  router.get("/:id/file", async (req, res) => {
    const resume = await loadResume(db, req.user!, req.params.id, "read");
    const [file] = await db.select({ bytes: resumeFiles.bytes }).from(resumeFiles).where(eq(resumeFiles.resumeId, resume.id));
    if (!file) throw new HttpError(404, "NOT_FOUND", COPY.notFound);
    res.set({
      "Content-Type": resume.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": contentDisposition(resume.fileName),
      "Cache-Control": "private",
    });
    res.send(file.bytes);
  });

  router.delete("/:id", async (req, res) => {
    const resume = await loadResume(db, req.user!, req.params.id, "write");
    await db.delete(resumes).where(eq(resumes.id, resume.id));
    res.status(204).end();
  });

  return router;
};
