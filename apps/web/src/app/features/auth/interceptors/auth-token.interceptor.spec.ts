import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AppConfig } from '../../config/services/app-config';
import { authTokenInterceptor } from './auth-token.interceptor';

describe('authTokenInterceptor', () => {
  function setup(apiToken: string): { httpClient: HttpClient; controller: HttpTestingController } {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppConfig, useValue: { apiToken, apiBaseUrl: 'http://api.test' } },
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    return {
      httpClient: TestBed.inject(HttpClient),
      controller: TestBed.inject(HttpTestingController),
    };
  }

  it('adds X-Rifter-Token to API requests', () => {
    const { httpClient, controller } = setup('token-123');
    httpClient.get('http://api.test/matches').subscribe();
    const req = controller.expectOne('http://api.test/matches');
    expect(req.request.headers.get('X-Rifter-Token')).toBe('token-123');
    expect(req.request.withCredentials).toBe(true);
    req.flush([]);
  });

  it('omits the header when no token is configured', () => {
    const { httpClient, controller } = setup('');
    httpClient.get('http://api.test/matches').subscribe();
    const req = controller.expectOne('http://api.test/matches');
    expect(req.request.headers.has('X-Rifter-Token')).toBe(false);
    expect(req.request.withCredentials).toBe(true);
    req.flush([]);
  });

  it('does not attach the token to foreign URLs', () => {
    const { httpClient, controller } = setup('token-123');
    httpClient.get('http://other.test/data').subscribe();
    const req = controller.expectOne('http://other.test/data');
    expect(req.request.headers.has('X-Rifter-Token')).toBe(false);
    expect(req.request.withCredentials).toBe(false);
    req.flush({});
  });

  it('does not attach the token to a lookalike origin sharing a prefix', () => {
    const { httpClient, controller } = setup('token-123');
    httpClient.get('http://api.test.evil.test/data').subscribe();
    const req = controller.expectOne('http://api.test.evil.test/data');
    expect(req.request.headers.has('X-Rifter-Token')).toBe(false);
    expect(req.request.withCredentials).toBe(false);
    req.flush({});
  });
});
