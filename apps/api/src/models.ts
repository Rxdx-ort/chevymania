import { Schema, Types, model } from 'mongoose';

const base = { timestamps: true };

// CUSTOMER is retained for the existing customer portal.
export type Role =
  | 'OWNER'
  | 'ADMIN'
  | 'RECEPTIONIST'
  | 'GUEST'
  | 'CUSTOMER'
  | 'ADVISOR'
  | 'TECHNICIAN'
  | 'INVENTORY';

export type UserStatus = 'ACTIVE' | 'INACTIVE';

export const ROLES: readonly Role[] = [
  'OWNER',
  'ADMIN',
  'RECEPTIONIST',
  'GUEST',
  'CUSTOMER',
  'ADVISOR',
  'TECHNICIAN',
  'INVENTORY',
];

export const ORDER_STATUSES = [
  'RECEIVED',
  'DIAGNOSIS',
  'PENDING_AUTHORIZATION',
  'AUTHORIZED',
  'PENDING_PARTS',
  'IN_REPAIR',
  'PENDING_VALIDATION',
  'READY_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

export const CLOSED_ORDER_STATUSES = ['DELIVERED', 'CANCELLED'] as const;

export const AUTHORIZATION_STATUSES = [
  'NOT_REQUESTED',
  'PENDING',
  'APPROVED',
  'REJECTED',
] as const;

export const User = model(
  'User',
  new Schema(
    {
      name: { type: String, trim: true },
      firstName: { type: String, trim: true },
      lastName: { type: String, trim: true, default: '' },
      email: { type: String, required: true, unique: true, lowercase: true, trim: true },
      passwordHash: { type: String, required: true, select: false },
      role: { type: String, enum: ROLES, required: true },
      status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
      statusCode: { type: Number, enum: [1, 2, 3], default: 1 },
      active: { type: Boolean, default: true },
      lastLoginAt: Date,
      createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    },
    base,
  ),
);

export const Customer = model(
  'Customer',
  new Schema(
    {
      userId: { type: Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      email: { type: String, required: true, lowercase: true, trim: true },
    },
    base,
  ),
);

export const Vehicle = model(
  'Vehicle',
  new Schema(
    {
      customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
      plate: { type: String, required: true, uppercase: true, trim: true },
      vin: { type: String, required: true, trim: true, uppercase: true },
      brand: { type: String, required: true, trim: true },
      model: { type: String, required: true, trim: true },
      year: { type: Number, required: true, min: 1886 },
      color: { type: String, required: true, trim: true },
    },
    base,
  ),
);

export const Order = model(
  'Order',
  new Schema(
    {
      vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
      customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
      folio: { type: String, required: true, unique: true },
      status: { type: String, enum: ORDER_STATUSES, default: 'RECEIVED' },
      complaint: { type: String, required: true },
      diagnosis: String,
      quote: { type: Number, min: 0 },
      authorization: {
        status: { type: String, enum: AUTHORIZATION_STATUSES, default: 'NOT_REQUESTED' },
        at: Date,
      },
      assignedTechnicianId: { type: Schema.Types.ObjectId, ref: 'User' },
      vehicleSnapshot: {
        plate: String,
        vin: String,
        brand: String,
        model: String,
        year: Number,
        color: String,
      },
    },
    base,
  ),
);

export const AuditLog = model(
  'AuditLog',
  new Schema(
    {
      actorId: { type: Schema.Types.ObjectId, ref: 'User' },
      action: { type: String, required: true },
      entity: { type: String, required: true },
      entityId: { type: String, required: true },
      before: Schema.Types.Mixed,
      after: Schema.Types.Mixed,
      ip: String,
    },
    { timestamps: { createdAt: true, updatedAt: false } },
  ),
);

export const SystemRole = model(
  'SystemRole',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      normalizedName: { type: String, required: true, unique: true },
      status: { type: Number, enum: [1, 2, 3], default: 1 },
      softDeleted: { type: Boolean, default: false },
    },
    base,
  ),
);

export const Workshop = model(
  'Workshop',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      rfc: { type: String, required: true, uppercase: true, trim: true, unique: true },
      email: { type: String, required: true, lowercase: true, trim: true },
      street: { type: String, required: true, trim: true },
      number: { type: String, required: true, trim: true },
      colony: { type: String, required: true, trim: true },
      postalCode: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      municipality: { type: String, required: true, trim: true },
      photo: { data: Buffer, mimeType: String, size: Number },
    },
    base,
  ),
);

export const toId = (value: unknown): Types.ObjectId => new Types.ObjectId(String(value));
