import { Controller, Get, Param, Query } from "@nestjs/common";
import type { ReplayClip } from "@rifter/analysis";
import { z } from "zod";
import { Identity } from "../auth/identity.decorator";
import type { PlayerIdentity } from "../auth/identity";
import { ZodValidationPipe } from "../shared/zod-validation.pipe";
import { ClipsService } from "./clips.service";

const gameIdPipe = new ZodValidationPipe(z.string().regex(/^[A-Z0-9]{2,8}_[1-9][0-9]{0,18}$/));
const timestampSchema = z.coerce
  .number()
  .int()
  .min(0)
  .max(3 * 60 * 60 * 1000);
const windowSchema = z
  .object({ tStart: timestampSchema, tEnd: timestampSchema })
  .refine((window) => window.tEnd >= window.tStart, { message: "tEnd must be after tStart" });

@Controller("clips")
export class ClipsController {
  public constructor(private readonly clipsService: ClipsService) {}

  @Get(":gameId")
  public async clip(
    @Identity() identity: PlayerIdentity,
    @Param("gameId", gameIdPipe) gameId: string,
    @Query(new ZodValidationPipe(windowSchema)) window: { tStart: number; tEnd: number },
  ): Promise<ReplayClip> {
    return this.clipsService.clip(identity.puuid, gameId, window.tStart, window.tEnd);
  }
}
