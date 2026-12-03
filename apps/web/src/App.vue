<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { auth, logout, type Permission } from './auth';

type NavigationItem = { title: string; to: string; icon: string; show: boolean };

const router = useRouter();
const can = (permission: Permission): boolean =>
  Boolean(auth.user?.permissions.includes(permission));

const items = computed<NavigationItem[]>(() => [
  { title: 'Inicio', to: '/', icon: 'mdi-view-dashboard-outline', show: true },
  {
    title: 'Clientes',
    to: '/customers',
    icon: 'mdi-account-group-outline',
    show: can('customers:read'),
  },
  {
    title: 'Órdenes',
    to: '/orders',
    icon: 'mdi-clipboard-text-outline',
    show: auth.user?.role === 'CUSTOMER' || can('orders:read'),
  },
  { title: 'Usuarios', to: '/users', icon: 'mdi-account-cog-outline', show: can('users:read') },
  { title: 'Roles', to: '/roles', icon: 'mdi-shield-account-outline', show: can('roles:read') },
  { title: 'Talleres', to: '/workshops', icon: 'mdi-garage-variant', show: can('workshops:read') },
]);

async function exit(): Promise<void> {
  logout();
  await router.push('/login');
}
</script>

<template>
  <v-app>
    <template v-if="auth.user">
      <v-navigation-drawer color="primary" permanent width="252">
        <div class="brand">
          <v-icon icon="mdi-car-wrench" size="30" />
          <div>
            <strong>Chevymania</strong>
            <small>Gestión de Taller</small>
          </div>
        </div>
        <v-list density="comfortable" nav>
          <v-list-item
            v-for="item in items.filter(item => item.show)"
            :key="item.to"
            :prepend-icon="item.icon"
            :title="item.title"
            :to="item.to"
          />
        </v-list>
        <template #append>
          <div class="user-box">
            <v-avatar color="accent" size="34">{{ auth.user.name.slice(0, 1) }}</v-avatar>
            <div>
              <b>{{ auth.user.name }}</b>
              <small>{{ auth.user.role }} · {{ auth.user.email }}</small>
            </div>
            <v-btn
              aria-label="Cerrar sesión"
              icon="mdi-logout"
              size="small"
              variant="text"
              @click="exit"
            />
          </div>
        </template>
      </v-navigation-drawer>
      <v-app-bar color="surface" elevation="0">
        <v-app-bar-title>
          <span class="overline">CHEVYMANIA / OPERACIÓN</span>
          <br />
          <strong>{{ String($route.name || 'Inicio') }}</strong>
        </v-app-bar-title>
        <v-avatar color="primary" size="34">{{ auth.user.name.slice(0, 1) }}</v-avatar>
      </v-app-bar>
      <v-main>
        <v-container class="workspace" fluid>
          <router-view />
        </v-container>
      </v-main>
    </template>
    <router-view v-else />
  </v-app>
</template>

<style>
body {
  font-family: Inter, system-ui, sans-serif;
  color: #172033;
}
.workspace {
  padding: 28px 34px;
}
.brand {
  padding: 28px 24px;
  color: #fff;
  display: flex;
  gap: 12px;
  align-items: center;
}
.brand strong,
.brand small,
.user-box small {
  display: block;
}
.brand small {
  opacity: 0.68;
  font-size: 12px;
}
.user-box {
  padding: 18px;
  display: flex;
  align-items: center;
  gap: 10px;
  color: #fff;
}
.user-box div {
  min-width: 0;
  flex: 1;
}
.user-box small {
  font-size: 11px;
  opacity: 0.7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.overline {
  font-size: 10px;
  letter-spacing: 0.12em;
  color: #667085;
}
</style>
