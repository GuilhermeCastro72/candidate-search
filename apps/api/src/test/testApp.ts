import { PROCESS_RESUME_QUEUE_OPTIONS, QUEUE, createFakeProvider, createQueue } from "@cs/core";
import type { Db, PgBoss } from "@cs/core";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../app.js";
import { loadConfig } from "../config.js";
import type { Config } from "../config.js";

export const testConfig = (env: Record<string, string> = {}): Config =>
  loadConfig({ NODE_ENV: "test", DATABASE_URL: process.env.DATABASE_URL_TEST, ...env });

export const buildTestApp = (db: Db, boss: PgBoss = createQueue(testConfig().databaseUrl)): Express =>
  createApp({ db, ai: createFakeProvider(), boss, config: testConfig() });

/** A started queue with an empty process-resume queue and no worker, so enqueued jobs stay queued. */
export const startTestBoss = async (): Promise<PgBoss> => {
  const boss = createQueue(testConfig().databaseUrl);
  await boss.start();
  await boss.deleteQueue(QUEUE.processResume);
  await boss.createQueue(QUEUE.processResume, PROCESS_RESUME_QUEUE_OPTIONS);
  return boss;
};

export const signedUpAgent = async (app: Express, email = "ada@example.com") => {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/signup").send({ email, password: "correct horse" });
  return { agent, userId: response.body.user.id as string };
};

export const guestAgent = async (app: Express) => {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/guest");
  return { agent, userId: response.body.user.id as string };
};
