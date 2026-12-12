import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "../../test/server";
import { pingHealth } from "./pingHealth";

describe("pingHealth", () => {
  it("resolves once health answers", async () => {
    await expect(pingHealth()).resolves.toBe(true);
  });

  it("resolves, like a failed ping, when health never answers within the timeout", async () => {
    server.use(
      http.get("/api/health", async () => {
        await delay("infinite");
        return HttpResponse.json({ ok: true });
      }),
    );

    await expect(pingHealth(20)).resolves.toBe(true);
  });
});
