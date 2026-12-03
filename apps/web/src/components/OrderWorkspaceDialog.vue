<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { api, errorMessage } from '../api';
import { auth } from '../auth';
import ConfirmEditDialog from './ConfirmEditDialog.vue';
import {
  authStatusColor,
  authStatusLabel,
  CHECKLIST_STATUS_OPTIONS,
  checklistStatusMeta,
  formatCurrency,
  FUEL_LEVEL_OPTIONS,
  fuelLevelLabel,
  orderStatusColor,
  orderStatusLabel,
  quoteStatusColor,
  quoteStatusLabel,
  SERVICE_TYPE_OPTIONS,
  serviceTypeLabel,
} from '../orderMeta';
import {
  actorLabel,
  type ChecklistItem,
  type OrderDetail,
  type ReceptionData,
  type StaffMember,
} from '../types/order';

const props = defineProps<{
  modelValue: boolean;
  order: OrderDetail | null;
  staff: StaffMember[];
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'updated', order: OrderDetail): void;
  (e: 'notify', message: string): void;
}>();

const activeTab = ref('reception');
const busy = ref(false);
const localError = ref('');
const confirmReceptionDialog = ref(false);

// Reception editor state
const receptionComplaint = ref('');
const receptionForm = ref<ReceptionData>({
  serviceType: 'CORRECTIVE',
  mileage: 0,
  fuelLevel: 'HALF',
  vehicleCondition: '',
  accessories: '',
  notes: '',
  billing: { required: false, rfc: '', businessName: '', cfdiUse: '', reference: '' },
});

// Photo upload & blob cache
const photoUrls = ref<Record<string, string>>({});
const receptionPhotoFile = ref<File | null>(null);
const receptionPhotoCaption = ref('');
const diagnosisPhotoFile = ref<File | null>(null);
const diagnosisPhotoCaption = ref('');
const diagnosisPhotoChecklistId = ref<string | null>(null);

// Handover & status
const handoverTechId = ref('');
const handoverAdvisorId = ref('');
const handoverNotes = ref('');
const nextStatus = ref('');

// Checklist & Quote
const diagnosisText = ref('');
const checklistRows = ref<ChecklistItem[]>([]);
const quoteNotes = ref('');

// Authorization response
const rejectReason = ref('');

const isCustomer = computed(() => auth.user?.role === 'CUSTOMER');
const hasPerm = (permission: string) => Boolean(auth.user?.permissions.includes(permission));
const isClosed = computed(() =>
  Boolean(props.order && ['DELIVERED', 'CANCELLED'].includes(props.order.status)),
);
const canEditReception = computed(
  () => !isClosed.value && (hasPerm('orders:reception:update') || hasPerm('orders:update')),
);
const canAssign = computed(
  () => !isClosed.value && (hasPerm('orders:assign') || hasPerm('orders:update')),
);
const canDiagnose = computed(
  () => !isClosed.value && (hasPerm('orders:diagnose') || hasPerm('orders:update')),
);
const canDeliver = computed(
  () => !isClosed.value && (hasPerm('orders:deliver') || hasPerm('orders:update')),
);
const canRecordAuth = computed(
  () =>
    !isClosed.value &&
    (isCustomer.value || hasPerm('orders:authorize:record') || hasPerm('orders:update')),
);
const canNotify = computed(
  () =>
    !isCustomer.value &&
    (hasPerm('orders:diagnose') ||
      hasPerm('orders:assign') ||
      hasPerm('orders:deliver') ||
      hasPerm('orders:update')),
);

const technicians = computed(() =>
  props.staff.filter(member => ['TECHNICIAN', 'ADMIN', 'OWNER'].includes(member.role)),
);
const advisors = computed(() =>
  props.staff.filter(member => ['ADVISOR', 'ADMIN', 'OWNER'].includes(member.role)),
);

const receptionPhotos = computed(
  () => props.order?.photos?.filter(photo => photo.stage === 'RECEPTION') ?? [],
);
const diagnosisPhotos = computed(
  () => props.order?.photos?.filter(photo => photo.stage === 'DIAGNOSIS') ?? [],
);

const checklistDerivedSubtotal = computed(() =>
  checklistRows.value
    .filter(
      item => item.recommendedService.trim() || Number(item.laborCost) > 0 || Number(item.partsCost) > 0,
    )
    .reduce(
      (sum, item) =>
        sum + (Number(item.quantity) || 1) * ((Number(item.laborCost) || 0) + (Number(item.partsCost) || 0)),
      0,
    ),
);

const checklistDerivedVat = computed(() => Math.round(checklistDerivedSubtotal.value * 0.16 * 100) / 100);
const checklistDerivedTotal = computed(
  () => Math.round((checklistDerivedSubtotal.value + checklistDerivedVat.value) * 100) / 100,
);

const sortedQuoteVersions = computed(() =>
  [...(props.order?.quoteVersions ?? [])].sort((a, b) => b.version - a.version),
);

const pendingQuote = computed(() =>
  sortedQuoteVersions.value.find(version => version.status === 'PENDING'),
);

