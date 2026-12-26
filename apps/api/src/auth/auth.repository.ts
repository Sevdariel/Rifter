import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gt, lt } from "drizzle-orm";

import { DRIZZLE } from "../db/database";
import type { DatabaseHandle } from "../db/db.types";
import { requireDb } from "../db/require-db";
import type { AuthSessionKind, AuthSessionRecord } from "./auth-session.types";
import { STAGING_REVIEWER_SESSION_KIND } from "./auth-session.types";
import { authSessions, rsoStates } from "./schema";

/** Persistence for OAuth state and server-side browser sessions. */
@Injectable()
export class AuthRepository {
  public constructor(@Inject(DRIZZLE) private readonly databaseHandle: DatabaseHandle | null) {}

  public async createState(state: string, expiresAt: Date): Promise<void> {
    const db = requireDb(this.databaseHandle);
    await db.insert(rsoStates).values({ state, expiresAt }).onConflictDoNothing();
  }

  /** Consumes state atomically; an expired or unknown state cannot be reused. */
  public async consumeState(state: string, now: Date): Promise<boolean> {
    const db = requireDb(this.databaseHandle);
    const rows = await db
      .delete(rsoStates)
      .where(and(eq(rsoStates.state, state), gt(rsoStates.expiresAt, now)))
      .returning({ state: rsoStates.state });
    return rows.length === 1;
  }

  public async createSession(
    tokenHash: string,
    puuid: string,
    expiresAt: Date,
    sessionKind: AuthSessionKind = "rso",
  ): Promise<void> {
    const db = requireDb(this.databaseHandle);
    await db.insert(authSessions).values({ tokenHash, puuid, expiresAt, sessionKind });
  }

  public async findSession(tokenHash: string, now: Date): Promise<AuthSessionRecord | undefined> {
    const db = requireDb(this.databaseHandle);
    const rows = await db
      .update(authSessions)
      .set({ lastSeenAt: now })
      .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)))
      .returning({ puuid: authSessions.puuid, sessionKind: authSessions.sessionKind });
    const row = rows[0];
    if (!row) return undefined;
    if (row.sessionKind !== "rso" && row.sessionKind !== STAGING_REVIEWER_SESSION_KIND) return undefined;
    const record: AuthSessionRecord = { puuid: row.puuid, sessionKind: row.sessionKind };
    return record;
  }

  public async deleteSession(tokenHash: string): Promise<void> {
    const db = requireDb(this.databaseHandle);
    await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
  }

  public async pruneExpired(now: Date): Promise<void> {
    const db = requireDb(this.databaseHandle);
    await Promise.all([
      db.delete(rsoStates).where(lt(rsoStates.expiresAt, now)),
      db.delete(authSessions).where(lt(authSessions.expiresAt, now)),
    ]);
  }
}
