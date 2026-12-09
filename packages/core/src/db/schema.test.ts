import { cosineDistance, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "@cs/shared";
import { closeTestDb, resetTestDb } from "../test/testDb.js";
import type { Db } from "./client.js";
import { chunks, resumes, roles, users } from "./schema.js";

const embedding = (length: number) => Array.from({ length }, () => 0.01);

let db: Db;

const insertResume = async () => {
  const [user] = await db.insert(users).values({ email: "recruiter@example.com" }).returning();
  const [role] = await db.insert(roles).values({ ownerId: user!.id, title: "Backend Engineer" }).returning();
  const [resume] = await db
    .insert(resumes)
    .values({ roleId: role!.id, ownerId: user!.id, fileName: "cv.pdf", mimeType: "application/pdf", status: "ready" })
    .returning();
  return { role: role!, resume: resume! };
};

const chunkValues = (resumeId: string, overrides: Partial<typeof chunks.$inferInsert> = {}) => ({
  resumeId,
  ordinal: 0,
  charStart: 0,
  charEnd: 28,
  text: "Ran Kubernetes in production",
  embedding: embedding(LIMITS.embeddingDim),
  ...overrides,
});

beforeEach(async () => {
  db = await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

describe("schema", () => {
  it("matches full-text queries through the generated tsv column", async () => {
    const { resume } = await insertResume();
    const [chunk] = await db.insert(chunks).values(chunkValues(resume.id)).returning();

    const [row] = await db
      .select({ matches: sql<boolean>`tsv @@ websearch_to_tsquery('english', 'kubernetes')` })
      .from(chunks)
      .where(eq(chunks.id, chunk!.id));

    expect(row?.matches).toBe(true);
  });

  it("removes chunks when the role is deleted", async () => {
    const { role, resume } = await insertResume();
    await db.insert(chunks).values(chunkValues(resume.id));

    await db.delete(roles).where(eq(roles.id, role.id));

    expect(await db.select().from(chunks)).toHaveLength(0);
    expect(await db.select().from(resumes)).toHaveLength(0);
  });

  it("rejects an embedding with the wrong dimension", async () => {
    const { resume } = await insertResume();

    await expect(
      db.insert(chunks).values(chunkValues(resume.id, { embedding: embedding(LIMITS.embeddingDim - 1) })),
    ).rejects.toMatchObject({ cause: { message: expect.stringMatching(/expected 768 dimensions/) } });
  });

  it("rejects a resume status outside the allowed set", async () => {
    const { role, resume } = await insertResume();

    await expect(
      db.insert(resumes).values({
        roleId: role.id,
        ownerId: resume.ownerId,
        fileName: "cv.pdf",
        mimeType: "application/pdf",
        status: "done" as "ready",
      }),
    ).rejects.toMatchObject({ cause: { message: expect.stringMatching(/resumes_status_check/) } });
  });

  it("rejects emails that differ only by case", async () => {
    await db.insert(users).values({ email: "Ana@x.com" });

    await expect(db.insert(users).values({ email: "ana@x.com" })).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/users_email_lower_idx/) },
    });
  });

  it("searches one resume through chunks_resume_id_idx", async () => {
    const [user] = await db.insert(users).values({ email: "recruiter@example.com" }).returning();
    const [role] = await db.insert(roles).values({ ownerId: user!.id, title: "Backend Engineer" }).returning();
    const resumeIds: string[] = [];
    for (const ordinals of [[0, 1], [0], [0, 1, 2]]) {
      const [resume] = await db
        .insert(resumes)
        .values({ roleId: role!.id, ownerId: user!.id, fileName: "cv.pdf", mimeType: "application/pdf" })
        .returning();
      resumeIds.push(resume!.id);
      await db.insert(chunks).values(ordinals.map((ordinal) => chunkValues(resume!.id, { ordinal })));
    }
    const target = resumeIds[0]!;
    const query = embedding(LIMITS.embeddingDim);

    const search = db
      .select({ id: chunks.id, resumeId: chunks.resumeId })
      .from(chunks)
      .where(eq(chunks.resumeId, target))
      .orderBy(cosineDistance(chunks.embedding, query))
      .limit(2);

    await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL enable_seqscan = off`);
      const found = await tx.execute(sql`EXPLAIN ${search}`);
      const plan = found.rows.map((row) => String(row["QUERY PLAN"])).join("\n");
      expect(plan).toContain("chunks_resume_id_idx");
      expect(plan).not.toContain("chunks_embedding_idx");

      const rows = await tx
        .select({ resumeId: chunks.resumeId })
        .from(chunks)
        .where(eq(chunks.resumeId, target))
        .orderBy(cosineDistance(chunks.embedding, query))
        .limit(2);
      expect(rows).toHaveLength(2);
      expect(rows.every((row) => row.resumeId === target)).toBe(true);
    });
  });
});
