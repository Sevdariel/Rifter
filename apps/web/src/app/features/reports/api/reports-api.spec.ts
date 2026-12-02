import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AppConfig } from '../../config/services/app-config';
import { ReportsApi } from './reports-api';

const BASE = 'http://api.test';

describe('ReportsApi', () => {
  let api: ReportsApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfig, useValue: { apiBaseUrl: BASE } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(ReportsApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('lists reports', () => {
    let result: unknown;
    api.listReports().subscribe((value) => (result = value));
    controller.expectOne(`${BASE}/reports`).flush([]);
    expect(result).toEqual([]);
  });

  it('encodes the match id in the report URL', () => {
    api.getReport('EUW1_12/34').subscribe();
    controller.expectOne(`${BASE}/reports/EUW1_12%2F34`).flush({});
  });
});
