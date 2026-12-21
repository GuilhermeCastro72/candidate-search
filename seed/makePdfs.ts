import { readFileSync } from "node:fs";
import PDFDocument from "pdfkit";
import { z } from "zod";

const text = z.string().trim().min(1);
const date = z.string().regex(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}$/);

const resumeSchema = z.strictObject({
  name: text,
  title: text,
  location: text,
  email: z.email(),
  summary: text,
  experience: z
    .array(
      z.strictObject({
        company: text,
        role: text,
        start: date,
        end: z.union([date, z.literal("Present")]),
        bullets: z.array(text).min(1),
      }),
    )
    .min(1),
  skills: z.array(text).min(1),
  education: z.array(z.strictObject({ school: text, credential: text, year: z.int() })).min(1),
});

export type Resume = z.infer<typeof resumeSchema>;

export const FOOTER = "Fictional resume for demo purposes";

export const loadResumes = (): Resume[] =>
  z.array(resumeSchema).parse(JSON.parse(readFileSync(new URL("./resumes.json", import.meta.url), "utf8")));

export const resumeFileName = (resume: Resume): string =>
  `${resume.name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;

const MARGIN = 54;
const BULLET_INDENT = 12;
const REGULAR = "Helvetica";
const BOLD = "Helvetica-Bold";
const INK = "#1a1a1a";
const MUTED = "#555555";

const contentWidth = (doc: PDFKit.PDFDocument): number => doc.page.width - MARGIN * 2;

/** Starts a new page unless `height` still fits. */
const ensureRoom = (doc: PDFKit.PDFDocument, height: number): void => {
  if (doc.y + height > doc.page.height - MARGIN) doc.addPage();
};

const bulletHeight = (doc: PDFKit.PDFDocument, bullet: string): number =>
  doc.font(REGULAR).fontSize(10).heightOfString(bullet, { width: contentWidth(doc) - BULLET_INDENT, lineGap: 1 });

const heading = (doc: PDFKit.PDFDocument, title: string, followedBy: number): void => {
  ensureRoom(doc, 30 + followedBy);
  doc.moveDown(0.6);
  doc.font(BOLD).fontSize(10.5).fillColor(INK).text(title.toUpperCase(), MARGIN);
  doc
    .moveTo(MARGIN, doc.y + 1)
    .lineTo(doc.page.width - MARGIN, doc.y + 1)
    .lineWidth(0.5)
    .stroke(MUTED);
  doc.y += 6;
};

const paragraph = (doc: PDFKit.PDFDocument, value: string): void => {
  doc.font(REGULAR).fontSize(10).fillColor(INK).text(value, MARGIN, doc.y, { width: contentWidth(doc), lineGap: 1 });
};

const job = (doc: PDFKit.PDFDocument, entry: Resume["experience"][number]): void => {
  // A role is kept on one page, so its bullets are never separated from their dates.
  ensureRoom(doc, 30 + entry.bullets.reduce((total, bullet) => total + bulletHeight(doc, bullet), 0));
  doc.font(BOLD).fontSize(10).fillColor(INK).text(`${entry.role}, ${entry.company}`, MARGIN);
  doc.font(REGULAR).fontSize(9).fillColor(MUTED).text(`${entry.start} – ${entry.end}`, MARGIN);
  doc.y += 2;
  for (const bullet of entry.bullets) {
    const top = doc.y;
    doc.font(REGULAR).fontSize(10).fillColor(INK).text("•", MARGIN, top, { lineBreak: false });
    doc.text(bullet, MARGIN + BULLET_INDENT, top, { width: contentWidth(doc) - BULLET_INDENT, lineGap: 1 });
  }
  doc.y += 8;
};

// Writing below the bottom margin would add a page, so the margin is lifted while the footer is drawn.
const footers = (doc: PDFKit.PDFDocument): void => {
  const { start, count } = doc.bufferedPageRange();
  for (let index = start; index < start + count; index++) {
    doc.switchToPage(index);
    doc.page.margins.bottom = 0;
    doc
      .font(REGULAR)
      .fontSize(8)
      .fillColor(MUTED)
      .text(FOOTER, MARGIN, doc.page.height - 36, { width: contentWidth(doc), align: "center", lineBreak: false });
  }
};

const draw = (doc: PDFKit.PDFDocument, resume: Resume): void => {
  doc.font(BOLD).fontSize(20).fillColor(INK).text(resume.name);
  doc.font(REGULAR).fontSize(12).text(resume.title);
  doc.fontSize(9).fillColor(MUTED).text(`${resume.location}  |  ${resume.email}`);
  heading(doc, "Summary", 30);
  paragraph(doc, resume.summary);
  heading(doc, "Experience", 60);
  for (const entry of resume.experience) job(doc, entry);
  heading(doc, "Skills", 30);
  paragraph(doc, resume.skills.join(", "));
  heading(doc, "Education", 30);
  for (const entry of resume.education) {
    ensureRoom(doc, 30);
    paragraph(doc, `${entry.credential}, ${entry.school}, ${entry.year}`);
  }
  footers(doc);
};

export const renderResumePdf = (resume: Resume): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true });
    const parts: Buffer[] = [];
    doc.on("data", (part: Buffer) => parts.push(part));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(parts))));
    doc.on("error", reject);
    draw(doc, resume);
    doc.end();
  });
