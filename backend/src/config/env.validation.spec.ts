import { validateEnv } from './env.validation';

const validEnv = {
  DATABASE_URL:
    'postgresql://user:pass@ep-xxx.neon.tech/techstore?sslmode=require',
  REDIS_URL: 'redis://default:password@localhost:6379',
  JWT_SECRET: 'a'.repeat(32),
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: 'whsec_123',
  R2_ACCOUNT_ID: 'account123',
  R2_ACCESS_KEY_ID: 'key123',
  R2_SECRET_ACCESS_KEY: 'secret123',
  R2_BUCKET: 'techstore-products',
};

describe('validateEnv', () => {
  it('acepta un env válido y aplica defaults', () => {
    const result = validateEnv(validEnv);

    expect(result.NODE_ENV).toBe('development');
    expect(result.PORT).toBe(3001);
    expect(result.JWT_EXPIRES_IN).toBe('15m');
    expect(result.CORS_ORIGIN).toBe('http://localhost:3000');
  });

  it('rechaza si falta DATABASE_URL', () => {
    const rest: Record<string, string> = { ...validEnv };
    delete rest.DATABASE_URL;
    expect(() => validateEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('rechaza DATABASE_URL que no sea connection string de Postgres', () => {
    expect(() =>
      validateEnv({ ...validEnv, DATABASE_URL: 'mysql://foo' }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rechaza JWT_SECRET corto', () => {
    expect(() => validateEnv({ ...validEnv, JWT_SECRET: 'short' })).toThrow(
      /JWT_SECRET/,
    );
  });

  it('rechaza REDIS_URL sin esquema redis://', () => {
    expect(() => validateEnv({ ...validEnv, REDIS_URL: 'not-a-url' })).toThrow(
      /REDIS_URL/,
    );
  });

  it('rechaza si falta R2_BUCKET', () => {
    const rest: Record<string, string> = { ...validEnv };
    delete rest.R2_BUCKET;
    expect(() => validateEnv(rest)).toThrow(/R2_BUCKET/);
  });

  it('coacciona PORT de string a number', () => {
    const result = validateEnv({ ...validEnv, PORT: '4000' });
    expect(result.PORT).toBe(4000);
  });
});
