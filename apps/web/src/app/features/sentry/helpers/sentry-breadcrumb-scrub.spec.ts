import type { Breadcrumb } from '@sentry/angular';
import { describe, expect, it } from 'vitest';

import { scrubSentryBreadcrumb } from './sentry-breadcrumb-scrub';

describe('scrubSentryBreadcrumb', () => {
  it('strips query strings from request breadcrumb URLs', () => {
    const breadcrumb: Breadcrumb = {
      category: 'fetch',
      data: { url: 'http://api.test/jobs?token=abc', method: 'GET' },
    };
    const scrubbed = scrubSentryBreadcrumb(breadcrumb);
    expect(scrubbed.data?.['url']).toBe('http://api.test/jobs');
    expect(scrubbed.data?.['method']).toBe('GET');
  });

  it('leaves breadcrumbs without a URL untouched', () => {
    const breadcrumb: Breadcrumb = { category: 'ui.click', message: 'Analyze' };
    expect(scrubSentryBreadcrumb(breadcrumb)).toBe(breadcrumb);
  });
});
