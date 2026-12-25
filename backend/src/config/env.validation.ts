import { z } from 'zod';

export const envSchema: z.ZodType<Record<string, unknown>> = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3001),

  // Neon Postgres
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL es requerido')
    .refine(
      (v) => v.startsWith('postgres://') || v.startsWith('postgresql://'),
      {
        message: 'DATABASE_URL debe ser una connection string de Postgres',
      },
    ),
  // DB separada para e2e (NODE_ENV=test) — si no está seteada, DatabaseModule
  // cae a DATABASE_URL. Opcional: sin este campo en el schema, zod lo
  // descartaba del objeto validado y ConfigService.get() siempre daba
  // undefined, aunque la var existiera en process.env/.env.
  TEST_DATABASE_URL: z
    .string()
    .refine(
      (v) => v.startsWith('postgres://') || v.startsWith('postgresql://'),
      {
        message: 'TEST_DATABASE_URL debe ser una connection string de Postgres',
      },
    )
    .optional(),

  // Redis (cliente oficial, ej. Redis Cloud)
  REDIS_URL: z
    .string()
    .min(1, 'REDIS_URL es requerido')
    .refine((v) => v.startsWith('redis://') || v.startsWith('rediss://'), {
      message:
        'REDIS_URL debe ser una connection string de Redis (redis:// o rediss://)',
    }),

  // Auth
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  // Solo para verificar el id_token de Google (audiencia) — el client secret
  // vive únicamente en el frontend (NextAuth hace el intercambio OAuth).
  GOOGLE_CLIENT_ID: z.string().optional(),

  // Stripe
  STRIPE_SECRET_KEY: z.string().min(1, 'STRIPE_SECRET_KEY es requerido'),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .min(1, 'STRIPE_WEBHOOK_SECRET es requerido'),

  // Checkout
  STOCK_HOLD_TTL_MINUTES: z.coerce.number().int().positive().default(15),

  // Cloudflare R2 (fotos de producto — S3-compatible)
  R2_ACCOUNT_ID: z.string().min(1, 'R2_ACCOUNT_ID es requerido'),
  R2_ACCESS_KEY_ID: z.string().min(1, 'R2_ACCESS_KEY_ID es requerido'),
  R2_SECRET_ACCESS_KEY: z.string().min(1, 'R2_SECRET_ACCESS_KEY es requerido'),
  R2_BUCKET: z.string().min(1, 'R2_BUCKET es requerido'),
  R2_PUBLIC_URL: z
    .union([
      z.string().url('R2_PUBLIC_URL debe ser una URL válida'),
      z.literal(''),
    ])
    .optional(),

  // CORS
  CORS_ORIGIN: z.string().default('http://localhost:3000'),

  // Resend (email transaccional)
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('TechStore <onboarding@resend.dev>'),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
});

export type EnvConfig = z.infer<typeof envSchema>;

/**
 * Valida process.env al boot de la app. Nest llama esto desde ConfigModule.forRoot({ validate }).
 * Si falla, lanza y aborta el arranque — preferible a descubrir una env var faltante en producción.
 */
export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Variables de entorno inválidas:\n${issues}`);
  }
  return result.data;
}
