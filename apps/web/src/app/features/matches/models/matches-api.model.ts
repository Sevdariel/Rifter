// Wire DTOs mirror apps/api matches response types — dates arrive as ISO strings.

export interface MatchSummary {
  matchId: string;
  queueId: number;
  gameCreationMs: number | null;
  gameDurationSec: number | null;
  fetchedAt: string;
}

export interface SyncRecentResult {
  requested: number;
  stored: number;
  skippedCached: number;
  skippedNonSr: number;
  matchIds: string[];
}

export interface SyncStatus {
  /** False for server-side read-only reviewer sessions. */
  writeAllowed: boolean;
  running: boolean;
  done: boolean;
  listed: number;
  fetched: number;
  stored: number;
  skippedCached: number;
  skippedNonSr: number;
  failed: number;
  lastError?: string;
}
