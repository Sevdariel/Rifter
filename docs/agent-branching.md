# Agent session branching

Session work always lands on a topic branch named after its driving GitHub issue, so the task id is visible in every branch, commit list, and PR — never on `Develop` or `master` directly.

## Usage

When an agent session that changes files starts, it creates the branch before the first mutating change:

```
<type>-<issue-number>-<kebab-slug>
```

- `<type>` — conventional-commit type matching the issue: `feat`, `fix`, `docs`, `chore`, `ci`, `refactor`, `test`.
- `<issue-number>` — the driving GitHub issue id (e.g. `50`). The driving issue is always a **task-level** issue: milestone epics and stories that only group sub-issues do not get one shared branch — each sub-issue gets its own session branch.
- `<kebab-slug>` — issue title in kebab-case, shortened when long.

Examples: `ci-50-github-actions-test-workflow` (issue #50 "CI: GitHub Actions test workflow"), `fix-52-fix-branch-naming` (issue #52).

Sessions without a driving issue use a PascalCase topic name (e.g. `LiveCapture`). A continuation thread for the same task keeps the existing branch. When the assigned scope (issue, story, epic) is done, the session stops — the next issue gets a new session and a new branch.

## Pushing

- The remote branch is created when the local branch is created: `git push -u origin <branch>`.
- When the task completes, the whole branch is pushed once: `git push`. Commits are never pushed one at a time as they land.
- The completion push happens only when every required gate is `PASS` or a user-accepted `ACCEPTED_RISK` that stays visible in the summary. The completion summary states the gate status explicitly — one line per required gate in the form `gates: <name> <verdict>` — and reports `GATES OPEN — DO NOT MERGE` while any required gate is pending, `BLOCKED`, or an unresolved `FAIL`. A pushed branch never implies readiness on its own; if the user explicitly asks for an earlier push, the summary still reports `GATES OPEN — DO NOT MERGE` until every required gate is `PASS` or a user-accepted `ACCEPTED_RISK`.
- The agent never merges — merging to `Develop` is the user's call, and nothing is pushed directly to `Develop` or `master`.
- After the user merges the branch to `Develop`, verify the commits are ancestors of `origin/Develop` and re-run the applicable checks on the merged `Develop` state — merge resolutions can silently break files.

## Runtime interlock between unmerged branches

Two branches can each be correct in isolation yet only work together at runtime — for example one branch widens env validation while another passes the newly valid value in compose wiring. Rebuilding a container from one branch alone then crashes or degrades the stack even though every review gate passed.

Before rebuilding docker images or containers while other unmerged branches exist, identify which branch last modified each runtime-critical file the container needs (env validation schemas, compose wiring, Dockerfiles, migration SQL). If the running container needs content from more than one unmerged branch, build from an explicit integration state (a local, never-pushed scratch merge) or defer the rebuild — and record the dependency plus required merge order in the completion summary so the user merges in the safe sequence.

## Review freeze and parallelism

A review of the branch is launched either against the worktree or against an immutable patch file of the change-set (for example `.devin/tmp/<change-set>.patch`). While a worktree-reading review is in flight the worktree stays frozen on the reviewed tree — no branch switches, no edits to files under review — until its verdict arrives. A reviewer reading the tree must see exactly what was submitted; a branch switch mid-review makes the verdict reference the wrong code. Patch-file reviews impose no freeze: the reviewer reads the patch, not the tree. Fixes for review findings land after the verdict, and the delta goes back for re-review.

One implementation branch at a time: implementation work — the planned changes of a branch, including fixes for review findings — finishes on one session branch before implementation starts on the next. Several branches may be in the review/gate phase concurrently, but switching the worktree away from a branch while a worktree-reading review of it is in flight is forbidden — overlapping branches therefore require patch-file delivery for their reviews. Implementing on two branches at once also serializes on the single worktree anyway, and the coordination cost (context switches, frozen-tree violations, confused reviewers) exceeds the gain. Review findings arriving while implementation is active on another branch queue behind it — the fix work belongs to the finding branch's implementation phase, which waits its turn.

## Technical notes

- Canonical rule: `.devin/rules/core.md` (session branch bullet). Mirrored in `AGENTS.md` §5 and `.devin/skills/github/SKILL.md`; pinned by `.devin/tests/config.test.mjs` (`session branch rule…` test).
- Branch base: freshest `Develop` — `origin/Develop` after fetch, else local `Develop`.
- Git ref names cannot contain `:` or spaces — the issue-style `feat-50: title` notation maps to the kebab slug above.
