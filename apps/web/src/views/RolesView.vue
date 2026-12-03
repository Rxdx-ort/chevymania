<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api, errorMessage } from '../api';

type SystemRole = {
  _id: string;
  name: string;
  normalizedName: string;
  status: 1 | 2 | 3;
  softDeleted: boolean;
};

const roles = ref<SystemRole[]>([]);
const name = ref('');
const error = ref('');
const saved = ref('');
const loading = ref(false);

async function load(): Promise<void> {
  try {
    roles.value = (await api.get<SystemRole[]>('/roles')).data;
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function add(): Promise<void> {
  if (name.value.trim().length < 2) {
    error.value = 'El nombre del rol debe tener al menos 2 caracteres.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    await api.post('/roles', { name: name.value.trim() });
    name.value = '';
    saved.value = 'Rol creado correctamente.';
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

async function setStatus(id: string, status: 1 | 2 | 3): Promise<void> {
  error.value = '';
  try {
    await api.patch(`/roles/${id}/status`, { status });
    saved.value = 'Estado del rol actualizado.';
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

function statusLabel(status: number): string {
  if (status === 1) return 'Activo';
  if (status === 2) return 'Cancelado';
  return 'Suspendido';
}

onMounted(load);
</script>

<template>
  <div class="d-flex justify-space-between mb-5">
    <div>
      <h1>Roles</h1>
      <p>Catálogo de roles del sistema.</p>
    </div>
  </div>

  <v-alert v-if="error" class="mb-4" type="error" closable @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" type="success" closable @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-card class="pa-5">
    <div class="d-flex ga-3 align-center">
      <v-text-field v-model="name" density="compact" hide-details label="Nuevo rol" />
      <v-btn color="accent" :disabled="loading" :loading="loading" @click="add">Crear rol</v-btn>
    </div>

    <v-table class="mt-4">
      <thead>
        <tr>
          <th>Rol</th>
          <th>Estado</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="role in roles" :key="role._id">
          <td>{{ role.name }}</td>
          <td>{{ statusLabel(role.status) }}</td>
          <td>
            <v-btn size="small" variant="text" @click="setStatus(role._id, 1)">Activar</v-btn>
            <v-btn size="small" variant="text" @click="setStatus(role._id, 2)">Cancelar</v-btn>
            <v-btn size="small" variant="text" @click="setStatus(role._id, 3)">Suspender</v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>
  </v-card>
</template>
