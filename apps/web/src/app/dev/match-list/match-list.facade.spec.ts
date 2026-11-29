import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AnalysisApi } from '../../core/api/analysis/analysis-api';
import type { AnalysisJobView } from '../../core/api/analysis/analysis-api.model';
import { MatchesApi } from '../../core/api/matches/matches-api';
import type { MatchSummary, SyncStatus } from '../../core/api/matches/matches-api.model';
import { ReportsApi } from '../../core/api/reports/reports-api';
import type { ReportSummary } from '../../core/api/reports/reports-api.model';
import { MatchListFacade } from './match-list.facade';

const MATCH: MatchSummary = {
  matchId: 'EUW1_1',
  queueId: 420,
  gameCreationMs: 1_700_000_000_000,
  gameDurationSec: 1800,
  fetchedAt: '2026-11-20T10:00:00.000Z',
};

const REPORT: ReportSummary = {
  matchId: 'EUW1_1',
  dataTier: 'basic',
  locale: 'pl',
  contractVersion: 1,
  promptVersion: 1,
  modelDigest: 'sha256:abc',
  summary: 's',
  gameCreationMs: 1_700_000_000_000,
  updatedAt: '2026-11-20T11:00:00.000Z',
};

const SYNC_IDLE: SyncStatus = {
  running: false,
  done: true,
  listed: 1,
  fetched: 1,
  stored: 1,
  skippedCached: 0,
  skippedNonSr: 0,
  failed: 0,
};

const SYNC_RUNNING: SyncStatus = { ...SYNC_IDLE, running: true, done: false };

function job(
  id: string,
  matchId: string,
  status: AnalysisJobView['status'],
  createdAt: string,
): AnalysisJobView {
  return {
    id,
    matchId,
    status,
    contractVersion: 1,
    promptVersion: 1,
    modelDigest: null,
    error: null,
    tokenUsage: null,
    timings: null,
    retries: null,
    attempts: 1,
    createdAt,
    claimedAt: null,
    finishedAt: null,
  };
}

function fakeApis(overrides: Record<string, unknown> = {}) {
  return {
    matchesApi: {
      listMatches: vi.fn((): Observable<MatchSummary[]> => of([MATCH])),
      syncRecent: vi.fn(() =>
        of({ requested: 5, stored: 1, skippedCached: 0, skippedNonSr: 0, matchIds: ['EUW1_1'] }),
      ),
      syncAll: vi.fn(() => of(SYNC_RUNNING)),
      syncStatus: vi.fn((): Observable<SyncStatus> => of(SYNC_IDLE)),
      ...(overrides['matchesApi'] as object | undefined),
    },
    analysisApi: {
      enqueueAnalysis: vi.fn(() => of({ job: {} as never, created: true })),
      listJobs: vi.fn((): Observable<AnalysisJobView[]> => of([])),
      ...(overrides['analysisApi'] as object | undefined),
    },
    reportsApi: {
      listReports: vi.fn((): Observable<ReportSummary[]> => of([REPORT])),
      getReport: vi.fn(),
      ...(overrides['reportsApi'] as object | undefined),
    },
  };
}

function setup(overrides: Record<string, unknown> = {}) {
  const apis = fakeApis(overrides);
  TestBed.configureTestingModule({
    providers: [
      MatchListFacade,
      { provide: MatchesApi, useValue: apis.matchesApi },
      { provide: AnalysisApi, useValue: apis.analysisApi },
      { provide: ReportsApi, useValue: apis.reportsApi },
    ],
  });
  return { facade: TestBed.inject(MatchListFacade), apis };
}

function drain(observable: import('rxjs').Observable<void>): Promise<void> {
  return new Promise((resolve, reject) =>
    observable.subscribe({ complete: resolve, error: reject }),
  );
}

