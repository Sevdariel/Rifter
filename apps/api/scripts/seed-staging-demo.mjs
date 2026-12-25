#!/usr/bin/env node
/**
 * Seeds the private staging demo with sanitized Match-V5 fixtures and
 * deterministic valid reports. It never contacts Riot or an LLM.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  analysisReportSchema,
  detectMoments,
  matchV5ToNormalized,
  PROMPT_VERSION,
  REPORT_CONTRACT_VERSION,
} from '@rifter/analysis';
import postgres from 'postgres';

export const STAGING_DEMO_PUUID = 'puuid-target';
export const STAGING_DEMO_MODEL_DIGEST = 'sha256:staging-demo-seeded-v1';

const MOMENT_COPY = {
  death: {
    label: 'Śmierć bez przewagi',
    mistake: 'Wejście w wymianę bez widocznego junglera i bez zapasu zasobów.',
    fix: 'Przed agresją sprawdź wizję i pozycję junglera; przy niepewności oddaj tempo.',
  },
  teamfight: {
    label: 'Nieczytelna walka drużynowa',
    mistake: 'Walka zaczęła się bez ustalonego celu i bez pełnej przewagi zasobów.',
    fix: 'Zanim wejdziesz, wybierz jeden cel i poczekaj na kluczowe cooldowny drużyny.',
  },
  'objective-lost': {
    label: 'Utracony obiekt bez reakcji',
    mistake: 'Mapa nie została zwolniona przed obiektem, więc wróg dostał darmowe tempo.',
    fix: 'Na 60 sekund przed obiektem ustaw wizję i zdecyduj: contest albo wymiana na drugiej stronie.',
  },
};

/** Replaces real match identifiers in an already player-sanitized fixture before exposing it to external reviewers. */
export function anonymizeFixtureForDemo(fixture, index) {
  const fakeGameId = 9_000_000_000 + index;
  const fakeMatchId = `EUN1_${fakeGameId}`;
  const realMatchId = fixture.matchId;
  const realGameId = fixture.match.info.gameId;
  const replaceValue = (value) => {
    if (typeof value === 'number') {
      return value === realGameId ? fakeGameId : value;
    }
    if (typeof value === 'string') {
      return value.split(realMatchId).join(fakeMatchId).split(String(realGameId)).join(String(fakeGameId));
    }
    if (Array.isArray(value)) return value.map(replaceValue);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceValue(item)]));
    }
    return value;
  };
  const anonymized = replaceValue(structuredClone(fixture));
  anonymized.matchId = fakeMatchId;
  return anonymized;
}

/** Builds one schema-valid deterministic report anchored to detected candidate windows. */
export function buildDemoReport(fixture) {
  const normalized = matchV5ToNormalized(fixture, STAGING_DEMO_PUUID);
  const candidates = detectMoments(normalized).candidates;
  const moments = candidates.slice(0, 3).map((candidate) => {
    const copy = MOMENT_COPY[candidate.kind];
    return {
      t_start: candidate.t_start,
      t_end: candidate.t_end,
      label: copy.label,
      mistake: copy.mistake,
      fix: copy.fix,
    };
  });
  const patch = String(fixture.match.info.gameVersion ?? 'unknown')
    .split('.')
    .slice(0, 2)
    .join('.');
  const report = {
    summary:
      moments.length > 0
        ? 'Deterministyczne demo pokazuje najważniejsze okna decyzyjne z zakończonego meczu bez używania danych live.'
        : 'Deterministyczne demo pokazuje podsumowanie zakończonego meczu bez używania danych live.',
    topPriority: moments.length > 0 ? 0 : undefined,
    moments,
    metadata: {
      matchId: fixture.matchId,
      patch,
      contractVersion: REPORT_CONTRACT_VERSION,
      promptVersion: PROMPT_VERSION,
      modelDigest: STAGING_DEMO_MODEL_DIGEST,
      locale: 'pl',
      dataTier: 'basic',
    },
  };
  return analysisReportSchema.parse(report);
}

function fixtureFiles(directory, count) {
  return readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .slice(0, count)
    .map((name) => join(directory, name));
}

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export async function seedStagingDemo({ databaseUrl, fixturesDirectory, matchCount = 3 }) {
  const sql = postgres(databaseUrl, { max: 1 });
  let seeded = 0;
  try {
    for (const [index, file] of fixtureFiles(fixturesDirectory, matchCount).entries()) {
      const fixture = anonymizeFixtureForDemo(JSON.parse(readFileSync(file, 'utf8')), index + 1);
      const report = buildDemoReport(fixture);
      const info = fixture.match.info;
      await sql`
        insert into matches (puuid, match_id, queue_id, game_creation_ms, game_duration_sec, match, timeline)
        values (
          ${STAGING_DEMO_PUUID},
          ${fixture.matchId},
          ${fixture.queueId},
          ${info.gameCreation ?? null},
          ${info.gameDuration ?? null},
          ${JSON.stringify(fixture.match)}::jsonb,
          ${JSON.stringify(fixture.timeline)}::jsonb
        )
        on conflict (puuid, match_id) do update set
          queue_id = excluded.queue_id,
          game_creation_ms = excluded.game_creation_ms,
          game_duration_sec = excluded.game_duration_sec,
          match = excluded.match,
          timeline = excluded.timeline
      `;
      await sql`
        insert into reports (
          puuid, match_id, report, contract_version, prompt_version, model_digest, data_tier, locale, summary
        )
        values (
          ${STAGING_DEMO_PUUID},
          ${fixture.matchId},
          ${JSON.stringify(report)}::jsonb,
          ${report.metadata.contractVersion},
          ${report.metadata.promptVersion},
          ${report.metadata.modelDigest},
          ${report.metadata.dataTier},
          ${report.metadata.locale},
          ${report.summary}
        )
        on conflict (puuid, match_id) do update set
          report = excluded.report,
          contract_version = excluded.contract_version,
          prompt_version = excluded.prompt_version,
          model_digest = excluded.model_digest,
          data_tier = excluded.data_tier,
          locale = excluded.locale,
          summary = excluded.summary,
          updated_at = now()
      `;
      seeded += 1;
    }
  } finally {
    await sql.end();
  }
  return { seeded };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fixturesDirectory =
    process.env.STAGING_FIXTURES_DIR ??
    new URL('../../../packages/analysis/fixtures/matches', import.meta.url).pathname;
  const matchCount = Number.parseInt(process.env.STAGING_DEMO_MATCH_COUNT ?? '3', 10);
  if (!Number.isInteger(matchCount) || matchCount < 1 || matchCount > 9) {
    throw new Error('STAGING_DEMO_MATCH_COUNT must be an integer from 1 to 9');
  }
  const result = await seedStagingDemo({
    databaseUrl: requiredEnv('DATABASE_URL'),
    fixturesDirectory,
    matchCount,
  });
  console.log(`Seeded ${result.seeded} sanitized staging demo matches`);
}
