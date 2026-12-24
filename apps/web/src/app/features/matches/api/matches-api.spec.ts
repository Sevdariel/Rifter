import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AppConfig } from '../../config/services/app-config';
import { MatchesApi } from './matches-api';

const BASE = 'http://api.test';

describe('MatchesApi', () => {
  let api: MatchesApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfig, useValue: { apiBaseUrl: BASE } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(MatchesApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('lists matches', () => {
    let result: unknown;
    api.listMatches().subscribe((value) => (result = value));
    controller.expectOne(`${BASE}/matches`).flush([]);
    expect(result).toEqual([]);
  });

  it('posts the count to sync/recent', () => {
    api.syncRecent(5).subscribe();
    const req = controller.expectOne(`${BASE}/matches/sync/recent`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ count: 5 });
    req.flush({});
  });

  it('loads the normalized match by encoded ID', () => {
    api.getMatch('EUW1_1').subscribe();
    const req = controller.expectOne(`${BASE}/matches/EUW1_1`);
    expect(req.request.method).toBe('GET');
    req.flush({ matchId: 'EUW1_1' });
  });

  it('posts sync/all', () => {
    api.syncAll().subscribe();
    const req = controller.expectOne(`${BASE}/matches/sync/all`);
    expect(req.request.method).toBe('POST');
    req.flush({});
  });

  it('reads sync status', () => {
    let result: unknown;
    api.syncStatus().subscribe((value) => (result = value));
    controller.expectOne(`${BASE}/matches/sync/status`).flush({ running: false });
    expect(result).toEqual({ running: false });
  });
});