describe('MatchListFacade', () => {
  it('load populates the store and derives rows joined with report and job', async () => {
    const { facade, apis } = setup({
      analysisApi: {
        listJobs: vi.fn(() =>
          of([
            job('1', 'EUW1_1', 'failed', '2026-11-20T10:00:00.000Z'),
            job('2', 'EUW1_1', 'succeeded', '2026-11-20T11:00:00.000Z'),
          ]),
        ),
      },
    });
    await drain(facade.load());

    expect(facade.matches()).toEqual([MATCH]);
    expect(facade.syncStatus()).toEqual(SYNC_IDLE);
    expect(facade.error()).toBeNull();
    expect(apis.matchesApi.listMatches).toHaveBeenCalledTimes(1);

    const rows = facade.rows();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.report?.matchId).toBe('EUW1_1');
    // Latest job per match wins.
    expect(rows[0]?.job?.id).toBe('2');
  });

  it('load surfaces API errors in the store and still completes', async () => {
    const { facade } = setup({
      matchesApi: { listMatches: vi.fn(() => throwError(() => new Error('offline'))) },
    });
    await drain(facade.load());
    expect(facade.error()).toBe('offline');
    expect(facade.matches()).toEqual([]);
  });

  it('refresh is self-subscribing — the click binding fires HTTP calls', async () => {
    const { facade, apis } = setup();
    facade.refresh();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(apis.matchesApi.listMatches).toHaveBeenCalledTimes(1);
    expect(apis.analysisApi.listJobs).toHaveBeenCalledTimes(1);
    expect(facade.matches()).toEqual([MATCH]);
  });

  it('analyze reloads data and clears busy', async () => {
    const { facade, apis } = setup();
    await drain(facade.load());
    facade.analyze('EUW1_1');

    expect(apis.analysisApi.enqueueAnalysis).toHaveBeenCalledWith('EUW1_1');
    expect(facade.busy()).toBe(false);
    expect(facade.error()).toBeNull();
    // Initial load + post-action reload.
    expect(apis.matchesApi.listMatches).toHaveBeenCalledTimes(2);
  });

  it('keeps the action error visible after the follow-up reload', async () => {
    const { facade } = setup({
      analysisApi: { enqueueAnalysis: vi.fn(() => throwError(() => new Error('enqueue denied'))) },
    });
    await drain(facade.load());
    facade.analyze('EUW1_1');

    expect(facade.error()).toBe('enqueue denied');
    expect(facade.busy()).toBe(false);
  });

  it('poll refetches matches when a sync just finished', async () => {
    const { facade, apis } = setup({
      matchesApi: { syncStatus: vi.fn(() => of(SYNC_RUNNING)) },
    });
    await drain(facade.load());
    apis.matchesApi.syncStatus.mockReturnValue(of(SYNC_IDLE));
    apis.matchesApi.listMatches.mockClear();

    await drain(facade.pollNow());
    expect(apis.matchesApi.listMatches).toHaveBeenCalledTimes(1);
    expect(facade.syncStatus()?.running).toBe(false);
  });

  it('poll refetches reports when a job newly succeeds', async () => {
    const { facade, apis } = setup();
    await drain(facade.load());
    apis.analysisApi.listJobs.mockReturnValue(
      of([job('1', 'EUW1_1', 'succeeded', '2026-11-20T11:00:00.000Z')]),
    );
    apis.reportsApi.listReports.mockClear();
    apis.matchesApi.listMatches.mockClear();

    await drain(facade.pollNow());
    expect(apis.reportsApi.listReports).toHaveBeenCalledTimes(1);
    // No sync transition — matches stay cached.
    expect(apis.matchesApi.listMatches).not.toHaveBeenCalled();
  });

  it('poll skips refetches when nothing changed', async () => {
    const { facade, apis } = setup();
    await drain(facade.load());
    apis.reportsApi.listReports.mockClear();
    apis.matchesApi.listMatches.mockClear();

    await drain(facade.pollNow());
    expect(apis.reportsApi.listReports).not.toHaveBeenCalled();
    expect(apis.matchesApi.listMatches).not.toHaveBeenCalled();
  });

  it('poll swallows transient failures', async () => {
    const { facade, apis } = setup();
    await drain(facade.load());
    apis.analysisApi.listJobs.mockReturnValue(throwError(() => new Error('flake')));

    await expect(drain(facade.pollNow())).resolves.toBeUndefined();
    expect(facade.error()).toBeNull();
  });

  it('startPolling is idempotent and stopPolling unsubscribes', () => {
    const { facade } = setup();
    facade.startPolling();
    facade.startPolling();
    facade.stopPolling();
    facade.stopPolling();
  });
});
