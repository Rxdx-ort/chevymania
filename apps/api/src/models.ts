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

export const SERVICE_TYPES = [
  'PREVENTIVE',
  'CORRECTIVE',
  'DIAGNOSIS',
  'ELECTRICAL',
  'BRAKES_SUSPENSION',
  'OTHER',
] as const;

export const FUEL_LEVELS = [
  'EMPTY',
  'QUARTER',
  'HALF',
  'THREE_QUARTERS',
  'FULL',
] as const;

export const CHECKLIST_ITEM_STATUSES = [
  'OK',
  'OBSERVATION',
  'ATTENTION',
  'CRITICAL',
] as const;

export const QUOTE_VERSION_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SUPERSEDED',
] as const;

export const ORDER_PHOTO_STAGES = ['RECEPTION', 'DIAGNOSIS'] as const;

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
      rfc: { type: String, required: true, uppercase: true, trim: true },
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
      photo: { data: Buffer, mimeType: String, size: Number },
    },
    base,
  ),
);

const orderPhotoSchema = new Schema(
  {
    stage: { type: String, enum: ORDER_PHOTO_STAGES, required: true },
    checklistItemId: { type: String, trim: true },
    caption: { type: String, trim: true, default: '' },
    data: { type: Buffer, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedById: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const checklistItemSchema = new Schema(
  {
    category: { type: String, required: true, trim: true },
    item: { type: String, required: true, trim: true },
    status: { type: String, enum: CHECKLIST_ITEM_STATUSES, default: 'OK' },
    finding: { type: String, trim: true, default: '' },
    recommendedService: { type: String, trim: true, default: '' },
    quantity: { type: Number, min: 1, default: 1 },
    laborCost: { type: Number, min: 0, default: 0 },
    partsCost: { type: Number, min: 0, default: 0 },
  },
  { _id: true },
);

const quoteLineItemSchema = new Schema(
  {
    checklistItemId: { type: String, trim: true },
    category: { type: String, trim: true, default: '' },
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, min: 1, default: 1 },
    unitLaborCost: { type: Number, min: 0, default: 0 },
    unitPartsCost: { type: Number, min: 0, default: 0 },
    subtotal: { type: Number, min: 0, required: true },
  },
  { _id: false },
);

const quoteVersionSchema = new Schema(
  {
    version: { type: Number, required: true, min: 1 },
    status: { type: String, enum: QUOTE_VERSION_STATUSES, default: 'PENDING' },
    items: { type: [quoteLineItemSchema], default: [] },
    subtotal: { type: Number, min: 0, default: 0 },
    taxRate: { type: Number, min: 0, default: 0.16 },
    taxAmount: { type: Number, min: 0, default: 0 },
    total: { type: Number, min: 0, required: true },
    notes: { type: String, trim: true, default: '' },
    changesSummary: { type: String, trim: true, default: '' },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now },
    decision: {
      status: { type: String, enum: ['APPROVED', 'REJECTED'] },
      at: Date,
      decidedById: { type: Schema.Types.ObjectId, ref: 'User' },
      decidedByRole: String,
      source: { type: String, enum: ['CUSTOMER_PORTAL', 'WORKSHOP_RECORDED'] },
      reason: { type: String, trim: true },
    },
  },
  { _id: false },
);

const notificationLogSchema = new Schema(
  {
    event: { type: String, required: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    sentAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['SENT', 'FAILED'], required: true },
    error: String,
  },
  { _id: false },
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
        version: { type: Number, min: 1 },
        at: Date,
        reason: String,
        decidedById: { type: Schema.Types.ObjectId, ref: 'User' },
        decidedByRole: String,
      },
      receivedById: { type: Schema.Types.ObjectId, ref: 'User' },
      assignedAdvisorId: { type: Schema.Types.ObjectId, ref: 'User' },
      assignedTechnicianId: { type: Schema.Types.ObjectId, ref: 'User' },
      reception: {
        serviceType: { type: String, enum: SERVICE_TYPES, default: 'CORRECTIVE' },
        mileage: { type: Number, min: 0, default: 0 },
        fuelLevel: { type: String, enum: FUEL_LEVELS, default: 'HALF' },
        vehicleCondition: { type: String, trim: true, default: '' },
        accessories: { type: String, trim: true, default: '' },
        notes: { type: String, trim: true, default: '' },
        receivedAt: { type: Date, default: Date.now },
        billing: {
          required: { type: Boolean, default: false },
          rfc: { type: String, uppercase: true, trim: true, default: '' },
          businessName: { type: String, trim: true, default: '' },
          cfdiUse: { type: String, trim: true, default: '' },
          reference: { type: String, trim: true, default: '' },
        },
      },
      internalHandover: {
        deliveredById: { type: Schema.Types.ObjectId, ref: 'User' },
        receivedById: { type: Schema.Types.ObjectId, ref: 'User' },
        at: Date,
        notes: { type: String, trim: true, default: '' },
      },
      checklist: { type: [checklistItemSchema], default: [] },
      quoteVersions: { type: [quoteVersionSchema], default: [] },
      photos: { type: [orderPhotoSchema], default: [] },
      notificationsLog: { type: [notificationLogSchema], default: [] },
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

export const AuthChallenge = model(
  'AuthChallenge',
  new Schema(
    {
      userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      codeHash: { type: String, required: true },
      expiresAt: { type: Date, required: true, index: true },
      attempts: { type: Number, default: 0 },
      maxAttempts: { type: Number, default: 5 },
      consumedAt: Date,
      lastSentAt: { type: Date, required: true },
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
