import { Service, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';

import { ReportsApi } from '../../../reports/api/reports-api';
import { ReportStore } from '../stores/report.store';
import { httpErrorMessage } from '../../../config/helpers/http-error-message';

/** Orchestrates report-detail data: API calls and store updates. The view reads the store. */
@Service()
export class ReportFacade {
  private readonly store = inject(ReportStore);
  private readonly reportsApi = inject(ReportsApi);

  public readonly detail = this.store.detail;
  public readonly error = this.store.error;

  /** Loads one report into the store. Errors land in the store, never in the stream. */
  public load(matchId: string): Observable<void> {
    this.store.update({ detail: null, error: null });
    return this.reportsApi.getReport(matchId).pipe(
      tap((detail) => this.store.update({ detail })),
      map(() => undefined),
      catchError((error: unknown) => {
        this.store.update({ error: httpErrorMessage(error) });
        return of(undefined);
      }),
    );
  }
}
