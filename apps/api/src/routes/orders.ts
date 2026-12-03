import { randomUUID } from 'node:crypto';
import { Router, type Request } from 'express';
import { isValidObjectId, Types } from 'mongoose';
import { audit } from '../audit.js';
import { displayName, permissionsFor, requirePermission, type Permission } from '../auth.js';
import {
  CLOSED_ORDER_STATUSES,
  Customer,
  Order,
  User,
  Vehicle,
  Workshop,
  toId,
} from '../models.js';
import {
  buildVehicleSnapshot,
  createOrderInput,
  createQuoteVersionInput,
  handoverOrderInput,
  respondQuoteInput,
  updateChecklistInput,
  updateOrderInput,
  updateReceptionInput,
  uploadOrderPhotoInput,
} from '../schemas.js';
import { sendOrderNotificationEmail } from '../services/mailer.js';
import { generateOrderPdf, type OrderPdfActor } from '../services/pdf.js';

export const ordersRouter = Router();

const MAX_ORDER_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_ORDER_PHOTOS_BYTES = 12 * 1024 * 1024;
const VAT_RATE = 0.16;

const roundCurrency = (value: number): number => Math.round(value * 100) / 100;

function calculateQuoteTotals(items: Array<{ subtotal: number }>) {
  const subtotal = roundCurrency(items.reduce((sum, item) => sum + item.subtotal, 0));
  const taxAmount = roundCurrency(subtotal * VAT_RATE);
  const total = roundCurrency(subtotal + taxAmount);
  return { subtotal, taxRate: VAT_RATE, taxAmount, total };
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  RECEIVED: 'Recibido',
  DIAGNOSIS: 'Diagnóstico',
  PENDING_AUTHORIZATION: 'Pendiente de autorización',
  AUTHORIZED: 'Autorizado',
  PENDING_PARTS: 'Esperando refacciones',
  IN_REPAIR: 'En reparación',
  PENDING_VALIDATION: 'Validación',
  READY_FOR_DELIVERY: 'Lista para entrega',
  DELIVERED: 'Entregada',
  CANCELLED: 'Cancelada',
};

const SERVICE_TYPE_LABELS: Record<string, string> = {
  PREVENTIVE: 'Mantenimiento preventivo',
  CORRECTIVE: 'Reparación correctiva',
  DIAGNOSIS: 'Diagnóstico especializado',
  ELECTRICAL: 'Sistema eléctrico',
  BRAKES_SUSPENSION: 'Frenos y suspensión',
  OTHER: 'Otro servicio',
};

const FUEL_LEVEL_LABELS: Record<string, string> = {
  EMPTY: 'Vacío (E)',
  QUARTER: '1/4 de tanque',
  HALF: '1/2 tanque',
  THREE_QUARTERS: '3/4 de tanque',
  FULL: 'Lleno (F)',
};

function generateFolio(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const suffix = randomUUID().slice(0, 4).toUpperCase();
  return `CM-${timestamp}-${suffix}`;
}

function hasAnyPermission(req: Request, required: Permission[]): boolean {
  if (!req.auth) return false;
  const userPerms = permissionsFor(req.auth.role);
  return required.some(permission => userPerms.includes(permission));
}

function asActor(user: unknown): OrderPdfActor | null {
  if (!user || typeof user !== 'object') return null;
  const record = user as {
    firstName?: string | null;
    lastName?: string | null;
    name?: string | null;
    email?: string | null;
  };
  const label = displayName(record);
  if (!label && !record.email) return null;
  return { name: label || record.email || 'Usuario', email: record.email ?? undefined };
}

function serializeOrder(orderDoc: { toObject: () => Record<string, unknown> }) {
  const result = orderDoc.toObject() as Record<string, unknown> & {
    status?: string;
    vehicleSnapshot?: Record<string, unknown>;
    photos?: Array<Record<string, unknown>>;
  };

  if (
    (CLOSED_ORDER_STATUSES as readonly string[]).includes(String(result.status)) &&
    result.vehicleSnapshot
  ) {
    result.vehicleId = result.vehicleSnapshot;
  }

  if (Array.isArray(result.photos)) {
    result.photos = result.photos.map(photo => ({
      _id: photo._id,
      stage: photo.stage,
      checklistItemId: photo.checklistItemId,
      caption: photo.caption,
      mimeType: photo.mimeType,
      size: photo.size,
      uploadedById: photo.uploadedById,
      createdAt: photo.createdAt,
    }));
  }

  return result;
}

const ORDER_POPULATE = [
  { path: 'vehicleId', select: 'plate vin brand model year color customerId' },
  { path: 'customerId', select: 'name phone email' },
  { path: 'receivedById', select: 'firstName lastName name email role' },
  { path: 'assignedAdvisorId', select: 'firstName lastName name email role' },
  { path: 'assignedTechnicianId', select: 'firstName lastName name email role' },
  { path: 'internalHandover.deliveredById', select: 'firstName lastName name email role' },
  { path: 'internalHandover.receivedById', select: 'firstName lastName name email role' },
  { path: 'quoteVersions.createdById', select: 'firstName lastName name email role' },
  { path: 'quoteVersions.decision.decidedById', select: 'firstName lastName name email role' },
];

