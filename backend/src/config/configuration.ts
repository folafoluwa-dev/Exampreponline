export interface AppConfig {
  app: {
    nodeEnv: string;
    port: number;
    apiPrefix: string;
    corsOrigin: string;
    publicSiteUrl: string;
  };
  database: {
    url: string;
  };
  media: {
    storageRoot: string;
    bucket: string;
    maxUploadBytes: number;
  };
  extraction: {
    redisUrl: string;
    provider: 'openai-compatible' | 'anthropic';
    baseUrl: string;
    apiKey?: string;
    model: string;
    timeoutMs: number;
  };
  payments: {
    defaultProvider: 'PAYSTACK' | 'FLUTTERWAVE';
    callbackUrl: string;
    requestTimeoutMs: number;
    commissionRate: number;
    gracePeriodDays: number;
    paystack: {
      secretKey?: string;
      webhookSecret?: string;
      baseUrl: string;
    };
    flutterwave: {
      secretKey?: string;
      webhookHash?: string;
      baseUrl: string;
    };
  };
  auth: {
    accessSecret: string;
    csrfSecret: string;
    accessTtlSeconds: number;
    refreshTtlDays: number;
    emailVerificationTtlHours: number;
    passwordResetTtlMinutes: number;
    issuer: string;
    audience: string;
    cookie: {
      secure: boolean;
      sameSite: 'lax' | 'strict' | 'none';
      domain?: string;
      basePath: string;
      refreshPath: string;
    };
  };
}

export default (): AppConfig => {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const apiPrefix = process.env.API_PREFIX ?? 'api/v1';
  const normalizedPrefix = apiPrefix.replace(/^\/+|\/+$/g, '');
  const sameSite = process.env.COOKIE_SAME_SITE ?? 'lax';
  const domain = process.env.COOKIE_DOMAIN?.trim();

  return {
    app: {
      nodeEnv,
      port: Number(process.env.PORT ?? 3000),
      apiPrefix,
      corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
      publicSiteUrl: process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000',
    },
    database: {
      url: process.env.DATABASE_URL ?? '',
    },
    media: {
      storageRoot: process.env.MEDIA_STORAGE_ROOT ?? 'storage/media',
      bucket: process.env.MEDIA_BUCKET ?? 'default',
      maxUploadBytes: Number(process.env.MEDIA_MAX_UPLOAD_BYTES ?? 10 * 1024 * 1024),
    },
    extraction: {
      redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
      provider:
        (process.env.AI_EXTRACTION_PROVIDER as 'openai-compatible' | 'anthropic') ??
        'openai-compatible',
      baseUrl: process.env.AI_EXTRACTION_BASE_URL ?? 'https://api.openai.com/v1',
      apiKey: process.env.AI_EXTRACTION_API_KEY?.trim() || undefined,
      model: process.env.AI_EXTRACTION_MODEL ?? 'gpt-4o-mini',
      timeoutMs: Number(process.env.AI_EXTRACTION_TIMEOUT_MS ?? 90_000),
    },
    payments: {
      defaultProvider:
        process.env.PAYMENT_DEFAULT_PROVIDER?.trim().toUpperCase() === 'FLUTTERWAVE'
          ? 'FLUTTERWAVE'
          : 'PAYSTACK',
      callbackUrl:
        process.env.PAYMENT_CALLBACK_URL?.trim() ||
        `${(process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '')}/payments/callback`,
      requestTimeoutMs: Number(process.env.PAYMENT_REQUEST_TIMEOUT_MS ?? 15_000),
      commissionRate: Number(process.env.PLATFORM_COMMISSION_RATE ?? 0.15),
      gracePeriodDays: Number(process.env.SUBSCRIPTION_GRACE_PERIOD_DAYS ?? 0),
      paystack: {
        secretKey: process.env.PAYSTACK_SECRET_KEY?.trim() || undefined,
        webhookSecret:
          process.env.PAYSTACK_WEBHOOK_SECRET?.trim() ||
          process.env.PAYSTACK_SECRET_KEY?.trim() ||
          undefined,
        baseUrl: (
          process.env.PAYSTACK_BASE_URL?.trim() || 'https://api.paystack.co'
        ).replace(/\/+$/, ''),
      },
      flutterwave: {
        secretKey: process.env.FLUTTERWAVE_SECRET_KEY?.trim() || undefined,
        webhookHash: process.env.FLUTTERWAVE_WEBHOOK_HASH?.trim() || undefined,
        baseUrl: (
          process.env.FLUTTERWAVE_BASE_URL?.trim() || 'https://api.flutterwave.com/v3'
        ).replace(/\/+$/, ''),
      },
    },
    auth: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
      csrfSecret: process.env.CSRF_SECRET ?? '',
      accessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS ?? 900),
      refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
      emailVerificationTtlHours: Number(process.env.EMAIL_VERIFICATION_TTL_HOURS ?? 24),
      passwordResetTtlMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES ?? 30),
      issuer: process.env.JWT_ISSUER ?? 'examprep-api',
      audience: process.env.JWT_AUDIENCE ?? 'examprep-web',
      cookie: {
        secure: nodeEnv === 'production',
        sameSite: sameSite === 'strict' || sameSite === 'none' ? sameSite : 'lax',
        domain: domain || undefined,
        basePath: `/${normalizedPrefix}`,
        refreshPath: `/${normalizedPrefix}/auth`,
      },
    },
  };
};
