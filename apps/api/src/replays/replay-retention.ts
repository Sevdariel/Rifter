const DAY_MS = 24 * 60 * 60 * 1_000;
const MAX_AGE_MS = 30 * DAY_MS;
const QUOTA_BYTES = 5_000_000_000n;
const PROTECTED_RECENT_COUNT = 3;

export interface RetainedReplay {
  readonly id: string;
  readonly storedAtMs: number;
  readonly sizeBytes: number;
  readonly pinned: boolean;
}

export interface ReplayCleanupPlan {
  readonly deleteIds: readonly string[];
  readonly quotaBlockedByProtection: boolean;
}

export function planReplayCleanup(replays: readonly RetainedReplay[], nowMs: number): ReplayCleanupPlan {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) {
    throw new RangeError("Invalid cleanup time");
  }

  const ids = new Set<string>();
  let remainingBytes = 0n;
  for (const replay of replays) {
    if (
      replay.id.length === 0 ||
      ids.has(replay.id) ||
      !Number.isSafeInteger(replay.storedAtMs) ||
      replay.storedAtMs < 0 ||
      replay.storedAtMs > nowMs ||
      !Number.isSafeInteger(replay.sizeBytes) ||
      replay.sizeBytes < 0
    ) {
      throw new RangeError("Invalid replay inventory");
    }
    ids.add(replay.id);
    remainingBytes += BigInt(replay.sizeBytes);
  }

  const oldestFirst = [...replays].sort(
    (a, b) => a.storedAtMs - b.storedAtMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const deleteIds: string[] = [];
  for (const replay of oldestFirst.slice(0, Math.max(0, oldestFirst.length - PROTECTED_RECENT_COUNT))) {
    if (!replay.pinned && (nowMs - replay.storedAtMs >= MAX_AGE_MS || remainingBytes > QUOTA_BYTES)) {
      deleteIds.push(replay.id);
      remainingBytes -= BigInt(replay.sizeBytes);
    }
  }
  return { deleteIds, quotaBlockedByProtection: remainingBytes > QUOTA_BYTES };
}
