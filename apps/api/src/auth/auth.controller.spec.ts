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
    const reviewer = { configured: vi.fn(() => false), createSession: vi.fn() };
    const response = { setHeader: vi.fn(), redirect: vi.fn() };
    const controller = new AuthController(rso as never, sessions as never, reviewer as never);

    await controller.callback({ code: "code", state: "a".repeat(43) }, response as never);

    const cookie = response.setHeader.mock.calls[0][1] as string;
    expect(cookie).toContain("rifter_session=opaque-token");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain("Domain=");
    expect(response.redirect).toHaveBeenCalledWith(303, "https://app.example.test/");
  });

  it("sets the same hardened cookie after staging reviewer sign-in", async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    const reviewer = {
      configured: vi.fn(() => true),
      createSession: vi.fn(async () => ({
        sessionToken: "reviewer-session",
        expiresAt,
        redirectUrl: "https://staging.example.test/",
      })),
    };
    const rso = { secureCookies: () => true };
    const sessions = { revoke: vi.fn() };
    const response = { setHeader: vi.fn(), redirect: vi.fn(), status: vi.fn(), type: vi.fn(), send: vi.fn() };
    const controller = new AuthController(rso as never, sessions as never, reviewer as never);

    await controller.reviewerLogin({ code: "reviewer-code" }, response as never);

    const cookie = response.setHeader.mock.calls[0][1] as string;
    expect(cookie).toContain("rifter_session=reviewer-session");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Secure");
    expect(response.redirect).toHaveBeenCalledWith(303, "https://staging.example.test/");
  });

  it("returns a no-store generic form error for a bad reviewer code", async () => {
    const reviewer = { configured: vi.fn(() => true), createSession: vi.fn(async () => undefined) };
    const response = {
      setHeader: vi.fn(),
      redirect: vi.fn(),
      status: vi.fn(),
      type: vi.fn(),
      send: vi.fn(),
    };
    const controller = new AuthController(
      { secureCookies: () => true } as never,
      { revoke: vi.fn() } as never,
      reviewer as never,
    );

    await controller.reviewerLogin({ code: "bad-code" }, response as never);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(response.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(response.type).toHaveBeenCalledWith("html");
    const html = response.send.mock.calls[0][0] as string;
    expect(html).toContain("reviewer code is invalid");
    expect(html).not.toContain("bad-code");
    expect(response.redirect).not.toHaveBeenCalled();
  });
});
