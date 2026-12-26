import type { Request } from "express";

import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import type { Env } from "../config/env.validation";
import { AuthRepository } from "./auth.repository";
import { sessionTokenHash } from "./rso.service";
import type { AuthSessionRecord } from "./auth-session.types";

export const SESSION_COOKIE = "rifter_session";
export const SESSION_PRUNE_INTERVAL_MS = 60 * 60 * 1000;

/** Validates browser session cookies without exposing token material to the application surface. */
@Injectable()
export class AuthSessionService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(AuthSessionService.name);
  private pruneTimer?: NodeJS.Timeout;

  public constructor(
    private readonly authRepository: AuthRepository,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  public onModuleInit(): void {
    if (!this.configService.get("DATABASE_URL", { infer: true })) return;
    this.pruneTimer = setInterval(() => void this.pruneExpiredSessions(), SESSION_PRUNE_INTERVAL_MS);
    this.pruneTimer.unref();
  }

  public onApplicationShutdown(): void {
    if (this.pruneTimer) clearInterval(this.pruneTimer);
  }

  /** Exposed for tests; the interval calls the same path. */
  public async pruneExpiredSessions(): Promise<void> {
    try {
      await this.authRepository.pruneExpired(new Date());
    } catch (error: unknown) {
      const label = error instanceof Error ? error.message : String(error);
      this.logger.warn(`expired auth session pruning failed: ${label}`);
    }
  }

  public async resolveSession(request: Request): Promise<AuthSessionRecord | undefined> {
    const token = sessionTokenFromRequest(request);
    if (!token) return undefined;
    return this.authRepository.findSession(sessionTokenHash(token), new Date());
  }

  public async revoke(request: Request): Promise<void> {
    const token = sessionTokenFromRequest(request);
    if (token) await this.authRepository.deleteSession(sessionTokenHash(token));
  }
}

export function sessionTokenFromRequest(request: Request): string | undefined {
  const header = request.headers.cookie;
  if (!header || Array.isArray(header)) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== SESSION_COOKIE) continue;
    const value = rest.join("=");
    return /^[A-Za-z0-9_-]{32,128}$/.test(value) ? value : undefined;
  }
  return undefined;
}
