import { describe, expect, it } from 'vitest';

import {
  aggregateModelEval,
  buildModelEvalResult,
  rankModelEvalResults,
  scoreFixtureRun,
  type ModelEvalFixtureRun,
} from './model-eval.js';
import type { MomentCandidate } from './report-contract.js';
import type { AnalysisReport } from './report-contract.js';

const candidates: MomentCandidate[] = [
  { t_start: 1000, t_end: 5000, kind: 'death', anchorEventId: 'evt-1' },
  { t_start: 10000, t_end: 15000, kind: 'teamfight', anchorEventId: 'evt-2' },
];

function report(momentCount = 1): AnalysisReport {
  return {
    summary: 'Useful evidence-based summary.',
    moments: Array.from({ length: momentCount }, (_, index) => ({
      t_start: candidates[index]!.t_start,
      t_end: candidates[index]!.t_end,
      label: 'Evidence label',
      mistake: 'Concrete mistake',
      fix: 'Concrete fix',
    })),
    metadata: {
      matchId: 'EUN1_TEST',
      patch: '15.1',
      contractVersion: 1,
      promptVersion: 3,
      modelDigest: 'sha256:test',
      locale: 'en',
      dataTier: 'basic',
    },
  };
}

function run(overrides: Partial<ModelEvalFixtureRun> = {}): ModelEvalFixtureRun {
  return {
    matchId: 'EUN1_TEST',
    candidates,
    report: report(),
    retries: 0,
    llmMs: 1000,
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    ...overrides,
  };
}

describe('model eval scoring', () => {
  it('gives a valid anchored evidence-complete report full or near-full technical credit', () => {
    const score = scoreFixtureRun(run({ report: report(2) }));
    expect(score).toEqual({ schema: 40, anchoring: 25, coverage: 15, completeness: 20, total: 100 });
  });

  it('scores invalid or missing output as schema failure without inventing quality', () => {
    const failed = run({ report: undefined, error: 'invalid JSON' });
    expect(scoreFixtureRun(failed)).toEqual({ schema: 0, anchoring: 0, coverage: 0, completeness: 0, total: 0 });
  });

  it('penalizes windows that are not exact candidate anchors', () => {
    const bad = report();
    bad.moments[0]!.t_start = 1001;
    const score = scoreFixtureRun(run({ report: bad }));
    expect(score.anchoring).toBe(0);
    expect(score.total).toBeLessThan(85);
  });

  it('aggregates success, quality, latency, retries, and token usage', () => {
    const result = buildModelEvalResult('model-a', 'sha256:a', [
      run({ report: report(2), llmMs: 1000, retries: 0 }),
      run({ matchId: 'EUN1_FAIL', report: undefined, llmMs: 3000, retries: 1 }),
    ]);
    expect(result.aggregate).toEqual({
      fixtureCount: 2,
      succeeded: 1,
      successRate: 50,
      meanQualityScore: 50,
      meanRetries: 0.5,
      meanLlmMs: 2000,
      totalTokens: 30,
    });
  });

  it('ranks quality first, then success rate, then latency', () => {
    const fastWeak = buildModelEvalResult('fast-weak', 'sha256:fw', [run({ report: undefined, llmMs: 100 })]);
    const strong = buildModelEvalResult('strong', 'sha256:s', [run({ report: report(2), llmMs: 500 })]);
    const strongSlow = buildModelEvalResult('strong-slow', 'sha256:ss', [run({ report: report(2), llmMs: 900 })]);
    expect(rankModelEvalResults([fastWeak, strongSlow, strong]).map((r) => r.model)).toEqual([
      'strong',
      'strong-slow',
      'fast-weak',
    ]);
    expect(aggregateModelEval(strong.fixtures).meanQualityScore).toBe(100);
  });
});