async function findPopulatedOrder(id: string) {
  let query = Order.findById(id).select('-photos.data');
  for (const pop of ORDER_POPULATE) {
    query = query.populate(pop);
  }
  return query;
}

function extractId(value: unknown): string {
  if (value && typeof value === 'object' && '_id' in value) {
    return String((value as { _id: unknown })._id);
  }
  return String(value ?? '');
}

async function resolveOrderAccess(req: Request, orderId: string) {
  if (!isValidObjectId(orderId)) {
    return { ok: false as const, status: 400 as const, error: 'Identificador inválido' };
  }

  const order = await findPopulatedOrder(orderId);
  if (!order) {
    return { ok: false as const, status: 404 as const, error: 'Orden no encontrada' };
  }

  if (req.auth!.role === 'CUSTOMER') {
    const customer = await Customer.findOne({ userId: req.auth!.id });
    if (!customer || extractId(order.customerId) !== customer.id) {
      return { ok: false as const, status: 403 as const, error: 'No tienes permiso para realizar esta acción' };
    }
    return { ok: true as const, order, isCustomer: true };
  }

  if (!permissionsFor(req.auth!.role).includes('orders:read')) {
    return { ok: false as const, status: 403 as const, error: 'No tienes permiso para realizar esta acción' };
  }

  return { ok: true as const, order, isCustomer: false };
}

function isOrderClosed(status: string): boolean {
  return (CLOSED_ORDER_STATUSES as readonly string[]).includes(status);
}

async function buildPdfForOrder(orderId: string): Promise<Buffer> {
  const order = await findPopulatedOrder(orderId);
  if (!order) throw new Error('Orden no encontrada');

  const raw = order.toObject() as Record<string, unknown>;
  const customer = raw.customerId as { name?: string; phone?: string; email?: string } | null;
  const rawVehicle = raw.vehicleId as {
    plate?: string;
    vin?: string;
    brand?: string;
    model?: string;
    year?: number;
    color?: string;
  } | null;
  const snapshot = raw.vehicleSnapshot as typeof rawVehicle;
  const vehicle =
    isOrderClosed(String(raw.status)) && snapshot?.plate ? snapshot : rawVehicle;

  const workshop = await Workshop.findOne().select('-photo.data').sort({ createdAt: -1 }).lean();
  const reception = raw.reception as Record<string, unknown> | undefined;
  const handover = raw.internalHandover as Record<string, unknown> | undefined;
  const authInfo = (raw.authorization ?? {}) as {
    status?: string;
    version?: number;
    at?: Date;
    reason?: string;
  };

  const checklist = ((raw.checklist as Array<Record<string, unknown>>) ?? []).map(item => ({
    category: String(item.category ?? ''),
    item: String(item.item ?? ''),
    status: String(item.status ?? 'OK'),
    finding: String(item.finding ?? ''),
    recommendedService: String(item.recommendedService ?? ''),
    quantity: Number(item.quantity ?? 1),
    laborCost: Number(item.laborCost ?? 0),
    partsCost: Number(item.partsCost ?? 0),
  }));

  const quoteVersions = ((raw.quoteVersions as Array<Record<string, unknown>>) ?? []).map(q => {
    const decision = q.decision as Record<string, unknown> | undefined;
    const total = Number(q.total ?? 0);
    const subtotal = q.subtotal !== undefined ? Number(q.subtotal) : total;
    const taxRate = q.taxRate !== undefined ? Number(q.taxRate) : VAT_RATE;
    const taxAmount = q.taxAmount !== undefined ? Number(q.taxAmount) : 0;
    return {
      version: Number(q.version),
      status: String(q.status ?? 'PENDING'),
      subtotal,
      taxRate,
      taxAmount,
      total,
      notes: String(q.notes ?? ''),
      changesSummary: String(q.changesSummary ?? ''),
      createdAt: (q.createdAt as Date) ?? new Date(),
      createdByName: asActor(q.createdById)?.name,
      items: ((q.items as Array<Record<string, unknown>>) ?? []).map(item => ({
        description: String(item.description ?? ''),
        category: String(item.category ?? ''),
        quantity: Number(item.quantity ?? 1),
        unitLaborCost: Number(item.unitLaborCost ?? 0),
        unitPartsCost: Number(item.unitPartsCost ?? 0),
        subtotal: Number(item.subtotal ?? 0),
      })),
      decision: decision?.status
        ? {
            status: String(decision.status),
            at: decision.at as Date | undefined,
            decidedByName: asActor(decision.decidedById)?.name,
            decidedByRole: decision.decidedByRole ? String(decision.decidedByRole) : undefined,
            source: decision.source ? String(decision.source) : undefined,
            reason: decision.reason ? String(decision.reason) : undefined,
          }
        : undefined,
    };
  });

  return generateOrderPdf({
    folio: String(raw.folio),
    statusLabel: ORDER_STATUS_LABELS[String(raw.status)] ?? String(raw.status),
    createdAt: (raw.createdAt as Date) ?? new Date(),
    workshop: workshop
      ? {
          name: workshop.name,
          rfc: workshop.rfc,
          email: workshop.email,
          street: workshop.street,
          number: workshop.number,
          colony: workshop.colony,
          postalCode: workshop.postalCode,
          municipality: workshop.municipality,
          state: workshop.state,
        }
      : null,
    customer: {
      name: customer?.name ?? 'Cliente',
      phone: customer?.phone ?? '—',
      email: customer?.email ?? '—',
    },
    vehicle: {
      plate: vehicle?.plate ?? '—',
      vin: vehicle?.vin ?? '—',
      brand: vehicle?.brand ?? '—',
      model: vehicle?.model ?? '—',
      year: Number(vehicle?.year ?? 0),
      color: vehicle?.color ?? '—',
    },
    complaint: String(raw.complaint ?? ''),
    diagnosis: raw.diagnosis ? String(raw.diagnosis) : undefined,
    reception: reception
      ? {
          serviceTypeLabel:
            SERVICE_TYPE_LABELS[String(reception.serviceType ?? 'CORRECTIVE')] ??
            String(reception.serviceType ?? 'CORRECTIVE'),
          mileage: Number(reception.mileage ?? 0),
          fuelLevelLabel:
            FUEL_LEVEL_LABELS[String(reception.fuelLevel ?? 'HALF')] ??
            String(reception.fuelLevel ?? 'HALF'),
          vehicleCondition: String(reception.vehicleCondition ?? ''),
          accessories: String(reception.accessories ?? ''),
          notes: String(reception.notes ?? ''),
          receivedAt: reception.receivedAt as Date | undefined,
          billing: reception.billing as
            | {
                required?: boolean;
                rfc?: string;
                businessName?: string;
                cfdiUse?: string;
                reference?: string;
              }
            | undefined,
        }
      : undefined,
    actors: {
      receivedBy: asActor(raw.receivedById),
      assignedAdvisor: asActor(raw.assignedAdvisorId),
      assignedTechnician: asActor(raw.assignedTechnicianId),
      handoverAt: handover?.at as Date | undefined,
      handoverBy: asActor(handover?.deliveredById),
      handoverNotes: handover?.notes ? String(handover.notes) : undefined,
    },
    checklist,
    quoteVersions,
    authorization: {
      status: authInfo.status ?? 'NOT_REQUESTED',
      version: authInfo.version,
      at: authInfo.at,
      reason: authInfo.reason,
    },
  });
}

