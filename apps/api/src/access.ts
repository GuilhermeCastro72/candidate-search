import { roles } from "@cs/core";
import type { Db } from "@cs/core";
import { COPY } from "@cs/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { HttpError } from "./errors.js";

type Actor = { id: string; isGuest: boolean };
type Guarded = { ownerId: string; isDemo: boolean };

export const canRead = (user: Actor, role: Guarded): boolean => role.isDemo || role.ownerId === user.id;

export const canWrite = (user: Actor, role: Guarded): boolean => !role.isDemo && role.ownerId === user.id;

const uuid = z.guid();

/** True for a well-formed UUID, so a malformed route parameter is a 404 instead of a Postgres error. */
export const isUuid = (value: string): boolean => uuid.safeParse(value).success;

/**
 * Loads a role the user may read (404 otherwise, so existence is not leaked), and for "write"
 * also requires write access (403 READ_ONLY on a role they can see but not change).
 */
export const loadRole = async (db: Db, user: Actor, roleId: string, mode: "read" | "write") => {
  const notFound = new HttpError(404, "NOT_FOUND", COPY.notFound);
  if (!isUuid(roleId)) throw notFound;
  const [role] = await db.select().from(roles).where(eq(roles.id, roleId));
  if (!role || !canRead(user, role)) throw notFound;
  if (mode === "write" && !canWrite(user, role)) throw new HttpError(403, "READ_ONLY", COPY.readOnly);
  return role;
};
