import type { AnalyzeTimings, OllamaUsage } from "@rifter/analysis";
import { z } from "zod";

import type { JobStatus } from "./analysis-jobs.types";

export const enqueueAnalysisBodySchema = z.object({
  matchId: z.string().min(1).max(64),
});

export type EnqueueAnalysisBody = z.infer<typeof enqueueAnalysisBodySchema>;

export interface EnqueueAnalysisResult {
  /** Null on a cache hit: the current report already exists, so no LLM job is needed. */
  job: AnalysisJobView | null;
  /** false when the dedupe key already existed or the report cache answered the request. */
  created: boolean;
  /** true when a current report already exists for matchId + contractVersion + promptVersion. */
  cacheHit: boolean;
}

/**
 * Wire view of a job — everything a status poller needs without the captured
 * internals (`prompt`, `report`). Report reads belong to the reports module
 * (#21); the prompt stays in the table for observability.
 */
export interface AnalysisJobView {
  id: string;
  matchId: string;
  status: JobStatus;
  contractVersion: number;
  promptVersion: number;
  modelDigest: string | null;
  error: string | null;
  failureOutput: string | null;
  generationConfig: Record<string, unknown> | null;
  tokenUsage: OllamaUsage | null;
  timings: AnalyzeTimings | null;
  retries: number | null;
  attempts: number;
  createdAt: Date;
  claimedAt: Date | null;
  finishedAt: Date | null;
}
