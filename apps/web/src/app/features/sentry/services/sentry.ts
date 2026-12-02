import { ErrorHandler } from '@angular/core';
import * as Sentry from '@sentry/angular';
import type { BrowserOptions } from '@sentry/angular';

import type { AppConfig } from '../../config/services/app-config';
import { scrubSentryBreadcrumb } from '../helpers/sentry-breadcrumb-scrub';
import { scrubSentryEvent } from '../helpers/sentry-event-scrub';

/** Sentry options from the runtime config; undefined disables error reporting. */
export function buildSentryOptions(
  config: Pick<AppConfig, 'sentryDsn'>,
): BrowserOptions | undefined {
  if (!config.sentryDsn) {
    return undefined;
  }
  return {
    dsn: config.sentryDsn,
    environment: 'development',
    // Error reporting only — perf tracing off; mirrors apps/api instrument.ts.
    tracesSampleRate: 0,
    beforeSend: scrubSentryEvent,
    beforeBreadcrumb: scrubSentryBreadcrumb,
  };
}

/** Initializes Sentry after the runtime config has loaded. No-op without a DSN. */
export function initSentry(config: AppConfig): void {
  const options = buildSentryOptions(config);
  if (options) {
    Sentry.init(options);
  }
}

/** Angular error boundary: forwards unhandled errors to Sentry. */
export const sentryErrorHandlerProvider = {
  provide: ErrorHandler,
  useFactory: () => Sentry.createErrorHandler({ showDialog: false }),
};
