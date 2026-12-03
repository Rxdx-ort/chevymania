import { Router } from 'express';
import { audit } from '../audit.js';
import { displayName, permissionsFor, signToken } from '../auth.js';
import { User } from '../models.js';
import { hashPassword, needsPasswordRehash, verifyPassword } from '../password.js';
import { loginInput, registerInput } from '../schemas.js';

export const authRouter = Router();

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
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken(user);
  await audit(req, 'LOGIN', 'User', user.id);

  return res.json({
    token,
    user: {
      id: user.id,
      name: displayName(user),
      email: user.email,
      role: user.role,
      permissions: permissionsFor(user.role),
    },
  });
});
