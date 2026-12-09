import { sql } from "drizzle-orm";
import type { Pool } from "pg";
import { createDb } from "../db/client.js";
import type { Db } from "../db/client.js";

const TABLES = ["users", "roles", "resumes", "resume_files", "chunks", "chats", "messages", "sessions"];

let connection: { db: Db; pool: Pool } | undefined;

const connect = () => {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error("DATABASE_URL_TEST is not set; tests truncate tables, so they never use DATABASE_URL.");
  if (url === process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL_TEST points at the dev database; refusing to truncate it.");
  }
  connection ??= createDb(url);
  return connection;
};

export const resetTestDb = async (): Promise<Db> => {
  const { db } = connect();
  await db.execute(sql.raw(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`));
  return db;
};

export const closeTestDb = async (): Promise<void> => {
  await connection?.pool.end();
  connection = undefined;
};
