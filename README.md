# Rifter

AI coaching for League of Legends. Rifter analyzes your own games and produces a coaching report after each match — collect data live, coach after the game.

## Status

The local post-match pipeline is implemented end to end: match sync from Riot, queued LLM analysis via Ollama,
persisted coaching reports, product web views, desktop live capture/replay download/upload, replay fragments,
and a 2D fragment player. RSO browser sign-in, production deployment assets, metrics, and CI are also in the
repository. External Riot product registration, the actual public deployment, final model-quality picks, and
gameplay-payload `.rofl` decoding remain operator/external work; see `docs/roadmap.md`.

## Architecture

```
apps/desktop/   Tauri app (Angular UI + Rust) — live capture, replay download/upload, replay seek
apps/web/       Angular SPA — match history, reports, 2D fragment player
apps/api/       NestJS backend — Riot API key, RSO, Match-V5, analysis, replay storage,
                persistence, metrics; manages the local Ollama LLM process on the host
packages/analysis/   Shared TS: metrics, moment detection, prompts, report contract, model eval
packages/ui/         Shared Angular components (custom, token-driven)
packages/design-tokens/  Design tokens generated from Figma Variables
services/rofl-parser/    Rust .rofl metadata parser (gameplay decoding outside v1)
```

The LLM runs locally via Ollama on the player's machine — loaded after the game ends, unloaded after the report. Model is chosen adaptively by free VRAM.

## Requirements

- Node.js (version pinned in `.nvmrc`), pnpm via `npm i -g pnpm@<pin>` (`packageManager` field carries the version; Node 26 has no corepack)
- Docker Desktop (compose: Postgres + api + web)
- Ollama installed on the host (managed automatically by the API)
- Windows or macOS

## Quickstart

### Prerequisites

- Node.js per `.nvmrc`, pnpm pinned via the `packageManager` field (`npm i -g pnpm@<pin>` — Node 26 has no corepack)
- Docker Desktop running (Postgres)
- Ollama installed and running on the host (`ollama serve` — the API detects it and pulls the selected model automatically on first analysis; the first pull is a multi-GB download)
- A Riot **development API key** from <https://developer.riotgames.com> (expires every 24 h)

### 1. Configure the API

```bash
cp apps/api/.env.example apps/api/.env
```

Fill in `apps/api/.env` (never committed):

- `API_AUTH_TOKEN` — shared bearer for the dev harness. Generate:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `RIOT_API_KEY` — the Riot development key.
- `DEV_PUUID` — **your own Riot PUUID** for machine-token development. Every
  authenticated `X-Rifter-Token` request is resolved to this one identity —
  the API treats _you_ as this player, and match sync fetches this player's
  history. Get your PUUID with the account-v1 endpoint:
  `curl "https://europe.api.riotgames.com/riot/account/v1/accounts/by-riot-id/<gameName>/<tagLine>?api_key=<RIOT_API_KEY>"`

Private Riot-review staging assets live in `deploy/staging/` and `docs/staging.md`; they provide a deterministic sanitized demo behind a staging-only reviewer session, not production auth.

RSO browser sign-in is implemented separately through the optional `RSO_*`
variables; see `docs/rso.md`. Do not put the shared machine token in public
production web configuration.

### 2. Database

```bash
docker compose -f docker-compose.backend.yml up -d db   # Postgres on 127.0.0.1:5432
pnpm install
pnpm --filter @rifter/api db:migrate                    # apply migrations (explicit step)
```

### 3. API

```bash
pnpm -C apps/api start:dev    # http://127.0.0.1:3000/health
```

### 4. Web app

```bash
cp apps/web/public/config.json apps/web/public/config.local.json
```

Set `apiToken` in `config.local.json` (gitignored) to the same value as
`API_AUTH_TOKEN` in `apps/api/.env`, then:

```bash
pnpm -r build             # builds the shared workspaces before the web app
pnpm -C apps/web start    # http://localhost:4200/matches
```

### 5. Use it

On `/matches`: **Sync recent 5** fetches your latest matches from Riot,
**Analyze** enqueues a local LLM analysis (first run pulls the model into
Ollama — watch progress in the API logs), and **View report** opens the
generated coaching report. See [Matches](docs/matches.md) and [Reports](docs/reports.md).
Raw API diagnostics remain available only at the hidden `/dev` URLs documented in
[the dev harness guide](docs/dev-harness.md); they are not product navigation.

### Full stack in Docker / tests

```bash
docker compose -f docker-compose.backend.yml up   # db + api in containers
docker compose up                                  # full stack: db + api + web
docker compose --profile observability up          # adds Loki/Grafana/Prometheus/Alloy (docs/observability.md)
pnpm --filter @rifter/api test                     # API unit + e2e tests, no Docker needed
pnpm --filter @rifter/api test:int                 # API integration tests (needs Docker)
pnpm -C apps/web test                              # web unit tests
pnpm -C packages/design-tokens generate:check      # generated design-token artifacts are current
pnpm verify:ci                                     # full CI-parity run: install, build, test, config tests, compose, lint, format
```

## Documentation

- `docs/<feature-or-area>.md` — living per-feature docs (business purpose, then technical notes), updated in the same change as the work (policy: `docs/agent-documentation.md`)
- `docs/roadmap.md` — MVP plan, backlog, decisions
- [Desktop scaffold](docs/desktop.md) — native prerequisites, startup, IPC and tests
- `AGENTS.md` — architecture, compliance boundary, agent rules
- `docs/design-system.md` — design-system direction, token workflow, acceptance workflow, and usage-rules overview
- `docs/design/components/README.md` — component usage-rules index
- `docs/design/acceptance.md` — Figma design acceptance log
- `docs/agent-session-handover.md` — moving Devin local sessions between machines
- `docs/agent-branching.md` — session branch naming `<type>-<issue>-<slug>`
- `.devin/rules/` — always-on and domain rules

## Legal

Rifter is not endorsed by Riot Games and does not reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