async function notifyOrderCustomer(params: {
  orderId: string;
  event: string;
  eventTitle: string;
  summary: string;
  highlights?: string[];
  includePdf?: boolean;
}): Promise<void> {
  const order = await Order.findById(params.orderId)
    .select('-photos.data')
    .populate('customerId', 'name email')
    .populate('vehicleId', 'plate brand model year');
  if (!order) return;

  const customer = order.customerId as unknown as { name?: string; email?: string } | null;
  const vehicle = order.vehicleId as unknown as {
    plate?: string;
    brand?: string;
    model?: string;
    year?: number;
  } | null;

  if (!customer?.email) return;

  const vehicleLabel = vehicle
    ? `${vehicle.plate ?? ''} · ${vehicle.brand ?? ''} ${vehicle.model ?? ''} ${vehicle.year ?? ''}`.trim()
    : 'Vehículo en taller';
  const subject = `[Chevymania ${order.folio}] ${params.eventTitle}`;

  try {
    const pdfBuffer = params.includePdf ? await buildPdfForOrder(order.id) : undefined;
    const mailResult = await sendOrderNotificationEmail({
      to: customer.email,
      customerName: customer.name ?? 'Cliente',
      orderFolio: order.folio,
      vehicleLabel,
      eventTitle: params.eventTitle,
      summary: params.summary,
      highlights: params.highlights,
      pdfBuffer,
    });
    if (mailResult?.simulated) {
      order.notificationsLog.push({
        event: params.event,
        to: customer.email,
        subject,
        sentAt: new Date(),
        status: 'FAILED',
        error: 'Servicio de correo no configurado (falta RESEND_API_KEY o SMTP_HOST)',
      });
    } else {
      order.notificationsLog.push({
        event: params.event,
        to: customer.email,
        subject,
        sentAt: new Date(),
        status: 'SENT',
      });
    }
  } catch (err) {
    console.error(`[MAIL-ERROR] Orden ${order.folio} (${params.event}):`, err);
    order.notificationsLog.push({
      event: params.event,
      to: customer.email,
      subject,
      sentAt: new Date(),
      status: 'FAILED',
      error: err instanceof Error ? err.message : 'Error al enviar correo',
    });
  }

  await order.save();
}

