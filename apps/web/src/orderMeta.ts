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
    maximumFractionDigits: 2,
  }).format(amount);
}

export const SERVICE_TYPE_OPTIONS = [
  { value: 'PREVENTIVE', title: 'Mantenimiento preventivo' },
  { value: 'CORRECTIVE', title: 'Reparación correctiva' },
  { value: 'DIAGNOSIS', title: 'Diagnóstico especializado' },
  { value: 'ELECTRICAL', title: 'Sistema eléctrico' },
  { value: 'BRAKES_SUSPENSION', title: 'Frenos y suspensión' },
  { value: 'OTHER', title: 'Otro servicio' },
] as const;

export const FUEL_LEVEL_OPTIONS = [
  { value: 'EMPTY', title: 'Vacío (E)' },
  { value: 'QUARTER', title: '1/4 de tanque' },
  { value: 'HALF', title: '1/2 tanque' },
  { value: 'THREE_QUARTERS', title: '3/4 de tanque' },
  { value: 'FULL', title: 'Lleno (F)' },
] as const;

export const CHECKLIST_STATUS_OPTIONS = [
  { value: 'OK', title: 'Correcto', color: 'success' },
  { value: 'OBSERVATION', title: 'Observación', color: 'info' },
  { value: 'ATTENTION', title: 'Requiere atención', color: 'warning' },
  { value: 'CRITICAL', title: 'Crítico', color: 'error' },
] as const;

export const QUOTE_STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pendiente', color: 'warning' },
  APPROVED: { label: 'Autorizada', color: 'success' },
  REJECTED: { label: 'Rechazada', color: 'error' },
  SUPERSEDED: { label: 'Reemplazada', color: 'secondary' },
};

export function serviceTypeLabel(value?: string): string {
  return SERVICE_TYPE_OPTIONS.find(item => item.value === value)?.title ?? value ?? '—';
}

export function fuelLevelLabel(value?: string): string {
  return FUEL_LEVEL_OPTIONS.find(item => item.value === value)?.title ?? value ?? '—';
}

export function checklistStatusMeta(value?: string): { label: string; color: string } {
  const found = CHECKLIST_STATUS_OPTIONS.find(item => item.value === value);
  return found ? { label: found.title, color: found.color } : { label: value ?? '—', color: 'secondary' };
}

export function quoteStatusLabel(value?: string): string {
  return QUOTE_STATUS_META[value ?? '']?.label ?? value ?? '—';
}

export function quoteStatusColor(value?: string): string {
  return QUOTE_STATUS_META[value ?? '']?.color ?? 'secondary';
}
