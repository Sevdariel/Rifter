import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  anonymizeFixtureForDemo,
  buildDemoReport,
  STAGING_DEMO_MODEL_DIGEST,
  STAGING_DEMO_PUUID,
} from '../apps/api/scripts/seed-staging-demo.mjs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

test('staging compose keeps stateful services private and separates reviewer from machine auth', () => {
  const compose = read('deploy/staging/docker-compose.yml');
  assert.match(compose, /STAGING_REVIEWER_CODE: \$\{STAGING_REVIEWER_CODE:\?/);
  assert.match(compose, /STAGING_REVIEWER_REDIRECT_URL: \$\{WEB_ORIGIN\}\//);
  assert.match(compose, /command: node apps\/api\/scripts\/seed-staging-demo\.mjs/);
  assert.match(compose, /API_AUTH_TOKEN: \$\{API_AUTH_TOKEN:\?/);

  const webService = compose.slice(compose.indexOf('\n  web:'), compose.indexOf('\n  caddy:'));
  assert.doesNotMatch(webService, /API_AUTH_TOKEN/);
  assert.match(webService, /web-nginx\.conf/);
  assert.match(webService, /\.\/legal:\/usr\/share\/nginx\/html\/legal:ro/);

  const lines = compose.split('\n');
  for (const serviceName of ['db:', 'minio:', 'api:', 'web:']) {
    const start = lines.findIndex((line) => line === `  ${serviceName}`);
    assert.notEqual(start, -1, `${serviceName} exists`);
    let end = lines.length;
    for (let index = start + 1; index < lines.length; index += 1) {
      if (lines[index].startsWith('  ') && !lines[index].startsWith('    ') && lines[index].trim()) {
        end = index;
        break;
      }
    }
    const body = lines.slice(start, end).join('\n');
    assert.doesNotMatch(body, /\n    ports:/, `${serviceName} must not publish host ports`);
  }
});

test('staging ingress hides metrics and serves both web and api domains', () => {
  const caddy = read('deploy/staging/Caddyfile');
  assert.match(caddy, /\{\$WEB_DOMAIN\}/);
  assert.match(caddy, /\{\$API_DOMAIN\}/);
  assert.match(caddy, /route \/metrics\* \{\s+respond 404/);
  assert.match(caddy, /Strict-Transport-Security/);
  assert.match(caddy, />X-Frame-Options "DENY"/);
  assert.match(caddy, /X-Robots-Tag "noindex, nofollow"/);
});

test('staging web nginx permits the public staging host without relaxing legal static files', () => {
  const nginx = read('deploy/staging/web-nginx.conf');
  assert.doesNotMatch(nginx, /localhost\|127/);
  assert.match(nginx, /location \/legal\/ \{/);
  assert.match(nginx, /try_files \$uri =404;/);
});

test('seeded demo report is schema-valid, current-version, and anchored to detected windows', () => {
  const fixture = JSON.parse(read('packages/analysis/fixtures/matches/EUN1_4021648224.json'));
  const demo = anonymizeFixtureForDemo(fixture, 1);
  const report = buildDemoReport(demo);
  assert.equal(report.metadata.matchId, demo.matchId);
  assert.notEqual(demo.matchId, fixture.matchId);
  assert.equal(JSON.stringify(demo).includes(fixture.matchId), false);
  assert.equal(JSON.stringify(demo).includes(String(fixture.match.info.gameId)), false);
  assert.equal(report.metadata.modelDigest, STAGING_DEMO_MODEL_DIGEST);
  assert.equal(report.metadata.dataTier, 'basic');
  assert.ok(report.moments.length > 0);
  for (const moment of report.moments) {
    assert.ok(Number.isInteger(moment.t_start));
    assert.ok(moment.t_start <= moment.t_end);
  }
  assert.equal(STAGING_DEMO_PUUID, 'puuid-target');
});

test('Riot review package documents access, boundaries, and required legal completion', () => {
  const stagingDoc = read('docs/staging.md');
  assert.match(stagingDoc, /server-side read-only/);
  assert.doesNotMatch(stagingDoc, /view and mutate/);

  const readme = read('docs/riot-review/README.md');
  assert.match(readme, /auth\/staging\/reviewer/);
  assert.match(readme, /does not ask for e-mail or a password/);
  assert.match(readme, /opaque read-only server-side session/);
  assert.match(readme, /No live advice/);
  assert.match(readme, /No Riot key, RSO secret, reviewer code/);

  for (const file of ['terms.html', 'privacy.html']) {
    const template = read(`docs/riot-review/templates/${file}`);
    assert.match(template, /\{\{OPERATOR_NAME\}\}/);
    assert.match(template, /\{\{CONTACT_EMAIL\}\}/);
  }
  assert.match(read('docs/riot-review/templates/terms.html'), /not endorsed by Riot Games/);
});

test('operator preflight checks secrets only by variable name and local legal completion', () => {
  const script = read('scripts/check-staging-package.mjs');
  assert.match(script, /STAGING_REVIEWER_CODE must be 32-128 base64url characters/);
  assert.match(script, /still contains the example placeholder/);
  assert.match(script, /must be at least 32 characters/);
  assert.match(script, /independently generated and distinct/);
  assert.match(script, /must not be readable by group or others/);
  assert.match(script, /WEB_DOMAIN and API_DOMAIN must be distinct/);
  assert.match(script, /never configured secret values/);
  assert.doesNotMatch(script, /console\.error\(.*value/);
});

function writePreflightFixture(t, secrets, mode = 0o600, apiDomain = 'api.staging.test') {
  const root = mkdtempSync(join(tmpdir(), 'rifter-staging-preflight-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const stagingDir = join(root, 'deploy', 'staging');
  mkdirSync(join(stagingDir, 'legal'), { recursive: true });
  const env = [
    'WEB_DOMAIN=staging.test',
    `API_DOMAIN=${apiDomain}`,
    'WEB_ORIGIN=https://staging.test',
    'POSTGRES_USER=rifter_staging',
    'POSTGRES_DB=rifter_staging',
    'MINIO_ROOT_USER=rifter-staging-object-store',
    `POSTGRES_PASSWORD=${secrets[0]}`,
    `MINIO_ROOT_PASSWORD=${secrets[1]}`,
    `API_AUTH_TOKEN=${secrets[2]}`,
    `STAGING_REVIEWER_CODE=${secrets[3]}`,
    '',
  ].join('\n');
  writeFileSync(join(stagingDir, '.env'), env, { mode });
  chmodSync(join(stagingDir, '.env'), mode);
  for (const file of ['terms.html', 'privacy.html']) {
    writeFileSync(join(stagingDir, 'legal', file), `completed legal text ${'x'.repeat(600)}`);
  }
  return root;
}

function runPreflight(root) {
  const scriptPath = fileURLToPath(new URL('./check-staging-package.mjs', import.meta.url));
  return spawnSync(process.execPath, [scriptPath], { cwd: root, encoding: 'utf8' });
}

test('operator preflight passes a complete fixture without printing secrets', (t) => {
  const secrets = Array.from({ length: 4 }, () => randomBytes(24).toString('base64url'));
  const root = writePreflightFixture(t, secrets);
  const result = runPreflight(root);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /preflight passed/);
  for (const secret of secrets) {
    assert.equal(result.stdout.includes(secret), false);
    assert.equal(result.stderr.includes(secret), false);
  }
});

test('operator preflight rejects reused secrets and group-readable env without printing them', (t) => {
  const reused = randomBytes(24).toString('base64url');
  const secrets = [reused, reused, randomBytes(24).toString('base64url'), randomBytes(24).toString('base64url')];
  const root = writePreflightFixture(t, secrets, 0o640);
  const result = runPreflight(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /independently generated and distinct/);
  assert.match(result.stderr, /must not be readable by group or others/);
  for (const secret of secrets) {
    assert.equal(result.stdout.includes(secret), false);
    assert.equal(result.stderr.includes(secret), false);
  }
});

test('operator preflight rejects identical web and api domains', (t) => {
  const secrets = Array.from({ length: 4 }, () => randomBytes(24).toString('base64url'));
  const root = writePreflightFixture(t, secrets, 0o600, 'staging.test');
  const result = runPreflight(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /WEB_DOMAIN and API_DOMAIN must be distinct/);
});

test('operator preflight rejects cross-site web and api domains', (t) => {
  const secrets = Array.from({ length: 4 }, () => randomBytes(24).toString('base64url'));
  const root = writePreflightFixture(t, secrets, 0o600, 'api.other-test.example');
  const result = runPreflight(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /API_DOMAIN must be api\.<WEB_DOMAIN>/);
});
