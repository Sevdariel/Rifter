import { Module } from "@nestjs/common";

import { AuthController } from "./auth.controller";
import { AuthRepository } from "./auth.repository";
import { AuthSessionService } from "./auth-session.service";
import { RsoService } from "./rso.service";

import { DevIdentityResolver } from "./dev-identity.resolver";
import { IdentityResolver } from "./identity";

@Module({
  controllers: [AuthController],
  providers: [
    AuthRepository,
    AuthSessionService,
    RsoService,
    { provide: IdentityResolver, useClass: DevIdentityResolver },
  ],
  exports: [IdentityResolver, AuthSessionService],
})
export class AuthModule {}
