<script setup lang="ts">
import { computed } from 'vue';
import { auth, type Permission } from '../auth';

type QuickAction = {
  title: string;
  text: string;
  icon: string;
  to: string;
  permission?: Permission;
  roles?: string[];
};

const actions: QuickAction[] = [
  {
    title: 'Clientes',
    text: 'Consulta la información de clientes registrados.',
    icon: 'mdi-account-group-outline',
    to: '/customers',
    permission: 'customers:read',
  },
  {
    title: 'Órdenes',
    text: 'Consulta el avance de las órdenes de reparación.',
    icon: 'mdi-clipboard-text-outline',
    to: '/orders',
    permission: 'orders:read',
    roles: ['CUSTOMER'],
  },
  {
    title: 'Usuarios',
    text: 'Administra el acceso del equipo al sistema.',
    icon: 'mdi-account-cog-outline',
    to: '/users',
    permission: 'users:read',
  },
  {
    title: 'Roles',
    text: 'Gestiona el catálogo de roles disponibles.',
    icon: 'mdi-shield-account-outline',
    to: '/roles',
    permission: 'roles:read',
  },
  {
    title: 'Talleres',
    text: 'Consulta y registra los talleres mecánicos.',
    icon: 'mdi-garage-variant',
    to: '/workshops',
    permission: 'workshops:read',
  },
];

const availableActions = computed(() =>
  actions.filter(action => {
    const hasPermission = Boolean(
      action.permission && auth.user?.permissions.includes(action.permission),
    );
    const hasRole = Boolean(action.roles && auth.user && action.roles.includes(auth.user.role));
    return hasPermission || hasRole;
  }),
);
</script>

<template>
  <h1 class="text-h4 mb-2">Bienvenido, {{ auth.user?.name }}</h1>
  <p class="text-body-1">
    {{
      auth.user?.role === 'GUEST'
        ? 'Tu cuenta está activa como invitado. Las opciones disponibles aparecerán conforme se te asignen permisos.'
        : 'Estas son las funciones disponibles para tu rol actual.'
    }}
  </p>
  <v-alert class="mt-6" type="info" variant="tonal">Rol activo: {{ auth.user?.role }}</v-alert>
  <v-row class="mt-2">
    <v-col v-for="action in availableActions" :key="action.to" cols="12" md="6" lg="4">
      <v-card class="fill-height" :to="action.to" variant="outlined">
        <v-card-item>
          <template #prepend><v-icon color="primary" :icon="action.icon" /></template>
          <v-card-title>{{ action.title }}</v-card-title>
        </v-card-item>
        <v-card-text>{{ action.text }}</v-card-text>
      </v-card>
    </v-col>
  </v-row>
</template>
