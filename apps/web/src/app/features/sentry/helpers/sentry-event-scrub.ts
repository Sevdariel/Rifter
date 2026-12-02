import type { ErrorEvent } from '@sentry/angular';

import { SENSITIVE_HEADERS } from '../consts/sentry.const';

/**
 * `beforeSend` hook — mirrors the API scrubber: error reports never carry
 * credential material. Puuid and match ids stay as debugging identifiers.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete (event.request as Record<string, unknown>)['data'];
    delete (event.request as Record<string, unknown>)['query_string'];
    if (event.request.url) {
      event.request.url = event.request.url.split('?')[0];
    }
  }
  const headers = event.request?.headers;
  if (headers) {
    for (const key of Object.keys(headers)) {
      if (SENSITIVE_HEADERS.has(key.toLowerCase())) {
        headers[key] = '[Redacted]';
      }
    }
  }
  if (event.request?.cookies) {
    event.request.cookies = { '[filtered]': 'true' };
  }
  return event;
}
