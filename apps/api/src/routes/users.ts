import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { audit } from '../audit.js';
import { displayName, requirePermission } from '../auth.js';
import { User } from '../models.js';
import { hashPassword } from '../password.js';
import { createUserInput, updateUserInput, updateUserStatusInput } from '../schemas.js';

export const usersRouter = Router();

usersRouter.get('/', requirePermission('users:read'), async (_req, res) => {
  const users = await User.find().select('-passwordHash').sort({ firstName: 1, name: 1 });
  return res.json(users);
});

usersRouter.get('/:id', requirePermission('users:read'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }
  const user = await User.findById(req.params.id).select('-passwordHash');
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  return res.json(user);
});

usersRouter.post('/', requirePermission('users:create'), async (req, res) => {
  const data = createUserInput.parse(req.body);
  const email = data.email.toLowerCase();

  if (await User.exists({ email })) {
    return res.status(409).json({ error: 'El correo ya está registrado' });
  }

  const isActive = data.status === 'ACTIVE';
  const user = await User.create({
    ...data,
    name: `${data.firstName} ${data.lastName}`,
    email,
    passwordHash: await hashPassword(data.password),
    statusCode: isActive ? 1 : 2,
    active: isActive,
    createdBy: req.auth!.id,
  });

  await audit(req, 'CREATE', 'User', user.id, undefined, {
    email: user.email,
    role: user.role,
    status: user.status,
  });

  return res.status(201).json({
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    status: user.status,
  });
});

usersRouter.patch('/:id', requirePermission('users:update'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = updateUserInput.parse(req.body);
  if (req.auth!.id === req.params.id && data.role) {
    return res.status(422).json({ error: 'No puedes modificar tu propio rol' });
  }

  const user = await User.findById(req.params.id).select('-passwordHash');
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  if (user.role === 'OWNER') {
    return res.status(403).json({ error: 'No se puede modificar el usuario propietario' });
  }

  if (
    data.email &&
    data.email.toLowerCase() !== user.email &&
    (await User.exists({ email: data.email.toLowerCase() }))
  ) {
    return res.status(409).json({ error: 'El correo ya está registrado' });
  }

  const before = {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
  };

  Object.assign(user, data);
  if (data.email) user.email = data.email.toLowerCase();
  user.name = displayName(user);
  await user.save();

  await audit(req, 'UPDATE', 'User', user.id, before, {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
  });

  return res.json({
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    status: user.status,
  });
});

usersRouter.patch('/:id/status', requirePermission('users:disable'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = updateUserStatusInput.parse(req.body);
  if (req.auth!.id === req.params.id) {
    return res.status(422).json({ error: 'No puedes desactivar tu propia cuenta' });
  }

  const user = await User.findById(req.params.id).select('-passwordHash');
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  if (user.role === 'OWNER') {
    return res.status(403).json({ error: 'No se puede desactivar el usuario propietario' });
  }

  const before = { status: user.status, statusCode: user.statusCode, active: user.active };
  const isActive = data.status === 'ACTIVE';
  user.status = data.status;
  user.statusCode = isActive ? 1 : 2;
  user.active = isActive;
  await user.save();

  await audit(req, isActive ? 'ACTIVATE' : 'DEACTIVATE', 'User', user.id, before, {
    status: user.status,
    statusCode: user.statusCode,
    active: user.active,
  });

  return res.json({ id: user.id, status: user.status });
});
