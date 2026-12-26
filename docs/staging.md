# Private staging for Riot review

This package deploys a private, deterministic staging demonstration on one VPS
with one domain. It is designed to give a Riot reviewer evidence of the product
flow without public user registration, e-mail passwords, live Riot calls, or a
live LLM dependency.

This is not production deployment. Production still requires the Riot Developer
Portal approval, production Riot API key, approved RSO client, operator-owned
production secrets, and the explicit deployment approval process.

## Security model

- Only Caddy publishes ports 80/443. Postgres, MinIO, the API, and the web
  container stay on the private compose network.
- The web runtime config contains no `API_AUTH_TOKEN` or other shared machine
  bearer. Reviewer access uses a high-entropy `STAGING_REVIEWER_CODE` exchanged
  once for an opaque server-side session cookie.
- The reviewer session is bound to the sanitized fixture owner `puuid-target`
  and is server-side read-only: it can use GET/HEAD/OPTIONS plus logout, but
  cannot trigger sync, analysis, or replay upload. The web match history reads
  the API-provided write capability and hides mutation controls for that
  session. It does not create a real Riot account and does not bypass
  production RSO.
- The reviewer endpoint is throttled to 5 attempts/minute/IP, compares codes
  constant-time after hashing, stores only session hashes, and uses `HttpOnly`,
  `SameSite=Strict`, and `Secure` cookies in production mode. The sign-in page
  is `no-store`; the page and staging ingress are `noindex,nofollow`. Access
  logs redact outbound `set-cookie` and omit query material.
- Demo matches are the repository's already player-sanitized Match-V5 fixtures
  with match identifiers additionally anonymized. The seed job does not contact
  Riot or an LLM.
- `/metrics` returns 404 through public ingress. S3 object storage is private
  to the compose network.
- DNS and host access are operator-controlled. Rotate `STAGING_REVIEWER_CODE`
  after the review or immediately if it may have leaked.

Residual risk: the reviewer code is a shared secret. Anyone who obtains it can
view the isolated demo workspace until the code is rotated and existing reviewer
sessions are revoked or expire. It must never be reused as any other password or
committed to git.

## Topology

- `https://staging.example.com` — Angular SPA plus operator-completed legal
  pages under `/legal/`.
- `https://api.staging.example.com` — NestJS API. The reviewer entry point is
  `https://api.staging.example.com/auth/staging/reviewer`. When RSO is not yet
  configured, the existing generic `/auth/rso/login` link redirects there
  instead of failing with `RSO_NOT_CONFIGURED`.
- Postgres and MinIO — private staging persistence/object storage.
- `seed` — one-shot job that inserts three sanitized fixture matches and valid
  deterministic reports before the API starts.

Replace `staging.example.com` with the operator's real subdomain everywhere.

## Operator setup

1. Create DNS `A`/`AAAA` records for both `WEB_DOMAIN` and `API_DOMAIN` pointing
   at the VPS. Use the canonical pair `staging.example.com` plus
   `api.staging.example.com` (equivalently, `API_DOMAIN=api.<WEB_DOMAIN>`);
   this keeps the reviewer cookie same-site and lets Caddy terminate separate
   virtual hosts. Caddy needs public DNS for automatic HTTPS.
2. Copy the environment template:

   ```bash
   cp deploy/staging/.env.example deploy/staging/.env
   chmod 600 deploy/staging/.env
   ```

3. Replace domains and generate independent secrets. `WEB_ORIGIN` must be the
   exact web origin without a trailing slash, for example
   `https://staging.example.com`. Generate secrets with:

   ```bash
   openssl rand -hex 32
   ```

   Generate separate values for `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD`,
   `API_AUTH_TOKEN`, and `STAGING_REVIEWER_CODE`. Do not paste them into git,
   issues, logs, or the Riot application text.

4. Copy and complete the legal templates:

   ```bash
   cp docs/riot-review/templates/terms.html deploy/staging/legal/terms.html
   cp docs/riot-review/templates/privacy.html deploy/staging/legal/privacy.html
   ```

   Replace every `{{PLACEHOLDER}}` with accurate operator/contact/retention
   information. These templates are operational drafts, not legal advice; have
   them reviewed as appropriate before relying on them.

5. Run the local preflight. It prints only variable names and paths, never
   secret values; it rejects reused/placeholder secrets, identical or cross-site
   web/API domains, and a group- or world-readable `.env`:

   ```bash
   node scripts/check-staging-package.mjs
   ```

6. Deploy from the repository root on the VPS:

   ```bash
   docker compose --env-file deploy/staging/.env -f deploy/staging/docker-compose.yml up --build -d
   ```

7. Verify without exposing secrets:

   ```bash
   curl -fsS "https://${API_DOMAIN}/health"
   curl -fsSI "https://${WEB_DOMAIN}/legal/terms.html"
   curl -fsSI "https://${WEB_DOMAIN}/legal/privacy.html"
   ```

8. Send the reviewer the instructions in `docs/riot-review/README.md`, the
   reviewer entry URL, and the reviewer code through a separate private channel.

## Demo boundaries

The default demo is deterministic and pre-seeded. Sync, live Riot fetch,
desktop capture, replay slicing, and LLM analysis are not required for the
reviewer to inspect the core post-match product flow. `ANALYSIS_WORKER_ENABLED`
defaults to `false` so a reviewer cannot accidentally consume model resources;
already-seeded reports remain visible.

Do not set a Riot development key on a publicly reachable staging instance
unless the operator has confirmed that the use remains a private prototype
within Riot's current key rules. Do not configure production RSO secrets until
Riot issues them.

## Teardown and rotation

After the review, rotate the reviewer code and redeploy, or stop the stack:

```bash
docker compose --env-file deploy/staging/.env -f deploy/staging/docker-compose.yml down
```

Rotating `STAGING_REVIEWER_CODE` prevents new sign-ins but does not revoke
sessions that were already minted. To revoke every reviewer session before or
after rotation, delete that session kind from the staging database (adjust the
database/user names if the operator changed the `.env` defaults):

```bash
docker compose --env-file deploy/staging/.env -f deploy/staging/docker-compose.yml \
  exec db psql -U rifter_staging -d rifter_staging \
  -c "DELETE FROM auth_sessions WHERE session_kind = 'staging-reviewer';"
```

Expired sessions are not accepted even before cleanup because session lookup
checks `expires_at` on every request; the API also prunes expired session rows
hourly when a database is configured. Use `down -v` only when intentionally
deleting all staging database and object storage data.
