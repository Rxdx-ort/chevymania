<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useDisplay, useTheme } from 'vuetify';
import { api } from './api';
import { auth, logout, type Permission } from './auth';
import { currentTheme, isDarkTheme, toggleThemeMode } from './theme';

type NavigationItem = {
  title: string;
  to: string;
  icon: string;
  show: boolean;
  badge?: number;
  badgeColor?: string;
};

type OrderSummary = { status: string };

const router = useRouter();
const theme = useTheme();
const { mdAndUp } = useDisplay();

const drawer = ref(true);
const globalSearch = ref('');
const activeOrdersCount = ref(0);
const totalOrdersCount = ref(0);
const customersCount = ref(0);

const can = (permission: Permission): boolean =>
  Boolean(auth.user?.permissions.includes(permission));

const canSeeOrders = computed(() => auth.user?.role === 'CUSTOMER' || can('orders:read'));

const items = computed<NavigationItem[]>(() => [
  { title: 'Dashboard Global', to: '/', icon: 'mdi-view-dashboard-outline', show: true },
  {
    title: 'Clientes & Vehículos',
    to: '/customers',
    icon: 'mdi-account-group-outline',
    show: can('customers:read'),
    badge: customersCount.value || undefined,
    badgeColor: 'secondary',
  },
  {
    title: 'Órdenes de Taller',
    to: '/orders',
    icon: 'mdi-clipboard-text-outline',
    show: canSeeOrders.value,
    badge: activeOrdersCount.value || undefined,
    badgeColor: 'warning',
  },
  { title: 'Usuarios', to: '/users', icon: 'mdi-account-cog-outline', show: can('users:read') },
  { title: 'Roles', to: '/roles', icon: 'mdi-shield-account-outline', show: can('roles:read') },
  { title: 'Talleres', to: '/workshops', icon: 'mdi-garage-variant', show: can('workshops:read') },
]);

const initials = computed(() => {
  const parts = (auth.user?.name || 'CM').trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('');
});

const orderProgressPercent = computed(() => {
  if (!totalOrdersCount.value) return 0;
  return Math.min(100, Math.round((activeOrdersCount.value / totalOrdersCount.value) * 100));
});

async function refreshSidebarCounts(): Promise<void> {
  if (!auth.user) return;
  try {
    if (canSeeOrders.value) {
      const orders = (await api.get<OrderSummary[]>('/orders')).data;
      totalOrdersCount.value = orders.length;
      activeOrdersCount.value = orders.filter(
        order => !['DELIVERED', 'CANCELLED'].includes(order.status),
      ).length;
    } else {
      totalOrdersCount.value = 0;
      activeOrdersCount.value = 0;
    }

    if (can('customers:read')) {
      const customers = (await api.get<unknown[]>('/customers')).data;
      customersCount.value = customers.length;
    } else {
      customersCount.value = 0;
    }
  } catch {
    // Sidebar badges are non-blocking enhancements.
  }
}

function handleThemeToggle(): void {
  const next = toggleThemeMode();
  theme.global.name.value = next;
}

async function runGlobalSearch(): Promise<void> {
  const query = globalSearch.value.trim();
  if (!query) return;
  if (canSeeOrders.value) {
    await router.push({ path: '/orders', query: { q: query } });
  } else if (can('customers:read')) {
    await router.push({ path: '/customers', query: { q: query } });
  }
}

async function exit(): Promise<void> {
  logout();
  await router.push('/login');
}

watch(
  () => auth.user?.id,
  () => {
    theme.global.name.value = currentTheme.value;
    void refreshSidebarCounts();
  },
  { immediate: true },
);
</script>

