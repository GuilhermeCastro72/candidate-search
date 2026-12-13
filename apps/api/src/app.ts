import type { AiProvider, Db, PgBoss } from "@cs/core";
import express from "express";
import type { Express } from "express";
import { createAuthRouter } from "./auth/routes.js";
import { createRequireUser } from "./auth/requireUser.js";
import { createSessionMiddleware } from "./auth/session.js";
import type { Config } from "./config.js";
import { createErrorHandler, notFoundHandler } from "./errors.js";
import { createResumesRouter, createRoleResumesRouter } from "./resumes/routes.js";
import { createRolesRouter } from "./roles/routes.js";

export type AppDeps = { db: Db; ai: AiProvider; boss: PgBoss; config: Config };

export const createApp = ({ db, boss, config }: AppDeps): Express => {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json());
  app.use(createSessionMiddleware(db, config));

  const api = express.Router();
  api.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  api.use("/auth", createAuthRouter(db));
  const requireUser = createRequireUser(db);
  api.use("/resumes", requireUser, createResumesRouter(db));
  api.use("/roles", requireUser, createRolesRouter(db), createRoleResumesRouter(db, boss));
  api.use(notFoundHandler);
  app.use("/api", api);

  app.use(createErrorHandler());
  return app;
};
