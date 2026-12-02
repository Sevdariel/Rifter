import type { Breadcrumb } from '@sentry/angular';

/**
 * `beforeBreadcrumb` hook — browser SDK breadcrumbs keep full request URLs;
 * strip query strings there too (the `request` scrub does not cover them).
 */
export function scrubSentryBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const url = breadcrumb.data?.['url'];
  if (typeof url === 'string' && url.includes('?')) {
    breadcrumb.data = { ...breadcrumb.data, url: url.split('?')[0] };
  }
  return breadcrumb;
}
