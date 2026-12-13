import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootEnv = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

if (!process.env.DATABASE_URL_TEST) {
  throw new Error("DATABASE_URL_TEST is not set. Copy .env.example to .env or export it; tests never use DATABASE_URL.");
}

export default defineConfig({
  // Database tests share one Postgres; a slow CI runner can push a sound test past the 5 s default.
  test: { fileParallelism: false, restoreMocks: true, unstubEnvs: true, testTimeout: 15_000, hookTimeout: 15_000 },
});
