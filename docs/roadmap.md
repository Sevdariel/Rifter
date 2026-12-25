# Rifter Roadmap

Last updated: 2026-12-25. Source of truth for scope and sequencing (see `AGENTS.md`). Task-level tracking lives in GitHub Issues + Projects, not here. Status below describes the repository implementation on `Devin_Worktree`; it does not change issue states or replace user review.

## Goal

Analyze a player's own League of Legends games and return an AI coaching report after the match. Collect live, coach after the game (Riot boundary).

## Implemented scope

### MVP post-match analyzer

Pipeline: Match-V5 → deterministic metrics → moment detection → local LLM → validated report JSON → web.

- Repository workspace, API, web, shared analysis/UI/token packages, Postgres migrations, Docker Compose, and `verify:ci` are implemented.
- `packages/analysis` has the report contract, deterministic metrics, moment detection, versioned prompt building, Ollama client, VRAM-tier selection, golden fixtures, and deterministic model-eval scoring.
- `apps/api` has match fetch/cache, analysis jobs and worker, report persistence/cache, auth, replay storage, clips, health, metrics, logging, and Sentry wiring.
- `apps/web` has product match-history and report views. The pre-design dev harness remains only as hidden diagnostic tooling.

### Post-MVP backlog implementation

- **Desktop** — Windows/macOS Tauri scaffold, read-only Live Client Data capture, LCU gameflow watch, ownership-confirmed `.rofl` download, replay watcher, persistent retrying upload queue, OS keychain credential storage, visible recording/sync settings, replay playback bridge, signed-update client, and controlled draft-release pipeline.
- **Replays/data** — parser decision and metadata-only Rust parser, documented retention policy and deterministic cleanup planner, MinIO/S3-compatible object storage, replay upload validation, clip slicing, and full-tier 2D fragment player.
- **AI** — report cache keyed by player/match/contract/prompt versions, `num_ctx` sizing, candidate-index snap semantics, bounded failure capture, and operator model-eval harness.
- **Auth** — RSO login/callback/logout, single-use state, opaque server-side browser sessions, machine-token development/self-hosted access, and staging-only reviewer sessions for the private Riot review demo.
- **Deploy/observability/CI** — Vercel static web configuration, production API/Caddy compose assets, private one-VPS staging compose with deterministic sanitized demo seed and legal-page mounts, migration container, uptime workflow, Prometheus/Grafana/Loki/Alloy assets, GitHub Actions unit/build/config/compose checks, and Windows/macOS Rust matrix.

## Remaining external or operator work

These are not hidden implementation gaps that can be finished by editing this repository alone:

1. Buy/configure the staging domain+VPS, complete the legal templates and secrets in `deploy/staging/.env`, run `node scripts/check-staging-package.mjs`, deploy the private staging package, then register the product in the Riot Developer Portal with the evidence package. After approval, configure production `RSO_*`/Riot secrets.
2. Execute the approved deployment with real accounts, managed Postgres/S3, DNS, Vercel, uptime target, and explicit operator approval.
3. Run the model-eval harness on suitable local hardware across the full fixture set in `pl` and `en`, manually inspect coaching quality, verify licenses and exact Ollama digests, then replace remaining `TBD` manifest digests.
4. Reassess gameplay-payload `.rofl` decoding separately with patch-specific fixtures, licensing, Riot compliance, and resource measurements. The v1 parser intentionally reads metadata only.
5. Add production per-user desktop sign-in before distributing desktop sync broadly; the current machine-token upload transport is documented as development/self-hosted opt-in.
6. Generate the desktop updater key pair, commit the public key in `apps/desktop/src-tauri/updater.pub`, configure `TAURI_SIGNING_PRIVATE_KEY` in the protected `desktop-release-signing` environment, run the manual release workflow, inspect the draft release, and publish it explicitly.
7. Review and formally accept the implemented Figma view nodes per `docs/design/acceptance.md` before treating the design gate as complete.

## Follow-up hardening candidates

Not required for the current local pipeline, but deliberate next candidates after user review:

- Replay retention enforcement worker and pinning/inventory API backed by the documented policy.
- Product UX that invokes the desktop replay-seek bridge directly from a report moment.
- Expired auth state/session maintenance beyond expiry-checked reads.
- Optional integration-test execution in CI, balanced against Docker Hub pull reliability.

## Key decisions (grilling session 2026-11-01, updated for current implementation)

- **LLM is local**: Ollama on the host, managed by the API. Lazy load after game end, `keep_alive: 0` unload — zero VRAM cost during play (compliance already gates analysis to post-game).
- **Adaptive model tiers** by free VRAM at inference time: ≥14 GB → `gpt-oss:20b`, ~12 GB → `gemma3:12b`, ~8 GB → `qwen3.5:9b`, below → `qwen3.5:4b` degraded fallback. Partial offload to RAM on overflow; override in config. Digests are pinned only after the eval/license checklist.
- **Identity**: machine-token development resolves to `DEV_PUUID`; production browser identity uses RSO sessions. Production desktop sign-in still needs a per-user flow.
- **UI**: custom components, no component library; Figma Variables are the token source of truth → generated `tokens.css` + `tokens.ts`.
- **Observability**: pino + `/health` + `/metrics` + Sentry SaaS + `analysis_jobs` (status, prompt version, model digest, timings, retries, bounded raw response on failure) + Riot/429 counters.
- **Process**: README maintained per policy; `.devin/` security gate narrowed to execution-affecting changes; GitHub Issues for tasks.

## Deferred / out of scope

- Linux desktop target — never a target (League does not run there).
- ARAM analysis — intentionally excluded.
- Public deployment without Riot registration, required secrets, and explicit operator approval.
