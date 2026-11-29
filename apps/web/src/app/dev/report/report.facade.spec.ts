import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ReportsApi } from '../../core/api/reports/reports-api';
import type { ReportDetail } from '../../core/api/reports/reports-api.model';
import { ReportFacade } from './report.facade';

const DETAIL = { matchId: 'EUW1_1' } as ReportDetail;

function setup(getReport: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({
    providers: [
      ReportFacade,
      { provide: ReportsApi, useValue: { getReport, listReports: vi.fn() } },
    ],
  });
  return TestBed.inject(ReportFacade);
}

function drain(observable: Observable<void>): Promise<void> {
  return new Promise((resolve, reject) =>
    observable.subscribe({ complete: resolve, error: reject }),
  );
}

describe('ReportFacade', () => {
  it('load stores the report detail', async () => {
    const facade = setup(vi.fn(() => of(DETAIL)));
    await drain(facade.load('EUW1_1'));
    expect(facade.detail()).toEqual(DETAIL);
    expect(facade.error()).toBeNull();
  });

  it('load surfaces errors in the store and still completes', async () => {
    const facade = setup(vi.fn(() => throwError(() => new Error('not found'))));
    await drain(facade.load('EUW1_1'));
    expect(facade.error()).toBe('not found');
    expect(facade.detail()).toBeNull();
  });

  it('load passes the match id through', async () => {
    const getReport = vi.fn(() => of(DETAIL));
    const facade = setup(getReport);
    await drain(facade.load('EUW1_42'));
    expect(getReport).toHaveBeenCalledWith('EUW1_42');
  });
});
