import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';

import { AppConfig } from '../../../config/services/app-config';
import { MatchHistoryFacade } from '../../../matches/facades/match-history.facade';
import type { MatchRow } from '../../../matches/models/match-list.model';
import { MatchList } from './match-list';

const ROW: MatchRow = {
  match: {
    matchId: 'EUW1_1',
    queueId: 420,
    gameCreationMs: 1_700_000_000_000,
    gameDurationSec: 1800,
    fetchedAt: '2026-11-20T10:00:00.000Z',
  },
  report: {
    matchId: 'EUW1_1',
    dataTier: 'basic',
    locale: 'pl',
    contractVersion: 1,
    promptVersion: 1,
    modelDigest: 'sha256:abc',
    summary: 's',
    gameCreationMs: 1_700_000_000_000,
    updatedAt: '2026-11-20T11:00:00.000Z',
  },
  job: null,
};

function fakeFacade(overrides: Record<string, unknown> = {}) {
  return {
    rows: signal<MatchRow[]>([ROW]),
    matches: signal([]),
    syncStatus: signal({
      writeAllowed: true,
      running: false,
      done: true,
      listed: 1,
      fetched: 1,
      stored: 1,
      skippedCached: 0,
      skippedNonSr: 0,
      failed: 0,
    }),
    busy: signal(false),
    error: signal<string | null>(null),
    startPolling: vi.fn(),
    stopPolling: vi.fn(),
    syncRecent: vi.fn(),
    syncAll: vi.fn(),
    analyze: vi.fn(),
    load: vi.fn(),
    refresh: vi.fn(),
    ...overrides,
  };
}

async function setup(facade: ReturnType<typeof fakeFacade>, isConfigured = true) {
  await TestBed.configureTestingModule({
    imports: [MatchList],
    providers: [
      { provide: MatchHistoryFacade, useValue: facade },
      { provide: AppConfig, useValue: { isConfigured } },
      provideRouter([]),
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(MatchList);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

describe('MatchList', () => {
  it('renders match rows with queue, tier and report link', async () => {
    const fixture = await setup(fakeFacade());
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('EUW1_1');
    expect(text).toContain('Ranked Solo');
    expect(text).toContain('30:00');
    const tier = fixture.nativeElement.querySelector('.tier');
    expect(tier?.textContent?.trim()).toBe('basic');
    const link = fixture.nativeElement.querySelector('a[href="/dev/reports/EUW1_1"]');
    expect(link).toBeTruthy();
  });

  it('shows the empty state when no matches are stored', async () => {
    const fixture = await setup(fakeFacade({ rows: signal<MatchRow[]>([]) }));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No matches stored');
  });

  it('shows the configuration warning when the token is missing', async () => {
    const fixture = await setup(fakeFacade(), false);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('config.local.json');
  });

  it('shows facade errors in the banner', async () => {
    const fixture = await setup(fakeFacade({ error: signal<string | null>('API unreachable') }));
    const banner = fixture.nativeElement.querySelector('.banner.error');
    expect(banner?.textContent).toContain('API unreachable');
  });

  it('delegates actions to the facade', async () => {
    const facade = fakeFacade();
    const fixture = await setup(facade);
    const buttons = fixture.nativeElement.querySelectorAll('button');
    (buttons[0] as HTMLButtonElement).click();
    expect(facade.syncRecent).toHaveBeenCalled();
    (buttons[1] as HTMLButtonElement).click();
    expect(facade.syncAll).toHaveBeenCalled();
    (buttons[2] as HTMLButtonElement).click();
    expect(facade.refresh).toHaveBeenCalled();
    const analyze = fixture.nativeElement.querySelector('.actions button');
    (analyze as HTMLButtonElement).click();
    expect(facade.analyze).toHaveBeenCalledWith('EUW1_1');
  });

  it('starts polling on init and stops on destroy', async () => {
    const facade = fakeFacade();
    const fixture = await setup(facade);
    expect(facade.startPolling).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(facade.stopPolling).toHaveBeenCalledTimes(1);
  });
});
