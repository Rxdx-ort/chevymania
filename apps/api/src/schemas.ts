import { z } from 'zod';
import {
  AUTHORIZATION_STATUSES,
  CHECKLIST_ITEM_STATUSES,
  FUEL_LEVELS,
  ORDER_PHOTO_STAGES,
  ORDER_STATUSES,
  SERVICE_TYPES,
} from './models.js';

export const objectIdPattern = /^[a-f\d]{24}$/i;

export const requiredText = (min: number, max: number) => z.string().trim().min(min).max(max);

export const assignableUserRoles = [
  'ADMIN',
  'RECEPTIONIST',
  'ADVISOR',
  'TECHNICIAN',
  'INVENTORY',
] as const;

export const registerInput = z.object({
  firstName: requiredText(2, 80),
  lastName: requiredText(1, 80),
  email: z.string().trim().email(),
  password: z.string().min(8),
});

export const loginInput = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
});

export const verifyTwoFactorInput = z.object({
  challengeToken: z.string().min(10),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'El código de verificación debe tener 6 dígitos'),
});

export const resendTwoFactorInput = z.object({
  challengeToken: z.string().min(10),
});

export const createUserInput = z.object({
  firstName: requiredText(2, 80),
  lastName: requiredText(1, 80),
  email: z.string().trim().email(),
  password: z.string().min(8),
  role: z.enum(assignableUserRoles),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const updateUserInput = z
  .object({
    firstName: requiredText(2, 80).optional(),
    lastName: requiredText(1, 80).optional(),
    email: z.string().trim().email().optional(),
    role: z.enum(assignableUserRoles).optional(),
  })
  .refine(value => Object.keys(value).length > 0);

export const updateUserStatusInput = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

export const rfcRegex = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i;

export const rfcSchema = z.string().trim().regex(rfcRegex, 'RFC inválido');

export const imagePayloadSchema = z.object({
  data: z.string().min(1),
  mimeType: z.string().startsWith('image/'),
});

export const customerInput = z.object({
  name: requiredText(2, 120),
  phone: requiredText(7, 30),
  email: z.string().trim().email(),
  rfc: rfcSchema,
});

const vehicleBaseFields = {
  customerId: z.string().regex(objectIdPattern),
  plate: requiredText(3, 12),
  vin: requiredText(11, 30),
  brand: requiredText(2, 60),
  model: requiredText(1, 60),
  year: z.number().int().min(1886).max(new Date().getFullYear() + 1),
  color: requiredText(2, 50),
};

export const vehicleInput = z.object({
  ...vehicleBaseFields,
  photo: imagePayloadSchema,
});

export const updateVehicleInput = z.object({
  ...vehicleBaseFields,
  photo: imagePayloadSchema.optional(),
});

export const receptionBillingInput = z
  .object({
    required: z.boolean().default(false),
    rfc: z.string().trim().max(13).optional().default(''),
    businessName: z.string().trim().max(160).optional().default(''),
    cfdiUse: z.string().trim().max(80).optional().default(''),
    reference: z.string().trim().max(80).optional().default(''),
  })
  .superRefine((billing, ctx) => {
    if (billing.required && !billing.rfc.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rfc'],
        message: 'El RFC es obligatorio cuando se solicita factura',
      });
    }
    if (billing.required && billing.rfc.trim() && !rfcRegex.test(billing.rfc.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rfc'],
        message: 'RFC de facturación inválido',
      });
    }
  });

export const receptionInput = z.object({
  serviceType: z.enum(SERVICE_TYPES),
  mileage: z.number().min(0).max(2_000_000),
  fuelLevel: z.enum(FUEL_LEVELS),
  vehicleCondition: requiredText(3, 1500),
  accessories: z.string().trim().max(1000).optional().default(''),
  notes: z.string().trim().max(1500).optional().default(''),
  billing: receptionBillingInput.optional().default({ required: false, rfc: '', businessName: '', cfdiUse: '', reference: '' }),
});

export const createOrderInput = z.object({
  vehicleId: z.string().regex(objectIdPattern),
  complaint: requiredText(5, 1000),
  reception: receptionInput,
  assignedAdvisorId: z.string().regex(objectIdPattern).optional(),
});

export const updateReceptionInput = z.object({
  complaint: requiredText(5, 1000),
  reception: receptionInput,
});

export const uploadOrderPhotoInput = z.object({
  stage: z.enum(ORDER_PHOTO_STAGES),
  checklistItemId: z.string().regex(objectIdPattern).optional(),
  caption: z.string().trim().max(240).optional().default(''),
  photo: imagePayloadSchema,
});

export const handoverOrderInput = z.object({
  assignedTechnicianId: z.string().regex(objectIdPattern),
  assignedAdvisorId: z.string().regex(objectIdPattern).optional(),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const checklistItemInput = z.object({
  _id: z.string().regex(objectIdPattern).optional(),
  category: requiredText(2, 80),
  item: requiredText(2, 160),
  status: z.enum(CHECKLIST_ITEM_STATUSES),
  finding: z.string().trim().max(1000).optional().default(''),
  recommendedService: z.string().trim().max(500).optional().default(''),
  quantity: z.number().int().min(1).max(100).default(1),
  laborCost: z.number().min(0).max(1_000_000).default(0),
  partsCost: z.number().min(0).max(1_000_000).default(0),
});

export const updateChecklistInput = z.object({
  diagnosis: z.string().trim().max(3000).optional().default(''),
  items: z.array(checklistItemInput).min(1).max(80),
});

export const quoteLineInput = z.object({
  checklistItemId: z.string().trim().optional(),
  category: z.string().trim().max(80).optional().default(''),
  description: requiredText(2, 500),
  quantity: z.number().int().min(1).max(100).default(1),
  unitLaborCost: z.number().min(0).max(1_000_000).default(0),
  unitPartsCost: z.number().min(0).max(1_000_000).default(0),
});

export const createQuoteVersionInput = z.object({
  notes: z.string().trim().max(1500).optional().default(''),
  items: z.array(quoteLineInput).min(1).max(80).optional(),
});

export const respondQuoteInput = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    reason: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'REJECTED' && data.reason.trim().length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Indica el motivo del rechazo (mínimo 3 caracteres)',
      });
    }
  });

export const updateOrderInput = z
  .object({
    status: z.enum(ORDER_STATUSES).optional(),
    diagnosis: z.string().max(3000).optional(),
    quote: z.number().min(0).optional(),
    authorizationStatus: z.enum(AUTHORIZATION_STATUSES).optional(),
    assignedTechnicianId: z.string().regex(objectIdPattern).nullable().optional(),
    assignedAdvisorId: z.string().regex(objectIdPattern).nullable().optional(),
  })
  .refine(value => Object.keys(value).length > 0);

export const createRoleInput = z.object({
  name: requiredText(2, 60),
});

export const updateRoleStatusInput = z.object({
  status: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

export const createWorkshopInput = z.object({
  name: requiredText(2, 120),
  rfc: rfcSchema,
  email: z.string().trim().email(),
  street: requiredText(1, 120),
  number: requiredText(1, 30),
  colony: requiredText(1, 120),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}$/),
  state: requiredText(1, 100),
  municipality: requiredText(1, 100),
  photo: imagePayloadSchema,
});

export function buildVehicleSnapshot(vehicle: {
  plate: string;
  vin: string;
  brand: string;
  model: string;
  year: number;
  color: string;
}) {
  return {
    plate: vehicle.plate,
    vin: vehicle.vin,
    brand: vehicle.brand,
    model: vehicle.model,
    year: vehicle.year,
    color: vehicle.color,
  };
}
