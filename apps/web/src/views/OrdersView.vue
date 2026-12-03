<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { api, errorMessage } from '../api';
import { auth } from '../auth';
import OrderWorkspaceDialog from '../components/OrderWorkspaceDialog.vue';
import {
  authStatusColor,
  authStatusLabel,
  formatCurrency,
  FUEL_LEVEL_OPTIONS,
  orderStatusColor,
  orderStatusLabel,
  SERVICE_TYPE_OPTIONS,
} from '../orderMeta';
import {
  actorLabel,
  type OrderDetail,
  type ReceptionBilling,
  type StaffMember,
  type VehicleOption,
} from '../types/order';

const route = useRoute();
const orders = ref<OrderDetail[]>([]);
const vehicles = ref<VehicleOption[]>([]);
const staff = ref<StaffMember[]>([]);
const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '');
const stageFilter = ref<'ALL' | 'ACTIVE' | 'AUTH' | 'CLOSED'>('ALL');
const error = ref('');
const saved = ref('');
const createDialog = ref(false);
const workspaceOpen = ref(false);
const selectedOrder = ref<OrderDetail | null>(null);
const creating = ref(false);
const initialPhotos = ref<File[]>([]);

const emptyNewOrder = () => ({
  vehicleId: '',
  complaint: '',
  assignedAdvisorId: '',
  serviceType: 'CORRECTIVE',
  mileage: 0,
  fuelLevel: 'HALF',
  vehicleCondition: '',
  accessories: '',
  notes: '',
  billing: {
    required: false,
    rfc: '',
    businessName: '',
    cfdiUse: '',
    reference: '',
  } as ReceptionBilling,
});

const newOrder = ref(emptyNewOrder());

const canCreate = computed(() => Boolean(auth.user?.permissions.includes('orders:create')));
const canViewVehicles = computed(() => Boolean(auth.user?.permissions.includes('vehicles:read')));
const isStaff = computed(() => auth.user?.role !== 'CUSTOMER');
const advisors = computed(() =>
  staff.value.filter(member => ['ADVISOR', 'ADMIN', 'OWNER'].includes(member.role)),
);

const selectedVehicleInfo = computed(() =>
  vehicles.value.find(vehicle => vehicle._id === newOrder.value.vehicleId),
);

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
    const text = `${order.folio} ${order.complaint} ${order.diagnosis || ''} ${order.customerId?.name || ''} ${order.vehicleId?.plate || ''} ${order.vehicleId?.brand || ''} ${order.vehicleId?.model || ''}`;
    return text.toLowerCase().includes(q);
  });
});

const totalQuoteActive = computed(() =>
  orders.value
    .filter(order => !['DELIVERED', 'CANCELLED'].includes(order.status))
    .reduce((sum, order) => sum + (Number(order.quote) || 0), 0),
);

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

