import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { audit } from '../audit.js';
import { requirePermission } from '../auth.js';
import { Customer } from '../models.js';
import { customerInput } from '../schemas.js';

export const customersRouter = Router();

customersRouter.get('/', requirePermission('customers:read'), async (_req, res) => {
  const customers = await Customer.find().sort({ name: 1 });
  return res.json(customers);
});

customersRouter.post('/', requirePermission('customers:create'), async (req, res) => {
  const data = customerInput.parse(req.body);
  const item = await Customer.create({
    ...data,
    email: data.email.toLowerCase(),
    rfc: data.rfc.toUpperCase(),
  });
  await audit(req, 'CREATE', 'Customer', item.id, undefined, item.toObject());
  return res.status(201).json(item);
});

customersRouter.patch('/:id', requirePermission('customers:update'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = customerInput.parse(req.body);
  const item = await Customer.findById(req.params.id);
  if (!item) return res.status(404).json({ error: 'Cliente no encontrado' });

  const before = item.toObject();
  Object.assign(item, {
    ...data,
    email: data.email.toLowerCase(),
    rfc: data.rfc.toUpperCase(),
  });
  await item.save();

  await audit(req, 'UPDATE', 'Customer', item.id, before, item.toObject());
  return res.json(item);
});
