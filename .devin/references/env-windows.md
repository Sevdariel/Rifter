# Windows Environment Quirks

Toolchain facts discovered on this machine (Windows 11, MSYS shell, nvm4w Node). Read before probing — do not rediscover.

## Toolchain

- `gh` is not on PATH in MSYS. Use `"C:/Program Files/GitHub CLI/gh.exe"` (`.devin/skills/github/SKILL.md` is canonical).
- `npm`/`pnpm` shims need the `.cmd` suffix when the shell resolves `.ps1`: `npm.cmd`, `pnpm.cmd`. Do not change execution policy.
- Node 26 (nvm4w) has **no corepack**, and neither does the `node:26` image. Install pnpm with `npm i -g pnpm@<pin>` — never `corepack enable`, including in Dockerfiles.
- WSL is broken on this machine (`execvpe(/bin/bash) failed`) — do not probe WSL paths.
- Docker Desktop may be stopped — check `docker info` / `docker ps` before builds instead of discovering at `compose up`.
- `find` is Windows FIND (parameter errors on Unix flags) — use the `grep`/`find_file_by_name` tools, not `find`.
- pnpm 12 requires build-script approval: `ERR_PNPM_IGNORED_BUILDS` → run `pnpm approve-builds` once; it writes `allowBuilds` in `pnpm-workspace.yaml` (the key is `allowBuilds`, not `onlyBuiltDependencies`).
- `postgres:18+` mounts the named volume at `/var/lib/postgresql`, not `/var/lib/postgresql/data` (layout changed from earlier majors).
- Never `>nul`/`2>nul` in the bash/MSYS shell — the cmd-ism creates a literal file named `nul` in cwd. Use `>/dev/null` or drop the redirect.
- Installed package sources live under pnpm's virtual store: `node_modules/.pnpm/<name>@<ver>/node_modules/<name>/` — read `.d.ts` there instead of guessing paths.

## Shell and runner traps

- PowerShell execution policy blocks `npx.ps1`/`pnpm.ps1` shims — use the `.cmd` variants (`npx.cmd`, `pnpm.cmd`) or `cmd /c` wrapping when the bash shell is unavailable.
- Windows PowerShell 5.1 has no null-coalescing operator (`??`). For a null-or-absent fallback use an explicit null test (`if ($null -eq $x)`); use `if (-not $x)` only when empty/falsy values should also fall back.
- Inline nested quoting beyond two levels (bash inside powershell inside python) is unreliable — write a script file with the write tool or a heredoc-to-file and execute that instead of fighting escaping layers.
- The WSL/bash relay can die mid-session (`execvpe(/bin/bash) failed`). Fall back to `shell_flavor: powershell` plus `.cmd` shims; do not retry bash in a loop.
- `sort` on Windows resolves to the Windows `sort.exe` utility, not coreutils — avoid it in pipes or qualify the intended binary.

## Container rebuild safety

- After any `docker compose up -d` that recreates a container, check `docker ps` status plus the first seconds of logs before declaring success — a crashlooping container still prints `Started` during creation.
- Before `--build` in a multi-branch state, confirm the checked-out tree contains every runtime-critical piece the container needs (env validation rules, compose wiring); a green image build does not prove the boot path passes validation.

## Docker authoring

- `.dockerignore` patterns do not cross `/` automatically — `**/.env` and `**/.env.*` (with `!**/.env.example`) are required to keep nested env files out of the build context; verify with a decoy `.env` in the built image.
- Runtime images should pin `"files": ["dist"]` in the app manifest so `pnpm deploy` only ships build output, and run `USER node`.
- Env vars validated by zod `min(1)` must be omitted from compose entirely — empty strings fail startup validation —
  unless the schema explicitly maps empty to unset (`z.preprocess` returning `undefined` for `""`) before
  validation/coercion; then a documented `${VAR:-}` passthrough is safe. Never pass through bare into a
  coerced numeric: `""` coerces to `0`, which is worse than unset.

## Output discipline

- `npm view <pkg> version` for latest, `npm view <pkg> time.<version>` for one publish date — never the full `time` table. When checking several packages, batch the two calls per package in one pass.
- Prefer `gh ... --json <fields> -q <jq>` over guessing field names (guesses print long `Unknown JSON field` errors).
- `gh <cmd> --help` once per command per thread.
- Long build/pull output: run with `--quiet`/tail where possible instead of streaming full logs — except verification commands, where piping masks the exit status (see `.devin/skills/run-tests/SKILL.md` CI parity).
