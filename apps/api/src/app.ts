import express from "express";
import type { Express } from "express";
import { createErrorHandler, notFoundHandler } from "./errors.js";

export const createApp = (): Express => {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json());

  const api = express.Router();
  api.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  api.use(notFoundHandler);
  app.use("/api", api);

  app.use(createErrorHandler());
  return app;
};
