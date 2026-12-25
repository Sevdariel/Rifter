import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AppConfig } from '../../config/services/app-config';
import { ClipsApi } from './clips-api';

const BASE = 'http://api.test';

describe('ClipsApi', () => {
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfig, useValue: { apiBaseUrl: BASE } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('requests a clip with encoded match id and millisecond window query', () => {
    TestBed.inject(ClipsApi).getClip('EUW1_12/34', 60_000, 62_000).subscribe();
    const request = controller.expectOne(`${BASE}/clips/EUW1_12%2F34?tStart=60000&tEnd=62000`);
    expect(request.request.method).toBe('GET');
    request.flush({});
  });
});