const availableStatusTransitions = computed(() => {
  const list: Array<{ value: string; title: string }> = [];
  if (canDiagnose.value || canDeliver.value) {
    list.push(
      { value: 'DIAGNOSIS', title: 'Diagnóstico' },
      { value: 'PENDING_PARTS', title: 'Esperando refacciones' },
      { value: 'IN_REPAIR', title: 'En reparación' },
      { value: 'PENDING_VALIDATION', title: 'Validación' },
    );
  }
  if (canDeliver.value) {
    list.push(
      { value: 'READY_FOR_DELIVERY', title: 'Lista para entrega' },
      { value: 'DELIVERED', title: 'Entregada' },
    );
  }
  if (canAssign.value || canDeliver.value) {
    list.push({ value: 'CANCELLED', title: 'Cancelada' });
  }
  return list;
});

function revokePhotoUrls(): void {
  Object.values(photoUrls.value).forEach(url => URL.revokeObjectURL(url));
  photoUrls.value = {};
}

async function loadPhotoBlobs(order: OrderDetail): Promise<void> {
  revokePhotoUrls();
  const photos = order.photos ?? [];
  await Promise.all(
    photos.map(async photo => {
      try {
        const res = await api.get<Blob>(`/orders/${order._id}/photos/${photo._id}`, {
          responseType: 'blob',
        });
        photoUrls.value[photo._id] = URL.createObjectURL(res.data);
      } catch {
        // Non-blocking preview error
      }
    }),
  );
}

function syncFromOrder(order: OrderDetail): void {
  localError.value = '';
  receptionComplaint.value = order.complaint;
  receptionForm.value = {
    serviceType: order.reception?.serviceType ?? 'CORRECTIVE',
    mileage: order.reception?.mileage ?? 0,
    fuelLevel: order.reception?.fuelLevel ?? 'HALF',
    vehicleCondition: order.reception?.vehicleCondition ?? '',
    accessories: order.reception?.accessories ?? '',
    notes: order.reception?.notes ?? '',
    receivedAt: order.reception?.receivedAt,
    billing: {
      required: Boolean(order.reception?.billing?.required),
      rfc: order.reception?.billing?.rfc ?? '',
      businessName: order.reception?.billing?.businessName ?? '',
      cfdiUse: order.reception?.billing?.cfdiUse ?? '',
      reference: order.reception?.billing?.reference ?? '',
    },
  };
  handoverTechId.value = order.assignedTechnicianId?._id ?? '';
  handoverAdvisorId.value = order.assignedAdvisorId?._id ?? '';
  handoverNotes.value = order.internalHandover?.notes ?? '';
  nextStatus.value = order.status;
  diagnosisText.value = order.diagnosis ?? '';
  checklistRows.value = (order.checklist ?? []).map(row => ({ ...row }));
  quoteNotes.value = '';
  rejectReason.value = '';
}

watch(
  () => props.order,
  order => {
    if (order && props.modelValue) {
      syncFromOrder(order);
      void loadPhotoBlobs(order);
    }
  },
  { immediate: true },
);

watch(
  () => props.modelValue,
  open => {
    if (open && props.order) {
      activeTab.value = isCustomer.value && pendingQuote.value ? 'quotes' : 'reception';
      syncFromOrder(props.order);
      void loadPhotoBlobs(props.order);
    } else if (!open) {
      revokePhotoUrls();
    }
  },
);

onBeforeUnmount(revokePhotoUrls);

function readFileAsBase64(selected: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('No fue posible leer la fotografía seleccionada.'));
    reader.readAsDataURL(selected);
  });
}

async function refreshCurrentOrder(message?: string): Promise<void> {
  if (!props.order) return;
  const { data } = await api.get<OrderDetail>(`/orders/${props.order._id}`);
  emit('updated', data);
  syncFromOrder(data);
  await loadPhotoBlobs(data);
  if (message) emit('notify', message);
}

