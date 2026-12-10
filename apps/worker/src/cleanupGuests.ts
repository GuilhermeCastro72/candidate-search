import { users } from "@cs/core";
import type { Db } from "@cs/core";
import { LIMITS } from "@cs/shared";
import { and, eq, lt } from "drizzle-orm";

/** Deletes guests older than the TTL; their roles, resumes, chunks and chats go with them. Returns how many. */
export const cleanupGuests = async (db: Db): Promise<number> => {
  const cutoff = new Date(Date.now() - LIMITS.guestTtlHours * 60 * 60 * 1000);
  const deleted = await db
    .delete(users)
    .where(and(eq(users.isGuest, true), lt(users.createdAt, cutoff)))
    .returning({ id: users.id });
  return deleted.length;
};
