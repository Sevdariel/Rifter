import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AppConfig } from '../../config/services/app-config';
import { AnalysisApi } from './analysis-api';

const BASE = 'http://api.test';

describe('AnalysisApi', () => {
  let api: AnalysisApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfig, useValue: { apiBaseUrl: BASE } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(AnalysisApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('posts the match id to analysis/jobs', () => {
    api.enqueueAnalysis('EUW1_1').subscribe();
    const req = controller.expectOne(`${BASE}/analysis/jobs`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ matchId: 'EUW1_1' });
    req.flush({});
  });

  it('lists jobs', () => {
    let result: unknown;
    api.listJobs().subscribe((value) => (result = value));
    controller.expectOne(`${BASE}/analysis/jobs`).flush([]);
    expect(result).toEqual([]);
  });
});
