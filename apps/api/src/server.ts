import { PROCESS_RESUME_QUEUE_OPTIONS, QUEUE, createDb, createQueue, getAiProvider } from "@cs/core";
import { startWorker } from "worker/worker";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig(process.env);
const { db, pool } = createDb(config.databaseUrl);
const boss = createQueue(config.databaseUrl);
const ai = getAiProvider(process.env);

await boss.start();
// Uploads enqueue jobs even when no worker runs here; creating a queue that already exists is a no-op.
await boss.createQueue(QUEUE.processResume, PROCESS_RESUME_QUEUE_OPTIONS);
if (config.runWorkerInProcess) await startWorker({ db, ai, boss });

const server = createApp({ db, ai, boss, config }).listen(config.port, () => {
  console.log(`API listening on port ${config.port}${config.runWorkerInProcess ? " with the worker in process" : ""}`);
});

let stopping = false;
const shutdown = async (signal: string): Promise<void> => {
  if (stopping) return;
  stopping = true;
  console.log(`Received ${signal}, stopping API`);
  try {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await boss.stop();
    await pool.end();
  } catch (error) {
    console.error("Shutdown failed:", error);
    process.exitCode = 1;
  }
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
