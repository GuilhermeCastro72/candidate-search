import { resumeFiles, resumes, roles, users } from "@cs/core";
import type { Db } from "@cs/core";
import { eq } from "drizzle-orm";

type SeedOptions = { bytes?: Uint8Array; fileName?: string; mimeType?: string };

export const seedResume = async (db: Db, options: SeedOptions = {}): Promise<string> => {
  const { bytes, fileName = "resume.pdf", mimeType = "application/pdf" } = options;
  const [user] = await db.insert(users).values({ isGuest: true }).returning();
  const [role] = await db.insert(roles).values({ ownerId: user!.id, title: "Engineer" }).returning();
  const [resume] = await db
    .insert(resumes)
    .values({ roleId: role!.id, ownerId: user!.id, fileName, mimeType })
    .returning();
  if (bytes) await db.insert(resumeFiles).values({ resumeId: resume!.id, bytes: Buffer.from(bytes) });
  return resume!.id;
};

export const loadResume = async (db: Db, resumeId: string) => {
  const [resume] = await db.select().from(resumes).where(eq(resumes.id, resumeId));
  return resume!;
};
