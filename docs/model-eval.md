# Model evaluation harness

`packages/analysis` includes an operator-run harness for comparing candidate
local Ollama models on the committed, sanitized Match-V5 golden fixtures. It
is not part of unit tests and never runs implicitly: real inference happens
only when an operator invokes the script against a local Ollama instance.

## Run

```bash
pnpm -C packages/analysis build
node packages/analysis/scripts/eval-models.mjs \
  --models qwen3.5:9b,qwen3.5:4b \
  --out .devin/tmp/model-eval.json \
  --locale pl
```

Useful limits while iterating:

- `--max-fixtures 3` — smoke-test a subset before a full run.
- `--base-url http://localhost:11434` — point at another local Ollama listener.
- `--fixtures-dir <dir>` — evaluate a curated external fixture set.

The script prints the served digest for every model and writes one JSON report
containing per-fixture outcomes, failures, retries, latency, token usage, and
aggregate ranking. `contractVersion` and `promptVersion` are recorded so old
evaluations cannot be mistaken for the current pipeline.

## Score meaning

The deterministic `0–100` score is a technical compliance proxy:

| Component    | Points | Meaning                                                                |
| ------------ | -----: | ---------------------------------------------------------------------- |
| Schema       |     40 | The pipeline produced a validated report at all.                       |
| Anchoring    |     25 | Every moment exactly equals a shown deterministic candidate window.    |
| Coverage     |     15 | The report covers up to three useful candidate moments when available. |
| Completeness |     20 | Summary, label, mistake, and fix fields are non-empty evidence text.   |

This does **not** claim human coaching quality. It catches the failure modes
that previously blocked the pipeline (invalid JSON, degenerate/non-anchored
windows, empty generic output) and provides a stable shortlist for human
review. Cost and latency remain separate columns rather than being hidden in
quality; ranking is quality first, then success rate, then latency.

## Per-tier picks

Do not pin a digest or change `DEFAULT_MODEL_MANIFEST` solely because a model
won once. The pinning checklist is:

1. Run the harness across the full committed fixture set in both `pl` and `en`.
2. Inspect generated reports manually for coaching usefulness and locale quality.
3. Verify the checkpoint license and exact Ollama digest.
4. Update `DEFAULT_MODEL_MANIFEST` and `docs/analysis.md` in the same change.

`qwen3.5:9b` remains the only digest-pinned tier because it has already been
verified end-to-end. Entries with `TBD` are intentionally unpinned.
