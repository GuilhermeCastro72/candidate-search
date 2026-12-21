import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootEnv = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

if (!process.env.DATABASE_URL_TEST) {
  throw new Error("DATABASE_URL_TEST is not set. Copy .env.example to .env or export it; tests never use DATABASE_URL.");
}

export default defineConfig({
  test: { fileParallelism: false, testTimeout: 60_000, hookTimeout: 15_000 },
});
