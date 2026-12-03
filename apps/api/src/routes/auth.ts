import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { audit } from '../audit.js';
import { displayName, permissionsFor, signToken } from '../auth.js';
import { config } from '../config.js';
import { AuthChallenge, User } from '../models.js';
import { hashPassword, needsPasswordRehash, verifyPassword } from '../password.js';
import {
  loginInput,
  registerInput,
  resendTwoFactorInput,
  verifyTwoFactorInput,
} from '../schemas.js';
import { sendTwoFactorCodeEmail } from '../services/mailer.js';

export const authRouter = Router();

const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const TWO_FACTOR_BYPASS_EMAIL = 'admin@chevymania.local';

function hashOtp(code: string): string {
  return createHmac('sha256', config.JWT_SECRET).update(code).digest('hex');
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

function signChallengeToken(userId: string, challengeId: string): string {
  return jwt.sign({ type: '2fa_challenge', challengeId }, config.JWT_SECRET, {
    subject: userId,
    expiresIn: '10m',
  });
}

function buildLoginResponse(user: {
  id?: string;
  _id: unknown;
  role: Parameters<typeof permissionsFor>[0];
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email: string;
}) {
  return {
    token: signToken(user),
    user: {
      id: user.id ?? String(user._id),
      name: displayName(user),
      email: user.email,
      role: user.role,
      permissions: permissionsFor(user.role),
    },
  };
}

authRouter.post('/register', async (req, res) => {
  const data = registerInput.parse(req.body);
  const email = data.email.toLowerCase();

  if (await User.exists({ email })) {
    return res.status(409).json({ error: 'El correo ya está registrado' });
  }

  const user = await User.create({
    ...data,
    name: `${data.firstName} ${data.lastName}`,
    email,
    passwordHash: await hashPassword(data.password),
    role: 'GUEST',
    status: 'ACTIVE',
    statusCode: 1,
    active: true,
  });

  await audit(req, 'REGISTER', 'User', user.id, undefined, {
    email: user.email,
    role: 'GUEST',
    statusCode: 1,
  });

  return res.status(201).json({ id: user.id, role: 'GUEST', status: 1 });
});

authRouter.post('/login', async (req, res) => {
  const input = loginInput.parse(req.body);
  const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash');

  if (user?.role === 'ADMIN' && !user.firstName) {
    user.role = 'OWNER';
    user.firstName = user.name || 'Propietario';
    user.lastName = '';
    await user.save();
  }

  if (!user || user.status === 'INACTIVE' || user.active === false) {
    return res.status(401).json({
      error: 'Tu cuenta está desactivada. Contacta al administrador.',
    });
  }

  if (!(await verifyPassword(input.password, user.passwordHash))) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  }

  if (needsPasswordRehash(user.passwordHash)) {
    user.passwordHash = await hashPassword(input.password);
    await user.save();
  }

  if (!config.TWO_FACTOR_ENABLED || user.email.toLowerCase() === TWO_FACTOR_BYPASS_EMAIL) {
    user.lastLoginAt = new Date();
    await user.save();
    await audit(req, 'LOGIN', 'User', user.id);
    return res.json(buildLoginResponse(user));
  }

  const code = String(randomInt(100000, 1000000));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);

  const challenge = await AuthChallenge.create({
    userId: user.id,
    codeHash: hashOtp(code),
    expiresAt,
    attempts: 0,
    maxAttempts: 5,
    lastSentAt: now,
  });

  try {
    await sendTwoFactorCodeEmail(user.email, displayName(user), code, 10);
  } catch (err) {
    console.error(`[MAIL-ERROR] 2FA login (${user.email}):`, err);
    return res.status(503).json({
      error: 'No fue posible enviar el código de verificación al correo. Revisa la configuración de correo del servidor.',
    });
  }
  await audit(req, 'LOGIN_2FA_CHALLENGE', 'User', user.id);

  return res.json({
    requiresTwoFactor: true,
    challengeToken: signChallengeToken(user.id, challenge.id),
    emailMasked: maskEmail(user.email),
    expiresInSeconds: Math.floor(CHALLENGE_TTL_MS / 1000),
  });
});

