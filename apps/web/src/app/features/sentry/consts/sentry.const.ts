/** Headers whose values never belong in an error report. */
export const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-rifter-token',
  'x-riot-token',
]);
