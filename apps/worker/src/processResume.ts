import path from "node:path";
import { AiFormatError, AiQuotaError, buildUserPrompt, chunks, resumeFiles, resumes } from "@cs/core";
import type { AiProvider, Db } from "@cs/core";
import { COPY } from "@cs/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { chunkPages } from "./chunk.js";
import type { TextUnit } from "./chunk.js";
import { EncryptedPdfError, NoTextError, TooManyPagesError, extractPdf, pdfPagesToUnits } from "./extract/pdf.js";

export type ProcessDeps = { db: Db; ai: AiProvider };

const EMBED_BATCH_SIZE = 32;
const NAME_SAMPLE_CHARS = 1500;
const NAME_INSTRUCTIONS =
  'Return the candidate\'s full name from the start of this resume, or null if there is none. Respond with JSON: {"name": "<full name>"} or {"name": null}.';
const nameSchema = z.object({ name: z.string().trim().min(1).max(120).nullable() });

const extractUnits = async (mimeType: string, bytes: Uint8Array): Promise<TextUnit[]> => {
  // Add new file types here, e.g. DOCX in a later task.
  if (mimeType === "application/pdf") return pdfPagesToUnits(await extractPdf(bytes));
  throw new Error(`Unsupported file type: ${mimeType}`);
};

const embedAll = async (ai: AiProvider, texts: string[]): Promise<number[][]> => {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    vectors.push(...(await ai.embed(texts.slice(i, i + EMBED_BATCH_SIZE), "document")));
  }
  return vectors;
};

const fileNameWithoutExtension = (fileName: string): string => path.parse(fileName).name || fileName;

const findCandidateName = async (ai: AiProvider, units: TextUnit[], fileName: string): Promise<string> => {
  const head = units.map((unit) => unit.text).join("\n").slice(0, NAME_SAMPLE_CHARS);
  try {
    const { name } = await ai.generateJson({
      task: "name",
      system: NAME_INSTRUCTIONS,
      user: buildUserPrompt(NAME_INSTRUCTIONS, { question: "", chunks: [{ id: "head", text: head }] }),
      schema: nameSchema,
    });
    return name ?? fileNameWithoutExtension(fileName);
  } catch (error) {
    if (error instanceof AiFormatError) return fileNameWithoutExtension(fileName);
    throw error;
  }
};

const failureCopy = (error: unknown): string | undefined => {
  if (error instanceof NoTextError) return COPY.noText;
  if (error instanceof EncryptedPdfError) return COPY.encrypted;
  if (error instanceof TooManyPagesError) return COPY.tooManyPages;
  return undefined;
};

export const markFailed = async (db: Db, resumeId: string, reason: string): Promise<void> => {
  await db.update(resumes).set({ status: "failed", failureReason: reason }).where(eq(resumes.id, resumeId));
};

const store = async (
  db: Db,
  resume: { id: string; fileName: string; mimeType: string },
  ai: AiProvider,
): Promise<void> => {
  const [file] = await db.select({ bytes: resumeFiles.bytes }).from(resumeFiles).where(eq(resumeFiles.resumeId, resume.id));
  if (!file) throw new Error("Resume file bytes are missing");

  const units = await extractUnits(resume.mimeType, file.bytes);
  const drafts = chunkPages(units);
  // Name first: it is the cheaper call, so a quota error on retry doesn't waste embedding work.
  const candidateName = await findCandidateName(ai, units, resume.fileName);
  const vectors = await embedAll(ai, drafts.map((draft) => draft.text));
  const pageCount = units.length;

  await db.transaction(async (tx) => {
    // Serialises runs on one resume: a second run waits here, then deletes the first run's committed chunks.
    const [locked] = await tx.select({ id: resumes.id }).from(resumes).where(eq(resumes.id, resume.id)).for("update");
    if (!locked) return;
    await tx.delete(chunks).where(eq(chunks.resumeId, resume.id));
    await tx.insert(chunks).values(
      drafts.map((draft, i) => ({ ...draft, resumeId: resume.id, embedding: vectors[i]! })),
    );
    await tx
      .update(resumes)
      .set({ status: "ready", pageCount, candidateName, failureReason: null })
      .where(eq(resumes.id, resume.id));
  });
};

/**
 * Resolves after setting `ready` or `failed`. Only AiQuotaError rejects, leaving the status to the job handler.
 */
export const processResume = async ({ db, ai }: ProcessDeps, resumeId: string): Promise<void> => {
  const [resume] = await db.select().from(resumes).where(eq(resumes.id, resumeId));
  if (!resume) return;

  await db.update(resumes).set({ status: "processing", failureReason: null }).where(eq(resumes.id, resumeId));
  try {
    await store(db, resume, ai);
  } catch (error) {
    if (error instanceof AiQuotaError) throw error;
    const reason = failureCopy(error);
    if (reason === undefined) console.error(`Processing resume ${resumeId} failed:`, error);
    await markFailed(db, resumeId, reason ?? COPY.processingFailed);
  }
};
