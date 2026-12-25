import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { NormalizedMatch } from '@rifter/analysis';
import { NEVER, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { MatchesApi } from '../../matches/api/matches-api';
import { ClipsApi } from '../api/clips-api';
import { ReportsApi } from '../api/reports-api';
import type { ReportDetail } from '../models/reports-api.model';
import { MatchReport } from './match-report';

const DETAIL: ReportDetail = {
  matchId: 'EUW1_1',
  dataTier: 'basic',
  locale: 'en',
  contractVersion: 1,
  promptVersion: 1,
  modelDigest: 'model',
  summary: 'Report summary',
  gameCreationMs: 1_700_000_000_000,
  updatedAt: '2026-12-20T00:00:00.000Z',
  report: {
    summary: 'Coaching text',
    topPriority: 1,
    metadata: {
      matchId: 'EUW1_1',
      patch: '16.24',
      contractVersion: 1,
      promptVersion: 1,
      modelDigest: 'model',
      locale: 'en',
      dataTier: 'basic',
    },
    moments: [
      { label: 'First moment', mistake: 'Stayed mid', fix: 'Reset', t_start: 3000, t_end: 18000 },
      {
        label: 'Second moment',
        mistake: 'Arrived late',
        fix: 'Group early',
        t_start: 9000,
        t_end: 24000,
      },
    ],
  },
};

const CLIP = {
  schemaVersion: 1,
  matchId: 'EUW1_1',
  gameVersion: '16.24',
  durationMs: 42_000,
  source: { requestedStart: 9_000, requestedEnd: 24_000, start: 0, end: 34_000 },
  participants: Array.from({ length: 10 }, (_, index) => ({
    participantId: index + 1,
    team: index < 5 ? 100 : 200,
    championName: `Champion${index + 1}`,
  })),
  positions: [{ t: 0, participantId: 1, x: 1000, y: 1000 }],
  wards: [],
  events: [],
};
const MATCH: Pick<NormalizedMatch, 'participants' | 'gameDurationMs'> = {
  gameDurationMs: 1800000,
  participants: [
    {
      participantId: 1,
      team: 'blue',
      championId: 103,
      championName: 'Ahri',
      position: 'MIDDLE',
      isTarget: true,
      win: true,
      stats: {
        kills: 8,
        deaths: 3,
        assists: 11,
        visionScore: 25,
        damageDealtToChampions: 9000,
        wardsPlaced: 7,
        controlWardsPlaced: 2,
        goldEarned: 14000,
        champLevel: 15,
      },
    },
  ],
};

function setup(
  getReport = vi.fn(() => of(DETAIL)),
  getMatch = vi.fn(() => of(MATCH)),
  getClip = vi.fn(() => of(CLIP)),
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ReportsApi, useValue: { getReport } },
      { provide: MatchesApi, useValue: { getMatch } },
      { provide: ClipsApi, useValue: { getClip } },
    ],
  });
  const fixture = TestBed.createComponent(MatchReport);
  fixture.componentRef.setInput('matchId', 'EUW1_1');
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, getReport, getMatch };
}

describe('MatchReport', () => {
  it('loads the route match, highlights the declared priority and shows player metrics', async () => {
    const { fixture, host, getReport, getMatch } = setup();
    await fixture.whenStable();
    expect(getReport).toHaveBeenCalledWith('EUW1_1');
    expect(getMatch).toHaveBeenCalledWith('EUW1_1');
    expect(host.querySelector('.priority')?.textContent).toContain('Second moment');
    expect(host.querySelector('.priority h3')?.textContent).toBe('Second moment');
    expect(host.querySelector('rif-panel .panel-subtitle')?.textContent).toBe('0:03 – 0:18');
    expect(host.textContent).toContain('First moment');
    expect(host.textContent).toContain('8 / 3 / 11');
    expect(host.textContent).toContain('Ahri');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/matches');
    expect(host.textContent).not.toContain('Raw report JSON');
  });

  it('keeps the coaching report when optional match metrics fail', async () => {
    const { fixture, host } = setup(
      undefined,
      vi.fn(() => throwError(() => new Error('offline'))),
    );
    await fixture.whenStable();
    expect(host.textContent).toContain('Match metrics are unavailable.');
    expect(host.textContent).toContain('Coaching text');
  });

  it('shows a loading message before the report arrives', () => {
    const { host } = setup(vi.fn(() => NEVER));
    expect(host.querySelector('[role=status]')?.textContent).toContain('Loading report');
  });

  it('renders the empty moments state', async () => {
    const { fixture, host } = setup(
      vi.fn(() =>
        of({
          ...DETAIL,
          report: { ...DETAIL.report, moments: [], topPriority: undefined },
        }),
      ),
    );
    await fixture.whenStable();
    expect(host.textContent).toContain('No coaching moments');
    expect(host.querySelector('.priority')).toBeNull();
  });

  it('offers a retry when report loading fails', async () => {
    const getReport = vi.fn(() => throwError(() => new Error('offline')));
    const { fixture, host } = setup(getReport);
    await fixture.whenStable();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Report unavailable');
    host.querySelector('button')?.click();
    await fixture.whenStable();
    expect(getReport).toHaveBeenCalledTimes(2);
  });

  it('loads and renders the full-tier replay fragment after choosing a moment', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const fullDetail: ReportDetail = {
      ...DETAIL,
      dataTier: 'full',
      report: {
        ...DETAIL.report,
        metadata: { ...DETAIL.report.metadata, dataTier: 'full' },
      },
    };
    const getClip = vi.fn(() => of(CLIP));
    const { fixture, host } = setup(
      vi.fn(() => of(fullDetail)),
      undefined,
      getClip,
    );
    await fixture.whenStable();

    host.querySelector<HTMLButtonElement>('.priority button')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getClip).toHaveBeenCalledWith('EUW1_1', 9000, 24000);
    expect(host.querySelector('rif-replay-player canvas')).not.toBeNull();
    expect(host.textContent).toContain('Replay fragment');
    expect(host.textContent).not.toContain('Replay playback requires full-tier data');
  });

  it('loads a new report and match when the route input changes', async () => {
    const { fixture, getReport, getMatch } = setup();
    await fixture.whenStable();
    fixture.componentRef.setInput('matchId', 'EUW1_2');
    await fixture.whenStable();
    expect(getReport).toHaveBeenLastCalledWith('EUW1_2');
    expect(getMatch).toHaveBeenLastCalledWith('EUW1_2');
  });
});
