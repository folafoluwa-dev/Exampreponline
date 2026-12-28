import { validateEnvironment } from './env.validation';

const baseEnv = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/examprep_test',
  JWT_ACCESS_SECRET: 'test-jwt-access-secret-that-is-at-least-32-chars',
  CSRF_SECRET: 'test-csrf-secret-that-is-at-least-32-chars',
};

describe('validateEnvironment', () => {
  it('applies safe defaults for optional values', () => {
    const result = validateEnvironment(baseEnv);

    expect(result.NODE_ENV).toBe('development');
    expect(result.PORT).toBe(3000);
    expect(result.API_PREFIX).toBe('api/v1');
    expect(result.CORS_ORIGIN).toBe('http://localhost:3000');
    expect(result.JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(result.REFRESH_TOKEN_TTL_DAYS).toBe(30);
  });

  it('throws a clear error when DATABASE_URL is missing', () => {
    expect(() => validateEnvironment({ ...baseEnv, DATABASE_URL: undefined })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('requires JWT and CSRF secrets of sufficient length', () => {
    expect(() => validateEnvironment({ ...baseEnv, JWT_ACCESS_SECRET: undefined })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
    expect(() => validateEnvironment({ ...baseEnv, CSRF_SECRET: 'short' })).toThrow(/CSRF_SECRET/);
  });

  it('rejects an invalid port', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnv,
        PORT: 'not-a-port',
      }),
    ).toThrow(/Invalid environment configuration/);
  });
});
