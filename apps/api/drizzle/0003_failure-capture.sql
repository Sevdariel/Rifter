ALTER TABLE "analysis_jobs" ADD COLUMN "failure_output" text;--> statement-breakpoint
ALTER TABLE "analysis_jobs" ADD COLUMN "generation_config" jsonb;