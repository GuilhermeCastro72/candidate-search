import { users } from "@cs/core";
import type { Db } from "@cs/core";
import { COPY } from "@cs/shared";
import type { AuthUser } from "@cs/shared";
import { eq, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../errors.js";
import { hashPassword, passwordSchema, verifyPassword } from "./password.js";
import { findSessionUser } from "./requireUser.js";
import { endSession, startSession } from "./session.js";

const SESSION_COOKIE = "connect.sid";

const email = z.string({ error: COPY.invalidEmail }).trim().toLowerCase().pipe(z.email(COPY.invalidEmail));

const signupBody = z.object({ email, password: passwordSchema }, { error: COPY.invalidBody });
const loginBody = z.object(
  { email, password: z.string({ error: COPY.passwordRequired }).min(1, COPY.passwordRequired).max(1024, COPY.invalidBody) },
  { error: COPY.invalidBody },
);

const parseBody = <T extends z.ZodType>(schema: T, body: unknown): z.infer<T> => {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION", parsed.error.issues[0]?.message ?? COPY.invalidBody);
  return parsed.data;
};

export const createAuthRouter = (db: Db): Router => {
  const router = Router();

  router.post("/signup", async (req, res) => {
    const body = parseBody(signupBody, req.body);
    const passwordHash = await hashPassword(body.password);
    // The unique index is on lower(email), so a conflict here means the address is already registered.
    const [user] = await db
      .insert(users)
      .values({ email: body.email, passwordHash })
      .onConflictDoNothing()
      .returning({ id: users.id, email: users.email, isGuest: users.isGuest });
    if (!user) throw new HttpError(409, "EMAIL_TAKEN", COPY.emailTaken);
    await startSession(req, user.id);
    res.status(201).json({ user });
  });

  router.post("/login", async (req, res) => {
    const body = parseBody(loginBody, req.body);
    const [found] = await db
      .select({ id: users.id, email: users.email, isGuest: users.isGuest, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(sql`lower(${users.email})`, body.email));
    const valid = await verifyPassword(body.password, found?.passwordHash ?? null);
    if (!found || !valid) throw new HttpError(401, "INVALID_CREDENTIALS", COPY.invalidCredentials);
    await startSession(req, found.id);
    const user: AuthUser = { id: found.id, email: found.email, isGuest: found.isGuest };
    res.json({ user });
  });

  router.post("/guest", async (req, res) => {
    const [user] = await db
      .insert(users)
      .values({ isGuest: true })
      .returning({ id: users.id, email: users.email, isGuest: users.isGuest });
    if (!user) throw new Error("Guest insert returned no row");
    await startSession(req, user.id);
    res.status(201).json({ user });
  });

  router.post("/logout", async (req, res) => {
    await endSession(req);
    res.clearCookie(SESSION_COOKIE).status(204).end();
  });

  router.get("/me", async (req, res) => {
    res.json({ user: await findSessionUser(db, req) });
  });

  return router;
};
