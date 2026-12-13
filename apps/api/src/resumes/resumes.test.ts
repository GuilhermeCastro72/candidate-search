import { PROCESS_RESUME_QUEUE_OPTIONS, QUEUE, resumeFiles, resumes, roles, users } from "@cs/core";
import type { Db, PgBoss } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { COPY, LIMITS } from "@cs/shared";
import type { ResumeDto, UploadResult } from "@cs/shared";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import type { Agent } from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pdfBytes } from "../test/pdfs.js";
import { buildTestApp, guestAgent, signedUpAgent, startTestBoss } from "../test/testApp.js";

let db: Db;
let boss: PgBoss;
let app: ReturnType<typeof buildTestApp>;

beforeEach(async () => {
  db = await resetTestDb();
  boss = await startTestBoss();
  app = buildTestApp(db, boss);
});

afterEach(async () => {
  await boss.stop();
});

afterAll(closeTestDb);

type Upload = { name: string; bytes: Buffer };

const upload = (agent: Agent, roleId: string, files: Upload[]) => {
  const req = agent.post(`/api/roles/${roleId}/resumes`);
  for (const file of files) req.attach("files", file.bytes, file.name);
  return req;
};

const pdf = (name: string): Upload => ({ name, bytes: pdfBytes(name) });

const createRole = async (agent: Agent, title = "Engineer"): Promise<string> =>
  (await agent.post("/api/roles").send({ title })).body.id as string;

const queuedJobs = async (): Promise<string[]> => {
  const result = await db.execute(sql`select data from pgboss.job where name = ${QUEUE.processResume}`);
  return result.rows.map((row) => (row.data as { resumeId: string }).resumeId);
};

/** Fills an account with resumes straight in the database, so cap tests skip 50 uploads. */
const seedResumes = async (roleId: string, ownerId: string, count: number): Promise<void> => {
  if (count === 0) return;
  await db
    .insert(resumes)
    .values(Array.from({ length: count }, (_, i) => ({ roleId, ownerId, fileName: `seed-${i}.pdf`, mimeType: "application/pdf" })));
};

