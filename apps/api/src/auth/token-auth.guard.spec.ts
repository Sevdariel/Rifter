import { ExecutionContext, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { describe, expect, it } from "vitest";

import { TokenAuthGuard } from "./token-auth.guard";

const SECRET = "correct-token";

function contextWith(
  headers: Record<string, string | string[] | undefined>,
  method = "GET",
  originalUrl = "/matches",
): ExecutionContext {
  const request = { headers, method, originalUrl, url: originalUrl } as never;
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function guard(isPublic: boolean) {
  const reflector = { getAllAndOverride: () => isPublic } as never;
  const config = { get: () => SECRET } as never;
  const resolver = { resolve: async () => ({ puuid: "dev-puuid" }) } as never;
  const sessions = { resolveSession: async () => undefined } as never;
  return new TokenAuthGuard(reflector, config, resolver, sessions);
}

describe("TokenAuthGuard", () => {
  it("passes public routes without a token", async () => {
    await expect(guard(true).canActivate(contextWith({}))).resolves.toBe(true);
  });

  it("rejects a missing header", async () => {
    await expect(guard(false).canActivate(contextWith({}))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejects a wrong token", async () => {
    await expect(guard(false).canActivate(contextWith({ "x-rifter-token": "wrong" }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("rejects a different-length token without leaking", async () => {
    await expect(guard(false).canActivate(contextWith({ "x-rifter-token": "x" }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("accepts a valid browser session cookie without the shared bearer", async () => {
    const reflector = { getAllAndOverride: () => false } as never;
    const config = { get: () => SECRET } as never;
    const resolver = { resolve: async () => ({ puuid: "dev-puuid" }) } as never;
    const sessions = { resolveSession: async () => ({ puuid: "session-puuid", sessionKind: "rso" }) } as never;
    const ctx = contextWith({ cookie: "rifter_session=abcDEF123_-abcDEF123_-abcDEF123_-abcDEF123_-" });
    const request = ctx.switchToHttp().getRequest<{ identity?: { puuid: string } }>();
    await expect(new TokenAuthGuard(reflector, config, resolver, sessions).canActivate(ctx)).resolves.toBe(true);
    expect(request.identity).toEqual({ puuid: "session-puuid" });
  });

  it("rejects when neither bearer nor browser session is valid", async () => {
    const reflector = { getAllAndOverride: () => false } as never;
    const config = { get: () => SECRET } as never;
    const resolver = { resolve: async () => ({ puuid: "dev-puuid" }) } as never;
    const sessions = { resolveSession: async () => undefined } as never;
    await expect(
      new TokenAuthGuard(reflector, config, resolver, sessions).canActivate(contextWith({})),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("allows read-only GET requests for staging reviewer sessions", async () => {
    const reflector = { getAllAndOverride: () => false } as never;
    const config = { get: () => SECRET } as never;
    const resolver = { resolve: async () => ({ puuid: "dev-puuid" }) } as never;
    const sessions = {
      resolveSession: async () => ({ puuid: "puuid-target", sessionKind: "staging-reviewer" }),
    } as never;
    const ctx = contextWith({ cookie: "rifter_session=abcDEF123_-abcDEF123_-abcDEF123_-abcDEF123_-" });
    const request = ctx.switchToHttp().getRequest<{ identity?: { puuid: string; readOnly?: boolean } }>();
    await expect(new TokenAuthGuard(reflector, config, resolver, sessions).canActivate(ctx)).resolves.toBe(true);
    expect(request.identity).toEqual({ puuid: "puuid-target", readOnly: true });
  });

  it("rejects mutations from staging reviewer sessions", async () => {
    const reflector = { getAllAndOverride: () => false } as never;
    const config = { get: () => SECRET } as never;
    const resolver = { resolve: async () => ({ puuid: "dev-puuid" }) } as never;
    const sessions = {
      resolveSession: async () => ({ puuid: "puuid-target", sessionKind: "staging-reviewer" }),
    } as never;
    const ctx = contextWith(
      { cookie: "rifter_session=abcDEF123_-abcDEF123_-abcDEF123_-abcDEF123_-" },
      "POST",
      "/matches/sync/recent",
    );
    await expect(new TokenAuthGuard(reflector, config, resolver, sessions).canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("allows staging reviewer sessions to revoke themselves through logout", async () => {
    const reflector = { getAllAndOverride: () => false } as never;
    const config = { get: () => SECRET } as never;
    const resolver = { resolve: async () => ({ puuid: "dev-puuid" }) } as never;
    const sessions = {
      resolveSession: async () => ({ puuid: "puuid-target", sessionKind: "staging-reviewer" }),
    } as never;
    const ctx = contextWith(
      { cookie: "rifter_session=abcDEF123_-abcDEF123_-abcDEF123_-abcDEF123_-" },
      "POST",
      "/auth/logout",
    );
    await expect(new TokenAuthGuard(reflector, config, resolver, sessions).canActivate(ctx)).resolves.toBe(true);
  });

  it("accepts the token and attaches the resolved identity", async () => {
    const ctx = contextWith({ "x-rifter-token": SECRET });
    const request = ctx.switchToHttp().getRequest<{ identity?: { puuid: string } }>();
    await expect(guard(false).canActivate(ctx)).resolves.toBe(true);
    expect(request.identity).toEqual({ puuid: "dev-puuid" });
  });
});
