/** Runtime configuration shape served from /config.json (+ optional /config.local.json overlay). */
export interface AppConfigData {
  /** Base URL of the Rifter API (e.g. http://localhost:3000). */
  apiBaseUrl: string;
  /** Shared dev bearer sent as X-Rifter-Token. Empty means unauthenticated requests will 401. */
  apiToken: string;
  /** Optional Sentry DSN — error reporting is off when empty. */
  sentryDsn: string;
}
