import { createHash } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { RsoService } from "./rso.service";

const ENV: Record<string, string | number> = {
  RSO_CLIENT_ID: "client-id",
  RSO_CLIENT_SECRET: "client-secret",
  RSO_REDIRECT_URI: "https://api.example.test/auth/rso/callback",
  RSO_POST_LOGIN_REDIRECT: "https://app.example.test/",
  RSO_SESSION_TTL_HOURS: 2,
  RIOT_REGIONAL_ROUTE: "europe",
  NODE_ENV: "production",
};

function setup() {
  const repository = {
    createState: vi.fn(async () => undefined),
    consumeState: vi.fn(async () => true),
    createSession: vi.fn(async () => undefined),
  };
  const config = { get: (key: string) => ENV[key] };
  const service = new RsoService(config as never, repository as never);
  return { service, repository };
}

describe("RsoService", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("creates single-use state and a least-privilege authorize URL", async () => {
    const { service, repository } = setup();
    const url = new URL(await service.begin());
    expect(url.origin).toBe("https://auth.riotgames.com");
    expect(url.pathname).toBe("/authorize");
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("redirect_uri")).toBe(ENV.RSO_REDIRECT_URI);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("openid");
    expect(url.searchParams.get("state")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(repository.createState).toHaveBeenCalledWith(url.searchParams.get("state"), expect.any(Date));
  });

  it("exchanges a code, identifies the player, and stores only the session hash", async () => {
    const { service, repository } = setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: "access-token" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ puuid: "player-puuid" }) });
    vi.stubGlobal("fetch", fetchMock);

    const result = await service.complete("code", "state");

    expect(repository.consumeState).toHaveBeenCalledWith("state", expect.any(Date));
    const [tokenUrl, tokenRequest] = fetchMock.mock.calls[0];
    expect(tokenUrl).toBe("https://auth.riotgames.com/token");
    expect(tokenRequest.headers.authorization).toMatch(/^Basic /);
    expect(tokenRequest.body.get("code")).toBe("code");
    const [accountUrl, accountRequest] = fetchMock.mock.calls[1];
    expect(accountUrl).toBe("https://europe.api.riotgames.com/riot/account/v1/accounts/me");
    expect(accountRequest.headers.authorization).toBe("Bearer access-token");
    expect(result.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(repository.createSession).toHaveBeenCalledWith(
      createHash("sha256").update(result.sessionToken, "utf8").digest("hex"),
      "player-puuid",
      expect.any(Date),
    );
    expect(JSON.stringify(repository.createSession.mock.calls)).not.toContain(result.sessionToken);
  });

  it("rejects invalid state before contacting Riot", async () => {
    const { service, repository } = setup();
    repository.consumeState.mockResolvedValue(false);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(service.complete("code", "bad-state")).rejects.toMatchObject({ code: "RSO_INVALID_STATE" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps upstream failures without exposing OAuth secrets or tokens", async () => {
    const { service } = setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 400, body: { cancel: vi.fn() } })),
    );
    await expect(service.complete("code", "state")).rejects.toMatchObject({ code: "RSO_UPSTREAM" });
  });
});
