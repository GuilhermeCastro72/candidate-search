import { createFakeProvider, createQueue } from "@cs/core";
import type { Db } from "@cs/core";
import type { Express } from "express";
import { createApp } from "../app.js";
import { loadConfig } from "../config.js";
import type { Config } from "../config.js";

export const testConfig = (env: Record<string, string> = {}): Config =>
  loadConfig({ NODE_ENV: "test", DATABASE_URL: process.env.DATABASE_URL_TEST, ...env });

export const buildTestApp = (db: Db): Express => {
  const config = testConfig();
  return createApp({ db, ai: createFakeProvider(), boss: createQueue(config.databaseUrl), config });
};
