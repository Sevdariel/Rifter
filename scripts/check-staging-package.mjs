#!/usr/bin/env node
/**
 * Operator preflight for the private staging package. Prints only variable
 * names and file paths — never configured secret values.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const stagingDir = join(root, 'deploy/staging');
const envPath = join(stagingDir, '.env');
const problems = [];

function parseEnv(path) {
  const values = new Map();
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index <= 0) continue;
    values.set(trimmed.slice(0, index), trimmed.slice(index + 1));
  }
  return values;
}

function requireValue(env, name) {
  const value = env.get(name);
  if (!value) problems.push(`${name} is missing or empty in deploy/staging/.env`);
  return value ?? '';
}

if (!existsSync(envPath)) {
  problems.push('deploy/staging/.env is missing; copy deploy/staging/.env.example first');
} else {
  const env = parseEnv(envPath);
  const secretNames = ['POSTGRES_PASSWORD', 'MINIO_ROOT_PASSWORD', 'API_AUTH_TOKEN', 'STAGING_REVIEWER_CODE'];
  for (const name of [
    'WEB_DOMAIN',
    'API_DOMAIN',
    'WEB_ORIGIN',
    'POSTGRES_USER',
    'POSTGRES_DB',
    'MINIO_ROOT_USER',
    ...secretNames,
  ]) {
    requireValue(env, name);
  }
  for (const name of secretNames) {
    const value = env.get(name) ?? '';
    if (value.includes('example-only')) problems.push(`${name} still contains the example placeholder`);
    if (value.length < 32) problems.push(`${name} must be at least 32 characters`);
    if (/^(.)\1{31,}$/.test(value)) problems.push(`${name} must not be a repeated character`);
  }
  const secretValues = secretNames.map((name) => env.get(name) ?? '');
  if (secretValues.every(Boolean) && new Set(secretValues).size !== secretValues.length) {
    problems.push('staging secret values must be independently generated and distinct');
  }
  if (process.platform !== 'win32' && (statSync(envPath).mode & 0o077) !== 0) {
    problems.push('deploy/staging/.env must not be readable by group or others; use chmod 600 or chmod 400');
  }
  const reviewerCode = env.get('STAGING_REVIEWER_CODE') ?? '';
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(reviewerCode)) {
    problems.push('STAGING_REVIEWER_CODE must be 32-128 base64url characters');
  }
  for (const name of ['WEB_DOMAIN', 'API_DOMAIN']) {
    if ((env.get(name) ?? '').includes('example.com')) problems.push(`${name} still uses example.com`);
  }
  const webOrigin = env.get('WEB_ORIGIN') ?? '';
  if (!webOrigin.startsWith('https://')) problems.push('WEB_ORIGIN must use https://');
  if (webOrigin.endsWith('/')) problems.push('WEB_ORIGIN must not end with a slash');
  if (webOrigin.includes('example.com')) problems.push('WEB_ORIGIN still uses example.com');
  const webDomain = env.get('WEB_DOMAIN') ?? '';
  const apiDomain = env.get('API_DOMAIN') ?? '';
  if (webDomain && apiDomain && webDomain === apiDomain) {
    problems.push('WEB_DOMAIN and API_DOMAIN must be distinct because the staging ingress uses separate virtual hosts');
  }
  if (webDomain && apiDomain && apiDomain !== `api.${webDomain}`) {
    problems.push('API_DOMAIN must be api.<WEB_DOMAIN> so SameSite=Strict reviewer cookies stay same-site');
  }
  if (webDomain && webOrigin && webOrigin !== `https://${webDomain}`) {
    problems.push('WEB_ORIGIN must exactly match https://WEB_DOMAIN');
  }
}

for (const fileName of ['terms.html', 'privacy.html']) {
  const path = join(stagingDir, 'legal', fileName);
  if (!existsSync(path)) {
    problems.push(
      `deploy/staging/legal/${fileName} is missing; copy and complete the matching docs/riot-review template`,
    );
    continue;
  }
  const content = readFileSync(path, 'utf8');
  if (content.length < 500) problems.push(`deploy/staging/legal/${fileName} looks incomplete`);
  if (content.includes('{{') || content.includes('TODO')) {
    problems.push(`deploy/staging/legal/${fileName} still contains template placeholders`);
  }
}

if (problems.length > 0) {
  console.error('Staging package preflight failed:');
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log('Staging package preflight passed');
