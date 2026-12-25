import { Controller, Get, HttpCode, HttpStatus, Param, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { Identity } from "../auth/identity.decorator";
import type { PlayerIdentity } from "../auth/identity";
import { ApiException } from "../shared/errors";
import { ZodValidationPipe } from "../shared/zod-validation.pipe";
import type { ReplayKind } from "./replay-storage";
import { REPLAY_LIMITS, ReplayService } from "./replay.service";
import type { ReplayStatus } from "./replay-upload.types";

const gameIdPipe = new ZodValidationPipe(z.string().regex(/^[A-Z0-9]{2,8}_[1-9][0-9]{0,18}$/));
const kindPipe = new ZodValidationPipe(z.enum(["rofl", "json", "parsed"]));

@Controller("replays")
export class ReplayController {
  public constructor(private readonly replayService: ReplayService) {}

  @Put(":gameId/:kind")
  @HttpCode(HttpStatus.NO_CONTENT)
  public async upload(
    @Identity() identity: PlayerIdentity,
    @Param("gameId", gameIdPipe) gameId: string,
    @Param("kind", kindPipe) kind: ReplayKind,
    @Req() request: Request,
  ): Promise<void> {
    if (!request.is("application/octet-stream") || request.headers["content-encoding"]) {
      throw new ApiException(
        "INVALID_REPLAY_MEDIA",
        "Send uncompressed application/octet-stream",
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      );
    }
    const limit = REPLAY_LIMITS[kind];
    const length = Number(request.headers["content-length"]);
    if (!Number.isSafeInteger(length) || length <= 0) {
      throw new ApiException("INVALID_REPLAY_LENGTH", "Content-Length is required", HttpStatus.LENGTH_REQUIRED);
    }
    if (length > limit) {
      throw new ApiException("REPLAY_TOO_LARGE", "Replay exceeds its size limit", HttpStatus.PAYLOAD_TOO_LARGE);
    }
    const bytes = Buffer.alloc(length);
    let read = 0;
    for await (const chunk of request as AsyncIterable<Buffer>) {
      if (!Buffer.isBuffer(chunk) || read + chunk.length > length) break;
      read += chunk.copy(bytes, read);
    }
    if (read !== length) {
      throw new ApiException("INVALID_REPLAY_LENGTH", "Incomplete replay upload", HttpStatus.BAD_REQUEST);
    }
    await this.replayService.upload(identity.puuid, gameId, kind, bytes);
  }

  @Get(":gameId")
  public async status(
    @Identity() identity: PlayerIdentity,
    @Param("gameId", gameIdPipe) gameId: string,
  ): Promise<ReplayStatus> {
    return this.replayService.status(identity.puuid, gameId);
  }
}
