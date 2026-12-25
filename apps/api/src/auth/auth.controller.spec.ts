import { describe, expect, it, vi } from "vitest";

import { AuthController } from "./auth.controller";

describe("AuthController", () => {
  it("sets a hardened session cookie before redirecting after RSO callback", async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    const rso = {
      complete: vi.fn(async () => ({
        sessionToken: "opaque-token",
        expiresAt,
        redirectUrl: "https://app.example.test/",
      })),
      secureCookies: () => true,
    };
    const sessions = { revoke: vi.fn() };
    const response = { setHeader: vi.fn(), redirect: vi.fn() };
    const controller = new AuthController(rso as never, sessions as never);

    await controller.callback({ code: "code", state: "a".repeat(43) }, response as never);

    const cookie = response.setHeader.mock.calls[0][1] as string;
    expect(cookie).toContain("rifter_session=opaque-token");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain("Domain=");
    expect(response.redirect).toHaveBeenCalledWith(303, "https://app.example.test/");
  });
});
