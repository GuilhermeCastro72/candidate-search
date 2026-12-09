import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const migrationsFolder = fileURLToPath(new URL("./migrations", import.meta.url));
const urls = [process.env.DATABASE_URL, process.env.DATABASE_URL_TEST].filter((url): url is string => Boolean(url));

if (urls.length === 0) {
  throw new Error("Neither DATABASE_URL nor DATABASE_URL_TEST is set; nothing to migrate.");
}

for (const url of urls) {
  const pool = new Pool({ connectionString: url });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
  } finally {
    await pool.end();
  }
  console.log(`Migrated ${new URL(url).pathname.slice(1)}`);
}
