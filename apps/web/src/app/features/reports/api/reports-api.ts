import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { Observable } from 'rxjs';

import { AppConfig } from '../../config/services/app-config';
import type { ReportDetail, ReportSummary } from '../models/reports-api.model';

/** Client for the API reports endpoints. Base URL comes from the runtime config. */
@Service()
export class ReportsApi {
  private readonly httpClient = inject(HttpClient);
  private readonly config = inject(AppConfig);

  public listReports(): Observable<ReportSummary[]> {
    return this.httpClient.get<ReportSummary[]>(`${this.config.apiBaseUrl}/reports`);
  }

  public getReport(matchId: string): Observable<ReportDetail> {
    return this.httpClient.get<ReportDetail>(
      `${this.config.apiBaseUrl}/reports/${encodeURIComponent(matchId)}`,
    );
  }
}