async function saveReception(): Promise<void> {
  if (!props.order) return;
  busy.value = true;
  localError.value = '';
  try {
    const { data } = await api.patch<OrderDetail>(`/orders/${props.order._id}/reception`, {
      complaint: receptionComplaint.value.trim(),
      reception: {
        ...receptionForm.value,
        mileage: Number(receptionForm.value.mileage) || 0,
      },
    });
    emit('updated', data);
    emit('notify', 'Datos de recepción actualizados.');
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function uploadPhoto(stage: 'RECEPTION' | 'DIAGNOSIS'): Promise<void> {
  if (!props.order) return;
  const file = stage === 'RECEPTION' ? receptionPhotoFile.value : diagnosisPhotoFile.value;
  if (!file) {
    localError.value = 'Selecciona una fotografía antes de subir.';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    localError.value = 'Cada fotografía no debe superar 5 MB.';
    return;
  }
  busy.value = true;
  localError.value = '';
  try {
    const base64 = await readFileAsBase64(file);
    await api.post(`/orders/${props.order._id}/photos`, {
      stage,
      checklistItemId: stage === 'DIAGNOSIS' ? diagnosisPhotoChecklistId.value || undefined : undefined,
      caption: (stage === 'RECEPTION' ? receptionPhotoCaption.value : diagnosisPhotoCaption.value).trim(),
      photo: { data: base64, mimeType: file.type || 'image/jpeg' },
    });
    if (stage === 'RECEPTION') {
      receptionPhotoFile.value = null;
      receptionPhotoCaption.value = '';
    } else {
      diagnosisPhotoFile.value = null;
      diagnosisPhotoCaption.value = '';
    }
    await refreshCurrentOrder('Fotografía adjuntada correctamente.');
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function deletePhoto(photoId: string): Promise<void> {
  if (!props.order) return;
  busy.value = true;
  localError.value = '';
  try {
    await api.delete(`/orders/${props.order._id}/photos/${photoId}`);
    await refreshCurrentOrder('Fotografía eliminada.');
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function submitHandover(): Promise<void> {
  if (!props.order || !handoverTechId.value) {
    localError.value = 'Selecciona al técnico responsable para registrar la entrega interna.';
    return;
  }
  busy.value = true;
  localError.value = '';
  try {
    const { data } = await api.post<OrderDetail>(`/orders/${props.order._id}/handover`, {
      assignedTechnicianId: handoverTechId.value,
      assignedAdvisorId: handoverAdvisorId.value || undefined,
      notes: handoverNotes.value.trim(),
    });
    emit('updated', data);
    emit('notify', 'Entrega interna al área de diagnóstico registrada.');
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function updateOrderStatus(): Promise<void> {
  if (!props.order || !nextStatus.value) return;
  busy.value = true;
  localError.value = '';
  try {
    const { data } = await api.patch<OrderDetail>(`/orders/${props.order._id}`, {
      status: nextStatus.value,
    });
    emit('updated', data);
    emit('notify', 'Estado de la orden actualizado.');
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

function addChecklistRow(): void {
  checklistRows.value.push({
    category: 'General',
    item: '',
    status: 'ATTENTION',
    finding: '',
    recommendedService: '',
    quantity: 1,
    laborCost: 0,
    partsCost: 0,
  });
}

function removeChecklistRow(index: number): void {
  checklistRows.value.splice(index, 1);
}

async function saveChecklist(): Promise<void> {
  if (!props.order) return;
  if (!checklistRows.value.length || checklistRows.value.some(row => !row.item.trim())) {
    localError.value = 'Agrega al menos un punto de checklist con nombre válido.';
    return;
  }
  busy.value = true;
  localError.value = '';
  try {
    const { data } = await api.put<OrderDetail>(`/orders/${props.order._id}/checklist`, {
      diagnosis: diagnosisText.value.trim(),
      items: checklistRows.value.map(row => ({
        _id: row._id,
        category: row.category.trim() || 'General',
        item: row.item.trim(),
        status: row.status,
        finding: row.finding.trim(),
        recommendedService: row.recommendedService.trim(),
        quantity: Number(row.quantity) || 1,
        laborCost: Number(row.laborCost) || 0,
        partsCost: Number(row.partsCost) || 0,
      })),
    });
    emit('updated', data);
    syncFromOrder(data);
    emit('notify', 'Checklist técnico guardado.');
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function emitQuoteVersion(): Promise<void> {
  if (!props.order) return;
  busy.value = true;
  localError.value = '';
  try {
    const { data } = await api.post<OrderDetail>(`/orders/${props.order._id}/quotes`, {
      notes: quoteNotes.value.trim(),
    });
    emit('updated', data);
    syncFromOrder(data);
    activeTab.value = 'quotes';
    emit('notify', 'Cotización versionada emitida y enviada al correo del cliente.');
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function respondQuote(version: number, decision: 'APPROVED' | 'REJECTED'): Promise<void> {
  if (!props.order) return;
  if (decision === 'REJECTED' && rejectReason.value.trim().length < 3) {
    localError.value = 'Indica el motivo del rechazo (mínimo 3 caracteres).';
    return;
  }
  busy.value = true;
  localError.value = '';
  try {
    const { data } = await api.post<OrderDetail>(`/orders/${props.order._id}/quotes/${version}/respond`, {
      decision,
      reason: decision === 'REJECTED' ? rejectReason.value.trim() : undefined,
    });
    emit('updated', data);
    syncFromOrder(data);
    emit(
      'notify',
      decision === 'APPROVED'
        ? `Cotización v${version} autorizada.`
        : `Cotización v${version} rechazada.`,
    );
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function openPdf(): Promise<void> {
  if (!props.order) return;
  busy.value = true;
  localError.value = '';
  try {
    const res = await api.get<Blob>(`/orders/${props.order._id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function resendReportEmail(): Promise<void> {
  if (!props.order) return;
  busy.value = true;
  localError.value = '';
  try {
    const { data } = await api.post<OrderDetail>(`/orders/${props.order._id}/notify`);
    emit('updated', data);
    const lastLog = data.notificationsLog?.[data.notificationsLog.length - 1];
    if (lastLog?.status === 'FAILED') {
      localError.value = lastLog.error || 'No fue posible enviar el correo al cliente.';
      activeTab.value = 'emails';
    } else {
      emit('notify', 'Informe formal en PDF enviado al correo del cliente.');
    }
  } catch (cause) {
    localError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="1040"
    scrollable
    @update:model-value="value => emit('update:modelValue', value)"
  >
    <v-card v-if="order" class="cm-card">
      <v-card-title class="d-flex flex-wrap justify-space-between align-center ga-2 pa-4 pb-2">
        <div>
          <span class="cm-kicker d-block">EXPEDIENTE DE ORDEN</span>
          <div class="d-flex align-center flex-wrap ga-2 mt-1">
            <span class="cm-mono font-weight-bold text-h6">{{ order.folio }}</span>
            <v-chip :color="orderStatusColor(order.status)" size="small" variant="tonal">
              {{ orderStatusLabel(order.status) }}
            </v-chip>
            <v-chip :color="authStatusColor(order.authorization?.status)" size="small" variant="outlined">
              {{ authStatusLabel(order.authorization?.status) }}
              <template v-if="order.authorization?.version"> · v{{ order.authorization.version }}</template>
            </v-chip>
          </div>
        </div>

        <div class="d-flex align-center ga-2">
          <v-btn
            color="primary"
            :loading="busy"
            prepend-icon="mdi-file-pdf-box"
            size="small"
            variant="tonal"
            @click="openPdf"
          >
            Ver PDF
          </v-btn>
          <v-btn
            v-if="canNotify"
            color="secondary"
            :loading="busy"
            prepend-icon="mdi-email-send-outline"
            size="small"
            variant="outlined"
            @click="resendReportEmail"
          >
            Enviar informe
          </v-btn>
          <v-btn icon="mdi-close" variant="text" @click="emit('update:modelValue', false)" />
        </div>
      </v-card-title>

      <v-tabs v-model="activeTab" class="px-4" color="primary" show-arrows>
        <v-tab value="reception">Recepción & Fotos</v-tab>
        <v-tab v-if="!isCustomer" value="handover">Responsables & Avance</v-tab>
        <v-tab value="checklist">Checklist Técnico</v-tab>
        <v-tab value="quotes">
          Cotizaciones ({{ order.quoteVersions?.length ?? 0 }})
        </v-tab>
        <v-tab value="emails">
          Correos ({{ order.notificationsLog?.length ?? 0 }})
        </v-tab>
      </v-tabs>

      <v-divider />

      <v-card-text class="pa-4" style="max-height: 74vh; overflow-y: auto">
        <v-alert
          v-if="localError"
          class="mb-4"
          closable
          type="error"
          variant="tonal"
          @click:close="localError = ''"
        >
          {{ localError }}
        </v-alert>

        <v-window v-model="activeTab">
          <!-- TAB 1: RECEPTION & PHOTOS -->
          <v-window-item value="reception">
            <v-row class="mb-3" dense>
              <v-col cols="12" md="6">
                <v-sheet class="pa-3 rounded-lg border">
                  <div class="cm-kicker mb-1">CLIENTE Y VEHÍCULO</div>
                  <div class="font-weight-bold">{{ order.customerId?.name || '—' }}</div>
                  <div class="text-caption text-medium-emphasis mb-2">
                    {{ order.customerId?.email || '—' }} · {{ order.customerId?.phone || '—' }}
                  </div>
                  <div class="font-weight-medium">
                    {{
                      order.vehicleId
                        ? `${order.vehicleId.plate} · ${order.vehicleId.brand} ${order.vehicleId.model} (${order.vehicleId.year})`
                        : '—'
                    }}
                  </div>
                  <div class="text-caption text-medium-emphasis">
                    VIN: {{ order.vehicleId?.vin || '—' }} · Color: {{ order.vehicleId?.color || '—' }}
                  </div>
                </v-sheet>
              </v-col>

              <v-col cols="12" md="6">
                <v-sheet class="pa-3 rounded-lg border">
                  <div class="cm-kicker mb-1">RESPONSABLES Y ENTREGA INTERNA</div>
                  <div class="text-body-2">Recepción: <strong>{{ actorLabel(order.receivedById) }}</strong></div>
                  <div class="text-body-2">Asesor: <strong>{{ actorLabel(order.assignedAdvisorId) }}</strong></div>
                  <div class="text-body-2">Técnico: <strong>{{ actorLabel(order.assignedTechnicianId) }}</strong></div>
                  <div v-if="order.internalHandover?.at" class="text-caption text-medium-emphasis mt-1">
                    Entrega a diagnóstico: {{ new Date(order.internalHandover.at).toLocaleString('es-MX') }}
                    (por {{ actorLabel(order.internalHandover.deliveredById) }})
                  </div>
                </v-sheet>
              </v-col>
            </v-row>

            <v-sheet class="pa-4 rounded-lg border mb-4">
              <div class="d-flex justify-space-between align-center mb-3">
                <div class="cm-kicker">DATOS DE INGRESO</div>
                <span class="text-caption text-medium-emphasis">
                  {{ serviceTypeLabel(order.reception?.serviceType) }} ·
                  {{ fuelLevelLabel(order.reception?.fuelLevel) }}
                </span>
              </div>

              <template v-if="canEditReception">
                <v-row dense>
                  <v-col cols="12" sm="4">
                    <v-select
                      v-model="receptionForm.serviceType"
                      :items="SERVICE_TYPE_OPTIONS"
                      label="Tipo de servicio"
                    />
                  </v-col>
                  <v-col cols="12" sm="4">
                    <v-text-field
                      v-model.number="receptionForm.mileage"
                      label="Kilometraje (km)"
                      min="0"
                      type="number"
                    />
                  </v-col>
                  <v-col cols="12" sm="4">
                    <v-select
                      v-model="receptionForm.fuelLevel"
                      :items="FUEL_LEVEL_OPTIONS"
                      label="Nivel de combustible"
                    />
                  </v-col>
                </v-row>
                <v-textarea v-model="receptionComplaint" label="Motivo de ingreso" rows="2" />
                <v-textarea
                  v-model="receptionForm.vehicleCondition"
                  label="Estado actual del vehículo (carrocería, testigos, detalles)"
                  rows="2"
                />
                <v-row dense>
                  <v-col cols="12" sm="6">
                    <v-text-field v-model="receptionForm.accessories" label="Accesorios / pertenencias" />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-text-field v-model="receptionForm.notes" label="Observaciones adicionales" />
                  </v-col>
                </v-row>
                <v-switch
                  v-model="receptionForm.billing.required"
                  color="primary"
                  density="compact"
                  label="Requiere datos de facturación"
                />
                <v-row v-if="receptionForm.billing.required" dense>
                  <v-col cols="12" sm="4">
                    <v-text-field v-model="receptionForm.billing.rfc" label="RFC" />
                  </v-col>
                  <v-col cols="12" sm="4">
                    <v-text-field v-model="receptionForm.billing.businessName" label="Razón social" />
                  </v-col>
                  <v-col cols="12" sm="4">
                    <v-text-field v-model="receptionForm.billing.cfdiUse" label="Uso / referencia" />
                  </v-col>
                </v-row>
                <div class="d-flex justify-end mt-2">
                  <v-btn
                    color="primary"
                    :loading="busy"
                    prepend-icon="mdi-content-save-outline"
                    variant="flat"
                    @click="confirmReceptionDialog = true"
                  >
                    Guardar datos de ingreso
                  </v-btn>
                </div>
              </template>

              <template v-else>
                <div class="text-body-2 mb-1"><strong>Motivo:</strong> {{ order.complaint }}</div>
                <div class="text-body-2 mb-1">
                  <strong>Kilometraje:</strong> {{ (order.reception?.mileage ?? 0).toLocaleString('es-MX') }} km ·
                  <strong>Gasolina:</strong> {{ fuelLevelLabel(order.reception?.fuelLevel) }}
                </div>
                <div class="text-body-2 mb-1">
                  <strong>Estado físico:</strong> {{ order.reception?.vehicleCondition || '—' }}
                </div>
                <div v-if="order.reception?.accessories" class="text-body-2 mb-1">
                  <strong>Accesorios:</strong> {{ order.reception.accessories }}
                </div>
                <div v-if="order.reception?.billing?.required" class="text-body-2">
                  <strong>Facturación:</strong> RFC {{ order.reception.billing.rfc }} · {{ order.reception.billing.businessName }}
                </div>
              </template>
            </v-sheet>

            <!-- Reception Photos -->
            <v-sheet class="pa-4 rounded-lg border">
              <div class="cm-kicker mb-2">FOTOGRAFÍAS DE RECEPCIÓN</div>
              <v-row v-if="canEditReception" class="mb-3" dense>
                <v-col cols="12" sm="5">
                  <v-file-input
                    v-model="receptionPhotoFile"
                    accept="image/*"
                    density="compact"
                    hide-details
                    label="Seleccionar foto (máx. 5 MB)"
                    prepend-icon="mdi-camera-outline"
                  />
                </v-col>
                <v-col cols="12" sm="4">
                  <v-text-field
                    v-model="receptionPhotoCaption"
                    density="compact"
                    hide-details
                    label="Descripción breve"
                  />
                </v-col>
                <v-col cols="12" sm="3" class="d-flex align-center">
                  <v-btn
                    block
                    color="primary"
                    :loading="busy"
                    variant="tonal"
                    @click="uploadPhoto('RECEPTION')"
                  >
                    Subir foto
                  </v-btn>
                </v-col>
              </v-row>

              <v-row v-if="receptionPhotos.length" dense>
                <v-col v-for="photo in receptionPhotos" :key="photo._id" cols="12" sm="4" md="3">
                  <v-card class="border overflow-hidden" variant="outlined">
                    <v-img
                      v-if="photoUrls[photo._id]"
                      cover
                      height="140"
                      :src="photoUrls[photo._id]"
                    />
                    <div class="pa-2 d-flex justify-space-between align-center ga-1">
                      <span class="text-caption text-truncate">{{ photo.caption || 'Ingreso' }}</span>
                      <v-btn
                        v-if="canEditReception"
                        color="error"
                        icon="mdi-delete-outline"
                        size="x-small"
                        variant="text"
                        @click="deletePhoto(photo._id)"
                      />
                    </div>
                  </v-card>
                </v-col>
              </v-row>
              <div v-else class="text-body-2 text-medium-emphasis">
                Sin fotografías de recepción registradas.
              </div>
            </v-sheet>
          </v-window-item>

          <!-- TAB 2: HANDOVER & DELIVERY -->
          <v-window-item v-if="!isCustomer" value="handover">
            <v-sheet class="pa-4 rounded-lg border mb-4">
              <div class="cm-kicker mb-3">ENTREGA INTERNA AL ÁREA DE DIAGNÓSTICO</div>
              <v-row dense>
                <v-col cols="12" sm="6">
                  <v-select
                    v-model="handoverTechId"
                    :disabled="!canAssign"
                    item-title="name"
                    item-value="_id"
                    :items="technicians"
                    label="Técnico responsable"
                  />
                </v-col>
                <v-col cols="12" sm="6">
                  <v-select
                    v-model="handoverAdvisorId"
                    clearable
                    :disabled="!canAssign"
                    item-title="name"
                    item-value="_id"
                    :items="advisors"
                    label="Asesor de servicio"
                  />
                </v-col>
              </v-row>
              <v-textarea
                v-model="handoverNotes"
                :disabled="!canAssign"
                label="Notas de entrega interna"
                rows="2"
              />
              <div v-if="canAssign" class="d-flex justify-end">
                <v-btn
                  color="primary"
                  :loading="busy"
                  prepend-icon="mdi-account-arrow-right-outline"
                  variant="flat"
                  @click="submitHandover"
                >
                  Asignar y registrar entrega a diagnóstico
                </v-btn>
              </div>
            </v-sheet>

            <v-sheet v-if="availableStatusTransitions.length" class="pa-4 rounded-lg border">
              <div class="cm-kicker mb-3">AVANCE OPERATIVO Y ENTREGA AL CLIENTE</div>
              <v-row dense align="center">
                <v-col cols="12" sm="8">
                  <v-select
                    v-model="nextStatus"
                    :items="availableStatusTransitions"
                    label="Actualizar estado de la orden"
                  />
                </v-col>
                <v-col cols="12" sm="4">
                  <v-btn
                    block
                    color="primary"
                    :loading="busy"
                    variant="flat"
                    @click="updateOrderStatus"
                  >
                    Aplicar estado
                  </v-btn>
                </v-col>
              </v-row>
            </v-sheet>
          </v-window-item>

          <!-- TAB 3: CHECKLIST & EVIDENCE -->
          <v-window-item value="checklist">
            <v-sheet class="pa-4 rounded-lg border mb-4">
              <div class="d-flex flex-wrap justify-space-between align-center ga-2 mb-3">
                <div class="cm-kicker">INSPECCIÓN TÉCNICA Y SERVICIOS RECOMENDADOS</div>
                <div class="d-flex flex-wrap ga-2">
                  <v-chip color="secondary" size="small" variant="outlined">
                    Subtotal: {{ formatCurrency(checklistDerivedSubtotal) }}
                  </v-chip>
                  <v-chip color="secondary" size="small" variant="outlined">
                    IVA (16%): {{ formatCurrency(checklistDerivedVat) }}
                  </v-chip>
                  <v-chip color="primary" size="small" variant="tonal">
                    Total c/ IVA: {{ formatCurrency(checklistDerivedTotal) }}
                  </v-chip>
                </div>
              </div>

              <v-textarea
                v-model="diagnosisText"
                class="mb-3"
                :disabled="!canDiagnose"
                label="Resumen técnico del diagnóstico"
                rows="2"
              />

              <div v-for="(row, idx) in checklistRows" :key="row._id || idx" class="pa-3 mb-3 rounded-lg border">
                <v-row dense>
                  <v-col cols="12" sm="3">
                    <v-text-field
                      v-model="row.category"
                      density="compact"
                      :disabled="!canDiagnose"
                      label="Sistema / Categoría"
                    />
                  </v-col>
                  <v-col cols="12" sm="5">
                    <v-text-field
                      v-model="row.item"
                      density="compact"
                      :disabled="!canDiagnose"
                      label="Punto inspeccionado"
                    />
                  </v-col>
                  <v-col cols="10" sm="3">
                    <v-select
                      v-model="row.status"
                      density="compact"
                      :disabled="!canDiagnose"
                      :items="CHECKLIST_STATUS_OPTIONS"
                      label="Resultado"
                    />
                  </v-col>
                  <v-col v-if="canDiagnose" cols="2" sm="1" class="d-flex justify-end align-center">
                    <v-btn
                      color="error"
                      icon="mdi-delete-outline"
                      size="small"
                      variant="text"
                      @click="removeChecklistRow(idx)"
                    />
                  </v-col>
                </v-row>
                <v-row dense>
                  <v-col cols="12" sm="6">
                    <v-text-field
                      v-model="row.finding"
                      density="compact"
                      :disabled="!canDiagnose"
                      label="Hallazgo técnico"
                    />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-text-field
                      v-model="row.recommendedService"
                      density="compact"
                      :disabled="!canDiagnose"
                      label="Servicio recomendado"
                    />
                  </v-col>
                </v-row>
                <v-row dense>
                  <v-col cols="4" sm="3">
                    <v-text-field
                      v-model.number="row.quantity"
                      density="compact"
                      :disabled="!canDiagnose"
                      label="Cantidad"
                      min="1"
                      type="number"
                    />
                  </v-col>
                  <v-col cols="4" sm="3">
                    <v-text-field
                      v-model.number="row.laborCost"
                      density="compact"
                      :disabled="!canDiagnose"
                      label="Mano de obra"
                      min="0"
                      prefix="$"
                      type="number"
                    />
                  </v-col>
                  <v-col cols="4" sm="3">
                    <v-text-field
                      v-model.number="row.partsCost"
                      density="compact"
                      :disabled="!canDiagnose"
                      label="Refacciones"
                      min="0"
                      prefix="$"
                      type="number"
                    />
                  </v-col>
                  <v-col cols="12" sm="3" class="d-flex align-center justify-end">
                    <v-chip :color="checklistStatusMeta(row.status).color" size="small" variant="tonal">
                      {{
                        formatCurrency(
                          (Number(row.quantity) || 1) *
                            ((Number(row.laborCost) || 0) + (Number(row.partsCost) || 0)),
                        )
                      }}
                    </v-chip>
                  </v-col>
                </v-row>
              </div>

              <div v-if="!checklistRows.length" class="text-body-2 text-medium-emphasis mb-3">
                Aún no se registran puntos de inspección técnica.
              </div>

              <div v-if="canDiagnose" class="d-flex flex-wrap justify-space-between align-center ga-2 mt-2">
                <v-btn prepend-icon="mdi-plus" variant="outlined" @click="addChecklistRow">
                  Agregar punto de inspección
                </v-btn>
                <v-btn color="primary" :loading="busy" variant="flat" @click="saveChecklist">
                  Guardar checklist
                </v-btn>
              </div>
            </v-sheet>

            <!-- Issue Quote from Checklist -->
            <v-sheet v-if="canDiagnose" class="pa-4 rounded-lg border mb-4">
              <div class="cm-kicker mb-2">EMITIR COTIZACIÓN VERSIONADA DESDE CHECKLIST</div>
              <v-textarea
                v-model="quoteNotes"
                label="Notas de esta versión de cotización (opcional)"
                rows="2"
              />
              <div class="d-flex justify-end">
                <v-btn
                  color="success"
                  :loading="busy"
                  prepend-icon="mdi-file-check-outline"
                  variant="flat"
                  @click="emitQuoteVersion"
                >
                  Emitir cotización v{{ (order.quoteVersions?.length ?? 0) + 1 }} y enviar PDF
                </v-btn>
              </div>
            </v-sheet>

            <!-- Evidence Photos -->
            <v-sheet class="pa-4 rounded-lg border">
              <div class="cm-kicker mb-2">EVIDENCIA FOTOGRÁFICA DE DIAGNÓSTICO</div>
              <v-row v-if="canDiagnose" class="mb-3" dense>
                <v-col cols="12" sm="4">
                  <v-file-input
                    v-model="diagnosisPhotoFile"
                    accept="image/*"
                    density="compact"
                    hide-details
                    label="Foto de evidencia (máx. 5 MB)"
                    prepend-icon="mdi-camera-outline"
                  />
                </v-col>
                <v-col cols="12" sm="3">
                  <v-select
                    v-model="diagnosisPhotoChecklistId"
                    clearable
                    density="compact"
                    hide-details
                    item-title="item"
                    item-value="_id"
                    :items="(order.checklist ?? []).filter(c => c._id)"
                    label="Punto asociado (opcional)"
                  />
                </v-col>
                <v-col cols="12" sm="3">
                  <v-text-field
                    v-model="diagnosisPhotoCaption"
                    density="compact"
                    hide-details
                    label="Hallazgo / descripción"
                  />
                </v-col>
                <v-col cols="12" sm="2" class="d-flex align-center">
                  <v-btn block color="primary" :loading="busy" variant="tonal" @click="uploadPhoto('DIAGNOSIS')">
                    Subir
                  </v-btn>
                </v-col>
              </v-row>

              <v-row v-if="diagnosisPhotos.length" dense>
                <v-col v-for="photo in diagnosisPhotos" :key="photo._id" cols="12" sm="4" md="3">
                  <v-card class="border overflow-hidden" variant="outlined">
                    <v-img
                      v-if="photoUrls[photo._id]"
                      cover
                      height="140"
                      :src="photoUrls[photo._id]"
                    />
                    <div class="pa-2 d-flex justify-space-between align-center ga-1">
                      <span class="text-caption text-truncate">{{ photo.caption || 'Evidencia' }}</span>
                      <v-btn
                        v-if="canDiagnose"
                        color="error"
                        icon="mdi-delete-outline"
                        size="x-small"
                        variant="text"
                        @click="deletePhoto(photo._id)"
                      />
                    </div>
                  </v-card>
                </v-col>
              </v-row>
              <div v-else class="text-body-2 text-medium-emphasis">
                Sin fotografías de evidencia técnica registradas.
              </div>
            </v-sheet>
          </v-window-item>

          <!-- TAB 4: VERSIONED QUOTES & AUTHORIZATION -->
          <v-window-item value="quotes">
            <div v-if="!sortedQuoteVersions.length" class="text-body-2 text-medium-emphasis py-6 text-center">
              Aún no se ha emitido ninguna versión de cotización para esta orden.
            </div>

            <v-card
              v-for="quote in sortedQuoteVersions"
              :key="quote.version"
              class="pa-4 mb-3 border"
              variant="outlined"
            >
              <div class="d-flex flex-wrap justify-space-between align-center ga-2 mb-2">
                <div class="d-flex align-center ga-2">
                  <span class="text-subtitle-1 font-weight-bold">Cotización v{{ quote.version }}</span>
                  <v-chip :color="quoteStatusColor(quote.status)" size="small" variant="tonal">
                    {{ quoteStatusLabel(quote.status) }}
                  </v-chip>
                </div>
                <div class="text-right">
                  <div class="text-caption text-medium-emphasis">
                    Subtotal: {{ formatCurrency(quote.subtotal ?? quote.total) }} ·
                    IVA ({{ Math.round((quote.taxRate ?? 0.16) * 100) }}%): {{ formatCurrency(quote.taxAmount ?? 0) }}
                  </div>
                  <span class="text-h6 font-weight-bold text-primary">{{ formatCurrency(quote.total) }}</span>
                </div>
              </div>

              <div class="text-caption text-medium-emphasis mb-2">
                Emitida el {{ new Date(quote.createdAt).toLocaleString('es-MX') }}
                <template v-if="quote.createdById"> por {{ actorLabel(quote.createdById) }}</template>
                <template v-if="quote.changesSummary"> · {{ quote.changesSummary }}</template>
              </div>
              <div v-if="quote.notes" class="text-body-2 mb-2">{{ quote.notes }}</div>

              <v-table class="cm-table mb-3" density="compact">
                <thead>
                  <tr>
                    <th>Concepto</th>
                    <th class="text-right">Cant.</th>
                    <th class="text-right">Mano de obra</th>
                    <th class="text-right">Refacciones</th>
                    <th class="text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(item, i) in quote.items" :key="i">
                    <td>{{ item.description }}</td>
                    <td class="text-right">{{ item.quantity }}</td>
                    <td class="text-right">{{ formatCurrency(item.unitLaborCost) }}</td>
                    <td class="text-right">{{ formatCurrency(item.unitPartsCost) }}</td>
                    <td class="text-right font-weight-bold">{{ formatCurrency(item.subtotal) }}</td>
                  </tr>
                </tbody>
              </v-table>

              <v-alert
                v-if="quote.decision?.status"
                density="compact"
                :type="quote.decision.status === 'APPROVED' ? 'success' : 'error'"
                variant="tonal"
              >
                Versión v{{ quote.version }}
                {{ quote.decision.status === 'APPROVED' ? 'autorizada' : 'rechazada' }}
                el {{ new Date(quote.decision.at).toLocaleString('es-MX') }}
                <template v-if="quote.decision.decidedById">
                  por {{ actorLabel(quote.decision.decidedById) }}
                </template>
                <template v-if="quote.decision.reason"> · Motivo: {{ quote.decision.reason }}</template>
              </v-alert>

              <div v-else-if="quote.status === 'PENDING' && canRecordAuth" class="pt-2">
                <v-text-field
                  v-model="rejectReason"
                  class="mb-2"
                  density="compact"
                  hide-details
                  label="Motivo (obligatorio solo si rechazas)"
                />
                <div class="d-flex justify-end ga-2">
                  <v-btn
                    color="error"
                    :loading="busy"
                    prepend-icon="mdi-close-circle-outline"
                    variant="outlined"
                    @click="respondQuote(quote.version, 'REJECTED')"
                  >
                    Rechazar v{{ quote.version }}
                  </v-btn>
                  <v-btn
                    color="success"
                    :loading="busy"
                    prepend-icon="mdi-check-circle-outline"
                    variant="flat"
                    @click="respondQuote(quote.version, 'APPROVED')"
                  >
                    Autorizar v{{ quote.version }}
                  </v-btn>
                </div>
              </div>
            </v-card>
          </v-window-item>

          <!-- TAB 5: EMAIL LOG -->
          <v-window-item value="emails">
            <v-table v-if="order.notificationsLog?.length" class="cm-table" density="compact">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Evento</th>
                  <th>Destinatario</th>
                  <th>Asunto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(entry, i) in [...order.notificationsLog].reverse()" :key="i">
                  <td class="text-caption">{{ new Date(entry.sentAt).toLocaleString('es-MX') }}</td>
                  <td class="cm-mono text-caption">{{ entry.event }}</td>
                  <td>{{ entry.to }}</td>
                  <td>
                    <div>{{ entry.subject }}</div>
                    <div v-if="entry.error" class="text-caption text-error mt-1">
                      {{ entry.error }}
                    </div>
                  </td>
                  <td>
                    <v-chip
                      :color="entry.status === 'SENT' ? 'success' : 'error'"
                      size="x-small"
                      variant="tonal"
                    >
                      {{ entry.status === 'SENT' ? 'Enviado' : 'Error' }}
                    </v-chip>
                  </td>
                </tr>
              </tbody>
            </v-table>
            <div v-else class="text-body-2 text-medium-emphasis py-6 text-center">
              No hay notificaciones por correo registradas todavía.
            </div>
          </v-window-item>
        </v-window>
      </v-card-text>
    </v-card>

    <ConfirmEditDialog
      v-model="confirmReceptionDialog"
      message="¿Deseas guardar los cambios en los datos de recepción de esta orden?"
      @confirm="saveReception"
    />
  </v-dialog>
</template>
