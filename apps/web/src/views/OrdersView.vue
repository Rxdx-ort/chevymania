<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, errorMessage } from '../api';
import { auth } from '../auth';
import ConfirmEditDialog from '../components/ConfirmEditDialog.vue';

type AuthorizationStatus = 'NOT_REQUESTED' | 'PENDING' | 'APPROVED' | 'REJECTED';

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

const orders = ref<Order[]>([]);
const vehicles = ref<Vehicle[]>([]);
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

onMounted(load);
</script>

<template>
  <div class="d-flex align-center mb-5">
    <h1 class="text-h4">{{ isStaff ? 'Órdenes de reparación' : 'Mis órdenes' }}</h1>
    <v-spacer />
    <v-btn v-if="canCreate" color="primary" @click="dialog = true">Nueva orden</v-btn>
  </div>

  <v-alert v-if="error" class="mb-4" type="error" closable @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" type="success" closable @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-card>
    <v-table>
      <thead>
        <tr>
          <th>Folio</th>
          <th>Vehículo</th>
          <th>Motivo</th>
          <th>Estado</th>
          <th v-if="canUpdate">Acción</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="order in orders" :key="order._id">
          <td>{{ order.folio }}</td>
          <td>
            {{
              order.vehicleId
                ? `${order.vehicleId.plate} · ${order.vehicleId.brand} ${order.vehicleId.model}`
                : '—'
            }}
          </td>
          <td>{{ order.complaint }}</td>
          <td>
            <v-chip color="primary" size="small">{{ order.status }}</v-chip>
          </td>
          <td v-if="canUpdate">
            <v-btn size="small" variant="text" @click="openEditor(order)">Actualizar</v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>
  </v-card>

  <v-dialog v-model="dialog" max-width="550">
    <v-card title="Nueva orden">
      <v-card-text>
        <v-select
          v-model="newOrder.vehicleId"
          :items="vehicles"
          :item-title="(v: Vehicle) => `${v.plate} · ${v.brand} ${v.model}`"
          item-value="_id"
          label="Vehículo"
        />
        <v-textarea v-model="newOrder.complaint" label="Motivo de ingreso" />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="dialog = false">Cancelar</v-btn>
        <v-btn color="primary" @click="create">Crear</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog
    :model-value="Boolean(editor)"
    max-width="600"
    @update:model-value="value => !value && (editor = null)"
  >
    <v-card v-if="editor" title="Actualizar orden">
      <v-card-text>
        <v-select v-model="editor.status" :items="statuses" label="Estado" />
        <v-textarea v-model="editor.diagnosis" label="Diagnóstico" />
        <v-text-field v-model.number="editor.quote" label="Presupuesto" type="number" />
        <v-select
          v-model="editor.authorization.status"
          :items="authorizationStatuses"
          label="Autorización"
        />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="editor = null">Cancelar</v-btn>
        <v-btn color="primary" @click="requestSave">Guardar</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <ConfirmEditDialog
    v-model="editConfirmation"
    message="¿Deseas confirmar la actualización de esta orden?"
    @confirm="save"
  />
</template>
