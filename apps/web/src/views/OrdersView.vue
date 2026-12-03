<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { api, errorMessage } from '../api';
import { auth } from '../auth';
import ConfirmEditDialog from '../components/ConfirmEditDialog.vue';
import {
  authStatusColor,
  authStatusLabel,
  formatCurrency,
  orderStatusColor,
  orderStatusLabel,
  type AuthorizationStatus,
} from '../orderMeta';

type Order = {
  _id: string;
  folio: string;
  status: string;
  complaint: string;
  diagnosis?: string;
  quote?: number;
  authorization: { status: AuthorizationStatus };
  vehicleId?: { plate: string; brand: string; model: string; year: number };
};

type Vehicle = {
  _id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
};

const route = useRoute();
const orders = ref<Order[]>([]);
const vehicles = ref<Vehicle[]>([]);
const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '');
const stageFilter = ref<'ALL' | 'ACTIVE' | 'AUTH' | 'CLOSED'>('ALL');
const error = ref('');
const saved = ref('');
const dialog = ref(false);
const editor = ref<Order | null>(null);
const editConfirmation = ref(false);
const newOrder = ref({ vehicleId: '', complaint: '' });

const canCreate = computed(() => Boolean(auth.user?.permissions.includes('orders:create')));
const canUpdate = computed(() => Boolean(auth.user?.permissions.includes('orders:update')));
const canViewVehicles = computed(() => Boolean(auth.user?.permissions.includes('vehicles:read')));
const isStaff = computed(() => auth.user?.role !== 'CUSTOMER');

const statuses = [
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
];

const authorizationStatuses: AuthorizationStatus[] = [
  'NOT_REQUESTED',
  'PENDING',
  'APPROVED',
  'REJECTED',
];

const filteredOrders = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return orders.value.filter(order => {
    if (stageFilter.value === 'ACTIVE' && ['DELIVERED', 'CANCELLED'].includes(order.status)) {
      return false;
    }
    if (stageFilter.value === 'AUTH' && order.status !== 'PENDING_AUTHORIZATION') {
      return false;
    }
    if (stageFilter.value === 'CLOSED' && !['DELIVERED', 'CANCELLED'].includes(order.status)) {
      return false;
    }
    if (!q) return true;
    const text = `${order.folio} ${order.complaint} ${order.diagnosis || ''} ${order.vehicleId?.plate || ''} ${order.vehicleId?.brand || ''} ${order.vehicleId?.model || ''}`;
    return text.toLowerCase().includes(q);
  });
});

const totalQuoteActive = computed(() =>
  orders.value
    .filter(order => !['DELIVERED', 'CANCELLED'].includes(order.status))
    .reduce((sum, order) => sum + (Number(order.quote) || 0), 0),
);

