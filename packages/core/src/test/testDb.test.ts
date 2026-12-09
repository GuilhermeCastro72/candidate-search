import { afterEach, describe, expect, it } from "vitest";
import { resetTestDb } from "./testDb.js";

const original = { dev: process.env.DATABASE_URL, test: process.env.DATABASE_URL_TEST };

const restore = (name: string, value: string | undefined) => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};

afterEach(() => {
  restore("DATABASE_URL", original.dev);
  restore("DATABASE_URL_TEST", original.test);
});

describe("resetTestDb", () => {
  it("refuses to truncate the dev database", async () => {
    process.env.DATABASE_URL = "postgres://postgres:postgres@localhost:5432/candidate_search";
    process.env.DATABASE_URL_TEST = process.env.DATABASE_URL;

    await expect(resetTestDb()).rejects.toThrow("DATABASE_URL_TEST points at the dev database; refusing to truncate it.");
  });
});
