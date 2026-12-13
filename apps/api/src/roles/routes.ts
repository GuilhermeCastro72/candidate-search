import { resumes, roles } from "@cs/core";
import type { Db } from "@cs/core";
import { COPY } from "@cs/shared";
import type { RoleDto } from "@cs/shared";
import { desc, eq, or, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { canWrite, loadRole } from "../access.js";
import { HttpError } from "../errors.js";
import { parseBody } from "../validation.js";

const MAX_TITLE_LENGTH = 120;

const createRoleBody = z.object(
  {
    title: z
      .string({ error: COPY.roleTitleRequired })
      .trim()
      .min(1, COPY.roleTitleRequired)
      .max(MAX_TITLE_LENGTH, COPY.roleTitleTooLong),
  },
  { error: COPY.invalidBody },
);

export const createRolesRouter = (db: Db): Router => {
  const router = Router();

  router.get("/", async (req, res) => {
    const user = req.user!;
    // Drizzle drops the table qualifier in a single-table select, and a bare "id" would bind to resumes inside the subquery.
    const resumeCount = sql<number>`(select count(*) from ${resumes} where ${resumes.roleId} = "roles"."id")::int`;
    const rows = await db
      .select({ id: roles.id, title: roles.title, isDemo: roles.isDemo, ownerId: roles.ownerId, resumeCount })
      .from(roles)
      .where(or(eq(roles.ownerId, user.id), eq(roles.isDemo, true)))
      .orderBy(desc(roles.isDemo), desc(roles.createdAt), desc(roles.id));
    const dtos: RoleDto[] = rows.map((row) => ({
      id: row.id,
      title: row.title,
      isDemo: row.isDemo,
      resumeCount: row.resumeCount,
      readOnly: !canWrite(user, row),
    }));
    res.json(dtos);
  });

  router.post("/", async (req, res) => {
    const user = req.user!;
    if (user.isGuest) throw new HttpError(403, "GUEST_FORBIDDEN", COPY.guestsCannotCreate);
    const { title } = parseBody(createRoleBody, req.body);
    const [role] = await db.insert(roles).values({ ownerId: user.id, title }).returning();
    const dto: RoleDto = { id: role!.id, title: role!.title, isDemo: false, resumeCount: 0, readOnly: false };
    res.status(201).json(dto);
  });

  router.delete("/:id", async (req, res) => {
    const role = await loadRole(db, req.user!, req.params.id, "write");
    await db.delete(roles).where(eq(roles.id, role.id));
    res.status(204).end();
  });

  return router;
};
