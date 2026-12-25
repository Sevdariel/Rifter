import type { AnalyzeTimings, OllamaUsage } from '@rifter/analysis';

// Wire DTOs mirror apps/api analysis response types — dates arrive as ISO strings.
// Dev-harness copies; the product UI contract layer replaces these.

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface AnalysisJobView {
  id: string;
  matchId: string;
  status: JobStatus;
  contractVersion: number;
  promptVersion: number;
  modelDigest: string | null;
  error: string | null;
  tokenUsage: OllamaUsage | null;
  timings: AnalyzeTimings | null;
  retries: number | null;
  attempts: number;
  createdAt: string;
  claimedAt: string | null;
  finishedAt: string | null;
}

export interface EnqueueAnalysisResult {
  job: AnalysisJobView | null;
  created: boolean;
  cacheHit: boolean;
}
