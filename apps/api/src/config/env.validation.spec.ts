import { describe, expect, it } from "vitest";

import { validateEnv } from "./env.validation";

const BASE = { API_AUTH_TOKEN: "test-token-123456" };

describe("validateEnv", () => {
  it("validates optional S3 configuration", () => {
    expect(validateEnv(BASE).S3_BUCKET).toBeUndefined();
    const env = validateEnv({ ...BASE, S3_BUCKET: "rifter-replays", S3_ENDPOINT: "http://minio:9000" });
    expect(env.S3_BUCKET).toBe("rifter-replays");
    expect(env.S3_REGION).toBe("us-east-1");
    expect(() => validateEnv({ ...BASE, S3_BUCKET: "folder/bucket" })).toThrow();
    expect(() => validateEnv({ ...BASE, S3_ACCESS_KEY_ID: "test-fixture" })).toThrow();
    expect(() => validateEnv({ ...BASE, S3_ENDPOINT: "file:///tmp" })).toThrow();
  });
  it("applies defaults and coerces PORT", () => {
    const env = validateEnv({ ...BASE, PORT: "3001" });
    expect(env.NODE_ENV).toBe("development");
    expect(env.PORT).toBe(3001);
    expect(env.HOST).toBe("127.0.0.1");
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:4200"]);
    expect(env.OLLAMA_BASE_URL).toBe("http://localhost:11434");
    expect(env.OLLAMA_THINK).toBe(false);
    expect(env.ANALYSIS_LOCALE).toBe("pl");
    expect(env.ANALYSIS_WORKER_ENABLED).toBe(true);
    expect(env.ANALYSIS_WORKER_POLL_MS).toBe(5000);
    expect(env.JOB_RETENTION_DAYS).toBe(30);
  });

  it("rejects an invalid PORT", () => {
    expect(() => validateEnv({ ...BASE, PORT: "not-a-port" })).toThrow();
  });

  it("requires API_AUTH_TOKEN with a minimum length", () => {
    expect(() => validateEnv({})).toThrow();
    expect(() => validateEnv({ API_AUTH_TOKEN: "short" })).toThrow();
  });

  it("splits CORS_ORIGINS into a trimmed list", () => {
    const env = validateEnv({ ...BASE, CORS_ORIGINS: " http://localhost:4200 , https://rifter.example " });
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:4200", "https://rifter.example"]);
  });

  it("enforces a loopback OLLAMA_BASE_URL", () => {
    for (const url of [
      "http://127.0.0.1:11434",
      "http://[::1]:11434",
      "http://localhost:11434",
      "http://host.docker.internal:11434",
    ]) {
      expect(validateEnv({ ...BASE, OLLAMA_BASE_URL: url }).OLLAMA_BASE_URL).toBe(url);
    }
    for (const url of ["http://192.168.1.10:11434", "https://ollama.example.com", "http://0.0.0.0:11434"]) {
      expect(() => validateEnv({ ...BASE, OLLAMA_BASE_URL: url })).toThrow();
    }
  });

  it("treats empty optional Ollama overrides as unset", () => {
    const env = validateEnv({ ...BASE, OLLAMA_MODEL: "", OLLAMA_FREE_VRAM_MB: "" });
    expect(env.OLLAMA_MODEL).toBeUndefined();
    expect(env.OLLAMA_FREE_VRAM_MB).toBeUndefined();
    const forced = validateEnv({ ...BASE, OLLAMA_MODEL: "qwen3.5:4b", OLLAMA_FREE_VRAM_MB: "8192" });
    expect(forced.OLLAMA_MODEL).toBe("qwen3.5:4b");
    expect(forced.OLLAMA_FREE_VRAM_MB).toBe(8192);
  });

  it("treats an empty RIOT_API_KEY compose passthrough as unset", () => {
    const env = validateEnv({ ...BASE, RIOT_API_KEY: "" });
    expect(env.RIOT_API_KEY).toBeUndefined();
  });

  it("treats empty OLLAMA_THINK as unset and parses explicit values", () => {
    expect(validateEnv({ ...BASE, OLLAMA_THINK: "" }).OLLAMA_THINK).toBe(false);
    expect(validateEnv({ ...BASE }).OLLAMA_THINK).toBe(false);
    expect(validateEnv({ ...BASE, OLLAMA_THINK: "true" }).OLLAMA_THINK).toBe(true);
    expect(() => validateEnv({ ...BASE, OLLAMA_THINK: "yes" })).toThrow();
  });

  it("rejects Riot route values that would redirect the request host", () => {
    for (const route of ["europe", "americas", "asia", "sea"]) {
      expect(validateEnv({ ...BASE, RIOT_REGIONAL_ROUTE: route }).RIOT_REGIONAL_ROUTE).toBe(route);
    }
    for (const route of ["evil#", "a/b", "host:443", "a@b", "EU-WEST"]) {
      expect(() => validateEnv({ ...BASE, RIOT_REGIONAL_ROUTE: route })).toThrow();
    }
  });

  it("parses OLLAMA_THINK only from explicit true", () => {
    expect(validateEnv({ ...BASE, OLLAMA_THINK: "true" }).OLLAMA_THINK).toBe(true);
    expect(validateEnv({ ...BASE, OLLAMA_THINK: "false" }).OLLAMA_THINK).toBe(false);
    expect(() => validateEnv({ ...BASE, OLLAMA_THINK: "yes" })).toThrow();
  });

  it("validates the analysis worker knobs", () => {
    const env = validateEnv({
      ...BASE,
      OLLAMA_MODEL: "custom:7b",
      OLLAMA_FREE_VRAM_MB: "9000",
      ANALYSIS_LOCALE: "en",
      ANALYSIS_WORKER_ENABLED: "false",
      ANALYSIS_WORKER_POLL_MS: "2000",
    });
    expect(env.OLLAMA_MODEL).toBe("custom:7b");
    expect(env.OLLAMA_FREE_VRAM_MB).toBe(9000);
    expect(env.ANALYSIS_LOCALE).toBe("en");
    expect(env.ANALYSIS_WORKER_ENABLED).toBe(false);
    expect(env.ANALYSIS_WORKER_POLL_MS).toBe(2000);

    expect(() => validateEnv({ ...BASE, OLLAMA_FREE_VRAM_MB: "-1" })).toThrow();
    expect(() => validateEnv({ ...BASE, ANALYSIS_LOCALE: "de" })).toThrow();
    expect(() => validateEnv({ ...BASE, ANALYSIS_WORKER_POLL_MS: "500" })).toThrow();
  });

  it("requires the complete RSO configuration and HTTPS production redirects", () => {
    const rso = {
      RSO_CLIENT_ID: "client-id",
      RSO_CLIENT_SECRET: "client-secret",
      RSO_REDIRECT_URI: "https://api.example.test/auth/rso/callback",
      RSO_POST_LOGIN_REDIRECT: "https://app.example.test/",
    };
    const env = validateEnv({ ...BASE, ...rso, RSO_SESSION_TTL_HOURS: "24" });
    expect(env.RSO_CLIENT_ID).toBe("client-id");
    expect(env.RSO_SESSION_TTL_HOURS).toBe(24);
    expect(validateEnv({ ...BASE, RSO_CLIENT_ID: "", RSO_CLIENT_SECRET: "" }).RSO_CLIENT_ID).toBeUndefined();
    expect(() => validateEnv({ ...BASE, RSO_CLIENT_ID: "client-id" })).toThrow();
    expect(() =>
      validateEnv({ ...BASE, ...rso, NODE_ENV: "production", RSO_REDIRECT_URI: "http://api.example.test/callback" }),
    ).toThrow();
    expect(() =>
      validateEnv({ ...BASE, ...rso, NODE_ENV: "production", RSO_POST_LOGIN_REDIRECT: "http://app.example.test/" }),
    ).toThrow();
  });

  it("requires paired high-entropy staging reviewer settings and HTTPS production redirects", () => {
    const reviewer = {
      STAGING_REVIEWER_CODE: "a".repeat(48),
      STAGING_REVIEWER_REDIRECT_URL: "https://staging.example.test/",
    };
    const env = validateEnv({ ...BASE, ...reviewer, STAGING_REVIEWER_SESSION_TTL_HOURS: "48" });
    expect(env.STAGING_REVIEWER_CODE).toBe(reviewer.STAGING_REVIEWER_CODE);
    expect(env.STAGING_REVIEWER_SESSION_TTL_HOURS).toBe(48);

    expect(() => validateEnv({ ...BASE, STAGING_REVIEWER_CODE: reviewer.STAGING_REVIEWER_CODE })).toThrow();
    expect(() => validateEnv({ ...BASE, ...reviewer, STAGING_REVIEWER_CODE: "short" })).toThrow();
    expect(() =>
      validateEnv({
        ...BASE,
        ...reviewer,
        NODE_ENV: "production",
        STAGING_REVIEWER_REDIRECT_URL: "http://staging.example.test/",
      }),
    ).toThrow();
  });
});
