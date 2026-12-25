import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "../db/database";
import type { DatabaseHandle } from "../db/db.types";
import { AuthRepository } from "./auth.repository";

const MIGRATIONS_FOLDER = "./drizzle";

describe("auth persistence integration (testcontainers)", () => {
  let container: Awaited<ReturnType<PostgreSqlContainer["start"]>>;
  let databaseHandle: DatabaseHandle;
  let repository: AuthRepository;

  beforeAll(async () => {
    container = await new PostgreSqlContainer("postgres:18-alpine").start();
    databaseHandle = createDatabase(container.getConnectionUri());
    await migrate(databaseHandle.db, { migrationsFolder: MIGRATIONS_FOLDER });
    repository = new AuthRepository(databaseHandle);
  });

  afterAll(async () => {
    await databaseHandle?.client.end();
    await container?.stop();
  });

  it("consumes sign-on state once and expires sessions", async () => {
    const now = new Date();
    await repository.createState("state-one", new Date(now.getTime() + 60_000));
    await expect(repository.consumeState("state-one", now)).resolves.toBe(true);
    await expect(repository.consumeState("state-one", now)).resolves.toBe(false);

    await repository.createSession("hash-active", "player-puuid", new Date(now.getTime() + 60_000));
    await repository.createSession("hash-expired", "player-puuid", new Date(now.getTime() - 1));
    await expect(repository.findSession("hash-active", now)).resolves.toEqual({
      puuid: "player-puuid",
      sessionKind: "rso",
    });
    await expect(repository.findSession("hash-expired", now)).resolves.toBeUndefined();
    await repository.deleteSession("hash-active");
    await expect(repository.findSession("hash-active", now)).resolves.toBeUndefined();

    await repository.createSession(
      "hash-reviewer",
      "puuid-target",
      new Date(now.getTime() + 60_000),
      "staging-reviewer",
    );
    await expect(repository.findSession("hash-reviewer", now)).resolves.toEqual({
      puuid: "puuid-target",
      sessionKind: "staging-reviewer",
    });
  });
});
