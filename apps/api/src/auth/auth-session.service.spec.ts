import type { Request } from "express";
import { describe, expect, it, vi } from "vitest";

import { AuthSessionService, sessionTokenFromRequest } from "./auth-session.service";
import { sessionTokenHash } from "./rso.service";

const token = "abcDEF123_-abcDEF123_-abcDEF123_-abcDEF123_-";

describe("AuthSessionService", () => {
  it("extracts only strict bearer-shaped session cookie values", () => {
    const request = { headers: { cookie: `other=x; rifter_session=${token}` } } as Request;
    expect(sessionTokenFromRequest(request)).toBe(token);
    expect(sessionTokenFromRequest({ headers: {} } as Request)).toBeUndefined();
    expect(sessionTokenFromRequest({ headers: { cookie: "rifter_session=bad/value" } } as Request)).toBeUndefined();
  });

  it("resolves a puuid through the token hash and revokes the same hash", async () => {
    const repository = {
      findSession: vi.fn(async () => ({ puuid: "player-puuid", sessionKind: "rso" })),
      deleteSession: vi.fn(async () => undefined),
    };
    const service = new AuthSessionService(repository as never);
    const request = { headers: { cookie: `rifter_session=${token}` } } as Request;

    await expect(service.resolveSession(request)).resolves.toEqual({ puuid: "player-puuid", sessionKind: "rso" });
    await service.revoke(request);

    const hash = sessionTokenHash(token);
    expect(repository.findSession).toHaveBeenCalledWith(hash, expect.any(Date));
    expect(repository.deleteSession).toHaveBeenCalledWith(hash);
  });
});
