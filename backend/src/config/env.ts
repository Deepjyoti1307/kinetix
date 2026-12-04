import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load from root .env and local backend/.env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z
    .string()
    .transform((val) => parseInt(val, 10))
    .default('4000'),
  CLIENT_ORIGIN: z.string().url().optional(),
  WEBAUTHN_RP_ID: z.string().min(1).optional(),
  WEBAUTHN_EXPECTED_ORIGINS: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  FOOD_SCAN_PROVIDER: z.enum(['mock', 'gemini']).default('mock'),
  FOOD_SCAN_MODEL: z.string().optional(),
}).superRefine((data, context) => {
  if (data.NODE_ENV === 'production' && !data.CLIENT_ORIGIN) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CLIENT_ORIGIN'],
      message: 'CLIENT_ORIGIN is required in production',
    });
  }

  if (data.WEBAUTHN_EXPECTED_ORIGINS !== undefined) {
    const origins = data.WEBAUTHN_EXPECTED_ORIGINS.split(',').map((origin) => origin.trim());
    if (origins.length === 0 || origins.some((origin) => !origin || origin === '*')) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['WEBAUTHN_EXPECTED_ORIGINS'],
        message: 'WEBAUTHN_EXPECTED_ORIGINS must be a comma-separated allow-list',
      });
    }
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

const configuredOrigins = parsed.data.WEBAUTHN_EXPECTED_ORIGINS
  ?.split(',')
  .map((origin) => origin.trim());
const clientOrigin = parsed.data.CLIENT_ORIGIN ?? 'http://localhost:3000';

export const env = {
  ...parsed.data,
  CLIENT_ORIGIN: clientOrigin,
  WEBAUTHN_RP_ID: parsed.data.WEBAUTHN_RP_ID ?? new URL(clientOrigin).hostname,
  WEBAUTHN_EXPECTED_ORIGINS: configuredOrigins ?? [clientOrigin],
};
