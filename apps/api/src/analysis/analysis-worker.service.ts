import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import {
  AnalysisError,
  analyzeMatch,
  ollamaGenerateJson,
  resolveOllamaConfig,
  PROMPT_VERSION,
  REPORT_CONTRACT_VERSION,
  type ReportLocale,
} from "@rifter/analysis";

import type { Env } from "../config/env.validation";
import { MatchesService } from "../matches/matches.service";
import { MetricsService } from "../observability/metrics.service";
import { OllamaService } from "../ollama/ollama.service";
import { ReportsService } from "../reports/reports.service";
import type { RecordReportInput } from "../reports/reports.types";
import type { CompleteJobInput } from "./analysis-jobs.types";
import { AnalysisJobsService } from "./analysis-jobs.service";
import type { AnalysisJobRow } from "./schema";
import { loadPromptTemplate } from "./prompt-template";

const MAX_ERROR_LEN = 1000;
const MAX_FAILURE_OUTPUT_LEN = 4000;

/**
 * In-process queue worker: one job at a time, claimed atomically via
 * SKIP LOCKED. Runs the `packages/analysis` pipeline against local Ollama —
 * post-game only, manual enqueue. The poll timer is `unref`d so it never
 * keeps the process alive (tests, CLI runs).
 */
@Injectable()
export class AnalysisWorkerService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(AnalysisWorkerService.name);
  private timer?: NodeJS.Timeout;
  private busy = false;
  private stopped = false;
  private lastTickError?: string;

  public constructor(
    private readonly analysisJobsService: AnalysisJobsService,
    private readonly matchesService: MatchesService,
    private readonly ollamaService: OllamaService,
    private readonly reportsService: ReportsService,
    private readonly metricsService: MetricsService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  public onModuleInit(): void {
    const enabled = this.configService.get("ANALYSIS_WORKER_ENABLED", { infer: true });
    const databaseUrl = this.configService.get("DATABASE_URL", { infer: true });
    if (!enabled || !databaseUrl) {
      this.logger.log("worker disabled — jobs stay queued until the worker runs");
      return;
    }
    // Fail fast at boot rather than per-job when the prompt template is gone.
    try {
      loadPromptTemplate();
    } catch (error: unknown) {
      const label = error instanceof Error ? error.message : String(error);
      this.logger.error(`prompt template failed to load (${label}); worker stays off`);
      return;
    }
    const pollMs = this.configService.get("ANALYSIS_WORKER_POLL_MS", { infer: true });
    this.timer = setInterval(() => void this.tick(), pollMs);
    this.timer.unref();
  }

  public onApplicationShutdown(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
    }
    // An in-flight job finishes or is requeued by the stale-claim sweep on
    // the next boot — never lost.
  }

  /** Exposed for tests; the interval calls the same path. */
  public async tick(): Promise<void> {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      const job = await this.analysisJobsService.claim();
      if (job) {
        this.lastTickError = undefined;
        await this.execute(job);
      }
    } catch (error: unknown) {
      const label = error instanceof Error ? error.message : String(error);
      if (label !== this.lastTickError) {
        this.lastTickError = label;
        this.logger.warn(`claim failed: ${label}`);
      }
    } finally {
      this.busy = false;
    }
  }

  private async execute(job: AnalysisJobRow): Promise<void> {
    let generationConfig: Record<string, unknown> | undefined;
    try {
      // Versions are stamped at enqueue; a job claimed after a version bump
      // would produce a report whose provenance lies about the pipeline that
      // made it. Fail it loudly — re-enqueueing creates a correctly stamped job.
      if (job.contractVersion !== REPORT_CONTRACT_VERSION || job.promptVersion !== PROMPT_VERSION) {
        throw new Error(
          `stale job versions: job has contract=${job.contractVersion}/prompt=${job.promptVersion}, ` +
            `pipeline is ${REPORT_CONTRACT_VERSION}/${PROMPT_VERSION} — re-enqueue`,
        );
      }
      if (!(await this.ollamaService.detect())) {
        throw new Error(`Ollama unreachable at ${this.configService.get("OLLAMA_BASE_URL", { infer: true })}`);
      }
      const match = await this.matchesService.getNormalized(job.puuid, job.matchId);
      const model = await this.ollamaService.resolveModel();
      const clientConfig = this.ollamaService.clientConfig(model.name);
      // Allowlisted capture: only decoding-relevant knobs are recorded — a
      // denylist would silently persist future sensitive or irrelevant keys.
      // Capture the RESOLVED config, not the raw input: decoding defaults
      // materialize inside the client, so the raw input would omit the very
      // knobs (numCtx, numPredict, ...) needed to reproduce a failure.
      const resolvedConfig = resolveOllamaConfig(clientConfig);
      generationConfig = Object.fromEntries(
        (["model", "temperature", "numPredict", "numCtx", "maxPromptChars", "timeoutMs", "think"] as const).map(
          (key) => [key, resolvedConfig[key]],
        ),
      );
      const locale: ReportLocale = this.configService.get("ANALYSIS_LOCALE", { infer: true });
      const modelDigest = model.digest ?? "unknown";
      const result = await analyzeMatch(
        { match, locale },
        {
          template: loadPromptTemplate(),
          modelDigest,
          generate: (req) => ollamaGenerateJson(clientConfig, req),
        },
      );
      // Report row first: if markSucceeded then fails (racing claim), the row
      // is simply overwritten on the next run. The reverse order would leave
      // a succeeded job whose report can never be written — dedupe returns it.
      const recordInput: RecordReportInput = { puuid: job.puuid, matchId: job.matchId, report: result.report };
      await this.reportsService.record(recordInput);
      const completeInput: CompleteJobInput = {
        report: result.report,
        prompt: result.prompt,
        modelDigest,
        tokenUsage: result.usage,
        timings: result.timings,
        retries: result.retries,
      };
      await this.analysisJobsService.markSucceeded(job.id, completeInput);
      this.metricsService.analysisJobs.inc({ status: "succeeded" });
      this.metricsService.analysisJobDuration.observe(result.timings.totalMs / 1000);
      this.logger.log(`job ${job.id} (${job.matchId}) succeeded in ${result.timings.totalMs} ms`);
    } catch (error: unknown) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, MAX_ERROR_LEN);
      this.logger.warn(`job ${job.id} (${job.matchId}) failed: ${message}`);
      try {
        const outputSample = error instanceof AnalysisError ? error.outputSample : undefined;
        await this.analysisJobsService.markFailed(job.id, message, {
          failureOutput: outputSample?.slice(0, MAX_FAILURE_OUTPUT_LEN),
          generationConfig,
        });
        this.metricsService.analysisJobs.inc({ status: "failed" });
      } catch (markError: unknown) {
        const label = markError instanceof Error ? markError.message : String(markError);
        this.logger.error(`markFailed for job ${job.id} threw: ${label}`);
      }
    }
  }
}
