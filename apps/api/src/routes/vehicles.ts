import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { audit } from '../audit.js';
import { permissionsFor, requirePermission } from '../auth.js';
import { CLOSED_ORDER_STATUSES, Customer, Order, Vehicle } from '../models.js';
import { buildVehicleSnapshot, vehicleInput } from '../schemas.js';

export const vehiclesRouter = Router();

vehiclesRouter.get('/', async (req, res) => {
  if (req.auth!.role === 'CUSTOMER') {
    const customer = await Customer.findOne({ userId: req.auth!.id });
    return res.json(customer ? await Vehicle.find({ customerId: customer.id }).sort({ createdAt: -1 }) : []);
  }

  if (!permissionsFor(req.auth!.role).includes('vehicles:read')) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const vehicles = await Vehicle.find().populate('customerId', 'name').sort({ createdAt: -1 });
  return res.json(vehicles);
});

vehiclesRouter.post('/', requirePermission('vehicles:create'), async (req, res) => {
  const data = vehicleInput.parse(req.body);
  if (!(await Customer.exists({ _id: data.customerId }))) {
    return res.status(404).json({ error: 'Cliente no encontrado' });
  }

  const item = await Vehicle.create({
    ...data,
    plate: data.plate.toUpperCase(),
    vin: data.vin.toUpperCase(),
  });

  await audit(req, 'CREATE', 'Vehicle', item.id, undefined, item.toObject());
  return res.status(201).json(item);
});

vehiclesRouter.patch('/:id', requirePermission('vehicles:update'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = vehicleInput.parse(req.body);
  if (!(await Customer.exists({ _id: data.customerId }))) {
    return res.status(404).json({ error: 'Cliente no encontrado' });
  }

  const item = await Vehicle.findById(req.params.id);
  if (!item) return res.status(404).json({ error: 'Vehículo no encontrado' });

  const before = item.toObject();

  await Order.updateMany(
    {
      vehicleId: item.id,
      status: { $in: CLOSED_ORDER_STATUSES },
      $or: [{ vehicleSnapshot: { $exists: false } }, { vehicleSnapshot: null }],
    },
    { $set: { vehicleSnapshot: buildVehicleSnapshot(item) } },
  );

  Object.assign(item, {
    ...data,
    plate: data.plate.toUpperCase(),
    vin: data.vin.toUpperCase(),
  });
  await item.save();

  await audit(req, 'UPDATE', 'Vehicle', item.id, before, item.toObject());
  return res.json(item);
});
