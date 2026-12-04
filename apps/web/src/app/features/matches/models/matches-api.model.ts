// Wire DTOs mirror apps/api matches response types — dates arrive as ISO strings.
// Dev-harness copies; the product UI contract layer replaces these.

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
