import { chunks, resumeFiles, resumes, roles, users } from "@cs/core";
import type { Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { COPY, LIMITS } from "@cs/shared";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp, guestAgent, signedUpAgent } from "../test/testApp.js";

let db: Db;
let app: ReturnType<typeof buildTestApp>;

beforeEach(async () => {
  db = await resetTestDb();
  app = buildTestApp(db);
});

afterAll(closeTestDb);

const seedResume = async (roleId: string, ownerId: string) => {
  const [resume] = await db.insert(resumes).values({ roleId, ownerId, fileName: "a.pdf", mimeType: "application/pdf" }).returning();
  return resume!.id;
};

const seedDemoRole = async (title: string) => {
  const [system] = await db.insert(users).values({ isSystem: true }).returning();
  const [role] = await db.insert(roles).values({ ownerId: system!.id, title, isDemo: true }).returning();
  return { roleId: role!.id, systemId: system!.id };
};

describe("POST /api/roles", () => {
  it("creates a role owned by the user", async () => {
    const { agent } = await signedUpAgent(app);
    const response = await agent.post("/api/roles").send({ title: "  Backend engineer " });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(String),
      title: "Backend engineer",
      isDemo: false,
      resumeCount: 0,
      readOnly: false,
    });
  });

  it.each([
    ["missing", {}, COPY.roleTitleRequired],
    ["blank", { title: "   " }, COPY.roleTitleRequired],
    ["not a string", { title: 5 }, COPY.roleTitleRequired],
    ["too long", { title: "x".repeat(121) }, COPY.roleTitleTooLong],
  ])("rejects a %s title with 400 VALIDATION", async (_name, body, message) => {
    const { agent } = await signedUpAgent(app);
    const response = await agent.post("/api/roles").send(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: "VALIDATION", message } });
  });

  it("accepts a 120 character title", async () => {
    const { agent } = await signedUpAgent(app);
    expect((await agent.post("/api/roles").send({ title: "x".repeat(120) })).status).toBe(201);
  });

  it("never lets a guest create a role", async () => {
    const { agent } = await guestAgent(app);
    const response = await agent.post("/api/roles").send({ title: "Engineer" });
    expect(response.status).toBe(403);
    expect(response.body.error).toEqual({ code: "GUEST_FORBIDDEN", message: COPY.guestsCannotCreate });
  });

  it("requires a session", async () => {
    expect((await request(app).post("/api/roles").send({ title: "Engineer" })).status).toBe(401);
  });
});

describe("GET /api/roles", () => {
  it("lists demo roles first, then own roles newest first, with resume counts", async () => {
    const { agent, userId } = await signedUpAgent(app);
    const { agent: otherAgent } = await signedUpAgent(app, "grace@example.com");
    await otherAgent.post("/api/roles").send({ title: "Not mine" });
    const first = (await agent.post("/api/roles").send({ title: "First" })).body.id as string;
    const second = (await agent.post("/api/roles").send({ title: "Second" })).body.id as string;
    const demo = await seedDemoRole("Demo role");
    await seedResume(first, userId);
    await seedResume(first, userId);
    await seedResume(demo.roleId, demo.systemId);

    const response = await agent.get("/api/roles");
    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      { id: demo.roleId, title: "Demo role", isDemo: true, resumeCount: 1, readOnly: true },
      { id: second, title: "Second", isDemo: false, resumeCount: 0, readOnly: false },
      { id: first, title: "First", isDemo: false, resumeCount: 2, readOnly: false },
    ]);
  });

  it("shows a guest only the demo roles", async () => {
    const demo = await seedDemoRole("Demo role");
    const { agent } = await guestAgent(app);
    const response = await agent.get("/api/roles");
    expect(response.body).toEqual([{ id: demo.roleId, title: "Demo role", isDemo: true, resumeCount: 0, readOnly: true }]);
  });

  it("requires a session", async () => {
    expect((await request(app).get("/api/roles")).status).toBe(401);
  });
});

describe("DELETE /api/roles/:id", () => {
  it("removes the role with its resumes, files and chunks", async () => {
    const { agent, userId } = await signedUpAgent(app);
    const roleId = (await agent.post("/api/roles").send({ title: "Engineer" })).body.id as string;
    const resumeId = await seedResume(roleId, userId);
    await db.insert(resumeFiles).values({ resumeId, bytes: Buffer.from("%PDF-1.4") });
    await db.insert(chunks).values({
      resumeId,
      ordinal: 0,
      charStart: 0,
      charEnd: 1,
      text: "x",
      embedding: new Array<number>(LIMITS.embeddingDim).fill(0),
    });

    const response = await agent.delete(`/api/roles/${roleId}`);
    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(await db.select().from(roles)).toHaveLength(0);
    expect(await db.select().from(resumes)).toHaveLength(0);
    expect(await db.select().from(resumeFiles)).toHaveLength(0);
    expect(await db.select().from(chunks)).toHaveLength(0);
  });

  it("answers 404 for another user's role, and keeps it", async () => {
    const { agent } = await signedUpAgent(app);
    const { agent: other } = await signedUpAgent(app, "grace@example.com");
    const roleId = (await agent.post("/api/roles").send({ title: "Engineer" })).body.id as string;
    expect((await other.delete(`/api/roles/${roleId}`)).status).toBe(404);
    expect(await db.select().from(roles)).toHaveLength(1);
  });

  it("answers 403 READ_ONLY for a demo role, even to a signed-in user", async () => {
    const { agent } = await signedUpAgent(app);
    const demo = await seedDemoRole("Demo role");
    const response = await agent.delete(`/api/roles/${demo.roleId}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("READ_ONLY");
    expect(await db.select().from(roles)).toHaveLength(1);
  });

  it("answers 404 for a missing or non-UUID id", async () => {
    const { agent } = await signedUpAgent(app);
    expect((await agent.delete(`/api/roles/${randomUUID()}`)).status).toBe(404);
    expect((await agent.delete("/api/roles/not-a-uuid")).status).toBe(404);
  });
});