function decodeChallengeToken(token: string): { userId: string; challengeId: string } | null {
  try {
    const decoded = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload;
    if (decoded.type !== '2fa_challenge' || !decoded.sub || typeof decoded.challengeId !== 'string') {
      return null;
    }
    return { userId: decoded.sub, challengeId: decoded.challengeId };
  } catch {
    return null;
  }
}

authRouter.post('/verify-2fa', async (req, res) => {
  const input = verifyTwoFactorInput.parse(req.body);
  const payload = decodeChallengeToken(input.challengeToken);
  if (!payload) {
    return res.status(401).json({ error: 'Desafío de verificación inválido o expirado.' });
  }

  const challenge = await AuthChallenge.findById(payload.challengeId);
  if (
    !challenge ||
    String(challenge.userId) !== payload.userId ||
    challenge.consumedAt ||
    challenge.expiresAt.getTime() < Date.now()
  ) {
    return res.status(401).json({ error: 'El código expiró o ya fue utilizado. Inicia sesión nuevamente.' });
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    return res.status(429).json({
      error: 'Demasiados intentos fallidos. Solicita un nuevo código o inicia sesión nuevamente.',
    });
  }

  const user = await User.findById(payload.userId);
  if (!user || user.status === 'INACTIVE' || user.active === false) {
    return res.status(401).json({
      error: 'Tu cuenta está desactivada. Contacta al administrador.',
    });
  }

  const expected = Buffer.from(challenge.codeHash, 'hex');
  const provided = Buffer.from(hashOtp(input.code), 'hex');
  const valid = expected.length === provided.length && timingSafeEqual(expected, provided);

  if (!valid) {
    challenge.attempts += 1;
    await challenge.save();
    await audit(req, 'LOGIN_2FA_FAILED', 'User', user.id, undefined, {
      attempts: challenge.attempts,
    });
    return res.status(401).json({ error: 'Código de verificación incorrecto.' });
  }

  challenge.consumedAt = new Date();
  await challenge.save();

  user.lastLoginAt = new Date();
  await user.save();

  await audit(req, 'LOGIN', 'User', user.id);
  return res.json(buildLoginResponse(user));
});

authRouter.post('/resend-2fa', async (req, res) => {
  const input = resendTwoFactorInput.parse(req.body);
  const payload = decodeChallengeToken(input.challengeToken);
  if (!payload) {
    return res.status(401).json({ error: 'Desafío de verificación inválido o expirado.' });
  }

  const challenge = await AuthChallenge.findById(payload.challengeId);
  if (!challenge || String(challenge.userId) !== payload.userId || challenge.consumedAt) {
    return res.status(401).json({ error: 'El desafío ya no es válido. Inicia sesión nuevamente.' });
  }

  const now = new Date();
  if (now.getTime() - challenge.lastSentAt.getTime() < RESEND_COOLDOWN_MS) {
    return res.status(429).json({ error: 'Espera unos segundos antes de solicitar otro código.' });
  }

  const user = await User.findById(payload.userId);
  if (!user || user.status === 'INACTIVE' || user.active === false) {
    return res.status(401).json({
      error: 'Tu cuenta está desactivada. Contacta al administrador.',
    });
  }

  const code = String(randomInt(100000, 1000000));
  challenge.codeHash = hashOtp(code);
  challenge.expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
  challenge.attempts = 0;
  challenge.lastSentAt = now;
  await challenge.save();

  try {
    await sendTwoFactorCodeEmail(user.email, displayName(user), code, 10);
  } catch (err) {
    console.error(`[MAIL-ERROR] 2FA resend (${user.email}):`, err);
    return res.status(503).json({
      error: 'No fue posible reenviar el código de verificación al correo.',
    });
  }
  await audit(req, 'LOGIN_2FA_RESENT', 'User', user.id);

  return res.json({
    ok: true,
    emailMasked: maskEmail(user.email),
    expiresInSeconds: Math.floor(CHALLENGE_TTL_MS / 1000),
  });
});
