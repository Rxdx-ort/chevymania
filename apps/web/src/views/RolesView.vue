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

function statusColor(status: number): string {
  if (status === 1) return 'success';
  if (status === 2) return 'error';
  return 'warning';
}

onMounted(load);
</script>

<template>
  <div class="cm-page-header">
    <div>
      <div class="cm-kicker mb-1">GOBIERNO DE ACCESOS</div>
      <h1 class="cm-page-title">Roles</h1>
      <p class="cm-page-subtitle">Catálogo de roles operativos registrados en el sistema.</p>
    </div>
  </div>

  <v-alert v-if="error" class="mb-4" closable type="error" variant="tonal" @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" closable type="success" variant="tonal" @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-card class="cm-card pa-5">
    <div class="d-flex flex-wrap ga-3 align-center mb-5">
      <v-text-field
        v-model="name"
        density="compact"
        hide-details
        label="Nombre del nuevo rol"
        max-width="360"
        prepend-inner-icon="mdi-shield-plus-outline"
        @keyup.enter="add"
      />
      <v-btn color="primary" :disabled="loading" :loading="loading" variant="flat" @click="add">
        Crear rol
      </v-btn>
    </div>

    <v-table class="cm-table">
      <thead>
        <tr>
          <th>Rol</th>
          <th>Estado</th>
          <th class="text-right">Acciones</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="role in roles" :key="role._id">
          <td class="font-weight-semibold">{{ role.name }}</td>
          <td>
            <v-chip :color="statusColor(role.status)" size="small" variant="tonal">
              {{ statusLabel(role.status) }}
            </v-chip>
          </td>
          <td class="text-right">
            <v-btn color="success" size="small" variant="text" @click="setStatus(role._id, 1)">
              Activar
            </v-btn>
            <v-btn color="error" size="small" variant="text" @click="setStatus(role._id, 2)">
              Cancelar
            </v-btn>
            <v-btn color="warning" size="small" variant="text" @click="setStatus(role._id, 3)">
              Suspender
            </v-btn>
          </td>
        </tr>
        <tr v-if="!roles.length">
          <td class="text-center text-medium-emphasis py-6" colspan="3">
            No hay roles personalizados registrados.
          </td>
        </tr>
      </tbody>
    </v-table>
  </v-card>
</template>
