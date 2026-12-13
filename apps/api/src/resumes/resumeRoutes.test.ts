import { chunks, resumeFiles, resumes, roles, users } from "@cs/core";
import type { Db, PgBoss } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { LIMITS } from "@cs/shared";
import type { ResumeDto } from "@cs/shared";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import request from "supertest";
import type { Agent } from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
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

const uploadOne = async (agent: Agent, name = "ada.pdf"): Promise<ResumeDto> => {
  const role = await agent.post("/api/roles").send({ title: "Engineer" });
  const response = await agent.post(`/api/roles/${role.body.id}/resumes`).attach("files", pdfBytes(name), name);
  return response.body.uploaded[0] as ResumeDto;
};

const seedDemoResume = async (fileName = "demo.pdf") => {
  const [system] = await db.insert(users).values({ isSystem: true }).returning();
  const [role] = await db.insert(roles).values({ ownerId: system!.id, title: "Demo", isDemo: true }).returning();
  const [resume] = await db
    .insert(resumes)
    .values({ roleId: role!.id, ownerId: system!.id, fileName, mimeType: "application/pdf", status: "ready", candidateName: "Ada", pageCount: 2 })
    .returning();
  await db.insert(resumeFiles).values({ resumeId: resume!.id, bytes: pdfBytes("demo") });
  return resume!.id;
};

describe("GET /api/resumes/:id", () => {
  it("returns the resume's DTO", async () => {
    const { agent } = await signedUpAgent(app);
    const resume = await uploadOne(agent);
    const response = await agent.get(`/api/resumes/${resume.id}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual(resume);
  });

  it("lets a guest read a demo resume", async () => {
    const id = await seedDemoResume();
    const { agent } = await guestAgent(app);
    const response = await agent.get(`/api/resumes/${id}`);
    expect(response.body).toMatchObject({ id, status: "ready", candidateName: "Ada", pageCount: 2 });
  });

  it("answers 404 for another user's resume, a missing one and a non-UUID id", async () => {
    const { agent } = await signedUpAgent(app);
    const { agent: other } = await signedUpAgent(app, "grace@example.com");
    const resume = await uploadOne(agent);
    expect((await other.get(`/api/resumes/${resume.id}`)).status).toBe(404);
    expect((await agent.get(`/api/resumes/${randomUUID()}`)).status).toBe(404);
    expect((await agent.get("/api/resumes/not-a-uuid")).status).toBe(404);
    expect((await agent.get("/api/resumes/not-a-uuid/file")).status).toBe(404);
  });

  it("requires a session", async () => {
    expect((await request(app).get(`/api/resumes/${randomUUID()}`)).status).toBe(401);
  });
});

describe("GET /api/resumes/:id/file", () => {
  it("sends the stored bytes with the stored type and safe headers", async () => {
    const { agent } = await signedUpAgent(app);
    const resume = await uploadOne(agent, "ada.pdf");
    const response = await agent.get(`/api/resumes/${resume.id}/file`).buffer(true).parse((res, done) => {
      const parts: Buffer[] = [];
      res.on("data", (part: Buffer) => parts.push(part));
      res.on("end", () => done(null, Buffer.concat(parts)));
    });
    expect(response.status).toBe(200);
    expect((response.body as Buffer).subarray(0, 5).toString()).toBe("%PDF-");
    expect(response.body).toEqual(pdfBytes("ada.pdf"));
    expect(response.headers["content-type"]).toBe("application/pdf");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["content-disposition"]).toBe(`inline; filename="ada.pdf"; filename*=UTF-8''ada.pdf`);
  });

  it("keeps a hostile stored file name inside the header value", async () => {
    const id = await seedDemoResume('x"; filename=evil\r\nSet-Cookie: a=b.pdf');
    const { agent } = await guestAgent(app);
    const response = await agent.get(`/api/resumes/${id}/file`);
    expect(response.status).toBe(200);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.headers["content-disposition"]).toMatch(/^inline; filename="[\x20-\x7e]*"; filename\*=UTF-8''[^\s;]*$/);
    expect(response.headers["content-disposition"]).not.toContain("\n");
  });

  it("lets a guest open a demo resume's file but not another user's", async () => {
    const demoId = await seedDemoResume();
    const { agent } = await signedUpAgent(app);
    const resume = await uploadOne(agent);
    const { agent: guest } = await guestAgent(app);
    expect((await guest.get(`/api/resumes/${demoId}/file`)).status).toBe(200);
    expect((await guest.get(`/api/resumes/${resume.id}/file`)).status).toBe(404);
  });

  it("answers 404 when the file's bytes are gone", async () => {
    const { agent } = await signedUpAgent(app);
    const resume = await uploadOne(agent);
    await db.delete(resumeFiles).where(eq(resumeFiles.resumeId, resume.id));
    expect((await agent.get(`/api/resumes/${resume.id}/file`)).status).toBe(404);
  });
});

describe("DELETE /api/resumes/:id", () => {
  it("removes the resume with its file and chunks", async () => {
    const { agent } = await signedUpAgent(app);
    const resume = await uploadOne(agent);
    await db.insert(chunks).values({
      resumeId: resume.id,
      ordinal: 0,
      charStart: 0,
      charEnd: 1,
      text: "x",
      embedding: new Array<number>(LIMITS.embeddingDim).fill(0),
    });

    const response = await agent.delete(`/api/resumes/${resume.id}`);
    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(await db.select().from(resumes)).toHaveLength(0);
    expect(await db.select().from(resumeFiles)).toHaveLength(0);
    expect(await db.select().from(chunks)).toHaveLength(0);
  });

  it("frees a slot under the account cap", async () => {
    const { agent } = await signedUpAgent(app);
    const resume = await uploadOne(agent);
    await agent.delete(`/api/resumes/${resume.id}`);
    expect(await db.select().from(resumes)).toHaveLength(0);
  });

  it("answers 404 to another user, and keeps the resume", async () => {
    const { agent } = await signedUpAgent(app);
    const { agent: other } = await signedUpAgent(app, "grace@example.com");
    const resume = await uploadOne(agent);
    expect((await other.delete(`/api/resumes/${resume.id}`)).status).toBe(404);
    expect(await db.select().from(resumes)).toHaveLength(1);
  });

  it("answers 403 READ_ONLY for a demo resume, to a guest and to a signed-in user alike", async () => {
    const id = await seedDemoResume();
    const { agent: guest } = await guestAgent(app);
    const { agent: user } = await signedUpAgent(app);
    for (const agent of [guest, user]) {
      const response = await agent.delete(`/api/resumes/${id}`);
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("READ_ONLY");
    }
    expect(await db.select().from(resumes)).toHaveLength(1);
  });

  it("answers 404 for a non-UUID id", async () => {
    const { agent } = await signedUpAgent(app);
    expect((await agent.delete("/api/resumes/not-a-uuid")).status).toBe(404);
  });
});
