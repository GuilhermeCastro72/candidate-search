import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { AiQuotaError, chunks, createFakeProvider, resumeFiles, resumes, roles, users } from "@cs/core";
import type { AiProvider, Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadResumes } from "./makePdfs.js";
import { SeedQuotaError, seedDemo } from "./seed.js";

let db: Db;
const ai = createFakeProvider();

beforeEach(async () => {
  db = await resetTestDb();
});

afterAll(closeTestDb);

const demoRoles = () => db.select().from(roles).where(eq(roles.isDemo, true));

const chunkedResumeCount = async (): Promise<number> =>
  (await db.selectDistinct({ id: chunks.resumeId }).from(chunks)).length;

const rowCount = async (table: typeof resumes | typeof chunks | typeof resumeFiles | typeof users): Promise<number> => {
  const [row] = await db.select({ value: count() }).from(table);
  return row?.value ?? 0;
};

const expectFullDemoRole = async (): Promise<void> => {
  expect(await demoRoles()).toHaveLength(1);
  const rows = await db.select().from(resumes);
  expect(rows.map((row) => row.candidateName).sort()).toEqual(loadResumes().map((resume) => resume.name).sort());
  expect(rows.every((row) => row.status === "ready" && row.failureReason === null)).toBe(true);
  expect(await chunkedResumeCount()).toBe(rows.length);
};

/** The fake provider, out of quota once it has embedded `embeds` resumes. */
const quotaAfter = (embeds: number): AiProvider => {
  let used = 0;
  return {
    embed: (texts, kind) => {
      used += 1;
      if (used > embeds) return Promise.reject(new AiQuotaError());
      return ai.embed(texts, kind);
    },
    generateJson: (request) => ai.generateJson(request),
  };
};

describe("seedDemo", () => {
  it("creates a system user that cannot sign in, one demo role and 24 ready resumes", async () => {
    const result = await seedDemo({ db, ai });

    expect(result).toEqual({ processed: 24, total: 24, failed: [] });
    await expectFullDemoRole();
    const [system, ...others] = await db.select().from(users);
    expect(others).toEqual([]);
    expect(system).toMatchObject({ isSystem: true, isGuest: false, email: null, passwordHash: null });
    const [role] = await demoRoles();
    expect(role).toMatchObject({ title: "Senior Frontend Engineer", ownerId: system?.id });
  });

  it("creates nothing and calls no AI on a second run", async () => {
    await seedDemo({ db, ai });
    const before = [await rowCount(users), await rowCount(resumes), await rowCount(resumeFiles), await rowCount(chunks)];

    const result = await seedDemo({ db, ai: quotaAfter(0) });

    expect(result).toEqual({ processed: 0, total: 24, failed: [] });
    expect([await rowCount(users), await rowCount(resumes), await rowCount(resumeFiles), await rowCount(chunks)]).toEqual(
      before,
    );
  });

  it("stops on a quota error and finishes the rest on the next run", async () => {
    await expect(seedDemo({ db, ai: quotaAfter(5) })).rejects.toThrow(
      new SeedQuotaError(5, 24),
    );
    const statuses = (await db.select().from(resumes)).map((row) => row.status);
    expect(statuses.filter((status) => status === "ready")).toHaveLength(5);
    expect(statuses.filter((status) => status === "queued")).toHaveLength(19);

    const result = await seedDemo({ db, ai });

    expect(result).toEqual({ processed: 19, total: 24, failed: [] });
    await expectFullDemoRole();
  });

  it("finishes a resume that a killed run left in processing", async () => {
    await seedDemo({ db, ai });
    const [stuck] = await db.select().from(resumes).where(eq(resumes.fileName, "priya-raman.pdf"));
    await db.delete(chunks).where(eq(chunks.resumeId, stuck!.id));
    await db.update(resumes).set({ status: "processing", candidateName: null }).where(eq(resumes.id, stuck!.id));

    const result = await seedDemo({ db, ai });

    expect(result).toEqual({ processed: 1, total: 24, failed: [] });
    await expectFullDemoRole();
  });

  it("reports resumes that fail and retries them on the next run", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: AiProvider = {
      embed: () => Promise.reject(new Error("provider is down")),
      generateJson: (request) => ai.generateJson(request),
    };

    const failed = await seedDemo({ db, ai: broken });
    vi.restoreAllMocks();

    expect(failed.processed).toBe(0);
    expect(failed.failed).toHaveLength(24);
    expect((await seedDemo({ db, ai })).processed).toBe(24);
    await expectFullDemoRole();
  });

  it("creates one demo role when two seeds run at once", async () => {
    await Promise.all([seedDemo({ db, ai }), seedDemo({ db, ai })]);

    await expectFullDemoRole();
    expect(await rowCount(users)).toBe(1);
  });

  it("leaves other people's roles and resumes untouched", async () => {
    const [user] = await db.insert(users).values({ email: "someone@example.com" }).returning();
    const [role] = await db.insert(roles).values({ ownerId: user!.id, title: "Senior Frontend Engineer" }).returning();
    await db
      .insert(resumes)
      .values({ roleId: role!.id, ownerId: user!.id, fileName: "priya-raman.pdf", mimeType: "application/pdf" });
    const snapshot = async () => ({
      users: await db.select().from(users).where(eq(users.id, user!.id)),
      roles: await db.select().from(roles).where(eq(roles.ownerId, user!.id)),
      resumes: await db.select().from(resumes).where(eq(resumes.ownerId, user!.id)),
    });
    const before = await snapshot();

    await seedDemo({ db, ai });

    expect(await snapshot()).toEqual(before);
    expect(await rowCount(resumes)).toBe(25);
  });
});

describe("npm run seed", () => {
  const run = (env: Record<string, string>) =>
    promisify(execFile)(process.execPath, ["--import", "tsx", "main.ts"], {
      cwd: fileURLToPath(new URL(".", import.meta.url)),
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST, AI_PROVIDER: "fake", ...env },
    });

  it("exits non-zero with a clear message when the AI quota runs out", async () => {
    await expect(run({ FAKE_AI_QUOTA: "1" })).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining(
        "The AI quota ran out with 0 of 24 resumes ready. Run `npm run seed` again later to finish.",
      ),
    });
  });

  it("exits zero and says what it did", async () => {
    const { stdout } = await run({});

    expect(stdout).toContain("Demo role ready: 24 resumes, 24 processed in this run.");
  });
});
