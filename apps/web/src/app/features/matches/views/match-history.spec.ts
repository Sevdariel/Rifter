import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PROMPT_VERSION, REPORT_CONTRACT_VERSION } from '@rifter/analysis';
import { NEVER, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AnalysisApi } from '../../analysis/api/analysis-api';
import { ReportsApi } from '../../reports/api/reports-api';
import { MatchesApi } from '../api/matches-api';
import type { MatchSummary, SyncStatus } from '../models/matches-api.model';
import { MatchHistory } from './match-history';

const MATCH: MatchSummary = {
  matchId: 'EUW1_1',
  queueId: 420,
  gameCreationMs: 1_700_000_000_000,
  gameDurationSec: 1800,
  fetchedAt: '2026-11-20T10:00:00.000Z',
};

function setup(
  listMatches = of([MATCH]),
  hasReport = false,
  syncStatus: SyncStatus | null = null,
  promptVersion = PROMPT_VERSION,
  contractVersion = REPORT_CONTRACT_VERSION,
) {
  const enqueueAnalysis = vi.fn(() => of({}));
  const syncRecent = vi.fn(() => of({}));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: MatchesApi,
        useValue: { listMatches: () => listMatches, syncRecent, syncStatus: () => of(syncStatus) },
      },
      { provide: AnalysisApi, useValue: { listJobs: () => of([]), enqueueAnalysis } },
      {
        provide: ReportsApi,
        useValue: {
          listReports: () =>
            of(
              hasReport
                ? [{ matchId: MATCH.matchId, dataTier: 'full', promptVersion, contractVersion }]
                : [],
            ),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(MatchHistory);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, enqueueAnalysis, syncRecent };
}

describe('MatchHistory', () => {
  it('shows the default data tier and sends analysis and recent sync actions', () => {
    const { host, enqueueAnalysis, syncRecent } = setup();
    expect(host.textContent).toContain('EUW1_1');
    expect(host.querySelector('rif-badge')?.textContent?.trim()).toBe('basic');
    const buttons = Array.from(host.querySelectorAll('button'));
    buttons.find((button) => button.textContent.trim() === 'Analyze')?.click();
    buttons.find((button) => button.textContent.trim() === 'Sync recent 5')?.click();
    expect(enqueueAnalysis).toHaveBeenCalledWith('EUW1_1');
    expect(syncRecent).toHaveBeenCalledWith(5);
  });

  it('filters match history and links ready matches to the product report', () => {
    const { fixture, host } = setup(of([MATCH]), true);
    expect(host.querySelector('td a')?.getAttribute('href')).toBe('/reports/EUW1_1');
    expect(host.textContent).toContain('Ready');
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'not found';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.textContent).toContain('No matches to show');
    expect(host.textContent).not.toContain('EUW1_1');
  });

  it('filters by queue and analysis state and clears the filters through empty options', () => {
    const { fixture, host } = setup(
      of([MATCH, { ...MATCH, queueId: 440, matchId: 'EUW1_2' }]),
      true,
    );
    const [queue, status] = host.querySelectorAll<HTMLSelectElement>('rif-select select');
    expect(queue?.selectedOptions[0]?.textContent).toBe('All queues');
    expect(status?.selectedOptions[0]?.textContent).toBe('All states');
    const choose = (control: HTMLSelectElement, value: string) => {
      control.value = value;
      control.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    choose(queue!, '440');
    expect(host.textContent).not.toContain('EUW1_1');
    expect(host.textContent).toContain('EUW1_2');
    choose(status!, 'succeeded');
    expect(host.textContent).toContain('No matches to show');
    choose(queue!, '');
    expect(host.textContent).toContain('EUW1_1');
    expect(host.textContent).not.toContain('EUW1_2');
    choose(status!, '');
    expect(host.textContent).toContain('EUW1_2');
  });

  it('shows loading while the initial request is pending', () => {
    const { host } = setup(NEVER);
    expect(host.querySelector('[role=status]')?.textContent).toContain('Loading matches');
  });

  it.each([
    { promptVersion: PROMPT_VERSION - 1, contractVersion: REPORT_CONTRACT_VERSION },
    { promptVersion: PROMPT_VERSION, contractVersion: REPORT_CONTRACT_VERSION - 1 },
  ])('keeps the older report accessible and can enqueue an updated analysis: %o', (versions) => {
    const { host, enqueueAnalysis } = setup(
      of([MATCH]),
      true,
      null,
      versions.promptVersion,
      versions.contractVersion,
    );
    expect(host.querySelector('td a')?.getAttribute('href')).toBe('/reports/EUW1_1');
    const action = Array.from(host.querySelectorAll<HTMLButtonElement>('td button')).find(
      (button) => button.textContent.trim() === 'Re-analyze',
    );
    expect(action).toBeDefined();
    action?.click();
    expect(enqueueAnalysis).toHaveBeenCalledWith(MATCH.matchId);
  });

  it('does not offer another analysis for a current report', () => {
    const { host } = setup(of([MATCH]), true);
    expect(host.querySelector('td button')).toBeNull();
    expect(host.querySelector('td a')?.textContent.trim()).toBe('View report');
  });

  it('hides mutation controls for read-only reviewer sessions', () => {
    const { host } = setup(of([MATCH]), false, {
      writeAllowed: false,
      running: false,
      done: true,
      listed: 0,
      fetched: 0,
      stored: 0,
      skippedCached: 0,
      skippedNonSr: 0,
      failed: 0,
    });
    expect(host.textContent).not.toContain('Sync recent 5');
    expect(host.textContent).not.toContain('Sync all');
    expect(host.textContent).not.toContain('Analyze');
  });

  it('shows the empty state when there are no matches', () => {
    const { host } = setup(of([]));
    expect(host.textContent).toContain('No matches to show');
  });

  it('shows a reload affordance when the list fails', () => {
    const { host } = setup(throwError(() => new Error('offline')));
    expect(host.querySelector('[role=alert]')?.textContent).toContain(
      'An operation did not complete',
    );
    expect(host.textContent).toContain('Match history unavailable');
  });

  it('directs unauthenticated users to Riot sign-in instead of a generic failure', () => {
    const { host } = setup(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            statusText: 'Unauthorized',
            url: 'http://localhost:3000/matches',
          }),
      ),
    );
    expect(host.textContent).toContain('Sign in required');
    expect(host.textContent).toContain('Sign in with Riot');
    expect(host.querySelector('rif-panel[role=alert]')).not.toBeNull();
    expect(host.querySelector('.empty a')?.getAttribute('href')).toBe(
      'http://localhost:3000/auth/rso/login',
    );
    expect(host.querySelector('.empty button')?.textContent).toContain('Refresh');
    expect(host.querySelector<HTMLButtonElement>('header button')?.disabled).toBe(true);
    expect(host.textContent).not.toContain('Match history unavailable');
  });

  it.each([
    { failed: 0, lastError: 'RIOT_UPSTREAM', showsAlert: true },
    { failed: 1, lastError: undefined, showsAlert: true },
    { failed: 0, lastError: undefined, showsAlert: false },
  ])('shows a sync error only on failure: %o', ({ failed, lastError, showsAlert }) => {
    const { host } = setup(of([MATCH]), false, {
      writeAllowed: true,
      running: false,
      done: true,
      listed: 0,
      fetched: 0,
      stored: 0,
      skippedCached: 0,
      skippedNonSr: 0,
      failed,
      lastError,
    });
    expect(Boolean(host.querySelector('[role=alert]'))).toBe(showsAlert);
  });
});
