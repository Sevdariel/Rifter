import { parsedReplaySchema } from "@rifter/analysis";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { MatchesRepository } from "../matches/matches.repository";
import { ApiException } from "../shared/errors";
import { ReplayStorage, type ReplayKind, type ReplayObject } from "./replay-storage";
import type { ReplayStatus } from "./replay-upload.types";

export const REPLAY_LIMITS: Readonly<Record<ReplayKind, number>> = {
  rofl: 100_000_000,
  json: 8_000_000,
  parsed: 20_000_000,
};

@Injectable()
export class ReplayService {
  public constructor(
    private readonly matchesRepository: MatchesRepository,
    @Inject(ReplayStorage) private readonly replayStorage: ReplayStorage | null,
  ) {}

  public async upload(userId: string, gameId: string, kind: ReplayKind, bytes: Buffer): Promise<void> {
    const storage = this.requireStorage();
    await this.requireOwnership(userId, gameId);
    if (bytes.length > REPLAY_LIMITS[kind]) {
      throw new ApiException("REPLAY_TOO_LARGE", "Replay exceeds its size limit", HttpStatus.PAYLOAD_TOO_LARGE);
    }
    if (!validContent(gameId, kind, bytes)) {
      throw new ApiException("INVALID_REPLAY", "Invalid replay file", HttpStatus.BAD_REQUEST);
    }
    const object: ReplayObject = { userId, gameId, kind };
    await storage.putObject(object, bytes);
  }

  public async status(userId: string, gameId: string): Promise<ReplayStatus> {
    const storage = this.requireStorage();
    await this.requireOwnership(userId, gameId);
    const rofl: ReplayObject = { userId, gameId, kind: "rofl" };
    const json: ReplayObject = { userId, gameId, kind: "json" };
    const parsed: ReplayObject = { userId, gameId, kind: "parsed" };
    const [replay, capture, timeline] = await Promise.all([
      storage.headObject(rofl),
      storage.headObject(json),
      storage.headObject(parsed),
    ]);
    const status: ReplayStatus = { gameId, files: { rofl: !!replay, json: !!capture, parsed: !!timeline } };
    return status;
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
      throw new ApiException("REPLAY_MATCH_NOT_FOUND", "Own completed match is not cached", HttpStatus.NOT_FOUND);
    }
  }
}

function validContent(gameId: string, kind: ReplayKind, bytes: Buffer): boolean {
  if (kind === "rofl") {
    return (
      bytes.length > 6 &&
      (bytes.subarray(0, 6).equals(Buffer.from("RIOT\0\0")) || bytes.subarray(0, 6).equals(Buffer.from("RIOT\x02\0")))
    );
  }
  try {
    const data: unknown = JSON.parse(bytes.toString("utf8"));
    if (kind === "parsed") {
      const parsed = parsedReplaySchema.safeParse(data);
      return parsed.success && parsed.data.matchId === gameId;
    }
    return (
      typeof data === "object" &&
      data !== null &&
      "gameId" in data &&
      typeof data.gameId === "number" &&
      Number.isSafeInteger(data.gameId) &&
      gameId.endsWith(`_${data.gameId}`) &&
      "points" in data &&
      Array.isArray(data.points) &&
      data.points.length > 0 &&
      "events" in data &&
      typeof data.events === "object" &&
      data.events !== null
    );
  } catch {
    return false;
  }
}
