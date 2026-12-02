import type { ReportDetail } from '../../../reports/models/reports-api.model';

/** Store state for the report detail view. */
export interface ReportState {
  detail: ReportDetail | null;
  error: string | null;
}
