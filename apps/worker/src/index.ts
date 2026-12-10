import { createDb, getAiProvider } from "@cs/core";
import { createQueue } from "./queue.js";
import { startWorker } from "./worker.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const { db, pool } = createDb(databaseUrl);
const boss = createQueue(databaseUrl);

let stopping = false;
const shutdown = async (signal: string): Promise<void> => {
  if (stopping) return;
  stopping = true;
  console.log(`Received ${signal}, stopping worker`);
  try {
    await boss.stop();
    await pool.end();
  } catch (error) {
    console.error("Shutdown failed:", error);
    process.exitCode = 1;
  }
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await boss.start();
await startWorker({ db, ai: getAiProvider(process.env), boss });
console.log("Worker started");
