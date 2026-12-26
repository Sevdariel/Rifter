import type { ConfigService } from "@nestjs/config";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { Writable } from "node:stream";
import { pinoHttp, type Options as PinoHttpOptions } from "pino-http";
import { describe, expect, it } from "vitest";

import type { Env } from "../config/env.validation";
import { pinoOptions } from "./pino-options.factory";

function config(level: string): ConfigService<Env, true> {
  return { get: () => level } as unknown as ConfigService<Env, true>;
}

function req(headers: Record<string, string>, url = "/reports"): IncomingMessage {
  return { headers, url } as unknown as IncomingMessage;
}

describe("pinoOptions", () => {
  it("sets the level from LOG_LEVEL", () => {
    const params = pinoOptions(config("debug"));
    expect(params.pinoHttp?.level).toBe("debug");
  });

  it("honors inbound x-request-id, falls back to a generated uuid", () => {
    const params = pinoOptions(config("info"));
    const genReqId = params.pinoHttp?.genReqId;
    const withId = genReqId?.(req({ "x-request-id": "req-123" }), {} as ServerResponse);
    expect(withId).toBe("req-123");
    const generated = genReqId?.(req({}), {} as ServerResponse);
    expect(generated).toMatch(/^[0-9a-f-]{36}$/);
    // Overlong inbound ids are ignored — they can be attacker-controlled.
    const long = genReqId?.(req({ "x-request-id": "x".repeat(200) }), {} as ServerResponse);
    expect(long).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("suppresses health and metrics access logs, keeps real routes", () => {
    const params = pinoOptions(config("info"));
    const ignore = params.pinoHttp?.autoLogging;
    const ignores = typeof ignore === "object" ? ignore.ignore : undefined;
    expect(ignores?.(req({}, "/health"))).toBe(true);
    expect(ignores?.(req({}, "/metrics"))).toBe(true);
    expect(ignores?.(req({}, "/health?x=1"))).toBe(true);
    expect(ignores?.(req({}, "/reports"))).toBe(false);
  });

  it("redacts credential headers", () => {
    const params = pinoOptions(config("info"));
    const redact = params.pinoHttp?.redact;
    const paths = (redact as { paths: string[] }).paths.join(" ");
    expect(paths).toContain("x-rifter-token");
    expect(paths).toContain("authorization");
    expect(paths).toContain("cookie");
    expect(paths).toContain("x-riot-token");
    expect(paths).toContain("set-cookie");
  });

  it("never writes a live session cookie or OAuth query material to access logs", async () => {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(String(chunk));
        callback();
      },
    });
    const options = pinoOptions(config("info")).pinoHttp as PinoHttpOptions;
    const middleware = pinoHttp(options, stream);
    const server = createServer((request, response) => {
      middleware(request, response, () => {
        response.setHeader("set-cookie", "rifter_session=live-session-token; Path=/; HttpOnly");
        response.end("ok");
      });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const port = (server.address() as AddressInfo).port;
      const response = await fetch(`http://127.0.0.1:${port}/auth/rso/callback?code=oauth-secret&state=state-secret`);
      expect(response.status).toBe(200);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await new Promise<void>((resolve) => setImmediate(resolve));

    const logs = chunks.join("");
    expect(logs).toContain('"url":"/auth/rso/callback"');
    expect(logs).toContain('"set-cookie":"[Redacted]"');
    expect(logs).not.toContain("live-session-token");
    expect(logs).not.toContain("oauth-secret");
    expect(logs).not.toContain("state-secret");
    expect(logs).not.toContain('"query"');
  });
});
