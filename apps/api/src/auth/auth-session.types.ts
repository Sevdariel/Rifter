export const STAGING_REVIEWER_SESSION_KIND = "staging-reviewer";
export type AuthSessionKind = "rso" | typeof STAGING_REVIEWER_SESSION_KIND;

/** Server-side browser session resolved from the opaque cookie hash. */
export interface AuthSessionRecord {
  puuid: string;
  sessionKind: AuthSessionKind;
}
