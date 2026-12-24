import { describe, expect, it } from 'vitest';

import type { AnalysisReport, MomentCandidate } from './report-contract.js';
import {
  REPORT_CONTRACT_VERSION,
  analysisReportSchema,
  buildLlmOutputJsonSchema,
  llmOutputSchema,
  momentCandidateSchema,
} from './report-contract.js';

const reportContent = {
  summary: 'Dobre wczesne tempo, ale dwie samotne śmierci przed smokami.',
  topPriority: 0,
  moments: [
    {
      t_start: 612_000,
      t_end: 660_000,
      label: 'Solo death przed smokiem',
      mistake: 'Push bez wizji przy żywym junglerze wroga.',
      fix: 'Oddaj wave i graj pod wieżę, gdy smok za 60 s.',
    },
  ],
};

const validLlmOutput = {
  ...reportContent,
  moments: reportContent.moments.map(({ label, mistake, fix }) => ({ candidateIndex: 0, label, mistake, fix })),
};

const validReport: AnalysisReport = {
  ...reportContent,
  metadata: {
    matchId: 'EUW1_123456789',
    patch: '26.21',
    contractVersion: REPORT_CONTRACT_VERSION,
    promptVersion: 1,
    modelDigest: 'sha256:abc123',
    locale: 'pl',
    dataTier: 'basic',
  },
};

describe('llmOutputSchema', () => {
  it('accepts valid LLM output without metadata', () => {
    expect(llmOutputSchema.safeParse(validLlmOutput).success).toBe(true);
  });

  it('rejects a moment with t_start > t_end', () => {
    const output = structuredClone(validReport);
    output.moments[0]!.t_start = 660_000;
    output.moments[0]!.t_end = 612_000;
    expect(analysisReportSchema.safeParse(output).success).toBe(false);
  });

  it('rejects non-integer candidate indices', () => {
    const output = structuredClone(validLlmOutput);
    output.moments[0]!.candidateIndex = 0.5;
    expect(llmOutputSchema.safeParse(output).success).toBe(false);
  });

  it('rejects negative candidate indices', () => {
    const output = structuredClone(validLlmOutput);
    output.moments[0]!.candidateIndex = -1;
    expect(llmOutputSchema.safeParse(output).success).toBe(false);
  });

  it('rejects more than 10 moments', () => {
    const output = structuredClone(validLlmOutput);
    output.moments = Array(11).fill(output.moments[0]);
    expect(llmOutputSchema.safeParse(output).success).toBe(false);
  });
});

describe('analysisReportSchema', () => {
  it('accepts a valid stored report', () => {
    expect(analysisReportSchema.safeParse(validReport).success).toBe(true);
  });

  it('rejects an unsupported locale', () => {
    const report = structuredClone(validReport);
    // @ts-expect-error deliberately wrong locale
    report.metadata.locale = 'de';
    expect(analysisReportSchema.safeParse(report).success).toBe(false);
  });

  it('rejects a mismatched contract version', () => {
    const report = structuredClone(validReport);
    // @ts-expect-error deliberately wrong version
    report.metadata.contractVersion = REPORT_CONTRACT_VERSION + 1;
    expect(analysisReportSchema.safeParse(report).success).toBe(false);
  });

  it('accepts a report without topPriority', () => {
    const report = structuredClone(validReport);
    delete report.topPriority;
    expect(analysisReportSchema.safeParse(report).success).toBe(true);
  });
});

describe('buildLlmOutputJsonSchema', () => {
  it('excludes pipeline-owned metadata from the LLM-facing schema', () => {
    const properties = buildLlmOutputJsonSchema(1).properties;
    expect(properties).not.toHaveProperty('metadata');
  });

  it('exposes the coached fields', () => {
    const properties = buildLlmOutputJsonSchema(1).properties;
    expect(properties).toHaveProperty('summary');
    expect(properties).toHaveProperty('moments');
    expect(properties).toHaveProperty('topPriority');
  });

  it('restricts generation to shown candidate indices and excludes timestamps', () => {
    expect(buildLlmOutputJsonSchema(3)).toHaveProperty('properties.moments.items.properties.candidateIndex', {
      type: 'integer',
      minimum: 0,
      maximum: 2,
      description: expect.any(String),
    });
    expect(buildLlmOutputJsonSchema(3)).not.toHaveProperty('properties.moments.items.properties.t_start');
    expect(buildLlmOutputJsonSchema(3)).not.toHaveProperty('properties.moments.items.properties.t_end');
    expect(buildLlmOutputJsonSchema(0)).toHaveProperty('properties.moments.maxItems', 0);
  });
});

describe('momentCandidateSchema', () => {
  it('accepts a valid candidate', () => {
    const candidate: MomentCandidate = {
      t_start: 600_000,
      t_end: 720_000,
      kind: 'death',
      anchorEventId: 'evt-42',
    };
    expect(momentCandidateSchema.safeParse(candidate).success).toBe(true);
  });

  it('rejects an unknown kind', () => {
    expect(
      momentCandidateSchema.safeParse({
        t_start: 0,
        t_end: 60_000,
        kind: 'economy-dip',
        anchorEventId: 'evt-1',
      }).success,
    ).toBe(false);
  });

  it('rejects an inverted window', () => {
    expect(
      momentCandidateSchema.safeParse({
        t_start: 120_000,
        t_end: 60_000,
        kind: 'death',
        anchorEventId: 'evt-1',
      }).success,
    ).toBe(false);
  });
});
