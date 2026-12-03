import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

for (const candidate of [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../.env'),
  resolve(process.cwd(), '../../.env'),
]) {
  if (existsSync(candidate)) {
    dotenv.config({ path: candidate });
  }
}

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().trim().optional());

const optionalBoolean = z.preprocess(emptyToUndefined, z.union([z.boolean(), z.string()]).optional()).transform(
  value => {
    if (value === undefined) return undefined;
    if (typeof value === 'boolean') return value;
    return !['false', '0', 'no', 'off'].includes(value.toLowerCase());
  },
);

const schema = z
  .object({
    MONGODB_URI: z.string().min(1),
    JWT_SECRET: z.string().min(32),
    PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(3000)),
    CLIENT_ORIGIN: z.preprocess(
      emptyToUndefined,
      z.string().url().default('http://localhost:5173'),
    ),
    TWO_FACTOR_ENABLED: optionalBoolean.transform(v => v ?? true),
    RESEND_API_KEY: optionalString,
    SMTP_HOST: optionalString,
    SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(587)),
    SMTP_SECURE: optionalBoolean,
    SMTP_USER: optionalString,
    SMTP_PASS: optionalString,
    SMTP_FROM: optionalString,
  })
  .transform(parsed => ({
    ...parsed,
    SMTP_SECURE: parsed.SMTP_SECURE ?? parsed.SMTP_PORT === 465,
    SMTP_FROM:
      parsed.SMTP_FROM ??
      (parsed.SMTP_USER?.includes('@')
        ? `Chevymania Taller <${parsed.SMTP_USER}>`
        : 'Chevymania Taller <no-reply@chevymania.local>'),
  }));

// Vitest loads auth modules without a real DB connection; normal execution stays strict.
const environment = process.env.VITEST
  ? {
      ...process.env,
      MONGODB_URI: process.env.MONGODB_URI ?? 'mongodb://test.invalid/chevymania',
      JWT_SECRET:
        process.env.JWT_SECRET ?? 'test_secret_that_is_longer_than_thirty_two_characters',
    }
  : process.env;

export const config = schema.parse(environment);
