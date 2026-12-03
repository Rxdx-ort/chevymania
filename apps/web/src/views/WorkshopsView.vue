<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api, errorMessage } from '../api';

type WorkshopForm = {
  name: string;
  rfc: string;
  email: string;
  street: string;
  number: string;
  colony: string;
  postalCode: string;
  state: string;
  municipality: string;
};

type WorkshopItem = WorkshopForm & {
  _id: string;
  hasPhoto: boolean;
};

type LocationItem = {
  postalCode: string;
  state: string;
  municipality: string;
  colony: string;
};

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

const emptyForm = (): WorkshopForm => ({
  name: '',
  rfc: '',
  email: '',
  street: '',
  number: '',
  colony: '',
  postalCode: '',
  state: '',
  municipality: '',
});

const workshops = ref<WorkshopItem[]>([]);
const error = ref('');
const saved = ref('');
const loading = ref(false);
const file = ref<File | null>(null);
const form = ref<WorkshopForm>(emptyForm());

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

async function loadWorkshops(): Promise<void> {
  try {
    workshops.value = (await api.get<WorkshopItem[]>('/workshops')).data;
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function locate(reverse = false): Promise<void> {
  const params = reverse
    ? {
        state: form.value.state,
        municipality: form.value.municipality,
        colony: form.value.colony,
      }
    : { postalCode: form.value.postalCode };

  if (!reverse && !form.value.postalCode.trim()) return;
  if (reverse && !form.value.state && !form.value.municipality && !form.value.colony) return;

  try {
    const list = (await api.get<LocationItem[]>('/locations', { params })).data;
    if (list[0]) Object.assign(form.value, list[0]);
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function save(): Promise<void> {
  if (Object.values(form.value).some(value => !value.trim())) {
    error.value = 'Completa todos los campos del taller antes de guardar.';
    return;
  }
  if (!file.value) {
    error.value = 'Selecciona una fotografía del taller.';
    return;
  }
  if (file.value.size > MAX_PHOTO_BYTES) {
    error.value = 'La fotografía no debe superar 15 MB.';
    return;
  }

  loading.value = true;
  error.value = '';
  try {
    const base64 = await readFileAsBase64(file.value);
    await api.post('/workshops', {
      ...form.value,
      photo: { data: base64, mimeType: file.value.type || 'image/jpeg' },
    });
    form.value = emptyForm();
    file.value = null;
    saved.value = 'Taller registrado correctamente.';
    await loadWorkshops();
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

function onFileChange(value: File | File[] | null): void {
  file.value = Array.isArray(value) ? (value[0] ?? null) : value;
}

onMounted(loadWorkshops);
</script>

<template>
  <div class="mb-5">
    <h1>Alta de taller</h1>
    <p>Registra la información del taller mecánico.</p>
  </div>

  <v-alert v-if="error" class="mb-4" type="error" closable @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" type="success" closable @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-row>
    <v-col cols="12" md="6">
      <v-card class="pa-5" title="Registrar taller">
        <v-text-field v-model="form.name" label="Nombre" />
        <v-text-field v-model="form.rfc" label="RFC" />
        <v-text-field v-model="form.email" label="Correo de contacto" type="email" />
        <v-row>
          <v-col><v-text-field v-model="form.street" label="Calle" /></v-col>
          <v-col><v-text-field v-model="form.number" label="Número" /></v-col>
        </v-row>
        <v-row>
          <v-col><v-text-field v-model="form.postalCode" label="Código postal" @blur="locate()" /></v-col>
          <v-col><v-text-field v-model="form.colony" label="Colonia" @blur="locate(true)" /></v-col>
        </v-row>
        <v-row>
          <v-col><v-text-field v-model="form.state" label="Estado" @blur="locate(true)" /></v-col>
          <v-col>
            <v-text-field v-model="form.municipality" label="Municipio" @blur="locate(true)" />
          </v-col>
        </v-row>
        <v-file-input
          accept="image/*"
          label="Fotografía (máximo 15 MB)"
          @update:model-value="onFileChange"
        />
        <v-btn color="accent" :disabled="loading" :loading="loading" @click="save">
          Registrar taller
        </v-btn>
      </v-card>
    </v-col>

    <v-col cols="12" md="6">
      <v-card title="Talleres registrados">
        <v-table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>RFC</th>
              <th>Ubicación</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="workshop in workshops" :key="workshop._id">
              <td>{{ workshop.name }}</td>
              <td>{{ workshop.rfc }}</td>
              <td>{{ workshop.municipality }}, {{ workshop.state }} ({{ workshop.postalCode }})</td>
            </tr>
            <tr v-if="!workshops.length">
              <td class="text-medium-emphasis" colspan="3">No hay talleres registrados aún.</td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </v-col>
  </v-row>
</template>
