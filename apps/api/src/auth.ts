import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import type { Role } from './models.js';

export type Permission =
  | 'users:create'
  | 'users:read'
  | 'users:update'
  | 'users:disable'
  | 'customers:create'
  | 'customers:read'
  | 'customers:update'
  | 'vehicles:create'
  | 'vehicles:read'
  | 'vehicles:update'
  | 'orders:create'
  | 'orders:read'
  | 'orders:update'
  | 'orders:reception:update'
  | 'orders:assign'
  | 'orders:diagnose'
  | 'orders:authorize:record'
  | 'orders:deliver'
  | 'roles:read'
  | 'roles:create'
  | 'roles:update'
  | 'workshops:read'
  | 'workshops:create'
  | 'audit:read';

const allPermissions: Permission[] = [
  'users:create',
  'users:read',
  'users:update',
  'users:disable',
  'customers:create',
  'customers:read',
  'customers:update',
  'vehicles:create',
  'vehicles:read',
  'vehicles:update',
  'orders:create',
  'orders:read',
  'orders:update',
  'orders:reception:update',
  'orders:assign',
  'orders:diagnose',
  'orders:authorize:record',
  'orders:deliver',
  'roles:read',
  'roles:create',
  'roles:update',
  'workshops:read',
  'workshops:create',
  'audit:read',
];

const catalogPermissions: Permission[] = [
  'customers:create',
  'customers:read',
  'customers:update',
  'vehicles:create',
  'vehicles:read',
  'vehicles:update',
];

const allOrderPermissions: Permission[] = [
  'orders:create',
  'orders:read',
  'orders:update',
  'orders:reception:update',
  'orders:assign',
  'orders:diagnose',
  'orders:authorize:record',
  'orders:deliver',
];

const permissionsByRole: Record<Role, Permission[]> = {
  OWNER: allPermissions,
  ADMIN: [
    ...catalogPermissions,
    ...allOrderPermissions,
    'roles:read',
    'roles:create',
    'roles:update',
    'workshops:read',
    'workshops:create',
    'audit:read',
  ],
  RECEPTIONIST: [
    ...catalogPermissions,
    'orders:create',
    'orders:read',
    'orders:reception:update',
    'workshops:read',
    'workshops:create',
  ],
  GUEST: [],
  CUSTOMER: [],
  ADVISOR: [
    ...catalogPermissions,
    'orders:read',
    'orders:reception:update',
    'orders:assign',
    'orders:authorize:record',
    'orders:deliver',
  ],
  TECHNICIAN: [
    'customers:read',
    'vehicles:read',
    'orders:read',
    'orders:diagnose',
    'orders:authorize:record',
  ],
  INVENTORY: [],
};

export const displayName = (user: {
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
}): string => `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.name || '';

export const permissionsFor = (role: Role): Permission[] => permissionsByRole[role] ?? [];

export function signToken(user: {
  _id: unknown;
  role: Role;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
}): string {
  return jwt.sign(
    { role: user.role, name: displayName(user), permissions: permissionsFor(user.role) },
    config.JWT_SECRET,
    { subject: String(user._id), expiresIn: '8h' },
  );
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const raw = req.header('authorization');
  if (!raw?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Autenticación requerida' });
  }
  try {
    const decoded = jwt.verify(raw.slice(7), config.JWT_SECRET) as jwt.JwtPayload;
    if (!decoded.sub || !decoded.role) throw new Error('Invalid token payload');
    req.auth = { id: decoded.sub, role: decoded.role as Role, name: String(decoded.name ?? '') };
    return next();
  } catch {
    return res.status(401).json({ error: 'Sesión inválida o expirada' });
  }
}

export const allow =
  (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
    }
    return next();
  };

export const requirePermission =
  (...needed: Permission[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth || !needed.every(p => permissionsFor(req.auth!.role).includes(p))) {
      return res.status(403).json({ error: 'No tienes permiso para realizar esta acción' });
    }
    return next();
  };
