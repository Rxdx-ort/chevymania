import 'dotenv/config';
import { z } from 'zod';

const booleanFlag = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform(value => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return !['false', '0', 'no', 'off'].includes(value.toLowerCase());
    return undefined;
  });

const schema = z.object({
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().default(3000),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  TWO_FACTOR_ENABLED: booleanFlag.default(true),
  SMTP_HOST: z.string().trim().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: booleanFlag.default(false),
  SMTP_USER: z.string().trim().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().trim().default('Chevymania Taller <no-reply@chevymania.local>'),
});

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
