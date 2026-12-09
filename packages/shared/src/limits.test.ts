import { describe, expect, it } from "vitest";
import { COPY, LIMITS } from "./limits.js";

describe("LIMITS", () => {
  it("caps uploads at 5 MiB", () => {
    expect(LIMITS.maxFileBytes).toBe(5242880);
  });

  it("uses 768-dimension embeddings", () => {
    expect(LIMITS.embeddingDim).toBe(768);
  });
});

describe("COPY", () => {
  it("shows the demo warning", () => {
    expect(COPY.demoWarning).toBe("Demo project. Don't upload real resumes.");
  });
});
