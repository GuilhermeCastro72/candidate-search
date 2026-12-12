import { resumes, roles, sessions, users } from "@cs/core";
import type { Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { LIMITS } from "@cs/shared";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cleanupGuests } from "./cleanupGuests.js";

let db: Db;

beforeEach(async () => {
  db = await resetTestDb();
});

afterAll(closeTestDb);

const hoursAgo = (hours: number): Date => new Date(Date.now() - hours * 60 * 60 * 1000);

const addUser = async (isGuest: boolean, createdAt: Date): Promise<string> => {
  const [user] = await db.insert(users).values({ isGuest, createdAt }).returning();
  return user!.id;
};

const addSession = async (sid: string, userId: string): Promise<void> => {
  await db.insert(sessions).values({ sid, sess: { cookie: {}, userId }, expire: new Date(Date.now() + 60 * 60 * 1000) });
};

const sessionExists = async (sid: string): Promise<boolean> => {
  const [row] = await db.select({ value: count() }).from(sessions).where(eq(sessions.sid, sid));
  return row?.value === 1;
};

const exists = async (id: string): Promise<boolean> => {
  const [row] = await db.select({ value: count() }).from(users).where(eq(users.id, id));
  return row?.value === 1;
};

describe("cleanupGuests", () => {
  it("deletes guests older than the TTL and returns how many", async () => {
    const old = await addUser(true, hoursAgo(LIMITS.guestTtlHours + 1));
    expect(await cleanupGuests(db)).toBe(1);
    expect(await exists(old)).toBe(false);
  });

  it("keeps a fresh guest", async () => {
    const fresh = await addUser(true, hoursAgo(LIMITS.guestTtlHours - 1));
    expect(await cleanupGuests(db)).toBe(0);
    expect(await exists(fresh)).toBe(true);
  });

  it("keeps an old non-guest", async () => {
    const member = await addUser(false, hoursAgo(LIMITS.guestTtlHours * 30));
    expect(await cleanupGuests(db)).toBe(0);
    expect(await exists(member)).toBe(true);
  });

  it("removes the guest's roles and resumes with them", async () => {
    const old = await addUser(true, hoursAgo(LIMITS.guestTtlHours + 1));
    const [role] = await db.insert(roles).values({ ownerId: old, title: "Engineer" }).returning();
    await db.insert(resumes).values({ roleId: role!.id, ownerId: old, fileName: "a.pdf", mimeType: "application/pdf" });

    await cleanupGuests(db);

    const [remaining] = await db.select({ value: count() }).from(resumes);
    expect(remaining?.value).toBe(0);
  });

  it("measures the TTL from the given time", async () => {
    const now = new Date("2030-01-10T12:00:00Z");
    const ttlMs = LIMITS.guestTtlHours * 60 * 60 * 1000;
    const expired = await addUser(true, new Date(now.getTime() - ttlMs - 1000));
    const fresh = await addUser(true, new Date(now.getTime() - ttlMs + 1000));

    expect(await cleanupGuests(db, now)).toBe(1);
    expect(await exists(expired)).toBe(false);
    expect(await exists(fresh)).toBe(true);
  });

  it("deletes the sessions of removed guests and keeps everyone else's", async () => {
    const old = await addUser(true, hoursAgo(LIMITS.guestTtlHours + 1));
    const fresh = await addUser(true, hoursAgo(1));
    const member = await addUser(false, hoursAgo(LIMITS.guestTtlHours * 30));
    await addSession("old-guest", old);
    await addSession("fresh-guest", fresh);
    await addSession("member", member);

    await cleanupGuests(db);

    expect(await sessionExists("old-guest")).toBe(false);
    expect(await sessionExists("fresh-guest")).toBe(true);
    expect(await sessionExists("member")).toBe(true);
  });

  it("returns 0 and touches nothing when there are no expired guests", async () => {
    const fresh = await addUser(true, hoursAgo(1));
    await addSession("fresh-guest", fresh);
    expect(await cleanupGuests(db)).toBe(0);
    expect(await sessionExists("fresh-guest")).toBe(true);
  });
});
