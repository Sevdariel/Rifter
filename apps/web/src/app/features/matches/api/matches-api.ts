import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { NormalizedMatch } from '@rifter/analysis';
import type { Observable } from 'rxjs';

import { AppConfig } from '../../config/services/app-config';
import type { MatchSummary, SyncRecentResult, SyncStatus } from '../models/matches-api.model';

/** Client for the API matches endpoints. Base URL comes from the runtime config. */
@Service()
export class MatchesApi {
  private readonly httpClient = inject(HttpClient);
  private readonly config = inject(AppConfig);

  public listMatches(): Observable<MatchSummary[]> {
    return this.httpClient.get<MatchSummary[]>(`${this.config.apiBaseUrl}/matches`);
  }

  public getMatch(matchId: string): Observable<NormalizedMatch> {
    return this.httpClient.get<NormalizedMatch>(
      `${this.config.apiBaseUrl}/matches/${encodeURIComponent(matchId)}`,
    );
  }

  public syncRecent(count: number): Observable<SyncRecentResult> {
    return this.httpClient.post<SyncRecentResult>(`${this.config.apiBaseUrl}/matches/sync/recent`, {
      count,
    });
  }

  public syncAll(): Observable<SyncStatus> {
    return this.httpClient.post<SyncStatus>(`${this.config.apiBaseUrl}/matches/sync/all`, {});
  }

  public syncStatus(): Observable<SyncStatus> {
    return this.httpClient.get<SyncStatus>(`${this.config.apiBaseUrl}/matches/sync/status`);
  }
}
