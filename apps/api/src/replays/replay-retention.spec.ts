import { describe, expect, it } from "vitest";
import { planReplayCleanup, type RetainedReplay } from "./replay-retention";

const DAY_MS = 86_400_000;
const NOW = 60 * DAY_MS;

function replay(id: string, ageDays: number, sizeBytes = 20_000_000, pinned = false): RetainedReplay {
  return { id, storedAtMs: NOW - ageDays * DAY_MS, sizeBytes, pinned };
}

describe("planReplayCleanup", () => {
  it("returns an empty plan for an empty or under-limit inventory", () => {
    for (const inventory of [[], [replay("a", 1)]]) {
      expect(planReplayCleanup(inventory, NOW)).toEqual({
        deleteIds: [],
        quotaBlockedByProtection: false,
      });
    }
  });

  it("expires at 30 days and retains pinned and the newest three even when expired", () => {
    const inventory = [
      replay("newest", 30),
      replay("boundary", 31),
      replay("pinned", 40, 20_000_000, true),
      replay("oldest", 50),
      replay("recent-1", 30),
      replay("recent-2", 30),
    ];
    const oldestAtBoundary = replay("boundary", 30);
    expect(planReplayCleanup(inventory, NOW).deleteIds).toEqual(["oldest", "boundary"]);
    expect(
      planReplayCleanup(
        inventory.map((entry) => (entry.id === "boundary" ? oldestAtBoundary : entry)),
        NOW,
      ).deleteIds,
    ).toEqual(["oldest", "boundary"]);
    expect(inventory[0]?.id).toBe("newest");
  });

  it("uses actual bytes and stable ID ordering until quota is met, without deleting at quota", () => {
    const inventory = [
      replay("c", 1, 1_000_000_000),
      replay("b", 1, 1_000_000_000),
      replay("a", 1, 1_000_000_000),
      replay("d", 1, 1_000_000_000),
      replay("e", 1, 1_000_000_000),
      replay("f", 1, 1_000_000_000),
    ];
    expect(planReplayCleanup(inventory, NOW).deleteIds).toEqual(["a"]);
    expect(planReplayCleanup(inventory.slice().reverse(), NOW).deleteIds).toEqual(["a"]);
    expect(
      planReplayCleanup(
        inventory.filter(({ id }) => id !== "a"),
        NOW,
      ).deleteIds,
    ).toEqual([]);
  });

  it("reports a protected overage without evicting protected files", () => {
    const inventory = [
      replay("pinned", 45, 5_000_000_000, true),
      replay("eligible", 15),
      replay("c", 3),
      replay("b", 2),
      replay("a", 1),
    ];
    expect(planReplayCleanup(inventory, NOW)).toEqual({
      deleteIds: ["eligible"],
      quotaBlockedByProtection: true,
    });
  });

  it("rejects invalid clocks, duplicate IDs, sizes and future storage timestamps", () => {
    expect(() => planReplayCleanup([], NaN)).toThrow(RangeError);
    expect(() => planReplayCleanup([replay("a", 3), replay("a", 2)], NOW)).toThrow(RangeError);
    expect(() => planReplayCleanup([replay("a", 1, -1)], NOW)).toThrow(RangeError);
    expect(() => planReplayCleanup([replay("a", -1)], NOW)).toThrow(RangeError);
  });
});
