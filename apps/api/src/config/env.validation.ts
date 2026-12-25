import { z } from "zod";

// host.docker.internal is the Docker Desktop gateway back onto the host
// machine — the same trust boundary as loopback, needed when the API itself
// runs in a container while Ollama stays on the host for GPU access.
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "host.docker.internal"]);

const loopbackUrl = (field: string) =>
  z.url().refine((value) => LOOPBACK_HOSTNAMES.has(new URL(value).hostname), {
    message: `${field} must point to a loopback or host-gateway host`,
  });

const emptyAsUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema);

const csvList = z.string().transform((value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().min(1).default("127.0.0.1"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),

    API_AUTH_TOKEN: z.string().min(16),
    DEV_PUUID: emptyAsUndefined(z.string().min(1).optional()),
    CORS_ORIGINS: csvList.prefault("http://localhost:4200"),
    RSO_CLIENT_ID: emptyAsUndefined(z.string().min(1).optional()),
    RSO_CLIENT_SECRET: emptyAsUndefined(z.string().min(1).optional()),
    RSO_REDIRECT_URI: emptyAsUndefined(z.url().optional()),
    RSO_POST_LOGIN_REDIRECT: emptyAsUndefined(z.url().optional()),
    RSO_SESSION_TTL_HOURS: z.coerce
      .number()
      .int()
      .min(1)
      .max(24 * 90)
      .default(24 * 30),

    STAGING_REVIEWER_CODE: emptyAsUndefined(
      z
        .string()
        .regex(/^[A-Za-z0-9_-]{32,128}$/)
        .optional(),
    ),
    STAGING_REVIEWER_REDIRECT_URL: emptyAsUndefined(z.url().optional()),
    STAGING_REVIEWER_SESSION_TTL_HOURS: z.coerce
      .number()
      .int()
      .min(1)
      .max(24 * 7)
      .default(72),

    DATABASE_URL: emptyAsUndefined(z.url().optional()),
    S3_BUCKET: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)
      .optional(),
    S3_REGION: z.string().min(1).default("us-east-1"),
    S3_ENDPOINT: z
      .url()
      .refine((value) => {
        const url = new URL(value);
        return (
          (url.protocol === "http:" || url.protocol === "https:") &&
          !url.username &&
          !url.password &&
          !url.search &&
          !url.hash &&
          url.pathname === "/"
        );
      }, "S3 endpoint must be an HTTP(S) origin")
      .optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    RIOT_API_KEY: emptyAsUndefined(z.string().min(1).optional()),
    // Riot shard labels only — a route containing URL-significant chars would
    // redirect requests (and the X-Riot-Token header) to a different host.
    RIOT_REGIONAL_ROUTE: z
      .string()
      .regex(/^[a-z0-9]+$/)
      .default("europe"),
    RIOT_PLATFORM_ROUTE: z
      .string()
      .regex(/^[a-z0-9]+$/)
      .default("euw1"),

    OLLAMA_BASE_URL: loopbackUrl("OLLAMA_BASE_URL").default("http://localhost:11434"),
    // Forced model tag — bypasses VRAM tier selection when set. Empty string
    // counts as unset: compose passthroughs substitute "" for absent vars.
    OLLAMA_MODEL: emptyAsUndefined(z.string().min(1).optional()),
    // Forced free-VRAM figure (MiB) — probe override for hosts without nvidia-smi.
    // Same empty-as-unset rule; otherwise coercion would turn "" into 0 MiB.
    OLLAMA_FREE_VRAM_MB: emptyAsUndefined(z.coerce.number().int().min(0).optional()),
    OLLAMA_THINK: emptyAsUndefined(
      z
        .enum(["true", "false"])
        .default("false")
        .transform((value) => value === "true"),
    ),
    ANALYSIS_LOCALE: z.enum(["pl", "en"]).default("pl"),
    ANALYSIS_WORKER_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
    ANALYSIS_WORKER_POLL_MS: z.coerce.number().int().min(1000).default(5000),
    JOB_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
    SENTRY_DSN: emptyAsUndefined(z.url().optional()),
  })
  .refine((env) => Boolean(env.S3_ACCESS_KEY_ID) === Boolean(env.S3_SECRET_ACCESS_KEY), {
    message: "Set both S3 credential variables or neither",
  })
  .refine(
    (env) =>
      [env.RSO_CLIENT_ID, env.RSO_CLIENT_SECRET, env.RSO_REDIRECT_URI, env.RSO_POST_LOGIN_REDIRECT].every(Boolean) ||
      [env.RSO_CLIENT_ID, env.RSO_CLIENT_SECRET, env.RSO_REDIRECT_URI, env.RSO_POST_LOGIN_REDIRECT].every(
        (value) => !value,
      ),
    { message: "Set all RSO variables or none" },
  )
  .refine((env) => Boolean(env.STAGING_REVIEWER_CODE) === Boolean(env.STAGING_REVIEWER_REDIRECT_URL), {
    message: "Set both staging reviewer access variables or neither",
  })
  .refine(
    (env) => env.NODE_ENV !== "production" || !env.RSO_REDIRECT_URI || env.RSO_REDIRECT_URI.startsWith("https://"),
    {
      message: "Production RSO redirect URIs must use HTTPS",
    },
  )
  .refine(
    (env) =>
      env.NODE_ENV !== "production" ||
      !env.RSO_POST_LOGIN_REDIRECT ||
      env.RSO_POST_LOGIN_REDIRECT.startsWith("https://"),
    { message: "Production post-login redirects must use HTTPS" },
  )
  .refine(
    (env) =>
      env.NODE_ENV !== "production" ||
      !env.STAGING_REVIEWER_REDIRECT_URL ||
      env.STAGING_REVIEWER_REDIRECT_URL.startsWith("https://"),
    { message: "Production staging reviewer redirects must use HTTPS" },
  );

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  return envSchema.parse(config);
}
