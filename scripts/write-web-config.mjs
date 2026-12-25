#!/usr/bin/env node
/**
 * Writes the public runtime config for static web builds. Unlike the local
 * Docker entrypoint this intentionally has no API token input: production web
 * users authenticate through the RSO session cookie, so no shared secret is
 * ever emitted into a public static asset.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outputDirectory = process.argv[2] ?? 'apps/web/dist/web/browser';
const apiBaseUrl = process.env.WEB_API_BASE_URL ?? process.env.API_BASE_URL ?? '';
if (!apiBaseUrl) {
  throw new Error('WEB_API_BASE_URL (or API_BASE_URL) is required for the production web config');
}
const config = {
  apiBaseUrl,
  sentryDsn: process.env.SENTRY_DSN ?? '',
};
writeFileSync(join(outputDirectory, 'config.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
