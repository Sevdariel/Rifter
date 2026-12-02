import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { Observable } from 'rxjs';

import { AppConfig } from '../../config/services/app-config';
import type { AnalysisJobView, EnqueueAnalysisResult } from '../models/analysis-api.model';

/** Client for the API analysis endpoints. Base URL comes from the runtime config. */
@Service()
export class AnalysisApi {
  private readonly httpClient = inject(HttpClient);
  private readonly config = inject(AppConfig);

  public enqueueAnalysis(matchId: string): Observable<EnqueueAnalysisResult> {
    return this.httpClient.post<EnqueueAnalysisResult>(`${this.config.apiBaseUrl}/analysis/jobs`, {
      matchId,
    });
  }

  public listJobs(): Observable<AnalysisJobView[]> {
    return this.httpClient.get<AnalysisJobView[]>(`${this.config.apiBaseUrl}/analysis/jobs`);
  }
}