function buildQuoteChangesSummary(
  previous:
    | {
        version: number;
        total: number;
        items: Array<{ description: string; subtotal: number }>;
      }
    | undefined,
  nextItems: Array<{ description: string; subtotal: number }>,
  nextTotal: number,
): string {
  if (!previous) {
    return `Emisión inicial (${nextItems.length} concepto${nextItems.length === 1 ? '' : 's'})`;
  }

  const diff = nextTotal - previous.total;
  const sign = diff >= 0 ? '+' : '-';
  const formattedDiff = `${sign}$${Math.abs(diff).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const prevSet = new Set(previous.items.map(item => item.description.toLowerCase()));
  const nextSet = new Set(nextItems.map(item => item.description.toLowerCase()));
  const added = nextItems.filter(item => !prevSet.has(item.description.toLowerCase())).length;
  const removed = previous.items.filter(item => !nextSet.has(item.description.toLowerCase())).length;

  const parts = [`Variación vs v${previous.version}: ${formattedDiff}`];
  if (added) parts.push(`${added} agregado(s)`);
  if (removed) parts.push(`${removed} retirado(s)`);
  return parts.join(' · ');
}

ordersRouter.get('/staff', async (req, res) => {
  if (!hasAnyPermission(req, ['orders:read', 'orders:assign'])) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const staff = await User.find({
    status: 'ACTIVE',
    role: { $in: ['TECHNICIAN', 'ADVISOR', 'ADMIN', 'OWNER'] },
  })
    .select('firstName lastName name email role')
    .sort({ role: 1, firstName: 1, name: 1 });

  return res.json(
    staff.map(member => ({
      _id: member.id,
      name: displayName(member),
      email: member.email,
      role: member.role,
    })),
  );
});

ordersRouter.get('/', async (req, res) => {
  let filter: Record<string, unknown> = {};

  if (req.auth!.role === 'CUSTOMER') {
    const customer = await Customer.findOne({ userId: req.auth!.id });
    if (!customer) return res.json([]);
    filter = { customerId: customer.id };
  } else if (!permissionsFor(req.auth!.role).includes('orders:read')) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  let query = Order.find(filter).select('-photos.data').sort({ createdAt: -1 });
  for (const pop of ORDER_POPULATE) {
    query = query.populate(pop);
  }
  const orders = await query;

  return res.json(orders.map(order => serializeOrder(order)));
});

ordersRouter.get('/:id', async (req, res) => {
  const access = await resolveOrderAccess(req, req.params.id);
  if (!access.ok) return res.status(access.status).json({ error: access.error });
  return res.json(serializeOrder(access.order));
});

ordersRouter.get('/:id/pdf', async (req, res) => {
  const access = await resolveOrderAccess(req, req.params.id);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const pdfBuffer = await buildPdfForOrder(access.order.id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="orden-${access.order.folio}.pdf"`);
  return res.send(pdfBuffer);
});

