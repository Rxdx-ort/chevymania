import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { hashPassword, needsPasswordRehash, verifyPassword } from './password.js';

describe('contraseñas', () => {
  it('genera y verifica hashes Argon2id', async () => {
    const hash = await hashPassword('ChangeMe123!');

    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(verifyPassword('ChangeMe123!', hash)).resolves.toBe(true);
    await expect(verifyPassword('incorrecta', hash)).resolves.toBe(false);
    expect(needsPasswordRehash(hash)).toBe(false);
  });

  it('mantiene acceso bcrypt y solicita su migración', async () => {
    const legacyHash = await bcrypt.hash('ChangeMe123!', 12);

    await expect(verifyPassword('ChangeMe123!', legacyHash)).resolves.toBe(true);
    expect(needsPasswordRehash(legacyHash)).toBe(true);
  });
});
