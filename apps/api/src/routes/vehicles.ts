import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { audit } from '../audit.js';
import { permissionsFor, requirePermission } from '../auth.js';
import { CLOSED_ORDER_STATUSES, Customer, Order, Vehicle } from '../models.js';
import { buildVehicleSnapshot, updateVehicleInput, vehicleInput } from '../schemas.js';

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

export const vehiclesRouter = Router();

function serializeVehicle(vehicle: { toObject: () => Record<string, unknown> }) {
  const obj = vehicle.toObject() as Record<string, unknown> & {
    photo?: { size?: number; mimeType?: string };
  };
  const hasPhoto = Boolean(obj.photo?.size);
  delete obj.photo;
  return { ...obj, hasPhoto };
}

vehiclesRouter.get('/', async (req, res) => {
  if (req.auth!.role === 'CUSTOMER') {
    const customer = await Customer.findOne({ userId: req.auth!.id });
    if (!customer) return res.json([]);
    const list = await Vehicle.find({ customerId: customer.id })
      .select('-photo.data')
      .sort({ createdAt: -1 });
    return res.json(list.map(serializeVehicle));
  }

  if (!permissionsFor(req.auth!.role).includes('vehicles:read')) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const vehicles = await Vehicle.find()
    .select('-photo.data')
    .populate('customerId', 'name rfc')
    .sort({ createdAt: -1 });
  return res.json(vehicles.map(serializeVehicle));
});

vehiclesRouter.get('/:id/photo', async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const vehicle = await Vehicle.findById(req.params.id).select('customerId photo');
  if (!vehicle || !vehicle.photo?.data) {
    return res.status(404).json({ error: 'Fotografía no encontrada' });
  }

  if (req.auth!.role === 'CUSTOMER') {
    const customer = await Customer.findOne({ userId: req.auth!.id });
    if (!customer || String(vehicle.customerId) !== customer.id) {
      return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
    }
  } else if (!permissionsFor(req.auth!.role).includes('vehicles:read')) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  res.setHeader('Content-Type', vehicle.photo.mimeType || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.send(vehicle.photo.data);
});

vehiclesRouter.post('/', requirePermission('vehicles:create'), async (req, res) => {
  const data = vehicleInput.parse(req.body);
  if (!(await Customer.exists({ _id: data.customerId }))) {
    return res.status(404).json({ error: 'Cliente no encontrado' });
  }

  const buffer = Buffer.from(data.photo.data, 'base64');
  if (buffer.length > MAX_PHOTO_BYTES) {
    return res.status(422).json({ error: 'La fotografía no debe superar 15 MB' });
  }

  const item = await Vehicle.create({
    customerId: data.customerId,
    plate: data.plate.toUpperCase(),
    vin: data.vin.toUpperCase(),
    brand: data.brand,
    model: data.model,
    year: data.year,
    color: data.color,
    photo: {
      data: buffer,
      mimeType: data.photo.mimeType,
      size: buffer.length,
    },
  });

  const serialized = serializeVehicle(item);
  await audit(req, 'CREATE', 'Vehicle', item.id, undefined, {
    ...serialized,
    photoSize: buffer.length,
  });
  return res.status(201).json(serialized);
});

vehiclesRouter.patch('/:id', requirePermission('vehicles:update'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = updateVehicleInput.parse(req.body);
  if (!(await Customer.exists({ _id: data.customerId }))) {
    return res.status(404).json({ error: 'Cliente no encontrado' });
  }

  const item = await Vehicle.findById(req.params.id).select('-photo.data');
  if (!item) return res.status(404).json({ error: 'Vehículo no encontrado' });

  let nextPhoto: { data: Buffer; mimeType: string; size: number } | undefined;
  if (data.photo) {
    const buffer = Buffer.from(data.photo.data, 'base64');
    if (buffer.length > MAX_PHOTO_BYTES) {
      return res.status(422).json({ error: 'La fotografía no debe superar 15 MB' });
    }
    nextPhoto = { data: buffer, mimeType: data.photo.mimeType, size: buffer.length };
  }

  const before = serializeVehicle(item);

  await Order.updateMany(
    {
      vehicleId: item.id,
      status: { $in: CLOSED_ORDER_STATUSES },
      $or: [{ vehicleSnapshot: { $exists: false } }, { vehicleSnapshot: null }],
    },
    { $set: { vehicleSnapshot: buildVehicleSnapshot(item) } },
  );

  Object.assign(item, {
    customerId: data.customerId,
    plate: data.plate.toUpperCase(),
    vin: data.vin.toUpperCase(),
    brand: data.brand,
    model: data.model,
    year: data.year,
    color: data.color,
  });
  if (nextPhoto) {
    item.set('photo', nextPhoto);
  }
  await item.save();

  const serialized = serializeVehicle(item);
  await audit(req, 'UPDATE', 'Vehicle', item.id, before, serialized);
  return res.json(serialized);
});
