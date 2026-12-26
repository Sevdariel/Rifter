import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import type { Env } from "../config/env.validation";
import type { AuthenticatedRequest } from "./identity";
import { AuthSessionService } from "./auth-session.service";
import { STAGING_REVIEWER_SESSION_KIND } from "./auth-session.types";
import { IdentityResolver } from "./identity";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { secretsEqual } from "./secret-compare";

/**
 * Requires either the machine X-Rifter-Token credential or a valid browser
 * session cookie on every non-public route. Browser cookies are SameSite=Strict
 * and bearer use requires a custom header, so cross-site browser sends cannot
 * authenticate a mutation without passing the CORS allowlist.
 */
@Injectable()
export class TokenAuthGuard implements CanActivate {
  public constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService<Env, true>,
    private readonly identityResolver: IdentityResolver,
    private readonly authSessionService: AuthSessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const expected = this.configService.get("API_AUTH_TOKEN", { infer: true });
    const header = request.headers["x-rifter-token"];
    const token = Array.isArray(header) ? header[0] : header;
    if (typeof token === "string") {
      if (!secretsEqual(token, expected)) {
        throw new UnauthorizedException();
      }
      request.identity = await this.identityResolver.resolve(request);
      return true;
    }
    const session = await this.authSessionService.resolveSession(request);
    if (!session) {
      throw new UnauthorizedException();
    }
    if (session.sessionKind === STAGING_REVIEWER_SESSION_KIND && !stagingReviewerRequestAllowed(request)) {
      throw new ForbiddenException("Staging reviewer sessions are read-only");
    }
    request.identity = {
      puuid: session.puuid,
      ...(session.sessionKind === STAGING_REVIEWER_SESSION_KIND ? { readOnly: true } : {}),
    };
    return true;
  }
}

function stagingReviewerRequestAllowed(request: AuthenticatedRequest): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const path = (request.originalUrl ?? request.url).split("?")[0];
  return method === "POST" && path === "/auth/logout";
}
