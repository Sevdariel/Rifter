import type { Request } from "express";

import { Injectable } from "@nestjs/common";

import { AuthRepository } from "./auth.repository";
import { sessionTokenHash } from "./rso.service";
import type { AuthSessionRecord } from "./auth-session.types";

export const SESSION_COOKIE = "rifter_session";

/** Validates browser session cookies without exposing token material to the application surface. */
@Injectable()
export class AuthSessionService {
  public constructor(private readonly authRepository: AuthRepository) {}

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
