import { describe, expect, it, vi } from "vitest";
import type { MatchesRepository } from "../matches/matches.repository";
import { InMemoryReplayStorage } from "./in-memory-replay-storage";
import type { ReplayObject } from "./replay-storage";
import { ReplayService } from "./replay.service";

const userId = "test-user";
const gameId = "EUW1_42";
const rofl: ReplayObject = { userId, gameId, kind: "rofl" };
const file = Buffer.from("RIOT\x02\0fixture");
const json = Buffer.from(JSON.stringify({ gameId: 42, points: [{}], events: {} }));

function setup() {
  const storage = new InMemoryReplayStorage();
  const get = vi.fn(async (owner: string, id: string) =>
    id === gameId && ["test-user", "other-player"].includes(owner)
      ? { match: { info: { participants: [{ puuid: owner }] } } }
      : undefined,
  );
  const service = new ReplayService({ get } as unknown as MatchesRepository, storage);
  return { storage, service };
}

describe("ReplayService", () => {
  it("starts empty, stores both kinds independently and never rewrites a duplicate", async () => {
    const { service, storage } = setup();
    await expect(service.status(userId, gameId)).resolves.toEqual({
      gameId,
      files: { rofl: false, json: false, parsed: false },
    });
    await Promise.all([
      service.upload(userId, gameId, "rofl", file),
      service.upload(userId, gameId, "rofl", Buffer.from("RIOT\x02\0replacement")),
    ]);
    await service.upload(userId, gameId, "json", json);
    await expect(service.status(userId, gameId)).resolves.toEqual({
      gameId,
      files: { rofl: true, json: true, parsed: false },
    });
    await expect(service.status("other-player", gameId)).resolves.toEqual({
      gameId,
      files: { rofl: false, json: false, parsed: false },
    });
    await expect(storage.getObject(rofl)).resolves.toEqual(Uint8Array.from(file));
    await storage.deleteObject(rofl);
    await expect(storage.headObject(rofl)).resolves.toBeUndefined();
  });

  it("rejects unknown ownership, invalid magic and a mismatched JSON game ID", async () => {
    const { service, storage } = setup();
    await expect(service.upload("stranger", gameId, "rofl", file)).rejects.toMatchObject({
      code: "REPLAY_MATCH_NOT_FOUND",
    });
    await expect(service.status(userId, "EUW1_99")).rejects.toMatchObject({ code: "REPLAY_MATCH_NOT_FOUND" });
    await expect(service.upload(userId, gameId, "rofl", Buffer.from("invalid"))).rejects.toMatchObject({
      code: "INVALID_REPLAY",
    });
    await expect(
      service.upload(userId, gameId, "json", Buffer.from('{"gameId":99,"points":[{}],"events":{}}')),
    ).rejects.toMatchObject({ code: "INVALID_REPLAY" });
    await expect(storage.headObject(rofl)).resolves.toBeUndefined();
  });
});
