import { describe, expect, it } from 'vitest';

import { scrubSentryBreadcrumb } from '../helpers/sentry-breadcrumb-scrub';
import { scrubSentryEvent } from '../helpers/sentry-event-scrub';
import { buildSentryOptions } from './sentry';

describe('buildSentryOptions', () => {
  it('returns undefined without a DSN', () => {
    expect(buildSentryOptions({ sentryDsn: '' })).toBeUndefined();
  });

  it('builds error-only options when a DSN is configured', () => {
    const options = buildSentryOptions({ sentryDsn: 'https://key@o0.ingest.sentry.io/0' });
    expect(options?.dsn).toBe('https://key@o0.ingest.sentry.io/0');
    expect(options?.tracesSampleRate).toBe(0);
    expect(options?.beforeSend).toBe(scrubSentryEvent);
    expect(options?.beforeBreadcrumb).toBe(scrubSentryBreadcrumb);
  });
});