/** Waits until some backend is blocked on a lock while running a query containing `fragment`. */
const waitForBlockedQuery = async (fragment: string, waitEvent?: string): Promise<void> => {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const result = await db.execute(
      sql`select query, wait_event from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
    );
    const blocked = result.rows.some(
      (row) => String(row.query).includes(fragment) && (waitEvent === undefined || row.wait_event === waitEvent),
    );
    if (blocked) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`No backend blocked on a lock while running ${fragment}`);
};

const seedDemoRole = async () => {
  const [system] = await db.insert(users).values({ isSystem: true }).returning();
  const [role] = await db.insert(roles).values({ ownerId: system!.id, title: "Demo", isDemo: true }).returning();
  return role!.id;
};

describe("POST /api/roles/:id/resumes", () => {
  it("stores each PDF as a queued resume and enqueues a process-resume job per resume", async () => {
    const { agent, userId } = await signedUpAgent(app);
    const roleId = await createRole(agent);

    const response = await upload(agent, roleId, [pdf("ada.pdf"), pdf("grace.pdf")]);
    expect(response.status).toBe(200);
    const result = response.body as UploadResult;
    expect(result.rejected).toEqual([]);
    expect(result.uploaded).toEqual([
      { id: expect.any(String), roleId, fileName: "ada.pdf", candidateName: null, status: "queued", failureReason: null, pageCount: null },
      { id: expect.any(String), roleId, fileName: "grace.pdf", candidateName: null, status: "queued", failureReason: null, pageCount: null },
    ]);

    const ids = result.uploaded.map((resume) => resume.id);
    expect((await queuedJobs()).sort()).toEqual([...ids].sort());
    const rows = await db.select().from(resumes);
    expect(rows.every((row) => row.ownerId === userId && row.mimeType === "application/pdf")).toBe(true);
    const files = await db.select().from(resumeFiles);
    expect(files.map((file) => file.bytes.subarray(0, 5).toString())).toEqual(["%PDF-", "%PDF-"]);
  });

  it("rejects a text file named .pdf but still uploads the real PDF in the same batch", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    const response = await upload(agent, roleId, [{ name: "fake.pdf", bytes: Buffer.from("plain text") }, pdf("real.pdf")]);
    expect(response.status).toBe(200);
    expect(response.body.rejected).toEqual([{ fileName: "fake.pdf", message: COPY.onlyPdf }]);
    expect(response.body.uploaded.map((resume: ResumeDto) => resume.fileName)).toEqual(["real.pdf"]);
    expect(await queuedJobs()).toHaveLength(1);
  });

  it("rejects a 6 MB PDF on its own without failing the batch", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    const big = Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(6 * 1024 * 1024)]).subarray(0, 6 * 1024 * 1024);
    const response = await upload(agent, roleId, [{ name: "big.pdf", bytes: big }, pdf("small.pdf")]);
    expect(response.status).toBe(200);
    expect(response.body.rejected).toEqual([{ fileName: "big.pdf", message: COPY.fileTooLarge }]);
    expect(response.body.uploaded).toHaveLength(1);
  });

  it("answers 400 with the reasons when every file is rejected", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    const response = await upload(agent, roleId, [{ name: "a.pdf", bytes: Buffer.from("nope") }]);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION", message: COPY.onlyPdf },
      rejected: [{ fileName: "a.pdf", message: COPY.onlyPdf }],
    });
    expect(await db.select().from(resumes)).toHaveLength(0);
  });

  it("rejects the files past the account cap and uploads those that fit", async () => {
    const { agent, userId } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    await seedResumes(roleId, userId, LIMITS.maxResumesPerAccount - 1);
    const response = await upload(agent, roleId, [pdf("one.pdf"), pdf("two.pdf")]);
    expect(response.status).toBe(200);
    expect(response.body.uploaded.map((resume: ResumeDto) => resume.fileName)).toEqual(["one.pdf"]);
    expect(response.body.rejected).toEqual([{ fileName: "two.pdf", message: COPY.resumeLimit }]);
  });

  it("answers 400 with the cap message when the account is already full", async () => {
    const { agent, userId } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    await seedResumes(roleId, userId, LIMITS.maxResumesPerAccount);
    const response = await upload(agent, roleId, [pdf("late.pdf")]);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(COPY.resumeLimit);
    expect(await db.select().from(resumes)).toHaveLength(LIMITS.maxResumesPerAccount);
  });

  it("counts resumes across all of the user's roles toward the cap", async () => {
    const { agent, userId } = await signedUpAgent(app);
    const first = await createRole(agent, "First");
    const second = await createRole(agent, "Second");
    await seedResumes(first, userId, LIMITS.maxResumesPerAccount);
    expect((await upload(agent, second, [pdf("late.pdf")])).status).toBe(400);
  });

  it("holds the cap when uploads run in parallel", async () => {
    const { agent, userId } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    await seedResumes(roleId, userId, LIMITS.maxResumesPerAccount - 1);
    // Slows each insert so that, without the lock, every upload counts the account before any of them inserts.
    await db.execute(sql`drop trigger if exists slow_resume_insert on resumes`);
    await db.execute(sql`drop function if exists slow_resume_insert()`);
    await db.execute(sql`create or replace function slow_resume_insert() returns trigger language plpgsql as $$ begin perform pg_sleep(0.1); return new; end $$`);
    await db.execute(sql`create trigger slow_resume_insert before insert on resumes for each row execute function slow_resume_insert()`);

    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, i) => upload(agent, roleId, [pdf(`parallel-${i}.pdf`)])),
    ).finally(async () => {
      await db.execute(sql`drop trigger if exists slow_resume_insert on resumes`);
      await db.execute(sql`drop function if exists slow_resume_insert()`);
    });

    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
    expect(responses.filter((response) => response.status === 400)).toHaveLength(4);
    expect(await db.select().from(resumes)).toHaveLength(LIMITS.maxResumesPerAccount);
  }, 20_000);

  it("never stores the client's content type or path-bearing file name", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    const response = await agent
      .post(`/api/roles/${roleId}/resumes`)
      .attach("files", pdfBytes("x"), { filename: "..\\..\\etc/evil\r\n.pdf", contentType: "text/html" });
    expect(response.body.uploaded[0].fileName).toBe("evil.pdf");
    const [row] = await db.select().from(resumes);
    expect(row).toMatchObject({ fileName: "evil.pdf", mimeType: "application/pdf" });
  });

  it("marks a resume failed, and still returns it, when its job cannot be enqueued", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    // With the queue gone, pg-boss really refuses the job.
    await boss.deleteQueue(QUEUE.processResume);
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await upload(agent, roleId, [pdf("a.pdf")]);
      expect(response.status).toBe(200);
      const [only] = response.body.uploaded as ResumeDto[];
      expect(only).toMatchObject({ fileName: "a.pdf", status: "failed", failureReason: COPY.processingFailed });
      const [row] = await db.select().from(resumes).where(eq(resumes.id, only!.id));
      expect(row).toMatchObject({ status: "failed", failureReason: COPY.processingFailed });
    } finally {
      await boss.createQueue(QUEUE.processResume, PROCESS_RESUME_QUEUE_OPTIONS);
    }
    expect(await queuedJobs()).toEqual([]);
  });

  it("answers 404, not a foreign-key 500, when the role is deleted while the upload waits", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    let pending: Promise<request.Response> | undefined;

    await db.transaction(async (tx) => {
      // Holds the role row's delete lock, so the upload's transaction has to wait for it.
      await tx.delete(roles).where(eq(roles.id, roleId));
      pending = Promise.resolve(upload(agent, roleId, [pdf("a.pdf")]));
      await waitForBlockedQuery("for share");
    });

    const response = await pending!;
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(await db.select().from(resumes)).toHaveLength(0);
  });

  it("holds a role delete back until an upload in flight has committed", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    // The test's transaction owns advisory lock 424242; the trigger parks each insert until it is released.
    await db.execute(sql`drop trigger if exists park_resume_insert on resumes`);
    await db.execute(sql`drop function if exists park_resume_insert()`);
    await db.execute(sql`create function park_resume_insert() returns trigger language plpgsql as $$ begin perform pg_advisory_lock(424242); perform pg_advisory_unlock(424242); return new; end $$`);
    await db.execute(sql`create trigger park_resume_insert before insert on resumes for each row execute function park_resume_insert()`);

    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let held!: () => void;
    const holding = new Promise<void>((resolve) => (held = resolve));
    const holder = db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(424242)`);
      held();
      await released;
    });

    try {
      await holding;
      const uploading = Promise.resolve(upload(agent, roleId, [pdf("a.pdf")]));
      await waitForBlockedQuery(`insert into "resumes"`, "advisory");
      const deleting = db.delete(roles).where(eq(roles.id, roleId));
      const deleted = Promise.resolve(deleting);
      // Blocked behind the upload's share lock, or (without the lock) already finished.
      await Promise.race([waitForBlockedQuery('delete from "roles"'), deleted]);
      release();
      await holder;

      const response = await uploading;
      await deleted;
      expect(response.status).toBe(200);
      expect(response.body.uploaded).toHaveLength(1);
      expect(await db.select().from(roles)).toHaveLength(0);
    } finally {
      release();
      await holder;
      await db.execute(sql`drop trigger if exists park_resume_insert on resumes`);
      await db.execute(sql`drop function if exists park_resume_insert()`);
    }
  }, 20_000);

  it("never lets a guest upload: 403 READ_ONLY on a demo role, 404 elsewhere", async () => {
    const { agent: owner } = await signedUpAgent(app);
    const ownRole = await createRole(owner);
    const demoRole = await seedDemoRole();
    const { agent: guest } = await guestAgent(app);

    const demo = await upload(guest, demoRole, [pdf("a.pdf")]);
    expect(demo.status).toBe(403);
    expect(demo.body.error.code).toBe("READ_ONLY");
    expect((await upload(guest, ownRole, [pdf("a.pdf")])).status).toBe(404);
    expect(await db.select().from(resumes)).toHaveLength(0);
  });

  it("refuses a guest even on a role it somehow owns", async () => {
    const { agent, userId } = await guestAgent(app);
    const [role] = await db.insert(roles).values({ ownerId: userId, title: "Odd" }).returning();
    const response = await upload(agent, role!.id, [pdf("a.pdf")]);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("GUEST_FORBIDDEN");
  });

  it("answers 403 READ_ONLY to a signed-in user uploading to a demo role", async () => {
    const { agent } = await signedUpAgent(app);
    const response = await upload(agent, await seedDemoRole(), [pdf("a.pdf")]);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("READ_ONLY");
  });

  it("answers 404 for another user's role, and for ids that are not UUIDs", async () => {
    const { agent } = await signedUpAgent(app);
    const { agent: other } = await signedUpAgent(app, "grace@example.com");
    const roleId = await createRole(agent);
    expect((await upload(other, roleId, [pdf("a.pdf")])).status).toBe(404);
    expect((await upload(agent, "not-a-uuid", [pdf("a.pdf")])).status).toBe(404);
  });

  it("answers 400 VALIDATION when no files are sent", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    const response = await agent.post(`/api/roles/${roleId}/resumes`).field("note", "x");
    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({ code: "VALIDATION", message: COPY.noFilesUploaded });
  });

  it("requires a session", async () => {
    expect((await request(app).post(`/api/roles/${"0".repeat(8)}-0000-0000-0000-${"0".repeat(12)}/resumes`)).status).toBe(401);
  });
});

