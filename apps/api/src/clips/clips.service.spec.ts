import type { ParsedReplay, ReplayParticipant } from "@rifter/analysis";
import { describe, expect, it, vi } from "vitest";
import type { MatchesRepository } from "../matches/matches.repository";
import { InMemoryReplayStorage } from "../storage/in-memory-replay-storage";
import type { ReplayObject } from "../storage/replay-storage";
import { ClipsService } from "./clips.service";

const userId = "test-user";
const gameId = "EUW1_42";
const participants: ReplayParticipant[] = Array.from({ length: 10 }, (_, index) => ({
  participantId: index + 1,
  team: index < 5 ? 100 : 200,
  championName: `Champion${index + 1}`,
}));
const parsedReplay: ParsedReplay = {
  schemaVersion: 1,
  matchId: gameId,
  gameVersion: "15.1.1",
  durationMs: 100_000,
  participants,
  positions: Array.from({ length: 100 }, (_, t) => ({ t: t * 1000, participantId: 1, x: 1000 + t, y: 1000 })),
  wards: [{ t: 20_000, id: 1, team: 100, x: 5000, y: 5000, expiresAt: 50_000 }],
  events: [{ t: 60_000, kind: "champion-kill", participantId: 2, victimId: 1, x: 1000, y: 1000 }],
};

function setup() {
  const storage = new InMemoryReplayStorage();
  const get = vi.fn(async (owner: string, id: string) =>
    id === gameId && owner === userId ? { match: { info: { participants: [{ puuid: owner }] } } } : undefined,
  );
  const service = new ClipsService({ get } as unknown as MatchesRepository, storage);
  return { service, storage };
}

describe("ClipsService", () => {
  it("slices the owner's parsed replay to the padded moment window", async () => {
    const { service, storage } = setup();
    const object: ReplayObject = { userId, gameId, kind: "parsed" };
    await storage.putObject(object, Buffer.from(JSON.stringify(parsedReplay)));

    const clip = await service.clip(userId, gameId, 60_000, 62_000);

    expect(clip.source).toMatchObject({ start: 30_000, end: 72_000 });
    expect(clip.positions).toHaveLength(43);
    expect(clip.events).toHaveLength(1);
    expect(clip.wards).toHaveLength(1);
  });

  it("rejects other players, missing parsed input, and invalid stored input", async () => {
    const { service, storage } = setup();
    await expect(service.clip("other-player", gameId, 60_000, 62_000)).rejects.toMatchObject({
      code: "CLIP_MATCH_NOT_FOUND",
    });
    await expect(service.clip(userId, gameId, 60_000, 62_000)).rejects.toMatchObject({ code: "CLIP_SOURCE_NOT_FOUND" });

    await storage.putObject({ userId, gameId, kind: "parsed" }, Buffer.from("{}"));
    await expect(service.clip(userId, gameId, 60_000, 62_000)).rejects.toMatchObject({ code: "INVALID_PARSED_REPLAY" });
  });

  it("rejects windows starting after the replay ends", async () => {
    const { service, storage } = setup();
    await storage.putObject({ userId, gameId, kind: "parsed" }, Buffer.from(JSON.stringify(parsedReplay)));
    await expect(service.clip(userId, gameId, 101_000, 102_000)).rejects.toMatchObject({ code: "INVALID_CLIP_WINDOW" });
  });
});
