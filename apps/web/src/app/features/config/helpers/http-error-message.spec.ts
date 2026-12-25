import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { httpErrorMessage, httpErrorStatus } from './http-error-message';

describe('httpErrorMessage', () => {
  it('documents the root cause: HttpErrorResponse is not an Error instance', () => {
    expect(new HttpErrorResponse({ status: 404 }) instanceof Error).toBe(false);
  });

  it('prefers the API error body message over the transport message', () => {
    const error = new HttpErrorResponse({
      status: 404,
      url: 'http://localhost:3000/analysis/jobs',
      error: { error: { code: 'NOT_FOUND', message: 'Not found' } },
    });
    expect(httpErrorMessage(error)).toBe('Not found');
  });

  it('falls back to the transport message when the body has no API error shape', () => {
    const error = new HttpErrorResponse({ status: 0, url: 'http://localhost:3000/matches' });
    const message = httpErrorMessage(error);
    expect(message).toContain('Http failure response');
    expect(message).not.toBe('[object Object]');
  });

  it('never renders [object Object] for an HttpErrorResponse', () => {
    const error = new HttpErrorResponse({ status: 500, error: null });
    expect(httpErrorMessage(error)).not.toBe('[object Object]');
  });

  it('passes through plain Error messages', () => {
    expect(httpErrorMessage(new Error('boom'))).toBe('boom');
  });

  it('stringifies non-error throwables', () => {
    expect(httpErrorMessage('plain string')).toBe('plain string');
    expect(httpErrorMessage(null)).toBe('null');
    expect(httpErrorMessage(undefined)).toBe('undefined');
  });

  it('falls back to the transport message for a string error body', () => {
    const error = new HttpErrorResponse({ status: 500, error: 'server exploded' });
    expect(httpErrorMessage(error)).toContain('Http failure response');
  });

  it('falls back to the transport message when the API message is empty or not a string', () => {
    for (const body of [
      { error: { code: 'X', message: '' } },
      { error: { code: 'X', message: 42 } },
      { error: {} },
    ]) {
      const error = new HttpErrorResponse({ status: 500, error: body });
      expect(httpErrorMessage(error)).toContain('Http failure response');
    }
  });
});

describe('httpErrorStatus', () => {
  it('returns the HTTP status for Angular HTTP failures', () => {
    expect(httpErrorStatus(new HttpErrorResponse({ status: 401 }))).toBe(401);
  });

  it('returns null for non-HTTP failures', () => {
    expect(httpErrorStatus(new Error('offline'))).toBeNull();
    expect(httpErrorStatus('offline')).toBeNull();
  });
});
