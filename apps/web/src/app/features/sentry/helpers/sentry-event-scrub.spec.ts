import type { ErrorEvent } from '@sentry/angular';
import { describe, expect, it } from 'vitest';

import { scrubSentryEvent } from './sentry-event-scrub';

describe('scrubSentryEvent', () => {
  it('redacts credential headers and strips query material', () => {
    const event: ErrorEvent = {
      type: undefined,
      request: {
        url: 'http://localhost:3000/analysis/jobs?secret=1',
        headers: {
          'X-Rifter-Token': 'real-token',
          'Content-Type': 'application/json',
        },
        cookies: { session: 'abc' },
        data: { matchId: 'EUW1_1' },
      },
    } as ErrorEvent;

    const scrubbed = scrubSentryEvent(event);
    expect(scrubbed.request?.url).toBe('http://localhost:3000/analysis/jobs');
    expect(scrubbed.request?.headers?.['X-Rifter-Token']).toBe('[Redacted]');
    expect(scrubbed.request?.headers?.['Content-Type']).toBe('application/json');
    expect(scrubbed.request?.cookies).toEqual({ '[filtered]': 'true' });
    expect((scrubbed.request as Record<string, unknown>)['data']).toBeUndefined();
  });
});
