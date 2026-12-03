<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, errorMessage } from '../api';
import { auth, type Permission } from '../auth';
import {
  authStatusColor,
  authStatusLabel,
  formatCurrency,
  orderStatusColor,
  orderStatusLabel,
} from '../orderMeta';

type OrderRecord = {
  _id: string;
  folio: string;
  status: string;
  complaint: string;
  diagnosis?: string;
  quote?: number;
  authorization?: { status?: string };
  vehicleId?: { plate: string; brand: string; model: string; year: number };
};

type QuickLink = { title: string; to: string; icon: string };

const orders = ref<OrderRecord[]>([]);
const vehiclesCount = ref(0);
const customersCount = ref(0);
const workshopsCount = ref(0);
const loading = ref(false);
const error = ref('');

const can = (permission: Permission): boolean =>
  Boolean(auth.user?.permissions.includes(permission));

const isGuest = computed(() => auth.user?.role === 'GUEST');
const isCustomer = computed(() => auth.user?.role === 'CUSTOMER');
const canSeeOrders = computed(() => isCustomer.value || can('orders:read'));

const activeOrders = computed(() =>
  orders.value.filter(order => !['DELIVERED', 'CANCELLED'].includes(order.status)),
);

const deliveredOrders = computed(() =>
  orders.value.filter(order => order.status === 'DELIVERED'),
);

const totalQuoted = computed(() =>
  activeOrders.value.reduce((sum, order) => sum + (Number(order.quote) || 0), 0),
);

const quotedCount = computed(
  () => activeOrders.value.filter(order => Number(order.quote) > 0).length,
);

const pipelineStages = computed(() => {
  const countIn = (statuses: string[]) =>
    orders.value.filter(order => statuses.includes(order.status)).length;

  const stages = [
    { key: 'received', label: 'RECEPCIÓN', count: countIn(['RECEIVED']), color: '#243147' },
    { key: 'diagnosis', label: 'DIAGNÓSTICO', count: countIn(['DIAGNOSIS']), color: '#1e255e' },
    {
      key: 'auth',
      label: 'AUTORIZACIÓN',
      count: countIn(['PENDING_AUTHORIZATION', 'AUTHORIZED']),
      color: '#312e81',
    },
    {
      key: 'repair',
      label: 'EN REPARACIÓN',
      count: countIn(['PENDING_PARTS', 'IN_REPAIR', 'PENDING_VALIDATION']),
      color: '#4f46e5',
    },
    {
      key: 'done',
      label: 'LISTA / ENTREGADA',
      count: countIn(['READY_FOR_DELIVERY', 'DELIVERED']),
      color: '#10b981',
    },
  ];

  const maxCount = Math.max(1, ...stages.map(stage => stage.count));
  return stages.map(stage => ({
    ...stage,
    heightPx: Math.max(58, Math.round((stage.count / maxCount) * 148)),
  }));
});

const priorityQueue = computed(() =>
  activeOrders.value
    .slice()
    .sort((a, b) => {
      const rank = (status: string) =>
        ['PENDING_AUTHORIZATION', 'PENDING_PARTS', 'READY_FOR_DELIVERY'].includes(status) ? 0 : 1;
      return rank(a.status) - rank(b.status);
    })
    .slice(0, 4),
);

const quickModules = computed<QuickLink[]>(() => {
  const list: QuickLink[] = [];
  if (can('customers:read')) {
    list.push({ title: 'Clientes & Vehículos', to: '/customers', icon: 'mdi-account-group-outline' });
  }
  if (canSeeOrders.value) {
    list.push({ title: 'Órdenes de Taller', to: '/orders', icon: 'mdi-clipboard-text-outline' });
  }
  if (can('users:read')) {
    list.push({ title: 'Usuarios', to: '/users', icon: 'mdi-account-cog-outline' });
  }
  if (can('roles:read')) {
    list.push({ title: 'Roles', to: '/roles', icon: 'mdi-shield-account-outline' });
  }
  if (can('workshops:read')) {
    list.push({ title: 'Talleres', to: '/workshops', icon: 'mdi-garage-variant' });
  }
  return list;
});

function queueCardTone(status: string): string {
  if (['PENDING_AUTHORIZATION', 'PENDING_PARTS'].includes(status)) return 'cm-queue-item--amber';
  if (status === 'READY_FOR_DELIVERY') return 'cm-queue-item--emerald';
  return 'cm-queue-item--slate';
}

