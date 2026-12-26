import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { STAGING_REVIEWER_SESSION_KIND } from "./auth-session.types";
import { STAGING_REVIEWER_PUUID, StagingReviewerService } from "./staging-reviewer.service";

const CODE = "a".repeat(48);
const ENV: Record<string, string | number> = {
  STAGING_REVIEWER_CODE: CODE,
  STAGING_REVIEWER_REDIRECT_URL: "https://staging.example.test/",
  STAGING_REVIEWER_SESSION_TTL_HOURS: 2,
};

function setup(env: Record<string, string | number> = ENV) {
  const repository = { createSession: vi.fn(async () => undefined) };
  const config = { get: (key: string) => env[key] };
  const service = new StagingReviewerService(config as never, repository as never);
  return { service, repository };
}

describe("StagingReviewerService", () => {
  it("creates a demo-owned server session for the exact reviewer code", async () => {
    const { service, repository } = setup();

    const result = await service.createSession(CODE);

    expect(result).toBeDefined();
    expect(result?.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result?.redirectUrl).toBe("https://staging.example.test/");
    expect(repository.createSession).toHaveBeenCalledWith(
      createHash("sha256").update(result!.sessionToken, "utf8").digest("hex"),
      STAGING_REVIEWER_PUUID,
      expect.any(Date),
      STAGING_REVIEWER_SESSION_KIND,
    );
    expect(JSON.stringify(repository.createSession.mock.calls)).not.toContain(result!.sessionToken);
    expect(JSON.stringify(repository.createSession.mock.calls)).not.toContain(CODE);
  });

  it("rejects a wrong code without creating a session", async () => {
    const { service, repository } = setup();

    await expect(service.createSession(`b${CODE.slice(1)}`)).resolves.toBeUndefined();
    expect(repository.createSession).not.toHaveBeenCalled();
  });

  it("is disabled unless both reviewer access values are configured", async () => {
    const { service } = setup({ STAGING_REVIEWER_SESSION_TTL_HOURS: 2 });

    expect(service.configured()).toBe(false);
    await expect(service.createSession(CODE)).resolves.toBeUndefined();
  });
});