ordersRouter.get('/:id/photos/:photoId', async (req, res) => {
  const access = await resolveOrderAccess(req, req.params.id);
  if (!access.ok) return res.status(access.status).json({ error: access.error });
  if (!isValidObjectId(req.params.photoId)) {
    return res.status(400).json({ error: 'Identificador de fotografía inválido' });
  }

  const orderWithPhotos = await Order.findById(access.order.id).select('photos');
  const photo = orderWithPhotos?.photos.id(req.params.photoId);
  if (!photo) return res.status(404).json({ error: 'Fotografía no encontrada' });

  res.setHeader('Content-Type', photo.mimeType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.send(photo.data);
});

ordersRouter.post('/', requirePermission('orders:create'), async (req, res) => {
  const data = createOrderInput.parse(req.body);
  const vehicle = await Vehicle.findById(data.vehicleId);
  if (!vehicle) return res.status(404).json({ error: 'Vehículo no encontrado' });

  const customer = await Customer.findById(vehicle.customerId);
  if (!customer) return res.status(404).json({ error: 'El vehículo no tiene un cliente válido asociado' });

  if (
    !vehicle.plate?.trim() ||
    !vehicle.vin?.trim() ||
    !vehicle.brand?.trim() ||
    !vehicle.model?.trim() ||
    !vehicle.year ||
    !vehicle.color?.trim()
  ) {
    return res.status(422).json({
      error: 'El vehículo debe contar con todos sus datos obligatorios (placa, VIN, marca, modelo, año y color) antes de abrir la orden.',
    });
  }

  if (data.assignedAdvisorId) {
    const advisorExists = await User.exists({ _id: data.assignedAdvisorId, status: 'ACTIVE' });
    if (!advisorExists) return res.status(404).json({ error: 'Asesor de servicio no encontrado' });
  }

  const item = await Order.create({
    vehicleId: vehicle.id,
    customerId: customer.id,
    folio: generateFolio(),
    status: 'RECEIVED',
    complaint: data.complaint,
    receivedById: toId(req.auth!.id),
    assignedAdvisorId: data.assignedAdvisorId ? toId(data.assignedAdvisorId) : undefined,
    reception: {
      ...data.reception,
      receivedAt: new Date(),
    },
  });

  await audit(req, 'CREATE', 'Order', item.id, undefined, {
    folio: item.folio,
    vehicleId: vehicle.id,
    customerId: customer.id,
    reception: item.reception,
  });

  await notifyOrderCustomer({
    orderId: item.id,
    event: 'ORDER_RECEIVED',
    eventTitle: 'Vehículo recibido en taller',
    summary: `Tu vehículo ingresó al taller con el folio ${item.folio}.`,
    highlights: [
      `Servicio: ${SERVICE_TYPE_LABELS[data.reception.serviceType] ?? data.reception.serviceType}`,
      `Kilometraje: ${data.reception.mileage.toLocaleString('es-MX')} km`,
      `Combustible: ${FUEL_LEVEL_LABELS[data.reception.fuelLevel] ?? data.reception.fuelLevel}`,
    ],
  });

  const populated = await findPopulatedOrder(item.id);
  return res.status(201).json(populated ? serializeOrder(populated) : item);
});

ordersRouter.patch('/:id/reception', requirePermission('orders:reception:update'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = updateReceptionInput.parse(req.body);
  const order = await Order.findById(req.params.id).select('-photos.data');
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  if (isOrderClosed(order.status)) {
    return res.status(422).json({ error: 'No se pueden editar datos de recepción en una orden cerrada' });
  }

  const before = {
    complaint: order.complaint,
    reception: order.toObject().reception,
  };

  order.complaint = data.complaint;
  order.set('reception', {
    ...data.reception,
    receivedAt: order.reception?.receivedAt ?? new Date(),
  });
  await order.save();

  await audit(req, 'UPDATE_RECEPTION', 'Order', order.id, before, {
    complaint: order.complaint,
    reception: order.reception,
  });

  const populated = await findPopulatedOrder(order.id);
  return res.json(populated ? serializeOrder(populated) : order);
});

ordersRouter.post('/:id/photos', async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = uploadOrderPhotoInput.parse(req.body);
  const neededPermission: Permission =
    data.stage === 'RECEPTION' ? 'orders:reception:update' : 'orders:diagnose';

  if (!hasAnyPermission(req, [neededPermission, 'orders:update'])) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  if (isOrderClosed(order.status)) {
    return res.status(422).json({ error: 'No se pueden adjuntar fotografías a una orden cerrada' });
  }

  if (
    data.checklistItemId &&
    !order.checklist.some(entry => String(entry._id) === data.checklistItemId)
  ) {
    return res.status(404).json({ error: 'Punto de checklist no encontrado en la orden' });
  }

  const buffer = Buffer.from(data.photo.data, 'base64');
  if (buffer.length > MAX_ORDER_PHOTO_BYTES) {
    return res.status(422).json({ error: 'Cada fotografía no debe superar 5 MB' });
  }

  const currentBytes = order.photos.reduce((sum, item) => sum + (item.size || 0), 0);
  if (currentBytes + buffer.length > MAX_TOTAL_ORDER_PHOTOS_BYTES) {
    return res.status(422).json({
      error: 'La orden alcanzó el límite total de 12 MB en fotografías adjuntas',
    });
  }

  order.photos.push({
    stage: data.stage,
    checklistItemId: data.checklistItemId,
    caption: data.caption,
    data: buffer,
    mimeType: data.photo.mimeType,
    size: buffer.length,
    uploadedById: toId(req.auth!.id),
  });

  await order.save();
  const createdPhoto = order.photos[order.photos.length - 1];

  await audit(req, 'UPLOAD_PHOTO', 'Order', order.id, undefined, {
    photoId: createdPhoto._id,
    stage: createdPhoto.stage,
    checklistItemId: createdPhoto.checklistItemId,
    size: createdPhoto.size,
  });

  return res.status(201).json({
    _id: createdPhoto._id,
    stage: createdPhoto.stage,
    checklistItemId: createdPhoto.checklistItemId,
    caption: createdPhoto.caption,
    mimeType: createdPhoto.mimeType,
    size: createdPhoto.size,
    createdAt: createdPhoto.createdAt,
  });
});

