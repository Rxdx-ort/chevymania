export type OrderStatus =
  | 'RECEIVED'
  | 'DIAGNOSIS'
  | 'PENDING_AUTHORIZATION'
  | 'AUTHORIZED'
  | 'PENDING_PARTS'
  | 'IN_REPAIR'
  | 'PENDING_VALIDATION'
  | 'READY_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type AuthorizationStatus = 'NOT_REQUESTED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; color: string }> = {
  RECEIVED: { label: 'Recibido', color: 'secondary' },
  DIAGNOSIS: { label: 'Diagnóstico', color: 'info' },
  PENDING_AUTHORIZATION: { label: 'Por autorizar', color: 'warning' },
  AUTHORIZED: { label: 'Autorizado', color: 'primary' },
  PENDING_PARTS: { label: 'Refacciones', color: 'warning' },
  IN_REPAIR: { label: 'En reparación', color: 'primary' },
  PENDING_VALIDATION: { label: 'Validación', color: 'info' },
  READY_FOR_DELIVERY: { label: 'Lista p/ entrega', color: 'success' },
  DELIVERED: { label: 'Entregada', color: 'success' },
  CANCELLED: { label: 'Cancelada', color: 'error' },
};

export const AUTH_STATUS_META: Record<AuthorizationStatus, { label: string; color: string }> = {
  NOT_REQUESTED: { label: 'Sin solicitar', color: 'secondary' },
  PENDING: { label: 'Pendiente', color: 'warning' },
  APPROVED: { label: 'Aprobada', color: 'success' },
  REJECTED: { label: 'Rechazada', color: 'error' },
};

export function orderStatusLabel(status: string): string {
  return ORDER_STATUS_META[status as OrderStatus]?.label ?? status;
}

export function orderStatusColor(status: string): string {
  return ORDER_STATUS_META[status as OrderStatus]?.color ?? 'secondary';
}

export function authStatusLabel(status?: string): string {
  if (!status) return 'Sin solicitar';
  return AUTH_STATUS_META[status as AuthorizationStatus]?.label ?? status;
}

export function authStatusColor(status?: string): string {
  if (!status) return 'secondary';
  return AUTH_STATUS_META[status as AuthorizationStatus]?.color ?? 'secondary';
}

export function formatCurrency(amount?: number): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(amount);
}
