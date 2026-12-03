import type { AuthorizationStatus } from '../orderMeta';

export type StaffMember = {
  _id: string;
  name: string;
  email: string;
  role: string;
};

export type VehicleOption = {
  _id: string;
  plate: string;
  vin: string;
  brand: string;
  model: string;
  year: number;
  color: string;
  customerId?: { _id: string; name: string };
};

export type ReceptionBilling = {
  required: boolean;
  rfc: string;
  businessName: string;
  cfdiUse: string;
  reference: string;
};

export type ReceptionData = {
  serviceType: string;
  mileage: number;
  fuelLevel: string;
  vehicleCondition: string;
  accessories: string;
  notes: string;
  receivedAt?: string;
  billing: ReceptionBilling;
};

export type ChecklistItem = {
  _id?: string;
  category: string;
  item: string;
  status: 'OK' | 'OBSERVATION' | 'ATTENTION' | 'CRITICAL';
  finding: string;
  recommendedService: string;
  quantity: number;
  laborCost: number;
  partsCost: number;
};

export type QuoteLineItem = {
  checklistItemId?: string;
  category?: string;
  description: string;
  quantity: number;
  unitLaborCost: number;
  unitPartsCost: number;
  subtotal: number;
};

export type QuoteVersion = {
  version: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';
  items: QuoteLineItem[];
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  total: number;
  notes: string;
  changesSummary: string;
  createdById?: { _id: string; firstName?: string; lastName?: string; name?: string };
  createdAt: string;
  decision?: {
    status: 'APPROVED' | 'REJECTED';
    at: string;
    decidedById?: { _id: string; firstName?: string; lastName?: string; name?: string };
    decidedByRole?: string;
    source?: string;
    reason?: string;
  };
};

export type OrderPhotoMeta = {
  _id: string;
  stage: 'RECEPTION' | 'DIAGNOSIS';
  checklistItemId?: string;
  caption?: string;
  mimeType: string;
  size: number;
  createdAt: string;
};

export type NotificationLog = {
  event: string;
  to: string;
  subject: string;
  sentAt: string;
  status: 'SENT' | 'FAILED';
  error?: string;
};

export type ActorSummary = {
  _id: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  email?: string;
  role?: string;
};

export type OrderDetail = {
  _id: string;
  folio: string;
  status: string;
  complaint: string;
  diagnosis?: string;
  quote?: number;
  createdAt: string;
  authorization: {
    status: AuthorizationStatus;
    version?: number;
    at?: string;
    reason?: string;
  };
  customerId?: { _id: string; name: string; phone: string; email: string };
  vehicleId?: {
    _id?: string;
    plate: string;
    vin?: string;
    brand: string;
    model: string;
    year: number;
    color?: string;
  };
  receivedById?: ActorSummary;
  assignedAdvisorId?: ActorSummary;
  assignedTechnicianId?: ActorSummary;
  reception?: ReceptionData;
  internalHandover?: {
    deliveredById?: ActorSummary;
    receivedById?: ActorSummary;
    at?: string;
    notes?: string;
  };
  checklist?: ChecklistItem[];
  quoteVersions?: QuoteVersion[];
  photos?: OrderPhotoMeta[];
  notificationsLog?: NotificationLog[];
};

export function actorLabel(actor?: ActorSummary | null): string {
  if (!actor) return '—';
  const full = `${actor.firstName ?? ''} ${actor.lastName ?? ''}`.trim();
  return full || actor.name || actor.email || '—';
}