<template>
  <v-app>
    <template v-if="auth.user">
      <v-navigation-drawer
        v-model="drawer"
        class="cm-sidebar"
        :permanent="mdAndUp"
        width="264"
      >
        <div class="cm-brand">
          <div class="cm-brand-logo">
            <v-icon color="white" icon="mdi-car-wrench" size="22" />
          </div>
          <div class="min-w-0">
            <strong class="cm-brand-title">CHEVYMANIA</strong>
            <small class="cm-brand-sub">GESTIÓN AUTOMOTRIZ & TALLER</small>
          </div>
        </div>

        <div class="px-3 mb-4">
          <router-link
            class="cm-sidebar-spotlight"
            :to="can('orders:create') ? '/orders?action=new' : canSeeOrders ? '/orders' : '/'"
          >
            <div class="cm-spotlight-icon">
              <v-icon color="#818cf8" icon="mdi-wrench-clock" size="20" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="cm-spotlight-title">
                {{ can('orders:create') ? 'Recepción Rápida' : 'Panel Operativo' }}
              </div>
              <div class="cm-spotlight-sub">
                {{
                  can('orders:create')
                    ? 'Registrar ingreso y folio'
                    : auth.user.role === 'CUSTOMER'
                      ? 'Seguimiento de tus vehículos'
                      : `Rol ${auth.user.role}`
                }}
              </div>
            </div>
            <v-icon color="#818cf8" icon="mdi-chevron-right" size="18" />
          </router-link>
        </div>

        <div class="cm-nav-label px-4 mb-2">MÓDULOS PRINCIPALES</div>

        <v-list class="px-3 cm-nav-list" density="comfortable" nav>
          <v-list-item
            v-for="item in items.filter(entry => entry.show)"
            :key="item.to"
            active-class="cm-nav-active"
            class="cm-nav-item mb-1"
            :prepend-icon="item.icon"
            :title="item.title"
            :to="item.to"
          >
            <template v-if="item.badge" #append>
              <span
                class="cm-nav-badge"
                :class="item.badgeColor === 'warning' ? 'cm-nav-badge--amber' : ''"
              >
                {{ item.badge }}
              </span>
            </template>
          </v-list-item>
        </v-list>

        <template #append>
          <div class="px-3 pb-3">
            <div v-if="canSeeOrders" class="cm-sidebar-status mb-3">
              <div class="d-flex justify-space-between align-center mb-1">
                <span class="cm-status-caption">Órdenes en proceso</span>
                <span class="cm-status-pct">{{ orderProgressPercent }}%</span>
              </div>
              <div class="cm-status-value">{{ activeOrdersCount }} Activas</div>
              <v-progress-linear
                class="mt-2"
                color="primary"
                height="5"
                :model-value="orderProgressPercent"
                rounded
              />
            </div>

            <div class="cm-user-card">
              <div class="cm-user-avatar">{{ initials }}</div>
              <div class="cm-user-meta">
                <div class="cm-user-name">{{ auth.user.name }}</div>
                <div class="cm-user-role">{{ auth.user.role }} · {{ auth.user.email }}</div>
              </div>
              <v-btn
                aria-label="Cerrar sesión"
                color="secondary"
                icon="mdi-logout"
                size="small"
                variant="text"
                @click="exit"
              />
            </div>
          </div>
        </template>
      </v-navigation-drawer>

      <v-app-bar class="cm-topbar" elevation="0" height="68">
        <v-btn
          v-if="!mdAndUp"
          class="mr-2"
          icon="mdi-menu"
          variant="text"
          @click="drawer = !drawer"
        />

        <div class="cm-search-wrap">
          <v-text-field
            v-model="globalSearch"
            bg-color="surface"
            class="cm-global-search"
            density="compact"
            hide-details
            placeholder="Buscar folios, placas, clientes..."
            prepend-inner-icon="mdi-magnify"
            single-line
            @keyup.enter="runGlobalSearch"
          />
        </div>

        <v-spacer />

        <div class="d-flex align-center ga-2 pr-3">
          <v-btn
            class="cm-pill-btn"
            :prepend-icon="isDarkTheme ? 'mdi-white-balance-sunny' : 'mdi-weather-night'"
            size="small"
            variant="outlined"
            @click="handleThemeToggle"
          >
            {{ isDarkTheme ? 'Claro' : 'Oscuro' }}
          </v-btn>

          <div class="cm-live-pill d-none d-sm-inline-flex">
            <span class="cm-live-dot" />
            <span>EN OPERACIÓN</span>
          </div>

          <v-btn
            v-if="can('customers:create')"
            class="d-none d-md-inline-flex cm-pill-btn"
            prepend-icon="mdi-account-plus-outline"
            size="small"
            to="/customers?action=new-customer"
            variant="outlined"
          >
            + Cliente
          </v-btn>

          <v-btn
            v-if="can('orders:create')"
            color="primary"
            prepend-icon="mdi-plus-box-outline"
            size="small"
            to="/orders?action=new"
            variant="flat"
          >
            Nueva Orden
          </v-btn>
        </div>
      </v-app-bar>

      <v-main class="cm-main">
        <v-container class="cm-workspace" fluid>
          <router-view />
        </v-container>
      </v-main>
    </template>

    <router-view v-else />
  </v-app>
