import { sessions, users } from "@cs/core";
import type { Db } from "@cs/core";
import { LIMITS } from "@cs/shared";
import { and, eq, inArray, lt, sql } from "drizzle-orm";

/**
 * Deletes guests older than the TTL, plus their login sessions; their roles, resumes, chunks and chats
 * go with them through foreign keys. Returns how many guests were removed.
 */
export const cleanupGuests = async (db: Db, now: Date = new Date()): Promise<number> => {
  const cutoff = new Date(now.getTime() - LIMITS.guestTtlHours * 60 * 60 * 1000);
  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(users)
      .where(and(eq(users.isGuest, true), lt(users.createdAt, cutoff)))
      .returning({ id: users.id });
    if (deleted.length === 0) return 0;
    // express-session keeps the signed-in user id inside the session JSON.
    await tx.delete(sessions).where(
      inArray(
        sql<string>`${sessions.sess}->>'userId'`,
        deleted.map((user) => user.id),
      ),
    );
    return deleted.length;
  });
};
