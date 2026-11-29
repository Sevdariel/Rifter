import type { AnalysisJobView } from '../../core/api/analysis/analysis-api.model';
import type { MatchSummary, SyncStatus } from '../../core/api/matches/matches-api.model';
import type { ReportSummary } from '../../core/api/reports/reports-api.model';

/** A match row joined with its report (when any) and latest analysis job. */
export interface MatchRow {
  match: MatchSummary;
  report: ReportSummary | null;
  job: AnalysisJobView | null;
}

/** Store state for the match list view. */
export interface MatchListState {
  matches: MatchSummary[];
  reports: ReportSummary[];
  jobs: AnalysisJobView[];
  syncStatus: SyncStatus | null;
  busy: boolean;
  error: string | null;
}
