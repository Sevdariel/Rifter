import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { createHash, timingSafeEqual } from "node:crypto";

import type { Env } from "../config/env.validation";
import type { AuthenticatedRequest } from "./identity";
import { AuthSessionService } from "./auth-session.service";
import { IdentityResolver } from "./identity";
import { IS_PUBLIC_KEY } from "./public.decorator";

// Hashing first keeps the compare constant-time with respect to token length.
function tokensEqual(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

/**
 * Requires either the machine X-Rifter-Token credential or a valid browser
 * session cookie on every non-public route. Browser cookies are SameSite=Strict
 * and bearer use requires a custom header, so cross-site browser sends cannot
 * authenticate a mutation without passing the CORS allowlist.
 */
@Injectable()
export class TokenAuthGuard implements CanActivate {
  constructor(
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
      if (!tokensEqual(token, expected)) {
        throw new UnauthorizedException();
      }
      request.identity = await this.identityResolver.resolve(request);
      return true;
    }
    const puuid = await this.authSessionService.resolvePuuid(request);
    if (!puuid) {
      throw new UnauthorizedException();
    }
    request.identity = { puuid };
    return true;
  }
}