async function load(): Promise<void> {
  try {
    orders.value = (await api.get<Order[]>('/orders')).data;
    if (canViewVehicles.value) {
      vehicles.value = (await api.get<Vehicle[]>('/vehicles')).data;
    }
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function create(): Promise<void> {
  if (!newOrder.value.vehicleId || newOrder.value.complaint.trim().length < 5) {
    error.value = 'Selecciona un vehículo e indica un motivo de al menos 5 caracteres.';
    return;
  }
  error.value = '';
  try {
    await api.post('/orders', {
      vehicleId: newOrder.value.vehicleId,
      complaint: newOrder.value.complaint.trim(),
    });
    dialog.value = false;
    newOrder.value = { vehicleId: '', complaint: '' };
    saved.value = 'Orden creada correctamente.';
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

function openEditor(order: Order): void {
  editor.value = {
    ...order,
    authorization: { status: order.authorization?.status ?? 'NOT_REQUESTED' },
  };
}

function requestSave(): void {
  if (editor.value) editConfirmation.value = true;
}

async function save(): Promise<void> {
  if (!editor.value) return;
  error.value = '';
  try {
    await api.patch(`/orders/${editor.value._id}`, {
      status: editor.value.status,
      diagnosis: editor.value.diagnosis,
      quote: editor.value.quote,
      authorizationStatus: editor.value.authorization.status,
    });
    editor.value = null;
    saved.value = 'Orden actualizada correctamente.';
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

watch(
  () => route.query,
  query => {
    if (typeof query.q === 'string') searchQuery.value = query.q;
    if (query.action === 'new' && canCreate.value) {
      dialog.value = true;
    }
  },
  { immediate: true },
);

onMounted(load);
</script>

<template>
  <div class="cm-page-header">
    <div>
      <div class="cm-kicker mb-1">OPERACIÓN Y PRESUPUESTOS</div>
      <h1 class="cm-page-title">{{ isStaff ? 'Órdenes de reparación' : 'Mis órdenes' }}</h1>
      <p class="cm-page-subtitle">
        Control de ingresos, diagnóstico técnico, autorizaciones y presupuestos.
      </p>
    </div>

    <div class="d-flex align-center ga-3">
      <v-chip color="primary" variant="outlined">
        Cotizado activo: {{ formatCurrency(totalQuoteActive) }}
      </v-chip>
      <v-btn
        v-if="canCreate"
        color="primary"
        prepend-icon="mdi-plus-box-outline"
        variant="flat"
        @click="dialog = true"
      >
        Nueva orden
      </v-btn>
    </div>
  </div>

  <v-alert v-if="error" class="mb-4" closable type="error" variant="tonal" @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" closable type="success" variant="tonal" @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-card class="cm-card pa-4">
    <div class="d-flex flex-wrap justify-space-between align-center ga-3 mb-4">
      <v-btn-toggle v-model="stageFilter" color="primary" density="compact" mandatory variant="outlined">
        <v-btn value="ALL">Todas ({{ orders.length }})</v-btn>
        <v-btn value="ACTIVE">Activas</v-btn>
        <v-btn value="AUTH">Por autorizar</v-btn>
        <v-btn value="CLOSED">Cerradas</v-btn>
      </v-btn-toggle>

      <v-text-field
        v-model="searchQuery"
        density="compact"
        hide-details
        label="Buscar folio, placa o falla"
        max-width="320"
        prepend-inner-icon="mdi-magnify"
      />
    </div>

    <v-table class="cm-table">
      <thead>
        <tr>
          <th>Folio</th>
          <th>Vehículo</th>
          <th>Motivo / Diagnóstico</th>
          <th>Estado</th>
          <th>Autorización</th>
          <th class="text-right">Presupuesto</th>
          <th v-if="canUpdate" class="text-right">Acción</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="order in filteredOrders" :key="order._id">
          <td>
            <span class="cm-mono font-weight-bold">{{ order.folio }}</span>
          </td>
          <td class="font-weight-medium">
            {{
              order.vehicleId
                ? `${order.vehicleId.plate} · ${order.vehicleId.brand} ${order.vehicleId.model}`
                : '—'
            }}
          </td>
          <td class="text-medium-emphasis">{{ order.diagnosis || order.complaint }}</td>
          <td>
            <v-chip :color="orderStatusColor(order.status)" size="small" variant="tonal">
              {{ orderStatusLabel(order.status) }}
            </v-chip>
          </td>
          <td>
            <v-chip
              :color="authStatusColor(order.authorization?.status)"
              size="small"
              variant="outlined"
            >
              {{ authStatusLabel(order.authorization?.status) }}
            </v-chip>
          </td>
          <td class="text-right font-weight-bold">{{ formatCurrency(order.quote) }}</td>
          <td v-if="canUpdate" class="text-right">
            <v-btn
              prepend-icon="mdi-pencil-outline"
              size="small"
              variant="text"
              @click="openEditor(order)"
            >
              Actualizar
            </v-btn>
          </td>
        </tr>
        <tr v-if="!filteredOrders.length">
          <td class="text-center text-medium-emphasis py-6" :colspan="canUpdate ? 7 : 6">
            No se encontraron órdenes con los filtros actuales.
          </td>
        </tr>
      </tbody>
    </v-table>
  </v-card>

  <v-dialog v-model="dialog" max-width="540">
    <v-card class="cm-card pa-2">
      <v-card-title class="font-weight-bold">Nueva orden de reparación</v-card-title>
      <v-card-text class="pt-3">
        <v-select
          v-model="newOrder.vehicleId"
          class="mb-2"
          :item-title="(v: Vehicle) => `${v.plate} · ${v.brand} ${v.model}`"
          item-value="_id"
          :items="vehicles"
          label="Vehículo"
        />
        <v-textarea v-model="newOrder.complaint" label="Motivo de ingreso" rows="3" />
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" @click="dialog = false">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" @click="create">Crear orden</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog
    :model-value="Boolean(editor)"
    max-width="580"
    @update:model-value="value => !value && (editor = null)"
  >
    <v-card v-if="editor" class="cm-card pa-2">
      <v-card-title class="font-weight-bold">
        Actualizar orden <span class="cm-mono text-primary">{{ editor.folio }}</span>
      </v-card-title>
      <v-card-text class="pt-3">
        <v-select
          v-model="editor.status"
          class="mb-2"
          :item-title="(s: string) => `${orderStatusLabel(s)} (${s})`"
          :item-value="(s: string) => s"
          :items="statuses"
          label="Estado"
        />
        <v-textarea v-model="editor.diagnosis" class="mb-2" label="Diagnóstico técnico" rows="3" />
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model.number="editor.quote"
              label="Presupuesto (MXN)"
              prefix="$"
              type="number"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select
              v-model="editor.authorization.status"
              :item-title="(s: string) => authStatusLabel(s)"
              :item-value="(s: string) => s"
              :items="authorizationStatuses"
              label="Autorización"
            />
          </v-col>
        </v-row>
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" @click="editor = null">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" @click="requestSave">Guardar cambios</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <ConfirmEditDialog
    v-model="editConfirmation"
    message="¿Deseas confirmar la actualización de esta orden?"
    @confirm="save"
  />
</template>