async function load(): Promise<void> {
  try {
    const requests: Promise<void>[] = [
      api.get<OrderDetail[]>('/orders').then(res => {
        orders.value = res.data;
        if (selectedOrder.value) {
          const updated = res.data.find(item => item._id === selectedOrder.value?._id);
          if (updated) selectedOrder.value = updated;
        }
      }),
    ];

    if (canViewVehicles.value) {
      requests.push(
        api.get<VehicleOption[]>('/vehicles').then(res => {
          vehicles.value = res.data;
        }),
      );
    }

    if (isStaff.value) {
      requests.push(
        api.get<StaffMember[]>('/orders/staff').then(res => {
          staff.value = res.data;
        }),
      );
    }

    await Promise.all(requests);
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function create(): Promise<void> {
  if (!newOrder.value.vehicleId || newOrder.value.complaint.trim().length < 5) {
    error.value = 'Selecciona un vehículo e indica un motivo de ingreso de al menos 5 caracteres.';
    return;
  }
  if (newOrder.value.vehicleCondition.trim().length < 3) {
    error.value = 'Describe el estado actual del vehículo al ingresar.';
    return;
  }
  creating.value = true;
  error.value = '';
  try {
    const { data: created } = await api.post<OrderDetail>('/orders', {
      vehicleId: newOrder.value.vehicleId,
      complaint: newOrder.value.complaint.trim(),
      assignedAdvisorId: newOrder.value.assignedAdvisorId || undefined,
      reception: {
        serviceType: newOrder.value.serviceType,
        mileage: Number(newOrder.value.mileage) || 0,
        fuelLevel: newOrder.value.fuelLevel,
        vehicleCondition: newOrder.value.vehicleCondition.trim(),
        accessories: newOrder.value.accessories.trim(),
        notes: newOrder.value.notes.trim(),
        billing: newOrder.value.billing,
      },
    });

    for (const file of initialPhotos.value) {
      if (file.size <= 5 * 1024 * 1024) {
        const base64 = await readFileAsBase64(file);
        await api.post(`/orders/${created._id}/photos`, {
          stage: 'RECEPTION',
          caption: 'Ingreso inicial',
          photo: { data: base64, mimeType: file.type || 'image/jpeg' },
        });
      }
    }

    createDialog.value = false;
    newOrder.value = emptyNewOrder();
    initialPhotos.value = [];
    saved.value = `Orden ${created.folio} creada y notificada al cliente.`;
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    creating.value = false;
  }
}

function openWorkspace(order: OrderDetail): void {
  selectedOrder.value = order;
  workspaceOpen.value = true;
}

function onOrderUpdated(updated: OrderDetail): void {
  selectedOrder.value = updated;
  const idx = orders.value.findIndex(item => item._id === updated._id);
  if (idx >= 0) orders.value[idx] = updated;
}

async function openPdf(order: OrderDetail): Promise<void> {
  try {
    const res = await api.get<Blob>(`/orders/${order._id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

watch(
  () => route.query,
  query => {
    if (typeof query.q === 'string') searchQuery.value = query.q;
    if (query.action === 'new' && canCreate.value) {
      createDialog.value = true;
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
        Recepción vehicular, entrega interna a diagnóstico, checklist técnico, cotizaciones versionadas y PDF.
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
        @click="createDialog = true"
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
        label="Buscar folio, cliente, placa o falla"
        max-width="340"
        prepend-inner-icon="mdi-magnify"
      />
    </div>

    <v-table class="cm-table">
      <thead>
        <tr>
          <th>Folio</th>
          <th>Cliente / Vehículo</th>
          <th>Responsable</th>
          <th>Motivo / Diagnóstico</th>
          <th>Estado</th>
          <th>Autorización</th>
          <th class="text-right">Presupuesto</th>
          <th class="text-right">Acciones</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="order in filteredOrders" :key="order._id">
          <td>
            <span class="cm-mono font-weight-bold">{{ order.folio }}</span>
          </td>
          <td>
            <div class="font-weight-medium">
              {{
                order.vehicleId
                  ? `${order.vehicleId.plate} · ${order.vehicleId.brand} ${order.vehicleId.model}`
                  : '—'
              }}
            </div>
            <div class="text-caption text-medium-emphasis">{{ order.customerId?.name || '—' }}</div>
          </td>
          <td class="text-body-2">{{ actorLabel(order.assignedTechnicianId) }}</td>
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
              <template v-if="order.authorization?.version"> · v{{ order.authorization.version }}</template>
            </v-chip>
          </td>
          <td class="text-right font-weight-bold">{{ formatCurrency(order.quote) }}</td>
          <td class="text-right text-no-wrap">
            <v-btn
              aria-label="Descargar PDF"
              icon="mdi-file-pdf-box"
              size="small"
              variant="text"
              @click="openPdf(order)"
            />
            <v-btn
              prepend-icon="mdi-clipboard-text-outline"
              size="small"
              variant="text"
              @click="openWorkspace(order)"
            >
              {{ isStaff ? 'Gestionar' : 'Detalle' }}
            </v-btn>
          </td>
        </tr>
        <tr v-if="!filteredOrders.length">
          <td class="text-center text-medium-emphasis py-6" colspan="8">
            No se encontraron órdenes con los filtros actuales.
          </td>
        </tr>
      </tbody>
    </v-table>
  </v-card>

  <!-- Create Order Reception Dialog -->
  <v-dialog v-model="createDialog" max-width="720" scrollable>
    <v-card class="cm-card pa-2">
      <v-card-title class="font-weight-bold">Nueva orden de reparación · Recepción</v-card-title>
      <v-card-text class="pt-3" style="max-height: 75vh; overflow-y: auto">
        <v-select
          v-model="newOrder.vehicleId"
          class="mb-2"
          :item-title="(v: VehicleOption) => `${v.plate} · ${v.brand} ${v.model} (${v.year}) — ${v.customerId?.name || 'Cliente'}`"
          item-value="_id"
          :items="vehicles"
          label="Vehículo registrado (cliente asociado)"
        />
        <v-alert v-if="selectedVehicleInfo" class="mb-3" density="compact" type="info" variant="tonal">
          Cliente: <strong>{{ selectedVehicleInfo.customerId?.name || '—' }}</strong> ·
          VIN: <span class="cm-mono">{{ selectedVehicleInfo.vin }}</span> ·
          Color: {{ selectedVehicleInfo.color }}
        </v-alert>

        <v-row dense>
          <v-col cols="12" sm="4">
            <v-select
              v-model="newOrder.serviceType"
              :items="SERVICE_TYPE_OPTIONS"
              label="Tipo de servicio"
            />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model.number="newOrder.mileage"
              label="Kilometraje (km)"
              min="0"
              type="number"
            />
          </v-col>
          <v-col cols="12" sm="4">
            <v-select
              v-model="newOrder.fuelLevel"
              :items="FUEL_LEVEL_OPTIONS"
              label="Nivel de gasolina"
            />
          </v-col>
        </v-row>

        <v-textarea v-model="newOrder.complaint" label="Motivo de ingreso / falla reportada" rows="2" />
        <v-textarea
          v-model="newOrder.vehicleCondition"
          label="Estado actual del vehículo (golpes, rayones, testigos, llantas)"
          rows="2"
        />

        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field v-model="newOrder.accessories" label="Accesorios / pertenencias" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select
              v-model="newOrder.assignedAdvisorId"
              clearable
              item-title="name"
              item-value="_id"
              :items="advisors"
              label="Asesor asignado (opcional)"
            />
          </v-col>
        </v-row>

        <v-text-field v-model="newOrder.notes" label="Observaciones de recepción" />

        <v-switch
          v-model="newOrder.billing.required"
          color="primary"
          density="compact"
          label="Solicita factura"
        />
        <v-row v-if="newOrder.billing.required" dense>
          <v-col cols="12" sm="4">
            <v-text-field v-model="newOrder.billing.rfc" label="RFC" />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field v-model="newOrder.billing.businessName" label="Razón social" />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field v-model="newOrder.billing.cfdiUse" label="Uso / referencia" />
          </v-col>
        </v-row>

        <v-file-input
          v-model="initialPhotos"
          accept="image/*"
          chips
          label="Fotografías de recepción (opcional, máx. 5 MB c/u)"
          multiple
          prepend-icon="mdi-camera-outline"
        />
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" @click="createDialog = false">Cancelar</v-btn>
        <v-btn color="primary" :loading="creating" variant="flat" @click="create">Crear orden</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <OrderWorkspaceDialog
    v-model="workspaceOpen"
    :order="selectedOrder"
    :staff="staff"
    @notify="message => (saved = message)"
    @updated="onOrderUpdated"
  />
</template>
