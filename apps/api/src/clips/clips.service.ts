import { sliceReplayClip, parsedReplaySchema, type ReplayClip } from "@rifter/analysis";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { MatchesRepository } from "../matches/matches.repository";
import { ApiException } from "../shared/errors";
import { ReplayStorage, type ReplayObject } from "../storage/replay-storage";

@Injectable()
export class ClipsService {
  public constructor(
    private readonly matchesRepository: MatchesRepository,
    @Inject(ReplayStorage) private readonly replayStorage: ReplayStorage | null,
  ) {}

  public async clip(userId: string, gameId: string, tStart: number, tEnd: number): Promise<ReplayClip> {
    await this.requireOwnership(userId, gameId);
    const storage = this.requireStorage();
    const object: ReplayObject = { userId, gameId, kind: "parsed" };
    const bytes = await storage.getObject(object);
    if (!bytes) {
      throw new ApiException(
        "CLIP_SOURCE_NOT_FOUND",
        "Parsed replay is not available for this match",
        HttpStatus.NOT_FOUND,
      );
    }
    let input: unknown;
    try {
      input = JSON.parse(Buffer.from(bytes).toString("utf8"));
    } catch {
      throw invalidSource();
    }
    const parsed = parsedReplaySchema.safeParse(input);
    if (!parsed.success) throw invalidSource();
    try {
      return sliceReplayClip(parsed.data, { tStart, tEnd });
    } catch {
      throw new ApiException("INVALID_CLIP_WINDOW", "Invalid replay clip window", HttpStatus.BAD_REQUEST);
    }
  }

  private requireStorage(): ReplayStorage {
    if (!this.replayStorage) {
      throw new ApiException("STORAGE_UNAVAILABLE", "Replay storage is not configured", HttpStatus.SERVICE_UNAVAILABLE);
    }
    return this.replayStorage;
  }

  private async requireOwnership(userId: string, gameId: string): Promise<void> {
    const row = await this.matchesRepository.get(userId, gameId);
    if (!row?.match.info.participants.some(({ puuid }) => puuid === userId)) {
      throw new ApiException("CLIP_MATCH_NOT_FOUND", "Own completed match is not cached", HttpStatus.NOT_FOUND);
    }
  }
}

function invalidSource(): ApiException {
  return new ApiException("INVALID_PARSED_REPLAY", "Stored parsed replay does not match its contract", 422);
}
