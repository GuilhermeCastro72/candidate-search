import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AiFormatError, AiQuotaError } from "./errors.js";
import { generateJsonWithRetry } from "./json.js";

const schema = z.object({ ok: z.boolean() });

describe("generateJsonWithRetry", () => {
  it("returns valid output without retrying", async () => {
    const call = vi.fn().mockResolvedValue('{"ok":true}');
    await expect(generateJsonWithRetry(call, schema)).resolves.toEqual({ ok: true });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("retries once after invalid JSON", async () => {
    const call = vi.fn().mockResolvedValueOnce("not json").mockResolvedValueOnce('{"ok":false}');
    await expect(generateJsonWithRetry(call, schema)).resolves.toEqual({ ok: false });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("throws AiFormatError with the schema issue after two bad outputs", async () => {
    const call = vi.fn().mockResolvedValue('{"ok":"yes"}');
    const failure = generateJsonWithRetry(call, schema);
    await expect(failure).rejects.toBeInstanceOf(AiFormatError);
    await expect(failure).rejects.toThrow(/ok/);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("never retries a quota error", async () => {
    const call = vi.fn().mockRejectedValue(new AiQuotaError());
    await expect(generateJsonWithRetry(call, schema)).rejects.toBeInstanceOf(AiQuotaError);
    expect(call).toHaveBeenCalledTimes(1);
  });
});
