import { createDb, getAiProvider } from "@cs/core";
import { SeedQuotaError, seedDemo } from "./seed.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const { db, pool } = createDb(databaseUrl);
try {
  const { total, processed, failed } = await seedDemo({ db, ai: getAiProvider(process.env) });
  if (failed.length === 0) {
    console.log(`Demo role ready: ${total} resumes, ${processed} processed in this run.`);
  } else {
    console.error(`Could not process ${failed.join(", ")}. Run \`npm run seed\` again to retry.`);
    process.exitCode = 1;
  }
} catch (error) {
  if (!(error instanceof SeedQuotaError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
