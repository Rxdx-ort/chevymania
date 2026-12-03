import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { audit } from '../audit.js';
import { requirePermission } from '../auth.js';
import { SystemRole } from '../models.js';
import { createRoleInput, updateRoleStatusInput } from '../schemas.js';

export const rolesRouter = Router();

rolesRouter.get('/', requirePermission('roles:read'), async (_req, res) => {
  const roles = await SystemRole.find().sort({ name: 1 });
  return res.json(roles);
});

rolesRouter.post('/', requirePermission('roles:create'), async (req, res) => {
  const data = createRoleInput.parse(req.body);
  const normalizedName = data.name.toLowerCase();

  if (await SystemRole.exists({ normalizedName })) {
    return res.status(409).json({ error: 'El rol ya existe' });
  }

  const role = await SystemRole.create({
    name: data.name,
    normalizedName,
    status: 1,
    softDeleted: false,
  });

  await audit(req, 'CREATE', 'SystemRole', role.id);
  return res.status(201).json(role);
});

rolesRouter.patch('/:id/status', requirePermission('roles:update'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = updateRoleStatusInput.parse(req.body);
  const role = await SystemRole.findById(req.params.id);
  if (!role) return res.status(404).json({ error: 'Rol no encontrado' });

  role.status = data.status;
  role.softDeleted = data.status === 2;
  await role.save();

  await audit(req, 'UPDATE_STATUS', 'SystemRole', role.id, undefined, {
    status: role.status,
    softDeleted: role.softDeleted,
  });

  return res.json(role);
});
