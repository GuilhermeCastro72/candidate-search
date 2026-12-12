import { describe, expect, it } from "vitest";
import { hashPassword, passwordSchema, verifyPassword } from "./password.js";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse");
    expect(hash).not.toContain("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("wrong horse", hash)).toBe(false);
  });

  it("never verifies when there is no hash", async () => {
    expect(await verifyPassword("not-a-real-password", null)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same-password")).not.toBe(await hashPassword("same-password"));
  });
});

describe("passwordSchema", () => {
  it("accepts 8 characters", () => {
    expect(passwordSchema.safeParse("12345678").success).toBe(true);
  });

  it("rejects fewer than 8 characters", () => {
    expect(passwordSchema.safeParse("1234567").success).toBe(false);
  });

  it("accepts exactly 72 bytes and rejects 73", () => {
    expect(passwordSchema.safeParse("a".repeat(72)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(73)).success).toBe(false);
  });

  it("counts bytes, not characters", () => {
    expect(passwordSchema.safeParse("é".repeat(37)).success).toBe(false);
    expect(passwordSchema.safeParse("é".repeat(36)).success).toBe(true);
  });
});
