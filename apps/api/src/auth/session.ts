import type { Db } from "@cs/core";
import connectPgSimple from "connect-pg-simple";
import type { Request, RequestHandler } from "express";
import session from "express-session";
import type { Config } from "../config.js";

declare module "express-session" {
  interface SessionData {
    userId: string;
  }
}

export const SESSION_COOKIE_NAME = "connect.sid";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const createSessionMiddleware = (db: Db, config: Config): RequestHandler => {
  const PgStore = connectPgSimple(session);
  return session({
    store: new PgStore({ pool: db.$client, tableName: "sessions", createTableIfMissing: false }),
    name: SESSION_COOKIE_NAME,
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", secure: config.isProduction, maxAge: WEEK_MS },
  });
};

/** Replaces the session id before logging in, so a session id planted beforehand never becomes authenticated. */
export const startSession = async (req: Request, userId: string): Promise<void> => {
  await new Promise<void>((resolve, reject) => req.session.regenerate((error) => (error ? reject(error) : resolve())));
  req.session.userId = userId;
  await new Promise<void>((resolve, reject) => req.session.save((error) => (error ? reject(error) : resolve())));
};

export const endSession = (req: Request): Promise<void> =>
  new Promise((resolve, reject) => req.session.destroy((error) => (error ? reject(error) : resolve())));
