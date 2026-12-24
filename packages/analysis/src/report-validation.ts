import {
  llmOutputSchema,
  momentCandidateSchema,
  reportMetadataSchema,
  type AnalysisReport,
  type MomentCandidate,
  type ReportMetadata,
  type ReportMoment,
} from './report-contract.js';
import { z } from 'zod';

/**
 * Inputs the pipeline controls — the ground truth for anchoring validation and
 * provenance. `candidates` is exactly what the prompt handed to the LLM;
 * `metadata` is attached in code (the model never emits provenance).
 */
export interface ReportValidationContext {
  candidates: MomentCandidate[];
  gameDurationMs: number;
  metadata: ReportMetadata;
}

export type ReportValidationResult =
  { ok: true; report: AnalysisReport } | { ok: false; stage: 'context' | 'output'; errors: string[] };

const validationContextSchema = z.object({
  candidates: z.array(momentCandidateSchema),
  gameDurationMs: z.number().finite().positive(),
  metadata: reportMetadataSchema,
});

/**
 * Validates raw LLM output against the LLM output schema and the anchoring
 * rules, then attaches pipeline-owned metadata.
 *
 * Snap semantics: resolve each selection to the exact deterministic window.
 * The model does not produce timestamps.
 */
export function validateAnalysisReport(input: unknown, ctx: ReportValidationContext): ReportValidationResult {
  const ctxParsed = validationContextSchema.safeParse({
    candidates: ctx.candidates,
    gameDurationMs: ctx.gameDurationMs,
    metadata: ctx.metadata,
  });
  if (!ctxParsed.success) {
    return {
      ok: false,
      stage: 'context',
      errors: ctxParsed.error.issues.map((issue) => `validation context ${issue.path.join('.')}: ${issue.message}`),
    };
  }

  const parsed = llmOutputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      stage: 'output',
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
    };
  }

  const llmOutput = parsed.data;
  const errors: string[] = [];
  const moments: ReportMoment[] = [];

  llmOutput.moments.forEach(({ candidateIndex, ...coaching }, index) => {
    const candidate = ctx.candidates[candidateIndex];
    if (!candidate) {
      errors.push(`moments[${index}]: candidateIndex ${candidateIndex} does not refer to a shown candidate`);
      return;
    }
    const { t_start, t_end } = candidate;
    if (t_end > ctx.gameDurationMs) {
      errors.push(`moments[${index}]: t_end ${t_end} exceeds game duration ${ctx.gameDurationMs}`);
    } else if (t_start === t_end) {
      errors.push(`moments[${index}]: candidateIndex ${candidateIndex} has a zero-width window`);
    } else {
      moments.push({ ...coaching, t_start, t_end });
    }
  });

  if (llmOutput.topPriority !== undefined && llmOutput.topPriority >= llmOutput.moments.length) {
    errors.push(`topPriority: index ${llmOutput.topPriority} out of bounds for ${llmOutput.moments.length} moments`);
  }

  if (errors.length > 0) {
    return { ok: false, stage: 'output', errors };
  }

  const report: AnalysisReport = { ...llmOutput, moments, metadata: ctx.metadata };
  return { ok: true, report };
}
