import { Service, inject } from '@angular/core';
import { catchError, forkJoin, of } from 'rxjs';

import { MatchesApi } from '../../matches/api/matches-api';
import { ClipsApi } from '../api/clips-api';
import { ReportsApi } from '../api/reports-api';

@Service()
export class MatchReportFacade {
  private readonly reportsApi = inject(ReportsApi);
  private readonly clipsApi = inject(ClipsApi);
  private readonly matchesApi = inject(MatchesApi);

  public load(matchId: string) {
    return forkJoin({
      detail: this.reportsApi.getReport(matchId),
      match: this.matchesApi.getMatch(matchId).pipe(catchError(() => of(null))),
    });
  }

  public loadClip(matchId: string, tStart: number, tEnd: number) {
    return this.clipsApi.getClip(matchId, tStart, tEnd);
  }
}
