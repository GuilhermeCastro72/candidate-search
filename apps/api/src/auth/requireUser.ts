import { users } from "@cs/core";
import type { Db } from "@cs/core";
import { COPY } from "@cs/shared";
import type { AuthUser } from "@cs/shared";
import { eq } from "drizzle-orm";
import type { Request, RequestHandler } from "express";
import { HttpError } from "../errors.js";
import { endSession } from "./session.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: { id: string; isGuest: boolean };
    }
  }
}

/**
 * The signed-in user, or null. A session whose user row is gone (a guest removed by cleanup,
 * say) is destroyed, so a stale cookie stops working instead of failing later on foreign keys.
 */
export const findSessionUser = async (db: Db, req: Request): Promise<AuthUser | null> => {
  const { userId } = req.session;
  if (!userId) return null;
  const [user] = await db
    .select({ id: users.id, email: users.email, isGuest: users.isGuest })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) {
    await endSession(req);
    return null;
  }
  return user;
};

export const createRequireUser =
  (db: Db): RequestHandler =>
  async (req, _res, next) => {
    const user = await findSessionUser(db, req);
    if (!user) throw new HttpError(401, "UNAUTHENTICATED", COPY.unauthenticated);
    req.user = { id: user.id, isGuest: user.isGuest };
    next();
  };
