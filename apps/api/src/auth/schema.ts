import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/** Single-use OAuth state rows. State is random and already opaque, so it can be the key. */
export const rsoStates = pgTable(
  "rso_states",
  {
    state: text("state").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("rso_states_expiry").on(t.expiresAt)],
);

/**
 * Server-side browser sessions. Only the SHA-256 hash of the opaque cookie is
 * stored, so a database read cannot be replayed as a session token.
 */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    puuid: text("puuid").notNull(),
    sessionKind: text("session_kind").notNull().default("rso"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("auth_sessions_token_hash").on(t.tokenHash), index("auth_sessions_expiry").on(t.expiresAt)],
);

export type NewAuthSessionRow = typeof authSessions.$inferInsert;
export type AuthSessionRow = typeof authSessions.$inferSelect;
