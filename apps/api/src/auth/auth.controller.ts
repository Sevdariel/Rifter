import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { z } from "zod";

import { ZodValidationPipe } from "../shared/zod-validation.pipe";
import { AuthSessionService, SESSION_COOKIE } from "./auth-session.service";
import { Identity } from "./identity.decorator";
import type { PlayerIdentity } from "./identity";
import { Public } from "./public.decorator";
import { RsoService } from "./rso.service";
import { stagingReviewerPage } from "./staging-reviewer-page";
import { StagingReviewerService } from "./staging-reviewer.service";

const REVIEWER_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

const callbackSchema = z.object({
  code: z.string().min(1).max(4096),
  state: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/),
});

const reviewerCodeSchema = z.strictObject({
  code: z.string().min(1).max(128),
});

@Controller("auth")
export class AuthController {
  public constructor(
    private readonly rsoService: RsoService,
    private readonly authSessionService: AuthSessionService,
    private readonly stagingReviewerService: StagingReviewerService,
  ) {}

  @Public()
  @Get("rso/login")
  public async login(@Res() response: Response): Promise<void> {
    if (!this.rsoService.configured() && this.stagingReviewerService.configured()) {
      response.redirect(HttpStatus.SEE_OTHER, "/auth/staging/reviewer");
      return;
    }
    response.redirect(HttpStatus.SEE_OTHER, await this.rsoService.begin());
  }

  @Public()
  @Get("rso/callback")
  public async callback(
    @Query(new ZodValidationPipe(callbackSchema)) query: { code: string; state: string },
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.rsoService.complete(query.code, query.state);
    response.setHeader(
      "Set-Cookie",
      sessionCookie(result.sessionToken, result.expiresAt, this.rsoService.secureCookies()),
    );
    response.redirect(HttpStatus.SEE_OTHER, result.redirectUrl);
  }

  @Public()
  @Get("staging/reviewer")
  public reviewerForm(@Res() response: Response): void {
    if (!this.stagingReviewerService.configured()) {
      response.sendStatus(HttpStatus.NOT_FOUND);
      return;
    }
    sendReviewerPage(response, HttpStatus.OK, false);
  }

  @Public()
  @Post("staging/reviewer")
  @HttpCode(HttpStatus.SEE_OTHER)
  @Throttle(REVIEWER_THROTTLE)
  public async reviewerLogin(
    @Body(new ZodValidationPipe(reviewerCodeSchema)) body: { code: string },
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.stagingReviewerService.createSession(body.code);
    if (!result) {
      sendReviewerPage(response, HttpStatus.UNAUTHORIZED, true);
      return;
    }
    response.setHeader(
      "Set-Cookie",
      sessionCookie(result.sessionToken, result.expiresAt, this.rsoService.secureCookies()),
    );
    response.redirect(HttpStatus.SEE_OTHER, result.redirectUrl);
  }

  @Get("me")
  public me(@Identity() identity: PlayerIdentity): PlayerIdentity {
    return identity;
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  public async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    await this.authSessionService.revoke(request);
    response.setHeader("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
  }
}

function sessionCookie(token: string, expiresAt: Date, secure: boolean): string {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function sendReviewerPage(response: Response, status: HttpStatus, invalidCode: boolean): void {
  response.status(status);
  response.setHeader("Cache-Control", "no-store");
  response.type("html");
  response.send(stagingReviewerPage(invalidCode));
}
