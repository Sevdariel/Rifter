import type { AnalysisReport } from './report-contract.js';
import type { MomentCandidate } from './report-contract.js';
import type { OllamaUsage } from './ollama-client.js';

/**
 * Deterministic model evaluation model. The harness executes models outside
 * this file; these types and scoring functions only compare captured results,
 * so unit tests never need a live LLM.
 */

export interface ModelEvalFixtureRun {
  matchId: string;
  /** Candidates shown to the model for the fixture, used for anchor scoring. */
  candidates: MomentCandidate[];
  /** Validated report when the pipeline succeeded; absent on generation/validation failure. */
  report?: AnalysisReport;
  retries: number;
  llmMs: number;
  usage: OllamaUsage;
  error?: string;
}

export interface EvalScoreBreakdown {
  /** Structured-output/schema success, 0–40. */
  schema: number;
  /** Exact candidate-window anchoring, 0–25. */
  anchoring: number;
  /** Useful moment coverage, 0–15. */
  coverage: number;
  /** Non-empty evidence fields, 0–20. */
  completeness: number;
  /** Sum, 0–100. */
  total: number;
}

export interface ScoredFixtureRun extends ModelEvalFixtureRun {
  score: EvalScoreBreakdown;
}

export interface ModelEvalAggregate {
  fixtureCount: number;
  succeeded: number;
  successRate: number;
  meanQualityScore: number;
  meanRetries: number;
  meanLlmMs: number;
  totalTokens: number;
}

export interface ModelEvalResult {
  model: string;
  digest: string;
  fixtures: ScoredFixtureRun[];
  aggregate: ModelEvalAggregate;
}

const ZERO_USAGE: OllamaUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

function ratio(numerator: number, denominator: number): number {
  return denominator === 0 ? 1 : numerator / denominator;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Scores one fixture deterministically on a 0–100 technical quality scale.
 * This is not a human coaching-quality judgment: it measures whether the
 * model produced valid, anchored, evidence-complete output. Human review can
 * be layered on the recorded report JSON later without changing the harness.
 */
export function scoreFixtureRun(run: ModelEvalFixtureRun): EvalScoreBreakdown {
  const report = run.report;
  const schema = report ? 40 : 0;
  if (!report) {
    return { schema, anchoring: 0, coverage: 0, completeness: 0, total: schema };
  }

  const candidateWindows = new Set(run.candidates.map((candidate) => `${candidate.t_start}:${candidate.t_end}`));
  const anchoredCount = report.moments.filter((moment) =>
    candidateWindows.has(`${moment.t_start}:${moment.t_end}`),
  ).length;
  const anchoring = 25 * ratio(anchoredCount, report.moments.length);

  const targetCoverage = Math.min(3, run.candidates.length);
  const coverage = 15 * ratio(Math.min(report.moments.length, targetCoverage), targetCoverage);

  const textFields = [report.summary];
  for (const moment of report.moments) {
    textFields.push(moment.label, moment.mistake, moment.fix);
  }
  const completeness = 20 * ratio(textFields.filter((value) => value.trim().length >= 8).length, textFields.length);

  const total = schema + anchoring + coverage + completeness;
  return {
    schema,
    anchoring: round1(anchoring),
    coverage: round1(coverage),
    completeness: round1(completeness),
    total: round1(total),
  };
}

/** Scores every fixture in one model run. */
export function scoreFixtures(runs: ModelEvalFixtureRun[]): ScoredFixtureRun[] {
  return runs.map((run) => ({ ...run, score: scoreFixtureRun(run) }));
}

/** Aggregates one model's scored fixtures. */
export function aggregateModelEval(fixtures: ScoredFixtureRun[]): ModelEvalAggregate {
  const fixtureCount = fixtures.length;
  const succeeded = fixtures.filter((fixture) => fixture.report).length;
  const totalQuality = fixtures.reduce((sum, fixture) => sum + fixture.score.total, 0);
  const totalRetries = fixtures.reduce((sum, fixture) => sum + fixture.retries, 0);
  const totalLlmMs = fixtures.reduce((sum, fixture) => sum + fixture.llmMs, 0);
  const totalTokens = fixtures.reduce((sum, fixture) => sum + (fixture.usage.totalTokens ?? 0), 0);
  return {
    fixtureCount,
    succeeded,
    successRate: round1(ratio(succeeded, fixtureCount) * 100),
    meanQualityScore: round1(ratio(totalQuality, fixtureCount)),
    meanRetries: round1(ratio(totalRetries, fixtureCount)),
    meanLlmMs: round1(ratio(totalLlmMs, fixtureCount)),
    totalTokens,
  };
}

/** Builds the per-model result object consumed by the comparison report. */
export function buildModelEvalResult(model: string, digest: string, runs: ModelEvalFixtureRun[]): ModelEvalResult {
  const fixtures = scoreFixtures(runs);
  const aggregate = aggregateModelEval(fixtures);
  return { model, digest, fixtures, aggregate };
}

/**
 * Ranks best-first: quality, then successful validation rate, then latency.
 * Token usage stays visible in the report but is not hidden inside quality —
 * cost and output quality are separate operator decisions.
 */
export function rankModelEvalResults(results: ModelEvalResult[]): ModelEvalResult[] {
  return [...results].sort(
    (a, b) =>
      b.aggregate.meanQualityScore - a.aggregate.meanQualityScore ||
      b.aggregate.successRate - a.aggregate.successRate ||
      a.aggregate.meanLlmMs - b.aggregate.meanLlmMs,
  );
}

export function emptyEvalUsage(): OllamaUsage {
  return { ...ZERO_USAGE };
}