describe("GET /api/roles/:id/resumes", () => {
  it("lists the role's resumes in upload order", async () => {
    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    const other = await createRole(agent, "Other");
    await upload(agent, roleId, [pdf("a.pdf")]);
    await upload(agent, roleId, [pdf("b.pdf")]);
    await upload(agent, other, [pdf("c.pdf")]);

    const response = await agent.get(`/api/roles/${roleId}/resumes`);
    expect(response.status).toBe(200);
    expect(response.body.map((resume: ResumeDto) => resume.fileName)).toEqual(["a.pdf", "b.pdf"]);
    expect(response.body[0]).toEqual({
      id: expect.any(String),
      roleId,
      fileName: "a.pdf",
      candidateName: null,
      status: "queued",
      failureReason: null,
      pageCount: null,
    });
  });

  it("lets anyone read a demo role's resumes, and hides other users' roles", async () => {
    const demoRole = await seedDemoRole();
    const [system] = await db.select().from(users).where(eq(users.isSystem, true));
    await seedResumes(demoRole, system!.id, 2);
    const { agent: guest } = await guestAgent(app);
    expect((await guest.get(`/api/roles/${demoRole}/resumes`)).body).toHaveLength(2);

    const { agent } = await signedUpAgent(app);
    const roleId = await createRole(agent);
    expect((await guest.get(`/api/roles/${roleId}/resumes`)).status).toBe(404);
    expect((await guest.get("/api/roles/not-a-uuid/resumes")).status).toBe(404);
  });
});
