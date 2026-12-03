import argon2 from 'argon2';
import bcrypt from 'bcryptjs';

// Parameters aligned with the OWASP minimum profile for Argon2id.
const argon2Options: argon2.HashOptions = {
  type: argon2.argon2id as never,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, argon2Options);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (passwordHash.startsWith('$argon2')) return argon2.verify(passwordHash, password);
  // Existing accounts used bcrypt. They are rehashed after a successful login.
  return bcrypt.compare(password, passwordHash);
}

export function needsPasswordRehash(passwordHash: string): boolean {
  return !passwordHash.startsWith('$argon2id$') || argon2.needsRehash(passwordHash, argon2Options);
}
