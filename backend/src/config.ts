import { z } from 'zod';

const flag = (d: boolean) =>
  z
    .enum(['true', 'false'])
    .default(d ? 'true' : 'false')
    .transform((v) => v === 'true');
const optional = z
  .string()
  .optional()
  .transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().default(4000),
  /** Websites allowed to call this API, separated by commas. */
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean),
    ),
  /** How many proxies sit in front of this server. Rate limits use it to find the visitor's address. */
  TRUST_PROXY: z.coerce.number().default(0),
  MAX_FILE_MB: z.coerce.number().default(50),
  HEAVY_JOBS: z.coerce.number().default(2),
  JOB_TIMEOUT_SECONDS: z.coerce.number().default(120),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().default(60),
  CHROMIUM_PATH: optional,
  CHROMIUM_SANDBOX: flag(true),
  ANTHROPIC_API_KEY: optional,
  CLAUDE_MODEL: z.string().default('claude-opus-5-6'),
  /** Total AI requests per day for the whole site. This caps your bill. */
  AI_DAILY_LIMIT: z.coerce.number().default(200),
  /** How long a code for connecting a phone works. */
  PAIR_SECONDS: z.coerce.number().default(600),
});
export type Config = z.infer<typeof schema>;
export const readConfig = (env: Record<string, string | undefined> = process.env): Config => {
  const r = schema.safeParse(env);
  if (!r.success) throw new Error(`Check your .env file:\n${z.prettifyError(r.error)}`);
  return r.data;
};
