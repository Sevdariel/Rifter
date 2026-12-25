import { randomBytes } from "node:crypto";

import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import type { Env } from "../config/env.validation";
import { AuthRepository } from "./auth.repository";
import { STAGING_REVIEWER_SESSION_KIND } from "./auth-session.types";
import { sessionTokenHash } from "./rso.service";
import { secretsEqual } from "./secret-compare";
import type { StagingReviewerConfig, StagingReviewerLoginResult } from "./staging-reviewer.types";

/** Fixture owner used by the sanitized staging demo data. */
export const STAGING_REVIEWER_PUUID = "puuid-target";

/**
 * Staging-only reviewer access. This is not account registration and never
 * replaces RSO in production: it exchanges a high-entropy operator-provided
 * code for a normal server-side session bound to sanitized demo data.
 */
@Injectable()
export class StagingReviewerService {
  public constructor(
    private readonly configService: ConfigService<Env, true>,
    private readonly authRepository: AuthRepository,
  ) {}

  public configured(): boolean {
    return this.config() !== undefined;
  }

  /** Returns undefined for an invalid code so the controller can re-render a generic form error. */
  public async createSession(code: string): Promise<StagingReviewerLoginResult | undefined> {
    const config = this.config();
    if (!config || !secretsEqual(code, config.code)) return undefined;

    const sessionToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + config.sessionTtlHours * 60 * 60 * 1000);
    await this.authRepository.createSession(
      sessionTokenHash(sessionToken),
      STAGING_REVIEWER_PUUID,
      expiresAt,
      STAGING_REVIEWER_SESSION_KIND,
    );
    return { sessionToken, expiresAt, redirectUrl: config.redirectUrl };
  }

  private config(): StagingReviewerConfig | undefined {
    const code = this.configService.get("STAGING_REVIEWER_CODE", { infer: true });
    const redirectUrl = this.configService.get("STAGING_REVIEWER_REDIRECT_URL", { infer: true });
    const sessionTtlHours = this.configService.get("STAGING_REVIEWER_SESSION_TTL_HOURS", { infer: true });
    if (!code || !redirectUrl) return undefined;
    return { code, redirectUrl, sessionTtlHours };
  }
}
