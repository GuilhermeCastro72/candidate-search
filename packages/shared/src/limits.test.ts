import { describe, expect, it } from "vitest";
import { COPY, LIMITS } from "./limits.js";

describe("LIMITS", () => {
  it("matches the spec", () => {
    expect(LIMITS).toEqual({
      maxFileBytes: 5242880,
      maxResumesPerAccount: 50,
      maxFilesPerUpload: 10,
      questionsPerHour: 20,
      guestTtlHours: 24,
      maxPdfPages: 50,
      embeddingDim: 768,
    });
  });
});

describe("COPY", () => {
  it("keeps the spec strings word for word", () => {
    expect(COPY).toMatchObject({
      demoWarning: "Demo project. Don't upload real resumes.",
      aiQuota:
        "The demo has hit its free AI limit for now. Try again later, or run it locally with Ollama (instructions in the README).",
      waking: "Waking up the server…",
      noReadyResumes: "Upload resumes and wait for them to finish processing first.",
      noText: "No text found. Scanned PDFs aren't supported yet.",
      encrypted: "This PDF is password-protected.",
      tooManyPages: "This PDF has more than 50 pages.",
      processingFailed: "Processing failed. Try uploading again later.",
      onlyPdf: "Only PDF files are supported.",
      fileTooLarge: "File is larger than 5 MB.",
      resumeLimit: "You've reached the 50-resume limit.",
      tooManyFiles: "Upload at most 10 files at a time.",
    });
  });
});
