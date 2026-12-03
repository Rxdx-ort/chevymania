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
const previewUrl = ref('');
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
    if (previewUrl.value) {
      URL.revokeObjectURL(previewUrl.value);
      previewUrl.value = '';
    }
    saved.value = 'Taller registrado correctamente.';
    await loadWorkshops();
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

function onFileChange(value: File | File[] | null): void {
  const selected = Array.isArray(value) ? (value[0] ?? null) : value;
  file.value = selected;
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = '';
  }
  if (selected) {
    previewUrl.value = URL.createObjectURL(selected);
  }
}

onMounted(loadWorkshops);
</script>

<template>
  <div class="cm-page-header">
    <div>
      <div class="cm-kicker mb-1">INFRAESTRUCTURA</div>
      <h1 class="cm-page-title">Alta y padrón de talleres</h1>
      <p class="cm-page-subtitle">
        Registra sucursales con validación fiscal, código postal y fotografía oficial.
      </p>
    </div>
  </div>

  <v-alert v-if="error" class="mb-4" closable type="error" variant="tonal" @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" closable type="success" variant="tonal" @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <v-row>
    <v-col cols="12" lg="6">
      <v-card class="cm-card pa-5">
        <h2 class="text-subtitle-1 font-weight-bold mb-4">Registrar nuevo taller</h2>

        <div class="cm-kicker mb-2">DATOS FISCALES</div>
        <v-text-field v-model="form.name" class="mb-1" label="Nombre comercial" />
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.rfc" label="RFC" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.email" label="Correo de contacto" type="email" />
          </v-col>
        </v-row>

        <div class="cm-kicker mt-3 mb-2">UBICACIÓN</div>
        <v-row dense>
          <v-col cols="12" sm="8">
            <v-text-field v-model="form.street" label="Calle" />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field v-model="form.number" label="Número" />
          </v-col>
        </v-row>
        <v-row dense>
          <v-col cols="12" sm="5">
            <v-text-field v-model="form.postalCode" label="Código postal" @blur="locate()" />
          </v-col>
          <v-col cols="12" sm="7">
            <v-text-field v-model="form.colony" label="Colonia" @blur="locate(true)" />
          </v-col>
        </v-row>
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.state" label="Estado" @blur="locate(true)" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.municipality" label="Municipio" @blur="locate(true)" />
          </v-col>
        </v-row>

        <div class="cm-kicker mt-3 mb-2">FOTOGRAFÍA (MÁX. 15 MB)</div>
        <v-file-input
          accept="image/*"
          label="Seleccionar imagen del taller"
          prepend-icon="mdi-camera-outline"
          @update:model-value="onFileChange"
        />

        <div v-if="previewUrl" class="cm-photo-preview mb-4">
          <img alt="Vista previa del taller" :src="previewUrl" />
        </div>

        <v-btn
          block
          color="primary"
          :disabled="loading"
          :loading="loading"
          size="large"
          variant="flat"
          @click="save"
        >
          Registrar taller
        </v-btn>
      </v-card>
    </v-col>

    <v-col cols="12" lg="6">
      <v-card class="cm-card pa-5 fill-height">
        <div class="d-flex justify-space-between align-center mb-4">
          <h2 class="text-subtitle-1 font-weight-bold">Talleres registrados</h2>
          <v-chip color="primary" size="x-small" variant="tonal">
            {{ workshops.length }} sucursales
          </v-chip>
        </div>

        <v-table class="cm-table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>RFC</th>
              <th>Ubicación</th>
              <th>Foto</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="workshop in workshops" :key="workshop._id">
              <td class="font-weight-semibold">{{ workshop.name }}</td>
              <td>
                <span class="cm-mono">{{ workshop.rfc }}</span>
              </td>
              <td class="text-medium-emphasis">
                {{ workshop.municipality }}, {{ workshop.state }} ({{ workshop.postalCode }})
              </td>
              <td>
                <v-chip :color="workshop.hasPhoto ? 'success' : 'secondary'" size="x-small" variant="tonal">
                  {{ workshop.hasPhoto ? 'Cargada' : 'Sin foto' }}
                </v-chip>
              </td>
            </tr>
            <tr v-if="!workshops.length">
              <td class="text-center text-medium-emphasis py-6" colspan="4">
                No hay talleres registrados aún.
              </td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </v-col>
  </v-row>
</template>

<style scoped>
.cm-photo-preview {
  border: 1px solid var(--cm-border);
  border-radius: 12px;
  overflow: hidden;
  max-height: 180px;
}

.cm-photo-preview img {
  display: block;
  width: 100%;
  height: 180px;
  object-fit: cover;
}
</style>