ordersRouter.delete('/:id/photos/:photoId', async (req, res) => {
  if (!isValidObjectId(req.params.id) || !isValidObjectId(req.params.photoId)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
  if (isOrderClosed(order.status)) {
    return res.status(422).json({ error: 'No se pueden eliminar fotografías de una orden cerrada' });
  }

  const photo = order.photos.id(req.params.photoId);
  if (!photo) return res.status(404).json({ error: 'Fotografía no encontrada' });

  const neededPermission: Permission =
    photo.stage === 'RECEPTION' ? 'orders:reception:update' : 'orders:diagnose';
  if (!hasAnyPermission(req, [neededPermission, 'orders:update'])) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const removedMeta = { photoId: photo._id, stage: photo.stage, caption: photo.caption };
  photo.deleteOne();
  await order.save();

  await audit(req, 'DELETE_PHOTO', 'Order', order.id, removedMeta);
  return res.json({ ok: true });
});

ordersRouter.post('/:id/handover', requirePermission('orders:assign'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = handoverOrderInput.parse(req.body);
  const order = await Order.findById(req.params.id).select('-photos.data');
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  if (isOrderClosed(order.status)) {
    return res.status(422).json({ error: 'No se puede reasignar una orden cerrada' });
  }

  const tech = await User.findById(data.assignedTechnicianId).select('role status firstName lastName name');
  if (!tech || tech.status !== 'ACTIVE') {
    return res.status(404).json({ error: 'Técnico responsable no encontrado o inactivo' });
  }

  if (data.assignedAdvisorId) {
    const advisorExists = await User.exists({ _id: data.assignedAdvisorId, status: 'ACTIVE' });
    if (!advisorExists) return res.status(404).json({ error: 'Asesor de servicio no encontrado' });
  }

  const before = {
    status: order.status,
    assignedTechnicianId: order.assignedTechnicianId,
    assignedAdvisorId: order.assignedAdvisorId,
    internalHandover: order.internalHandover,
  };

  order.set('assignedTechnicianId', toId(data.assignedTechnicianId));
  order.set(
    'assignedAdvisorId',
    toId(data.assignedAdvisorId ?? order.assignedAdvisorId ?? req.auth!.id),
  );
  order.set('internalHandover', {
    deliveredById: toId(req.auth!.id),
    receivedById: toId(data.assignedTechnicianId),
    at: new Date(),
    notes: data.notes,
  });

  if (order.status === 'RECEIVED') {
    order.status = 'DIAGNOSIS';
  }

  await order.save();
  await audit(req, 'INTERNAL_HANDOVER', 'Order', order.id, before, {
    status: order.status,
    assignedTechnicianId: order.assignedTechnicianId,
    assignedAdvisorId: order.assignedAdvisorId,
    internalHandover: order.internalHandover,
  });

  await notifyOrderCustomer({
    orderId: order.id,
    event: 'INTERNAL_HANDOVER',
    eventTitle: 'Vehículo en área de diagnóstico',
    summary: `Tu vehículo pasó al área de diagnóstico técnico bajo la responsabilidad de ${displayName(tech)}.`,
    highlights: data.notes ? [`Notas de entrega interna: ${data.notes}`] : undefined,
  });

  const populated = await findPopulatedOrder(order.id);
  return res.json(populated ? serializeOrder(populated) : order);
});

ordersRouter.put('/:id/checklist', requirePermission('orders:diagnose'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = updateChecklistInput.parse(req.body);
  const order = await Order.findById(req.params.id).select('-photos.data');
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  if (isOrderClosed(order.status)) {
    return res.status(422).json({ error: 'No se puede modificar el diagnóstico de una orden cerrada' });
  }

  const before = { diagnosis: order.diagnosis, checklistCount: order.checklist.length };

  order.diagnosis = data.diagnosis;
  order.set(
    'checklist',
    data.items.map(entry => ({
      _id: entry._id ? new Types.ObjectId(entry._id) : new Types.ObjectId(),
      category: entry.category,
      item: entry.item,
      status: entry.status,
      finding: entry.finding,
      recommendedService: entry.recommendedService,
      quantity: entry.quantity,
      laborCost: entry.laborCost,
      partsCost: entry.partsCost,
    })),
  );

  if (order.status === 'RECEIVED') {
    order.status = 'DIAGNOSIS';
  }

  await order.save();
  await audit(req, 'UPDATE_CHECKLIST', 'Order', order.id, before, {
    diagnosis: order.diagnosis,
    checklistCount: order.checklist.length,
  });

  const populated = await findPopulatedOrder(order.id);
  return res.json(populated ? serializeOrder(populated) : order);
});

ordersRouter.post('/:id/quotes', requirePermission('orders:diagnose'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const data = createQuoteVersionInput.parse(req.body);
  const order = await Order.findById(req.params.id).select('-photos.data');
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  if (isOrderClosed(order.status)) {
    return res.status(422).json({ error: 'No se pueden emitir cotizaciones para una orden cerrada' });
  }

  const derivedItems = data.items
    ? data.items.map(entry => ({
        checklistItemId: entry.checklistItemId,
        category: entry.category ?? '',
        description: entry.description,
        quantity: entry.quantity,
        unitLaborCost: entry.unitLaborCost,
        unitPartsCost: entry.unitPartsCost,
        subtotal: entry.quantity * (entry.unitLaborCost + entry.unitPartsCost),
      }))
    : order.checklist
        .filter(
          entry =>
            Boolean(entry.recommendedService?.trim()) ||
            entry.laborCost > 0 ||
            entry.partsCost > 0,
        )
        .map(entry => ({
          checklistItemId: String(entry._id),
          category: entry.category,
          description: entry.recommendedService?.trim() || `${entry.category}: ${entry.item}`,
          quantity: entry.quantity || 1,
          unitLaborCost: entry.laborCost || 0,
          unitPartsCost: entry.partsCost || 0,
          subtotal: (entry.quantity || 1) * ((entry.laborCost || 0) + (entry.partsCost || 0)),
        }));

  if (!derivedItems.length) {
    return res.status(422).json({
      error:
        'Agrega al menos un servicio recomendado con importe en el checklist para emitir la cotización.',
    });
  }

  const { subtotal, taxRate, taxAmount, total } = calculateQuoteTotals(derivedItems);
  const previous = order.quoteVersions.reduce<
    { version: number; total: number; items: Array<{ description: string; subtotal: number }> } | undefined
  >((latest, current) => (!latest || current.version > latest.version ? current : latest), undefined);

  const nextVersion = (previous?.version ?? 0) + 1;
  const changesSummary = buildQuoteChangesSummary(previous, derivedItems, total);

  for (const version of order.quoteVersions) {
    if (version.status === 'PENDING') {
      version.status = 'SUPERSEDED';
    }
  }

  order.quoteVersions.push({
    version: nextVersion,
    status: 'PENDING',
    items: derivedItems,
    subtotal,
    taxRate,
    taxAmount,
    total,
    notes: data.notes,
    changesSummary,
    createdById: toId(req.auth!.id),
    createdAt: new Date(),
  });

  order.quote = total;
  order.status = 'PENDING_AUTHORIZATION';
  order.set('authorization', {
    status: 'PENDING',
    version: nextVersion,
    at: new Date(),
  });

  await order.save();
  await audit(req, 'CREATE_QUOTE_VERSION', 'Order', order.id, undefined, {
    version: nextVersion,
    subtotal,
    taxRate,
    taxAmount,
    total,
    changesSummary,
  });

  const formatMoney = (amount: number) =>
    `$${amount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;

  await notifyOrderCustomer({
    orderId: order.id,
    event: 'QUOTE_ISSUED',
    eventTitle: `Diagnóstico y cotización v${nextVersion} disponibles`,
    summary: `Se generó la versión v${nextVersion} de la cotización derivada de la inspección técnica por un total de ${formatMoney(total)} (incluye 16% de IVA).`,
    highlights: [
      `Subtotal: ${formatMoney(subtotal)} · IVA (16%): ${formatMoney(taxAmount)} · Total: ${formatMoney(total)}`,
      changesSummary,
      ...(data.notes ? [`Notas del técnico: ${data.notes}`] : []),
      'Puedes autorizar o rechazar esta cotización desde tu portal de cliente.',
    ],
    includePdf: true,
  });

  const populated = await findPopulatedOrder(order.id);
  return res.status(201).json(populated ? serializeOrder(populated) : order);
});

ordersRouter.post('/:id/quotes/:version/respond', async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  const versionNumber = Number(req.params.version);
  if (!Number.isInteger(versionNumber) || versionNumber < 1) {
    return res.status(400).json({ error: 'Versión de cotización inválida' });
  }

  const data = respondQuoteInput.parse(req.body);
  const order = await Order.findById(req.params.id).select('-photos.data');
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  const isCustomer = req.auth!.role === 'CUSTOMER';
  if (isCustomer) {
    const customer = await Customer.findOne({ userId: req.auth!.id });
    if (!customer || extractId(order.customerId) !== customer.id) {
      return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
    }
  } else if (!hasAnyPermission(req, ['orders:authorize:record', 'orders:update'])) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  if (isOrderClosed(order.status)) {
    return res.status(422).json({ error: 'No se puede responder una cotización de una orden cerrada' });
  }

  const targetVersion = order.quoteVersions.find(v => v.version === versionNumber);
  if (!targetVersion) {
    return res.status(404).json({ error: 'Versión de cotización no encontrada' });
  }

  if (targetVersion.status !== 'PENDING') {
    return res.status(422).json({
      error: `La cotización v${versionNumber} ya no está pendiente de respuesta`,
    });
  }

  const now = new Date();
  const before = {
    status: order.status,
    authorization: order.authorization,
    versionStatus: targetVersion.status,
  };

  targetVersion.status = data.decision;
  Object.assign(targetVersion, {
    decision: {
      status: data.decision,
      at: now,
      decidedById: toId(req.auth!.id),
      decidedByRole: req.auth!.role,
      source: isCustomer ? 'CUSTOMER_PORTAL' : 'WORKSHOP_RECORDED',
      reason: data.reason || undefined,
    },
  });
  order.markModified?.('quoteVersions');

  order.set('authorization', {
    status: data.decision,
    version: versionNumber,
    at: now,
    reason: data.reason || undefined,
    decidedById: toId(req.auth!.id),
    decidedByRole: req.auth!.role,
  });

  order.status = data.decision === 'APPROVED' ? 'AUTHORIZED' : 'DIAGNOSIS';
  await order.save();

  await audit(
    req,
    data.decision === 'APPROVED' ? 'AUTHORIZE_QUOTE' : 'REJECT_QUOTE',
    'Order',
    order.id,
    before,
    {
      version: versionNumber,
      decision: data.decision,
      reason: data.reason,
      status: order.status,
    },
  );

  await notifyOrderCustomer({
    orderId: order.id,
    event: data.decision === 'APPROVED' ? 'QUOTE_APPROVED' : 'QUOTE_REJECTED',
    eventTitle:
      data.decision === 'APPROVED'
        ? `Cotización v${versionNumber} autorizada`
        : `Cotización v${versionNumber} rechazada`,
    summary:
      data.decision === 'APPROVED'
        ? `Se registró la autorización de la cotización v${versionNumber} por $${targetVersion.total.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN.`
        : `Se registró el rechazo de la cotización v${versionNumber}. El equipo técnico revisará los ajustes necesarios.`,
    highlights: data.reason ? [`Motivo registrado: ${data.reason}`] : undefined,
    includePdf: true,
  });

  const populated = await findPopulatedOrder(order.id);
  return res.json(populated ? serializeOrder(populated) : order);
});

ordersRouter.post('/:id/notify', async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }
  if (!hasAnyPermission(req, ['orders:diagnose', 'orders:assign', 'orders:deliver', 'orders:update'])) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const order = await Order.findById(req.params.id).select('_id folio status');
  if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

  await notifyOrderCustomer({
    orderId: order.id,
    event: 'MANUAL_REPORT',
    eventTitle: `Actualización e informe técnico (${ORDER_STATUS_LABELS[order.status] ?? order.status})`,
    summary: `Te compartimos el informe actualizado de tu orden ${order.folio} en formato PDF, incluyendo orden de trabajo, checklist técnico y estado de cotizaciones.`,
    includePdf: true,
  });

  await audit(req, 'SEND_REPORT_EMAIL', 'Order', order.id);
  const populated = await findPopulatedOrder(order.id);
  return res.json(populated ? serializeOrder(populated) : order);
});

ordersRouter.patch('/:id', async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido' });
  }

  if (
    !hasAnyPermission(req, [
      'orders:update',
      'orders:diagnose',
      'orders:assign',
      'orders:deliver',
      'orders:authorize:record',
    ])
  ) {
    return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
  }

  const data = updateOrderInput.parse(req.body);

  if (
    (data.status === 'READY_FOR_DELIVERY' || data.status === 'DELIVERED') &&
    !hasAnyPermission(req, ['orders:deliver', 'orders:update'])
  ) {
    return res.status(403).json({ error: 'No tienes permiso para entregar órdenes' });
  }

  if (
    (data.assignedTechnicianId !== undefined || data.assignedAdvisorId !== undefined) &&
    !hasAnyPermission(req, ['orders:assign', 'orders:update'])
  ) {
    return res.status(403).json({ error: 'No tienes permiso para asignar responsables' });
  }

  if (
    (data.diagnosis !== undefined || data.quote !== undefined) &&
    !hasAnyPermission(req, ['orders:diagnose', 'orders:update'])
  ) {
    return res.status(403).json({ error: 'No tienes permiso para editar diagnóstico o cotización' });
  }

  if (
    data.authorizationStatus !== undefined &&
    !hasAnyPermission(req, ['orders:authorize:record', 'orders:update'])
  ) {
    return res.status(403).json({ error: 'No tienes permiso para registrar autorizaciones' });
  }

  const item = await Order.findById(req.params.id).select('-photos.data');
  if (!item) return res.status(404).json({ error: 'Orden no encontrada' });

  if (data.assignedTechnicianId) {
    const techExists = await User.exists({ _id: data.assignedTechnicianId });
    if (!techExists) return res.status(404).json({ error: 'Técnico no encontrado' });
  }
  if (data.assignedAdvisorId) {
    const advisorExists = await User.exists({ _id: data.assignedAdvisorId });
    if (!advisorExists) return res.status(404).json({ error: 'Asesor no encontrado' });
  }

  const before = item.toObject();
  const previousStatus = item.status;

  if (data.status) item.status = data.status;
  if (data.diagnosis !== undefined) item.diagnosis = data.diagnosis;
  if (data.quote !== undefined) item.quote = data.quote;
  if (data.authorizationStatus) {
    item.set('authorization', {
      ...item.authorization,
      status: data.authorizationStatus,
      at: new Date(),
      decidedById: toId(req.auth!.id),
      decidedByRole: req.auth!.role,
    });
  }
  if (data.assignedTechnicianId !== undefined) {
    item.set('assignedTechnicianId', data.assignedTechnicianId);
  }
  if (data.assignedAdvisorId !== undefined) {
    item.set('assignedAdvisorId', data.assignedAdvisorId);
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

  if (
    data.status &&
    data.status !== previousStatus &&
    ['IN_REPAIR', 'PENDING_PARTS', 'READY_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(
      data.status,
    )
  ) {
    await notifyOrderCustomer({
      orderId: item.id,
      event: `STATUS_${data.status}`,
      eventTitle: `Actualización de orden: ${ORDER_STATUS_LABELS[data.status] ?? data.status}`,
      summary: `El estado de tu orden ${item.folio} cambió a "${ORDER_STATUS_LABELS[data.status] ?? data.status}".`,
      includePdf: data.status === 'READY_FOR_DELIVERY' || data.status === 'DELIVERED',
    });
  }

  const populated = await findPopulatedOrder(item.id);
  return res.json(populated ? serializeOrder(populated) : item);
});
