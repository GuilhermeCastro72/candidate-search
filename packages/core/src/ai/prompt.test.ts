import { describe, expect, it } from "vitest";
import { buildUserPrompt, parsePromptPayload } from "./prompt.js";

const payload = { question: "Who knows React?", chunks: [{ id: "c1", text: "Line one\nBuilt React apps." }] };

describe("prompt format", () => {
  it("round-trips a payload placed after the instructions", () => {
    const user = buildUserPrompt("Judge the chunks.\nBe strict.", payload);
    expect(user.startsWith("Judge the chunks.\nBe strict.\n\n")).toBe(true);
    expect(parsePromptPayload(user)).toEqual(payload);
  });

  it("throws a clear error when the payload line is missing or malformed", () => {
    expect(() => parsePromptPayload("just instructions")).toThrow(/JSON payload/);
    expect(() => parsePromptPayload('hi\n\n{"question":1,"chunks":[]}')).toThrow(/must be/);
  });
});
