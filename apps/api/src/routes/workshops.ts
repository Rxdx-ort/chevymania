import { Router } from 'express';
import { audit } from '../audit.js';
import { permissionsFor, requirePermission } from '../auth.js';
import { Workshop } from '../models.js';
import { createWorkshopInput } from '../schemas.js';

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

const locations = [
  { postalCode: '01000', state: 'Ciudad de México', municipality: 'Álvaro Obregón', colony: 'San Ángel' },
  { postalCode: '64000', state: 'Nuevo León', municipality: 'Monterrey', colony: 'Centro' },
  { postalCode: '44100', state: 'Jalisco', municipality: 'Guadalajara', colony: 'Centro' },
];

export const workshopsRouter = Router();

workshopsRouter.get('/locations', (req, res) => {
  const userPermissions = permissionsFor(req.auth!.role);
  if (!userPermissions.includes('customers:read') && !userPermissions.includes('workshops:read')) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const postalCode = String(req.query.postalCode ?? '').trim();
  const state = String(req.query.state ?? '').trim().toLowerCase();
  const municipality = String(req.query.municipality ?? '').trim().toLowerCase();
  const colony = String(req.query.colony ?? '').trim().toLowerCase();

  return res.json(
    locations.filter(location =>
      postalCode
        ? location.postalCode === postalCode
        : (state ? location.state.toLowerCase() === state : true) &&
          (municipality ? location.municipality.toLowerCase() === municipality : true) &&
          (colony ? location.colony.toLowerCase() === colony : true),
    ),
  );
});

workshopsRouter.get('/workshops', requirePermission('workshops:read'), async (_req, res) => {
  const workshops = await Workshop.find().select('-photo.data').sort({ createdAt: -1 });
  return res.json(
    workshops.map(workshop => ({
      _id: workshop._id,
      name: workshop.name,
      rfc: workshop.rfc,
      email: workshop.email,
      street: workshop.street,
      number: workshop.number,
      colony: workshop.colony,
      postalCode: workshop.postalCode,
      state: workshop.state,
      municipality: workshop.municipality,
      hasPhoto: Boolean(workshop.photo?.size),
      createdAt: workshop.get('createdAt'),
    })),
  );
});

workshopsRouter.post('/workshops', requirePermission('workshops:create'), async (req, res) => {
  const data = createWorkshopInput.parse(req.body);
  const buffer = Buffer.from(data.photo.data, 'base64');

  if (buffer.length > MAX_PHOTO_BYTES) {
    return res.status(422).json({ error: 'La fotografía no debe superar 15 MB' });
  }

  const normalizedRfc = data.rfc.toUpperCase();
  if (await Workshop.exists({ $or: [{ rfc: normalizedRfc }, { name: data.name }] })) {
    return res.status(409).json({ error: 'El taller ya existe' });
  }

  const item = await Workshop.create({
    ...data,
    rfc: normalizedRfc,
    email: data.email.toLowerCase(),
    photo: {
      data: buffer,
      mimeType: data.photo.mimeType,
      size: buffer.length,
    },
  });

  await audit(req, 'CREATE', 'Workshop', item.id);
  return res.status(201).json({ id: item.id, name: item.name, rfc: item.rfc });
});
