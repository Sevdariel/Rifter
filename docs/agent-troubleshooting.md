# Agent troubleshooting discipline

How agent sessions diagnose failures and survive the Windows development environment. Born from a session retrospective: a reproducible analysis failure was first misdiagnosed as model randomness, costing a full user cycle before the real root cause (Ollama defaulting `num_ctx` (the context window, distinct from the `num_predict` output cap) to 4096 tokens, truncating reports mid-JSON) was found by exact-input reproduction.

## Usage

### Measure first — randomness is never a diagnosis

When the user reports a failure that reproduces, reproduce it or inspect captured evidence before proposing causes. Retry advice ("click again, it is a lottery") is a workaround at best and forbidden as a diagnosis. The technique that ends investigations fastest is exact-input reproduction: rebuild the precise input the production path used (for analysis jobs, the cached match payload through the deterministic pipeline) and replay it against the real dependency with instrumentation — instead of probing with proxy inputs and inferring.

### Windows shell traps

PowerShell execution policy blocks `npx.ps1`/`pnpm.ps1` — use the `.cmd` shims. PowerShell 5.1 lacks null-coalescing; choose the fallback test by intended semantics (null-only vs falsy). Nested quoting beyond two levels is unreliable — write a script file instead. The WSL/bash relay can die mid-session; fall back to PowerShell plus `.cmd` rather than retrying bash in a loop. `sort` resolves to Windows `sort.exe`, not coreutils.

Canonical list with exact commands: `.devin/references/env-windows.md` (shell traps and container rebuild safety sections), pinned by `.devin/tests/config.test.mjs`.

### Container rebuild safety

`Started` during `docker compose up` does not mean the container survives boot — validation errors crashloop it within seconds. After any recreate, check `docker ps` status plus the first seconds of logs before declaring success. Before `--build` with other unmerged branches present, confirm the tree contains every runtime-critical piece the container needs (see `docs/agent-branching.md` — runtime interlock).