</template>

<style scoped>
.cm-sidebar {
  background-color: #0b1222 !important;
  color: #e2e8f0 !important;
  border-right: 1px solid rgba(148, 163, 184, 0.14) !important;
}

.cm-brand {
  padding: 20px 18px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.cm-brand-logo {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, #4f46e5, #6366f1);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 20px rgba(99, 102, 241, 0.35);
  flex-shrink: 0;
}

.cm-brand-title {
  display: block;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: #f8fafc;
}

.cm-brand-sub {
  display: block;
  font-size: 9.5px;
  letter-spacing: 0.09em;
  color: #94a3b8;
  margin-top: 2px;
}

.cm-sidebar-spotlight {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  text-decoration: none;
  background: rgba(99, 102, 241, 0.12);
  border: 1px solid rgba(99, 102, 241, 0.35);
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease;
}

.cm-sidebar-spotlight:hover {
  background: rgba(99, 102, 241, 0.2);
  border-color: rgba(129, 140, 248, 0.6);
}

.cm-spotlight-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: rgba(99, 102, 241, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
}

.cm-spotlight-title {
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
}

.cm-spotlight-sub {
  font-size: 11px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cm-nav-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #64748b;
}

.cm-nav-item {
  border-radius: 10px !important;
  color: #cbd5e1 !important;
  min-height: 42px !important;
}

.cm-nav-active {
  background: rgba(99, 102, 241, 0.18) !important;
  border: 1px solid rgba(99, 102, 241, 0.45);
  color: #ffffff !important;
}

.cm-nav-badge {
  font-size: 11px;
  font-weight: 700;
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  color: #e2e8f0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.cm-nav-badge--amber {
  background: #f59e0b;
  color: #0b1222;
}

.cm-sidebar-status {
  padding: 12px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.cm-status-caption {
  font-size: 11.5px;
  color: #94a3b8;
}

.cm-status-pct {
  font-size: 11px;
  font-weight: 700;
  color: #818cf8;
}

.cm-status-value {
  font-size: 16px;
  font-weight: 700;
  color: #f8fafc;
}

.cm-user-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid rgba(148, 163, 184, 0.14);
}

.cm-user-avatar {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: rgba(99, 102, 241, 0.25);
  border: 1px solid rgba(129, 140, 248, 0.4);
  color: #e0e7ff;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.cm-user-meta {
  min-width: 0;
  flex: 1;
}

.cm-user-name {
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cm-user-role {
  font-size: 11px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cm-topbar {
  background-color: var(--cm-bg) !important;
  border-bottom: 1px solid var(--cm-border) !important;
  padding-left: 16px;
}

.cm-search-wrap {
  width: 100%;
  max-width: 340px;
}

.cm-pill-btn {
  border-color: var(--cm-border) !important;
}

.cm-live-pill {
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: #34d399;
}

.cm-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #10b981;
  box-shadow: 0 0 8px #10b981;
}

.cm-main {
  background-color: var(--cm-bg);
}

.cm-workspace {
  padding: 24px 28px 36px;
  max-width: 1480px;
}

@media (max-width: 600px) {
  .cm-workspace {
    padding: 16px;
  }
}
</style>
