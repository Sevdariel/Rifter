import { Service, computed, inject } from '@angular/core';
import { Observable, forkJoin, interval, of } from 'rxjs';
import type { Subscription } from 'rxjs';
import { catchError, filter, finalize, map, switchMap, take, tap } from 'rxjs/operators';

import { AnalysisApi } from '../../analysis/api/analysis-api';
import type { AnalysisJobView } from '../../analysis/models/analysis-api.model';
import { httpErrorMessage, httpErrorStatus } from '../../config/helpers/http-error-message';
import { ReportsApi } from '../../reports/api/reports-api';
import { MatchesApi } from '../api/matches-api';
import { POLL_MS, SYNC_RECENT_COUNT } from '../consts/match-list.const';
import type { MatchRow } from '../models/match-list.model';
import { MatchListStore } from '../stores/match-list.store';

/** Orchestrates match-list data: API calls, store updates, polling. The view reads the store. */
@Service()
export class MatchHistoryFacade {
  private readonly store = inject(MatchListStore);
  private readonly matchesApi = inject(MatchesApi);
  private readonly analysisApi = inject(AnalysisApi);
  private readonly reportsApi = inject(ReportsApi);

  private pollingSubscription: Subscription | null = null;

  public readonly matches = this.store.matches;
  public readonly syncStatus = this.store.syncStatus;
  public readonly busy = this.store.busy;
  public readonly error = this.store.error;
  public readonly errorStatus = this.store.errorStatus;

  /** Matches joined with their report and latest analysis job, newest first. */
  public readonly rows = computed<MatchRow[]>(() => {
    const reportsByMatch = new Map(this.store.reports().map((report) => [report.matchId, report]));
    const latestJobByMatch = new Map<string, AnalysisJobView>();
    for (const job of this.store.jobs()) {
      const existing = latestJobByMatch.get(job.matchId);
      if (!existing || job.createdAt > existing.createdAt) {
        latestJobByMatch.set(job.matchId, job);
      }
    }
    return this.store
      .matches()
      .map((match) => ({
        match,
        report: reportsByMatch.get(match.matchId) ?? null,
        job: latestJobByMatch.get(match.matchId) ?? null,
      }))
      .sort((a, b) => (b.match.gameCreationMs ?? 0) - (a.match.gameCreationMs ?? 0));
  });

  /** Loads all four resources into the store. Errors land in the store, never in the stream. */
  public load(options?: { preserveError?: boolean }): Observable<void> {
    if (!options?.preserveError) {
      this.store.update({ error: null, errorStatus: null });
    }
    return forkJoin({
      matches: this.matchesApi.listMatches(),
      reports: this.reportsApi.listReports(),
      jobs: this.analysisApi.listJobs(),
      syncStatus: this.matchesApi.syncStatus(),
    }).pipe(
      tap((result) => this.store.update(result)),
      map(() => undefined),
      catchError((error: unknown) => {
        this.store.update({ error: httpErrorMessage(error), errorStatus: httpErrorStatus(error) });
        return of(undefined);
      }),
    );
  }

  /** User-triggered reload — self-subscribing counterpart of load() for event bindings. */
  public refresh(): void {
    this.load().pipe(take(1)).subscribe();
  }

  public syncRecent(): void {
    this.runAction(() => this.matchesApi.syncRecent(SYNC_RECENT_COUNT));
  }

  public syncAll(): void {
    this.runAction(() => this.matchesApi.syncAll());
  }

  public analyze(matchId: string): void {
    this.runAction(() => this.analysisApi.enqueueAnalysis(matchId));
  }

  /** Starts polling while a sync or analysis job is active. Idempotent. */
  public startPolling(): void {
    if (this.pollingSubscription) {
      return;
    }
    this.pollingSubscription = interval(POLL_MS)
      .pipe(
        filter(() => this.hasActiveWork()),
        switchMap(() => this.pollNow()),
      )
      .subscribe();
  }

  public stopPolling(): void {
    this.pollingSubscription?.unsubscribe();
    this.pollingSubscription = null;
  }

  /**
   * One polling tick: refreshes jobs + sync status, then matches when a sync
   * just finished and reports when a job newly succeeded. Failures are
   * transient — swallowed for the next tick.
   */
  public pollNow(): Observable<void> {
    const syncWasRunning = this.store.syncStatus()?.running === true;
    const succeededBefore = new Set(
      this.store
        .jobs()
        .filter((job) => job.status === 'succeeded')
        .map((job) => job.id),
    );
    return forkJoin({
      jobs: this.analysisApi.listJobs(),
      syncStatus: this.matchesApi.syncStatus(),
    }).pipe(
      tap(({ jobs, syncStatus }) => this.store.update({ jobs, syncStatus })),
      switchMap(({ jobs, syncStatus }) => {
        const matchesChanged = syncWasRunning && !syncStatus.running;
        const reportsChanged = jobs.some(
          (job) => job.status === 'succeeded' && !succeededBefore.has(job.id),
        );
        if (!matchesChanged && !reportsChanged) {
          return of(undefined);
        }
        return forkJoin({
          matches: matchesChanged ? this.matchesApi.listMatches() : of(null),
          reports: reportsChanged ? this.reportsApi.listReports() : of(null),
        }).pipe(
          tap(({ matches, reports }) =>
            this.store.update({
              ...(matches ? { matches } : {}),
              ...(reports ? { reports } : {}),
            }),
          ),
          map(() => undefined),
        );
      }),
      catchError(() => of(undefined)),
    );
  }

  private runAction(action: () => Observable<unknown>): void {
    this.store.update({ busy: true, error: null, errorStatus: null });
    action()
      .pipe(
        take(1),
        catchError((error: unknown) => {
          this.store.update({
            error: httpErrorMessage(error),
            errorStatus: httpErrorStatus(error),
          });
          return of(null);
        }),
        // Keep a just-set action error visible — the reload must not wipe it.
        switchMap(() => this.load({ preserveError: true })),
        finalize(() => this.store.update({ busy: false })),
      )
      .subscribe();
  }

  private hasActiveWork(): boolean {
    const syncRunning = this.store.syncStatus()?.running === true;
    const jobsActive = this.store
      .jobs()
      .some((job) => job.status === 'queued' || job.status === 'running');
    return syncRunning || jobsActive;
  }
}
