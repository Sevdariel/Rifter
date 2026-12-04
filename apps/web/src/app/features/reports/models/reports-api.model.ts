import type { AnalysisReport } from '@rifter/analysis';

// Wire DTOs mirror apps/api reports response types — dates arrive as ISO strings.
// Dev-harness copies; the product UI contract layer replaces these.

export interface ReportSummary {
  matchId: string;
  dataTier: 'basic' | 'full';
  locale: 'pl' | 'en';
  contractVersion: number;
  promptVersion: number;
  modelDigest: string | null;
  summary: string | null;
  gameCreationMs: number | null;
  updatedAt: string;
}

export interface ReportDetail extends ReportSummary {
  report: AnalysisReport;
}
