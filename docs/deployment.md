# Production deployment

This repository contains the deployment assets, but deployment itself remains
an explicit operator action because it requires external accounts, domains, and
secrets.

## Target topology

- `https://app.example.com` — Angular SPA on Vercel.
- `https://api.example.com` — NestJS API container behind Caddy on a container
  host/VPS.
- Managed PostgreSQL — persistent match/report/job/session storage.
- Managed S3-compatible object storage — replay objects.
- Ollama — host-local model runtime reachable by the API container.

Use subdomains of the same site for web and API. The session cookie is
`SameSite=Strict`; unrelated domains such as `*.vercel.app` plus a different API
provider domain will not send it on credentialed cross-site XHR.

## Web on Vercel

`vercel.json` builds the workspace and writes a public `config.json` through
`scripts/write-web-config.mjs`. Configure the Vercel project with:

- root directory: repository root;
- environment `WEB_API_BASE_URL=https://api.example.com`;
- optional `SENTRY_DSN` for browser error reporting.

Do **not** configure `API_AUTH_TOKEN` in Vercel. The static production bundle
must never contain the shared machine token; users authenticate through RSO.

The SPA fallback rewrite is already present in `vercel.json`.

## API container host

`deploy/production/docker-compose.yml` builds and runs:

- a one-shot `migrate` service that applies Drizzle migrations and exits;
- the API container;
- Caddy with automatic HTTPS for `API_DOMAIN`.

Copy `deploy/production/.env.example` to `deploy/production/.env` on the host,
fill it from the secret store, then run:

```bash
cd deploy/production
docker compose --env-file .env up --build -d
```

The compose file intentionally requires every secret-bearing variable; it does
not carry development defaults into production. The managed Postgres connection
string is supplied only as `DATABASE_URL` and is not committed. API port 3000 is
private to the compose network; Caddy is the only public ingress.

Caddy returns 404 for public `/metrics`. Prometheus can still scrape the API
inside the private compose network. `/health` stays public for uptime checks.

## Private staging for Riot review

`deploy/staging/` is a separate one-VPS package used before RSO approval. It
serves web and API through Caddy, seeds deterministic sanitized demo data, and
uses a read-only reviewer session rather than putting the machine token in the
web bundle. It is not the production topology and must not reuse production
secrets or player data. Follow the operator runbook in `docs/staging.md` and
the submission checklist in `docs/riot-review/README.md`.

## Managed services

- PostgreSQL: create the database/user in the managed provider and put the full
  URL in `DATABASE_URL`. Migrations run before the API starts.
- S3: create the bucket and least-privilege access key. Replay data contains
  player match data; do not make the bucket public.
- Ollama: keep it bound to the container host or another private address. It
  must not be publicly exposed. GPU sizing and model choice belong to capacity
  operations, not to this deployment scaffold.

## RSO and Riot keys

Complete the portal steps in `docs/rso.md` first. The production deployment
expects an approved RSO client and a production Riot API key. Using a
24-hour development key in production is not supported.

## Uptime checks

`.github/workflows/uptime.yml` runs every five minutes once the repository
variable `API_HEALTHCHECK_URL` is set, for example:

```text
API_HEALTHCHECK_URL=https://api.example.com/health
```

A non-200 response opens an `incident` issue unless one is already open. The
workflow creates the label idempotently because repository labels are not
versioned. The check does not include credentials or player identifiers.

## Rollback

Redeploy the previous git revision or container image with the same compose
file. Database migrations are forward-only, so restore the managed database
backup before rolling back across incompatible schema changes. Object storage
data is not deleted by deployment rollback.
