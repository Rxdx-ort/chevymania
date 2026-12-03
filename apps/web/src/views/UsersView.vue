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
    `${user.firstName || user.name || ''} ${user.lastName || ''} ${user.email}`
      .toLowerCase()
      .includes(query.value.toLowerCase()),
  ),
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
  <div class="page-head">
    <div>
      <h1>Usuarios</h1>
      <p>Administra el acceso del equipo al taller.</p>
    </div>
    <v-btn color="accent" prepend-icon="mdi-account-plus" @click="dialog = true">
      Nuevo usuario
    </v-btn>
  </div>

  <v-alert v-if="error" class="mb-4" type="error" closable @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" type="success" closable @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-card class="table-surface">
    <v-card-text>
      <v-text-field
        v-model="query"
        density="compact"
        label="Buscar por nombre o correo"
        max-width="360"
        prepend-inner-icon="mdi-magnify"
        variant="outlined"
      />
      <v-table>
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Correo</th>
            <th>Rol</th>
            <th>Estado</th>
            <th>Último acceso</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in filtered" :key="user._id">
            <td>{{ `${user.firstName || user.name || ''} ${user.lastName || ''}`.trim() }}</td>
            <td>{{ user.email }}</td>
            <td>
              <v-chip size="small">{{ user.role }}</v-chip>
            </td>
            <td>
              <v-chip
                :color="(user.status || 'ACTIVE') === 'ACTIVE' ? 'success' : 'secondary'"
                size="small"
              >
                {{ user.status || 'ACTIVE' }}
              </v-chip>
            </td>
            <td>{{ user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : '—' }}</td>
            <td>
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
        </tbody>
      </v-table>
    </v-card-text>
  </v-card>

  <v-dialog v-model="dialog" max-width="620">
    <v-card title="Nuevo usuario">
      <v-card-text>
        <h3>Información personal</h3>
        <v-row>
          <v-col><v-text-field v-model="form.firstName" label="Nombre" /></v-col>
          <v-col><v-text-field v-model="form.lastName" label="Apellidos" /></v-col>
        </v-row>
        <v-text-field v-model="form.email" label="Correo" type="email" />
        <h3>Acceso</h3>
        <v-select v-model="form.role" :items="roleOptions" label="Rol" />
        <v-select v-model="form.status" :items="['ACTIVE', 'INACTIVE']" label="Estado" />
        <h3>Seguridad</h3>
        <v-text-field v-model="form.password" label="Contraseña temporal" type="password" />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="dialog = false">Cancelar</v-btn>
        <v-btn color="accent" @click="save">Crear usuario</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
}
.page-head h1 {
  font-size: 28px;
  margin: 0;
}
.page-head p {
  color: #667085;
  margin: 5px 0 0;
}
.table-surface {
  border: 1px solid #e4e7ec;
  box-shadow: none;
  border-radius: 10px;
}
</style>
