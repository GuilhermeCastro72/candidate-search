import { extractPdf } from "worker/extract";
import { describe, expect, it } from "vitest";
import { FOOTER, loadResumes, renderResumePdf, resumeFileName } from "./makePdfs.js";
import type { Resume } from "./makePdfs.js";

const resumes = loadResumes();

const squash = (text: string): string => text.replace(/\s+/g, "");

const pagesOf = async (resume: Resume): Promise<string[]> =>
  (await extractPdf(await renderResumePdf(resume))).map((page) => page.text);

const byName = (name: string): Resume => {
  const resume = resumes.find((candidate) => candidate.name === name);
  if (!resume) throw new Error(`No resume for ${name}`);
  return resume;
};

const allText = (resume: Resume): string =>
  [
    resume.title,
    resume.summary,
    ...resume.experience.flatMap((job) => [job.role, ...job.bullets]),
    ...resume.skills,
    ...resume.education.flatMap((entry) => [entry.credential, entry.school]),
  ].join("\n");

const namesWhere = (predicate: (resume: Resume) => boolean): string[] =>
  resumes.filter(predicate).map((resume) => resume.name).sort();

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TODAY = "Dec 2026";

const monthIndex = (date: string): number => {
  const [month = "", year = ""] = (date === "Present" ? TODAY : date).split(" ");
  return Number(year) * 12 + MONTHS.indexOf(month);
};

const reactMonths = (resume: Resume): number =>
  resume.experience
    .filter((job) => job.bullets.some((bullet) => /\bReact\b/.test(bullet)))
    .reduce((total, job) => total + monthIndex(job.end) - monthIndex(job.start), 0);

describe("resume data", () => {
  it("has 24 different people with their own file names, example.com emails and bullets", () => {
    expect(resumes).toHaveLength(24);
    expect(new Set(resumes.map((resume) => resume.name)).size).toBe(24);
    expect(new Set(resumes.map(resumeFileName)).size).toBe(24);
    for (const resume of resumes) expect(resume.email).toMatch(/@example\.com$/);
    const bullets = resumes.flatMap((resume) => resume.experience.flatMap((job) => job.bullets));
    expect(new Set(bullets).size).toBe(bullets.length);
  });

  it("has exactly eight people with three or more years of React", () => {
    expect(namesWhere((resume) => reactMonths(resume) >= 36)).toEqual([
      "Camille Okonkwo",
      "Diego Fuentes",
      "Farid Haddad",
      "Hana Kobayashi",
      "Mateusz Wrona",
      "Priya Raman",
      "Siobhan Gallagher",
      "Tobias Lindqvist",
    ]);
  });

  it("has exactly three people who led a team", () => {
    const led = /\b(lead|led|leads|leading|manage|managed|manages|managing)\b[^.]*\b(team|squad)\b|\bteam lead\b/i;

    expect(namesWhere((resume) => led.test(allText(resume)))).toEqual([
      "Kwame Mensah",
      "Marguerite Achterberg",
      "Priya Raman",
    ]);
  });

  it("mentions Kubernetes only for two production users and two near misses", () => {
    expect(namesWhere((resume) => allText(resume).includes("Kubernetes"))).toEqual([
      "Aisha Karimi",
      "Diego Fuentes",
      "Jonah Whitfield",
      "Tobias Lindqvist",
    ]);
  });

  it("has exactly one person with no frontend work at all", () => {
    const frontend = /\b(React|Vue|Angular|Svelte|Ember|HTML|CSS|JavaScript|TypeScript|LiveView|front[- ]?end)\b/i;

    expect(namesWhere((resume) => !frontend.test(allText(resume)))).toEqual(["Anil Deshpande"]);
  });
});

describe("renderResumePdf", () => {
  it("renders every word of every resume, with the footer on each page", async () => {
    for (const resume of resumes) {
      const pages = await pagesOf(resume);
      for (const page of pages) expect(page, resume.name).toContain(FOOTER);
      const text = squash(pages.join("\n"));
      const expected = [
        resume.name,
        resume.title,
        resume.location,
        resume.email,
        resume.summary,
        resume.skills.join(", "),
        ...resume.experience.flatMap((job) => [job.company, job.role, job.start, job.end, ...job.bullets]),
        ...resume.education.flatMap((entry) => [entry.school, entry.credential]),
      ];
      for (const part of expected) expect(text, resume.name).toContain(squash(part));
    }
  });

  it("makes exactly two resumes two pages long", async () => {
    const lengths = await Promise.all(resumes.map(async (resume) => [resume.name, (await pagesOf(resume)).length]));

    expect(lengths.filter(([, pages]) => pages !== 1)).toEqual([
      ["Tobias Lindqvist", 2],
      ["Marguerite Achterberg", 2],
    ]);
  });

  it.each([
    ["Tobias Lindqvist", "Kubernetes"],
    ["Marguerite Achterberg", "Led a team"],
  ])("puts the key fact about %s on page 2 only", async (name, fact) => {
    const [first, second] = await pagesOf(byName(name));

    expect(squash(first ?? "")).not.toContain(squash(fact));
    expect(squash(second ?? "")).toContain(squash(fact));
  });
});
