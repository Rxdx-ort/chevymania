import { z } from 'zod';
import { AUTHORIZATION_STATUSES, ORDER_STATUSES } from './models.js';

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

export const customerInput = z.object({
  name: requiredText(2, 120),
  phone: requiredText(7, 30),
  email: z.string().trim().email(),
});

export const vehicleInput = z.object({
  customerId: z.string().regex(objectIdPattern),
  plate: requiredText(3, 12),
  vin: requiredText(11, 30),
  brand: requiredText(2, 60),
  model: requiredText(1, 60),
  year: z.number().int().min(1886).max(new Date().getFullYear() + 1),
  color: requiredText(2, 50),
});

export const createOrderInput = z.object({
  vehicleId: z.string().regex(objectIdPattern),
  complaint: requiredText(5, 1000),
});

export const updateOrderInput = z
  .object({
    status: z.enum(ORDER_STATUSES).optional(),
    diagnosis: z.string().max(3000).optional(),
    quote: z.number().min(0).optional(),
    authorizationStatus: z.enum(AUTHORIZATION_STATUSES).optional(),
    assignedTechnicianId: z.string().regex(objectIdPattern).nullable().optional(),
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
  rfc: z
    .string()
    .trim()
    .regex(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i, 'RFC inválido'),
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
  photo: z.object({
    data: z.string().min(1),
    mimeType: z.string().startsWith('image/'),
  }),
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
