import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { audit } from '../audit.js';
import { permissionsFor, requirePermission } from '../auth.js';
import { CLOSED_ORDER_STATUSES, Customer, Order, User, Vehicle } from '../models.js';
import { buildVehicleSnapshot, createOrderInput, updateOrderInput } from '../schemas.js';

export const ordersRouter = Router();

function generateFolio(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const suffix = randomUUID().slice(0, 4).toUpperCase();
  return `CM-${timestamp}-${suffix}`;
}

ordersRouter.get('/', async (req, res) => {
  let filter: Record<string, unknown> = {};

  if (req.auth!.role === 'CUSTOMER') {
    const customer = await Customer.findOne({ userId: req.auth!.id });
    if (!customer) return res.json([]);
    filter = { customerId: customer.id };
  } else if (!permissionsFor(req.auth!.role).includes('orders:read')) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const orders = await Order.find(filter)
    .populate('vehicleId', 'plate brand model year')
    .populate('assignedTechnicianId', 'firstName lastName name email')
    .sort({ createdAt: -1 });

  return res.json(
    orders.map(order => {
      const result = order.toObject();
      if (
        (CLOSED_ORDER_STATUSES as readonly string[]).includes(String(result.status)) &&
        result.vehicleSnapshot
      ) {
        return { ...result, vehicleId: result.vehicleSnapshot };
      }
      return result;
    }),
  );
});

ordersRouter.post('/', requirePermission('orders:create'), async (req, res) => {
  const data = createOrderInput.parse(req.body);
  const vehicle = await Vehicle.findById(data.vehicleId);
  if (!vehicle) return res.status(404).json({ error: 'Vehículo no encontrado' });

  const item = await Order.create({
    ...data,
    customerId: vehicle.customerId,
    folio: generateFolio(),
  });

  await audit(req, 'CREATE', 'Order', item.id, undefined, item.toObject());
  return res.status(201).json(item);
});

ordersRouter.patch('/:id', requirePermission('orders:update'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = updateOrderInput.parse(req.body);
  const item = await Order.findById(req.params.id);
  if (!item) return res.status(404).json({ error: 'Orden no encontrada' });

  if (data.assignedTechnicianId) {
    const techExists = await User.exists({ _id: data.assignedTechnicianId });
    if (!techExists) return res.status(404).json({ error: 'Técnico no encontrado' });
  }

  const before = item.toObject();
  if (data.status) item.status = data.status;
  if (data.diagnosis !== undefined) item.diagnosis = data.diagnosis;
  if (data.quote !== undefined) item.quote = data.quote;
  if (data.authorizationStatus) {
    item.set('authorization', { status: data.authorizationStatus, at: new Date() });
  }
  if (data.assignedTechnicianId !== undefined) {
    item.set('assignedTechnicianId', data.assignedTechnicianId);
  }

  if (
    data.status &&
    (CLOSED_ORDER_STATUSES as readonly string[]).includes(data.status) &&
    !item.vehicleSnapshot
  ) {
    const vehicle = await Vehicle.findById(item.vehicleId);
    if (vehicle) item.set('vehicleSnapshot', buildVehicleSnapshot(vehicle));
  }

  await item.save();
  await audit(req, 'UPDATE', 'Order', item.id, before, item.toObject());
  return res.json(item);
});
