import { z } from 'zod';

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  API_PREFIX: z.string().trim().min(1).default('api/v1'),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:3000'),
  PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().trim().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().trim().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  CSRF_SECRET: z.string().trim().min(32, 'CSRF_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  JWT_ISSUER: z.string().trim().min(1).default('examprep-api'),
  JWT_AUDIENCE: z.string().trim().min(1).default('examprep-web'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: optionalNonEmptyString,
  MEDIA_STORAGE_ROOT: z.string().trim().min(1).default('storage/media'),
  MEDIA_BUCKET: z.string().trim().min(1).max(100).default('default'),
  MEDIA_MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .max(50 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  REDIS_URL: z.string().url().default('redis://127.0.0.1:6379'),
  AI_EXTRACTION_PROVIDER: z.enum(['openai-compatible', 'anthropic']).default('openai-compatible'),
  AI_EXTRACTION_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  AI_EXTRACTION_API_KEY: optionalNonEmptyString,
  AI_EXTRACTION_MODEL: z.string().trim().min(1).default('gpt-4o-mini'),
  AI_EXTRACTION_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(90000),
  PAYMENT_DEFAULT_PROVIDER: z.enum(['PAYSTACK', 'FLUTTERWAVE']).default('PAYSTACK'),
  PAYMENT_CALLBACK_URL: z.string().url().optional(),
  PAYMENT_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(15000),
  PLATFORM_COMMISSION_RATE: z.coerce.number().min(0).max(1).default(0.15),
  SUBSCRIPTION_GRACE_PERIOD_DAYS: z.coerce.number().int().min(0).max(90).default(0),
  PAYSTACK_SECRET_KEY: optionalNonEmptyString,
  PAYSTACK_WEBHOOK_SECRET: optionalNonEmptyString,
  PAYSTACK_BASE_URL: z.string().url().default('https://api.paystack.co'),
  FLUTTERWAVE_SECRET_KEY: optionalNonEmptyString,
  FLUTTERWAVE_WEBHOOK_HASH: optionalNonEmptyString,
  FLUTTERWAVE_BASE_URL: z.string().url().default('https://api.flutterwave.com/v3'),
});

export type Environment = z.infer<typeof envSchema>;

export function validateEnvironment(config: Record<string, unknown>): Record<string, unknown> {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');

    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return { ...config, ...result.data };
}
