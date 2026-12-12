import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const DATABASE_URL = "postgres://localhost/db";

describe("loadConfig", () => {
  it("falls back to a dev session secret outside production", () => {
    const config = loadConfig({ DATABASE_URL });
    expect(config.sessionSecret.length).toBeGreaterThan(0);
    expect(config.isProduction).toBe(false);
  });

  it("requires SESSION_SECRET in production", () => {
    expect(() => loadConfig({ NODE_ENV: "production", DATABASE_URL })).toThrow(/SESSION_SECRET/);
  });

  it("treats an empty SESSION_SECRET as unset", () => {
    expect(() => loadConfig({ NODE_ENV: "production", DATABASE_URL, SESSION_SECRET: "" })).toThrow(/SESSION_SECRET/);
  });

  it("uses the given secret in production", () => {
    const config = loadConfig({ NODE_ENV: "production", DATABASE_URL, SESSION_SECRET: "s3cret" });
    expect(config).toMatchObject({ isProduction: true, sessionSecret: "s3cret" });
  });

  it("requires DATABASE_URL", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it("defaults the port and parses PORT", () => {
    expect(loadConfig({ DATABASE_URL }).port).toBe(3000);
    expect(loadConfig({ DATABASE_URL, PORT: "8080" }).port).toBe(8080);
  });

  it("rejects a PORT that is not a port number", () => {
    expect(() => loadConfig({ DATABASE_URL, PORT: "abc" })).toThrow(/PORT/);
  });

  it("runs the worker in process only when RUN_WORKER_IN_PROCESS is true", () => {
    expect(loadConfig({ DATABASE_URL }).runWorkerInProcess).toBe(false);
    expect(loadConfig({ DATABASE_URL, RUN_WORKER_IN_PROCESS: "" }).runWorkerInProcess).toBe(false);
    expect(loadConfig({ DATABASE_URL, RUN_WORKER_IN_PROCESS: "true" }).runWorkerInProcess).toBe(true);
  });
});
