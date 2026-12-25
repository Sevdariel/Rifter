import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { ReplayClip } from '@rifter/analysis';
import type { Observable } from 'rxjs';

import { AppConfig } from '../../config/services/app-config';

/** Client for post-match replay fragments. */
@Service()
export class ClipsApi {
  private readonly httpClient = inject(HttpClient);
  private readonly config = inject(AppConfig);

  public getClip(matchId: string, tStart: number, tEnd: number): Observable<ReplayClip> {
    return this.httpClient.get<ReplayClip>(
      `${this.config.apiBaseUrl}/clips/${encodeURIComponent(matchId)}`,
      {
        params: { tStart, tEnd },
      },
    );
  }
}
