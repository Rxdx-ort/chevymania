<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, errorMessage } from '../api';

type User = {
  _id: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  email: string;
  role: string;
  status?: string;
  lastLoginAt?: string;
};

const users = ref<User[]>([]);
const error = ref('');
const saved = ref('');
const query = ref('');
const dialog = ref(false);
const form = ref({
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  role: 'RECEPTIONIST',
  status: 'ACTIVE',
});

const roleOptions = [
  { title: 'Administrador', value: 'ADMIN' },
  { title: 'Recepcionista', value: 'RECEPTIONIST' },
  { title: 'Asesor', value: 'ADVISOR' },
  { title: 'Técnico', value: 'TECHNICIAN' },
  { title: 'Inventario', value: 'INVENTORY' },
];

const filtered = computed(() =>
  users.value.filter(user =>
    `${user.firstName || user.name || ''} ${user.lastName || ''} ${user.email} ${user.role}`
      .toLowerCase()
      .includes(query.value.toLowerCase()),
  ),
);

const activeUsersCount = computed(
  () => users.value.filter(user => (user.status || 'ACTIVE') === 'ACTIVE').length,
);

async function load(): Promise<void> {
  try {
    users.value = (await api.get<User[]>('/users')).data;
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function save(): Promise<void> {
  error.value = '';
  try {
    await api.post('/users', form.value);
    dialog.value = false;
    form.value = {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      role: 'RECEPTIONIST',
      status: 'ACTIVE',
    };
    saved.value = 'Usuario creado correctamente.';
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function toggleStatus(user: User): Promise<void> {
  error.value = '';
  try {
    const nextStatus = (user.status || 'ACTIVE') === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    await api.patch(`/users/${user._id}/status`, { status: nextStatus });
    saved.value = `Estado actualizado a ${nextStatus}.`;
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

onMounted(load);
</script>

<template>
  <div class="cm-page-header">
    <div>
      <div class="cm-kicker mb-1">EQUIPO Y ACCESOS</div>
      <h1 class="cm-page-title">Usuarios</h1>
      <p class="cm-page-subtitle">Administra el acceso del equipo operativo y cuentas del taller.</p>
    </div>
    <v-btn color="primary" prepend-icon="mdi-account-plus" variant="flat" @click="dialog = true">
      Nuevo usuario
    </v-btn>
  </div>

  <v-alert v-if="error" class="mb-4" closable type="error" variant="tonal" @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" closable type="success" variant="tonal" @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-row class="mb-3">
    <v-col cols="12" sm="4">
      <v-card class="cm-card pa-4">
        <div class="cm-kicker">CUENTAS TOTALES</div>
        <div class="text-h4 font-weight-bold mt-1">{{ users.length }}</div>
      </v-card>
    </v-col>
    <v-col cols="12" sm="4">
      <v-card class="cm-card pa-4">
        <div class="cm-kicker">CUENTAS ACTIVAS</div>
        <div class="text-h4 font-weight-bold text-success mt-1">{{ activeUsersCount }}</div>
      </v-card>
    </v-col>
    <v-col cols="12" sm="4">
      <v-card class="cm-card pa-4 d-flex align-center">
        <v-text-field
          v-model="query"
          density="compact"
          hide-details
          label="Buscar por nombre, correo o rol"
          prepend-inner-icon="mdi-magnify"
        />
      </v-card>
    </v-col>
  </v-row>

  <v-card class="cm-card pa-4">
    <v-table class="cm-table">
      <thead>
        <tr>
          <th>Nombre</th>
          <th>Correo</th>
          <th>Rol</th>
          <th>Estado</th>
          <th>Último acceso</th>
          <th class="text-right">Acción</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="user in filtered" :key="user._id">
          <td class="font-weight-medium">
            {{ `${user.firstName || user.name || ''} ${user.lastName || ''}`.trim() }}
          </td>
          <td class="text-medium-emphasis">{{ user.email }}</td>
          <td>
            <v-chip color="primary" size="small" variant="tonal">{{ user.role }}</v-chip>
          </td>
          <td>
            <v-chip
              :color="(user.status || 'ACTIVE') === 'ACTIVE' ? 'success' : 'secondary'"
              size="small"
              variant="tonal"
            >
              {{ user.status || 'ACTIVE' }}
            </v-chip>
          </td>
          <td>{{ user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : '—' }}</td>
          <td class="text-right">
            <v-btn
              v-if="user.role !== 'OWNER'"
              size="small"
              variant="text"
              @click="toggleStatus(user)"
            >
              {{ (user.status || 'ACTIVE') === 'ACTIVE' ? 'Desactivar' : 'Activar' }}
            </v-btn>
          </td>
        </tr>
        <tr v-if="!filtered.length">
          <td class="text-center text-medium-emphasis py-6" colspan="6">
            No se encontraron usuarios.
          </td>
        </tr>
      </tbody>
    </v-table>
  </v-card>

  <v-dialog v-model="dialog" max-width="600">
    <v-card class="cm-card pa-2">
      <v-card-title class="font-weight-bold">Nuevo usuario</v-card-title>
      <v-card-text class="pt-3">
        <div class="cm-kicker mb-2">INFORMACIÓN PERSONAL</div>
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.firstName" label="Nombre" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.lastName" label="Apellidos" />
          </v-col>
        </v-row>
        <v-text-field v-model="form.email" class="mb-3" label="Correo" type="email" />

        <div class="cm-kicker mb-2">ACCESO Y SEGURIDAD</div>
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-select v-model="form.role" :items="roleOptions" label="Rol" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select v-model="form.status" :items="['ACTIVE', 'INACTIVE']" label="Estado" />
          </v-col>
        </v-row>
        <v-text-field v-model="form.password" label="Contraseña temporal" type="password" />
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" @click="dialog = false">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" @click="save">Crear usuario</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