async function loadDashboard(): Promise<void> {
  if (isGuest.value) return;
  loading.value = true;
  error.value = '';
  try {
    const tasks: Promise<void>[] = [];

    if (canSeeOrders.value) {
      tasks.push(
        api.get<OrderRecord[]>('/orders').then(res => {
          orders.value = res.data;
        }),
      );
    }
    if (isCustomer.value || can('vehicles:read')) {
      tasks.push(
        api.get<unknown[]>('/vehicles').then(res => {
          vehiclesCount.value = res.data.length;
        }),
      );
    }
    if (can('customers:read')) {
      tasks.push(
        api.get<unknown[]>('/customers').then(res => {
          customersCount.value = res.data.length;
        }),
      );
    }
    if (can('workshops:read')) {
      tasks.push(
        api.get<unknown[]>('/workshops').then(res => {
          workshopsCount.value = res.data.length;
        }),
      );
    }

    await Promise.all(tasks);
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

onMounted(loadDashboard);
</script>

<template>
  <div v-if="isGuest">
    <div class="cm-page-header">
      <div>
        <div class="cm-kicker mb-1">BIENVENIDO A CHEVYMANIA</div>
        <h1 class="cm-page-title">Hola, {{ auth.user?.name }}</h1>
        <p class="cm-page-subtitle">
          Tu cuenta está activa como invitado. Un administrador asignará tus permisos operativos.
        </p>
      </div>
    </div>

    <v-card class="cm-card pa-6">
      <div class="d-flex align-center ga-4 flex-wrap">
        <div class="cm-icon-badge cm-icon-badge--indigo" style="width: 48px; height: 48px">
          <v-icon icon="mdi-shield-account-outline" size="26" />
        </div>
        <div>
          <div class="text-h6 font-weight-bold">Cuenta de invitado activa</div>
          <div class="text-body-2 text-medium-emphasis mt-1">
            Rol actual: <strong>{{ auth.user?.role }}</strong> · Correo: {{ auth.user?.email }}
          </div>
        </div>
      </div>
    </v-card>
  </div>

  <div v-else>
    <div class="cm-page-header">
      <div>
        <div class="cm-kicker mb-1">CENTRO DE CONTROL · {{ auth.user?.role }}</div>
        <h1 class="cm-page-title">Dashboard Operativo</h1>
        <p class="cm-page-subtitle">
          {{
            isCustomer
              ? 'Resumen en tiempo real de tus vehículos y órdenes de servicio.'
              : 'Visión ejecutiva de órdenes, presupuestos, vehículos y clientes del taller.'
          }}
        </p>
      </div>

      <div class="d-flex flex-wrap ga-2">
        <v-btn
          v-for="mod in quickModules"
          :key="mod.to"
          class="cm-pill-btn"
          :prepend-icon="mod.icon"
          size="small"
          :to="mod.to"
          variant="outlined"
        >
          {{ mod.title }}
        </v-btn>
      </div>
    </div>

    <v-alert v-if="error" class="mb-5" closable type="error" variant="tonal" @click:close="error = ''">
      {{ error }}
    </v-alert>

    <!-- Row 1: KPI Cards -->
    <v-row class="mb-2">
      <v-col cols="12" sm="6" lg="3">
        <v-card class="cm-card cm-card-interactive pa-5 fill-height">
          <div class="d-flex justify-space-between align-start">
            <span class="cm-kicker">ÓRDENES ACTIVAS</span>
            <span class="cm-icon-badge cm-icon-badge--indigo">
              <v-icon icon="mdi-clipboard-pulse-outline" size="20" />
            </span>
          </div>
          <div class="cm-kpi-value mt-3">{{ activeOrders.length }}</div>
          <div class="d-flex justify-space-between align-center mt-3">
            <span class="cm-kpi-sub">{{ orders.length }} órdenes totales</span>
            <router-link class="cm-kpi-link" to="/orders">Ver órdenes ›</router-link>
          </div>
        </v-card>
      </v-col>

      <v-col cols="12" sm="6" lg="3">
        <v-card class="cm-card cm-card-interactive pa-5 fill-height">
          <div class="d-flex justify-space-between align-start">
            <span class="cm-kicker">PRESUPUESTOS ACTIVOS</span>
            <span class="cm-icon-badge cm-icon-badge--sky">
              <v-icon icon="mdi-file-document-outline" size="20" />
            </span>
          </div>
          <div class="cm-kpi-value mt-3">{{ formatCurrency(totalQuoted) }}</div>
          <div class="d-flex justify-space-between align-center mt-3">
            <span class="cm-kpi-sub">{{ quotedCount }} con cotización</span>
            <router-link class="cm-kpi-link" to="/orders">Cotizaciones ›</router-link>
          </div>
        </v-card>
      </v-col>

      <v-col cols="12" sm="6" lg="3">
        <v-card class="cm-card cm-card-interactive pa-5 fill-height">
          <div class="d-flex justify-space-between align-start">
            <span class="cm-kicker">VEHÍCULOS EN SISTEMA</span>
            <span class="cm-icon-badge cm-icon-badge--emerald">
              <v-icon icon="mdi-car-multiple" size="20" />
            </span>
          </div>
          <div class="cm-kpi-value mt-3">{{ vehiclesCount }}</div>
          <div class="d-flex justify-space-between align-center mt-3">
            <span class="cm-kpi-sub">Fichas verificadas</span>
            <router-link
              class="cm-kpi-link cm-kpi-link--emerald"
              :to="can('customers:read') ? '/customers' : '/orders'"
            >
              {{ can('customers:read') ? 'Ver flota ›' : 'Ver detalle ›' }}
            </router-link>
          </div>
        </v-card>
      </v-col>

      <v-col cols="12" sm="6" lg="3">
        <v-card class="cm-card cm-card-interactive pa-5 fill-height">
          <div class="d-flex justify-space-between align-start">
            <span class="cm-kicker">
              {{ can('customers:read') ? 'CLIENTES REGISTRADOS' : 'ÓRDENES ENTREGADAS' }}
            </span>
            <span class="cm-icon-badge cm-icon-badge--amber">
              <v-icon
                :icon="can('customers:read') ? 'mdi-account-check-outline' : 'mdi-check-decagram-outline'"
                size="20"
              />
            </span>
          </div>
          <div class="cm-kpi-value mt-3">
            {{ can('customers:read') ? customersCount : deliveredOrders.length }}
          </div>
          <div class="d-flex justify-space-between align-center mt-3">
            <span class="cm-kpi-sub">
              {{
                can('workshops:read')
                  ? `${workshopsCount} talleres registrados`
                  : `${deliveredOrders.length} entregadas`
              }}
            </span>
            <router-link
              class="cm-kpi-link"
              :to="can('customers:read') ? '/customers' : '/orders'"
            >
              Explorar ›
            </router-link>
          </div>
        </v-card>
      </v-col>
    </v-row>

    <!-- Row 2: Pipeline + Priority Queue -->
    <v-row class="mb-2">
      <v-col cols="12" lg="8">
        <v-card class="cm-card pa-5 fill-height">
          <div class="d-flex justify-space-between align-start flex-wrap ga-2 mb-5">
            <div>
              <h2 class="text-h6 font-weight-bold">Pipeline de Órdenes del Taller</h2>
              <p class="text-body-2 text-medium-emphasis mb-0">
                Flujo operativo y carga actual por etapa de reparación
              </p>
            </div>
            <v-btn
              color="primary"
              :loading="loading"
              prepend-icon="mdi-refresh"
              size="small"
              variant="tonal"
              @click="loadDashboard"
            >
              Actualizar Pipeline
            </v-btn>
          </div>

          <div class="cm-pipeline-grid">
            <div v-for="stage in pipelineStages" :key="stage.key" class="cm-pipeline-col">
              <div
                class="cm-pipeline-bar"
                :style="{ height: `${stage.heightPx}px`, background: stage.color }"
              >
                <span class="cm-pipeline-count">{{ stage.count }}</span>
              </div>
              <div class="cm-pipeline-label">{{ stage.label }}</div>
            </div>
          </div>
        </v-card>
      </v-col>

      <v-col cols="12" lg="4">
        <v-card class="cm-card pa-5 fill-height">
          <div class="d-flex justify-space-between align-center mb-4">
            <h2 class="text-h6 font-weight-bold">Atención Prioritaria</h2>
            <v-chip color="primary" size="small" variant="tonal">
              {{ activeOrders.length }} activas
            </v-chip>
          </div>

          <div v-if="priorityQueue.length" class="d-flex flex-column ga-3">
            <router-link
              v-for="item in priorityQueue"
              :key="item._id"
              class="cm-queue-item"
              :class="queueCardTone(item.status)"
              to="/orders"
            >
              <div class="d-flex justify-space-between align-center mb-1">
                <span class="cm-mono font-weight-bold">{{ item.folio }}</span>
                <v-chip :color="orderStatusColor(item.status)" size="x-small" variant="tonal">
                  {{ orderStatusLabel(item.status) }}
                </v-chip>
              </div>
              <div class="cm-queue-title">
                {{
                  item.vehicleId
                    ? `${item.vehicleId.plate} · ${item.vehicleId.brand} ${item.vehicleId.model}`
                    : 'Vehículo en proceso'
                }}
              </div>
              <div class="cm-queue-sub">{{ item.complaint }}</div>
            </router-link>
          </div>

          <div v-else class="text-body-2 text-medium-emphasis py-8 text-center">
            No hay órdenes pendientes de atención prioritaria.
          </div>
        </v-card>
      </v-col>
    </v-row>

    <!-- Row 3: Active Orders & Budgets Table -->
    <v-card class="cm-card pa-5 mt-4">
      <div class="d-flex justify-space-between align-center flex-wrap ga-2 mb-4">
        <div>
          <h2 class="text-h6 font-weight-bold">Órdenes Activas & Presupuestos</h2>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Seguimiento de diagnóstico, autorización y cotización
          </p>
        </div>
        <v-chip color="primary" variant="outlined">
          Total activo: {{ formatCurrency(totalQuoted) }}
        </v-chip>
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
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in activeOrders.slice(0, 8)" :key="order._id">
            <td>
              <span class="cm-mono font-weight-bold">{{ order.folio }}</span>
            </td>
            <td>
              {{
                order.vehicleId
                  ? `${order.vehicleId.plate} · ${order.vehicleId.brand} ${order.vehicleId.model}`
                  : '—'
              }}
            </td>
            <td class="text-medium-emphasis">
              {{ order.diagnosis || order.complaint }}
            </td>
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
          </tr>
          <tr v-if="!activeOrders.length">
            <td class="text-center text-medium-emphasis py-6" colspan="6">
              No hay órdenes activas registradas.
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
  </div>
</template>

<style scoped>
.cm-kpi-value {
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.cm-kpi-sub {
  font-size: 12.5px;
  color: var(--cm-text-muted);
}

.cm-kpi-link {
  font-size: 12.5px;
  font-weight: 600;
  color: #818cf8;
  text-decoration: none;
}

.cm-kpi-link--emerald {
  color: #34d399;
}

.cm-kpi-link:hover {
  text-decoration: underline;
}

.cm-pipeline-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
  align-items: end;
  min-height: 185px;
  padding-top: 8px;
}

.cm-pipeline-col {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
}

.cm-pipeline-bar {
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: height 0.25s ease;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.cm-pipeline-count {
  font-size: 20px;
  font-weight: 800;
  color: #ffffff;
}

.cm-pipeline-label {
  text-align: center;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--cm-text-muted);
}

.cm-queue-item {
  display: block;
  text-decoration: none;
  color: inherit;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--cm-border);
  transition:
    border-color 0.16s ease,
    transform 0.16s ease;
}

.cm-queue-item:hover {
  transform: translateY(-1px);
  border-color: var(--cm-border-strong);
}

.cm-queue-item--amber {
  background: rgba(245, 158, 11, 0.1);
  border-left: 3px solid #f59e0b;
}

.cm-queue-item--emerald {
  background: rgba(16, 185, 129, 0.1);
  border-left: 3px solid #10b981;
}

.cm-queue-item--slate {
  background: rgba(99, 102, 241, 0.08);
  border-left: 3px solid #6366f1;
}

.cm-queue-title {
  font-size: 13.5px;
  font-weight: 600;
}

.cm-queue-sub {
  font-size: 12px;
  color: var(--cm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

@media (max-width: 720px) {
  .cm-pipeline-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
