import { z } from "zod";

const interval = z.coerce.number().int().positive();
const required = z.string().trim().min(1);
export const foundation = z.object({
  INVITATION_MINUTES: interval.max(1440).default(60),
  EVAL_HTTP_MS: interval.min(1000).max(180000).default(95000),
  EVAL_JOB_MS: interval.min(500).max(150000).default(65000),
  APP_BASE_URL: z
    .url({ protocol: /^https?$/ })
    .default("http://localhost:3000"),
  ENABLE_EVAL_API: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  ENABLE_SANDBOX_DESK: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  REMINDER_DELAY_MINUTES: interval.default(45),
  ESCALATION_DELAY_MINUTES: interval.default(30),
  POLL_INTERVAL_SECONDS: interval.default(300),
  WORKER_CONCURRENCY: interval.max(8).default(2),
  WORKER_POLLING: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});
export const tmsOrigin = "https://d2fx6o52qv8n2b.cloudfront.net";
export const modelId = "rescue-tfidf-knn-v1";
export function localEnabled(env: Record<string, string | undefined>) {
  if (env.AI_PROVIDER === "local") {
    if (env.AI_MODEL && env.AI_MODEL !== modelId) throw Error("local model");
    return true;
  }
  if (env.AI_PROVIDER && env.AI_PROVIDER !== "openai") throw Error("provider");
  if (!env.AI_PROVIDER && (env.OPENAI_API_KEY || env.OPENAI_MODEL))
    throw Error("select AI_PROVIDER explicitly");
  return false;
}
export const features = {
  tms: z.object({
    TMS_BASE_URL: z.literal(tmsOrigin),
    TMS_API_KEY: required,
  }),
  ai: z.object({
    OPENAI_API_KEY: required,
    OPENAI_MODEL: z.string().regex(/^[\w.:-]{1,150}$/),
    AI_CONTEXT_WORDS: interval.min(8).max(128).default(48),
    AI_INPUT_USD_PER_M: z.coerce.number().positive().optional(),
    AI_OUTPUT_USD_PER_M: z.coerce.number().positive().optional(),
    AI_PRICING_DATE: z.iso.date().optional(),
  }),
  db: z.object({
    DATABASE_URL: z.string().trim().pipe(z.url({ protocol: /^postgres(ql)?$/ })),
  }),
  security: z
    .object({
      APP_ENCRYPTION_KEY: required.min(32),
      SESSION_SECRET: required.min(32),
    })
    .refine((s) => s.APP_ENCRYPTION_KEY !== s.SESSION_SECRET),
};
