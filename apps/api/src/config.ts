import { z } from "zod";

// Only used when NODE_ENV is not production, so a missing secret there fails fast instead.
const DEV_SESSION_SECRET = "dev-only-session-secret";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  RUN_WORKER_IN_PROCESS: z.string().optional(),
});

export type Config = {
  databaseUrl: string;
  sessionSecret: string;
  isProduction: boolean;
  port: number;
  runWorkerInProcess: boolean;
};

export const loadConfig = (env: Record<string, string | undefined>): Config => {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid environment: ${problems.join("; ")}`);
  }
  const { NODE_ENV, DATABASE_URL, PORT, RUN_WORKER_IN_PROCESS } = parsed.data;
  const isProduction = NODE_ENV === "production";
  const sessionSecret = parsed.data.SESSION_SECRET || (isProduction ? undefined : DEV_SESSION_SECRET);
  if (!sessionSecret) throw new Error("Invalid environment: SESSION_SECRET must be set in production");
  return {
    databaseUrl: DATABASE_URL,
    sessionSecret,
    isProduction,
    port: PORT,
    runWorkerInProcess: RUN_WORKER_IN_PROCESS === "true",
  };
};
