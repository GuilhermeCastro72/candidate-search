import { roles, users } from "@cs/core";
import type { Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { canRead, canWrite, loadRole } from "./access.js";

const owner = { id: "owner", isGuest: false };
const other = { id: "other", isGuest: false };
const ownRole = { ownerId: "owner", isDemo: false };
const demoRole = { ownerId: "system", isDemo: true };

describe("canRead", () => {
  it("lets the owner and everyone for a demo role, nobody else", () => {
    expect(canRead(owner, ownRole)).toBe(true);
    expect(canRead(other, ownRole)).toBe(false);
    expect(canRead(other, demoRole)).toBe(true);
  });
});

describe("canWrite", () => {
  it("lets only the owner write, and never on a demo role", () => {
    expect(canWrite(owner, ownRole)).toBe(true);
    expect(canWrite(other, ownRole)).toBe(false);
    expect(canWrite(other, demoRole)).toBe(false);
    expect(canWrite({ id: "system", isGuest: false }, demoRole)).toBe(false);
  });
});

describe("loadRole", () => {
  let db: Db;
  let ownerId: string;
  let roleId: string;
  let demoId: string;

  beforeEach(async () => {
    db = await resetTestDb();
    const [a] = await db.insert(users).values({ email: "a@example.com" }).returning();
    const [system] = await db.insert(users).values({ isSystem: true }).returning();
    ownerId = a!.id;
    const [own] = await db.insert(roles).values({ ownerId, title: "Mine" }).returning();
    const [demo] = await db.insert(roles).values({ ownerId: system!.id, title: "Demo", isDemo: true }).returning();
    roleId = own!.id;
    demoId = demo!.id;
  });

  afterAll(closeTestDb);

  const user = (id: string) => ({ id, isGuest: false });

  it("returns a readable role", async () => {
    expect((await loadRole(db, user(ownerId), roleId, "read")).title).toBe("Mine");
    expect((await loadRole(db, user(randomUUID()), demoId, "read")).title).toBe("Demo");
  });

  it("answers 404 for a missing, unreadable or non-UUID role", async () => {
    for (const id of [randomUUID(), "not-a-uuid"]) {
      await expect(loadRole(db, user(ownerId), id, "read")).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    }
    await expect(loadRole(db, user(randomUUID()), roleId, "write")).rejects.toMatchObject({ status: 404 });
  });

  it("answers 403 READ_ONLY when a readable role is not writable", async () => {
    await expect(loadRole(db, user(ownerId), demoId, "write")).rejects.toMatchObject({ status: 403, code: "READ_ONLY" });
    expect((await loadRole(db, user(ownerId), roleId, "write")).id).toBe(roleId);
  });
});
