import { createHash, randomBytes } from "node:crypto";

import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";

import type { Env } from "../config/env.validation";
import { ApiException } from "../shared/errors";
import { AuthRepository } from "./auth.repository";

const STATE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;
const OAUTH_ORIGIN = "https://auth.riotgames.com";

const tokenResponseSchema = z.object({ access_token: z.string().min(1) });
const accountSchema = z.object({ puuid: z.string().min(1) });

export interface RsoLoginResult {
  sessionToken: string;
  expiresAt: Date;
  redirectUrl: string;
}

export interface RsoConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  postLoginRedirect: string;
  sessionTtlHours: number;
}

/** Riot Sign-On flow: state, code exchange, account identification, session creation. */
@Injectable()
export class RsoService {
  public constructor(
    private readonly configService: ConfigService<Env, true>,
    private readonly authRepository: AuthRepository,
  ) {}

  public configured(): boolean {
    return this.config() !== undefined;
  }

  public async begin(): Promise<string> {
    const config = this.requireConfig();
    const state = randomBytes(32).toString("base64url");
    await this.authRepository.createState(state, new Date(Date.now() + STATE_TTL_MS));
    const url = new URL(`${OAUTH_ORIGIN}/authorize`);
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", config.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);
    // No offline_access: Rifter identifies the player at sign-in and does not
    // need refresh-token access after the browser session expires.
    url.searchParams.set("scope", "openid");
    return url.toString();
  }

  public async complete(code: string, state: string): Promise<RsoLoginResult> {
    const config = this.requireConfig();
    const consumed = await this.authRepository.consumeState(state, new Date());
    if (!consumed) {
      throw new ApiException("RSO_INVALID_STATE", "Riot sign-on state is invalid or expired", HttpStatus.UNAUTHORIZED);
    }
    const accessToken = await this.exchangeCode(config, code);
    const puuid = await this.fetchPuuid(accessToken);
    const sessionToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + config.sessionTtlHours * 60 * 60 * 1000);
    await this.authRepository.createSession(sessionTokenHash(sessionToken), puuid, expiresAt);
    return { sessionToken, expiresAt, redirectUrl: config.postLoginRedirect };
  }

  public secureCookies(): boolean {
    return this.configService.get("NODE_ENV", { infer: true }) === "production";
  }

  private async exchangeCode(config: RsoConfig, code: string): Promise<string> {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirectUri,
    });
    let response: Response;
    try {
      response = await fetch(`${OAUTH_ORIGIN}/token`, {
        method: "POST",
        headers: {
          authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`,
          "content-type": "application/x-www-form-urlencoded",
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw upstreamError();
    }
    if (!response.ok) {
      void response.body?.cancel();
      throw upstreamError();
    }
    const payload = await responseJson(response);
    const parsed = tokenResponseSchema.safeParse(payload);
    if (!parsed.success) throw upstreamError();
    return parsed.data.access_token;
  }

  private async fetchPuuid(accessToken: string): Promise<string> {
    const route = this.configService.get("RIOT_REGIONAL_ROUTE", { infer: true });
    let response: Response;
    try {
      response = await fetch(`https://${route}.api.riotgames.com/riot/account/v1/accounts/me`, {
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw upstreamError();
    }
    if (!response.ok) {
      void response.body?.cancel();
      throw upstreamError();
    }
    const payload = await responseJson(response);
    const parsed = accountSchema.safeParse(payload);
    if (!parsed.success) throw upstreamError();
    return parsed.data.puuid;
  }

  private config(): RsoConfig | undefined {
    const clientId = this.configService.get("RSO_CLIENT_ID", { infer: true });
    const clientSecret = this.configService.get("RSO_CLIENT_SECRET", { infer: true });
    const redirectUri = this.configService.get("RSO_REDIRECT_URI", { infer: true });
    const postLoginRedirect = this.configService.get("RSO_POST_LOGIN_REDIRECT", { infer: true });
    const sessionTtlHours = this.configService.get("RSO_SESSION_TTL_HOURS", { infer: true });
    if (!clientId || !clientSecret || !redirectUri || !postLoginRedirect) return undefined;
    return { clientId, clientSecret, redirectUri, postLoginRedirect, sessionTtlHours };
  }

  private requireConfig(): RsoConfig {
    const config = this.config();
    if (!config) {
      throw new ApiException("RSO_NOT_CONFIGURED", "Riot Sign-On is not configured", HttpStatus.SERVICE_UNAVAILABLE);
    }
    return config;
  }
}

export function sessionTokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

async function responseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw upstreamError();
  }
}

function upstreamError(): ApiException {
  return new ApiException("RSO_UPSTREAM", "Riot sign-on could not be completed", HttpStatus.BAD_GATEWAY);
}
