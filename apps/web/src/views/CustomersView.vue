<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { api, errorMessage } from '../api';
import ConfirmEditDialog from '../components/ConfirmEditDialog.vue';

type Customer = { _id: string; name: string; email: string; phone: string; rfc?: string };
type Vehicle = {
  _id: string;
  plate: string;
  vin: string;
  brand: string;
  model: string;
  year: number;
  color: string;
  hasPhoto?: boolean;
  customerId?: Customer;
};
type VehicleForm = Omit<Vehicle, '_id' | 'customerId' | 'hasPhoto'> & { customerId: string };

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i;

const route = useRoute();
const currentYear = new Date().getFullYear();

const customers = ref<Customer[]>([]);
const vehicles = ref<Vehicle[]>([]);
const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '');
const error = ref('');
const saved = ref('');
const customerDialog = ref(false);
const vehicleDialog = ref(false);
const editConfirmation = ref(false);
const editingVehicleId = ref<string | null>(null);
const editingCustomerId = ref<string | null>(null);

const vehiclePhotoFile = ref<File | null>(null);
const vehiclePhotoPreview = ref('');
const photoModalOpen = ref(false);
const photoModalUrl = ref('');
const photoModalTitle = ref('');

const customer = ref({ name: '', email: '', phone: '', rfc: '' });
const vehicle = ref<VehicleForm>({
  customerId: '',
  plate: '',
  vin: '',
  brand: '',
  model: '',
  year: currentYear,
  color: '',
});

const required = (value: unknown) => !!String(value ?? '').trim() || 'Campo obligatorio';
const rfcRule = (value: string) =>
  RFC_REGEX.test(String(value ?? '').trim()) || 'RFC inválido (12 o 13 caracteres)';
const yearRule = (value: number) =>
  (Number.isInteger(Number(value)) && Number(value) >= 1886 && Number(value) <= currentYear + 1) ||
  `Año entre 1886 y ${currentYear + 1}`;

const filteredCustomers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return customers.value;
  return customers.value.filter(item =>
    `${item.name} ${item.email} ${item.phone} ${item.rfc || ''}`.toLowerCase().includes(q),
  );
});

const filteredVehicles = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return vehicles.value;
  return vehicles.value.filter(item =>
    `${item.plate} ${item.vin} ${item.brand} ${item.model} ${item.color} ${item.customerId?.name || ''}`
      .toLowerCase()
      .includes(q),
  );
});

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

function clearVehiclePhotoPreview(): void {
  if (vehiclePhotoPreview.value) {
    URL.revokeObjectURL(vehiclePhotoPreview.value);
    vehiclePhotoPreview.value = '';
  }
}

function clearPhotoModal(): void {
  if (photoModalUrl.value) {
    URL.revokeObjectURL(photoModalUrl.value);
    photoModalUrl.value = '';
  }
}

function onVehiclePhotoChange(value: File | File[] | null): void {
  const selected = Array.isArray(value) ? (value[0] ?? null) : value;
  vehiclePhotoFile.value = selected;
  clearVehiclePhotoPreview();
  if (selected) {
    vehiclePhotoPreview.value = URL.createObjectURL(selected);
  }
}

function resetCustomer(): void {
  editingCustomerId.value = null;
  customer.value = { name: '', email: '', phone: '', rfc: '' };
}

function openCustomerEditor(item: Customer): void {
  editingCustomerId.value = item._id;
  customer.value = {
    name: item.name,
    email: item.email,
    phone: item.phone,
    rfc: item.rfc ?? '',
  };
  customerDialog.value = true;
}

function resetVehicle(): void {
  editingVehicleId.value = null;
  vehiclePhotoFile.value = null;
  clearVehiclePhotoPreview();
  vehicle.value = {
    customerId: '',
    plate: '',
    vin: '',
    brand: '',
    model: '',
    year: currentYear,
    color: '',
  };
}

function openVehicleEditor(item: Vehicle): void {
  editingVehicleId.value = item._id;
  vehiclePhotoFile.value = null;
  clearVehiclePhotoPreview();
  vehicle.value = {
    customerId: item.customerId?._id || '',
    plate: item.plate,
    vin: item.vin,
    brand: item.brand,
    model: item.model,
    year: item.year,
    color: item.color,
  };
  vehicleDialog.value = true;
}

async function viewVehiclePhoto(item: Vehicle): Promise<void> {
  error.value = '';
  clearPhotoModal();
  try {
    const res = await api.get<Blob>(`/vehicles/${item._id}/photo`, { responseType: 'blob' });
    photoModalUrl.value = URL.createObjectURL(res.data);
    photoModalTitle.value = `${item.plate} · ${item.brand} ${item.model} (${item.year})`;
    photoModalOpen.value = true;
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function load(): Promise<void> {
  try {
    const [customersRes, vehiclesRes] = await Promise.all([
      api.get<Customer[]>('/customers'),
      api.get<Vehicle[]>('/vehicles'),
    ]);
    customers.value = customersRes.data;
    vehicles.value = vehiclesRes.data;
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

async function saveCustomer(): Promise<void> {
  if (
    !customer.value.name.trim() ||
    !customer.value.email.trim() ||
    !customer.value.phone.trim() ||
    !customer.value.rfc.trim()
  ) {
    error.value = 'Completa nombre, RFC, correo y teléfono del cliente.';
    return;
  }
  if (!RFC_REGEX.test(customer.value.rfc.trim())) {
    error.value = 'El RFC del cliente no tiene un formato válido.';
    return;
  }
  error.value = '';
  try {
    const payload = {
      ...customer.value,
      rfc: customer.value.rfc.trim().toUpperCase(),
    };
    if (editingCustomerId.value) {
      await api.patch(`/customers/${editingCustomerId.value}`, payload);
      saved.value = 'Cliente actualizado correctamente.';
    } else {
      await api.post('/customers', payload);
      saved.value = 'Cliente creado correctamente.';
    }
    customerDialog.value = false;
    resetCustomer();
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

function requestVehicleSave(): void {
  if (Object.values(vehicle.value).some(value => String(value ?? '').trim() === '')) {
    error.value = 'Completa todos los datos del vehículo y selecciona un cliente.';
    return;
  }
  if (!editingVehicleId.value && !vehiclePhotoFile.value) {
    error.value = 'Selecciona una fotografía del vehículo.';
    return;
  }
  if (vehiclePhotoFile.value && vehiclePhotoFile.value.size > MAX_PHOTO_BYTES) {
    error.value = 'La fotografía del vehículo no debe superar 15 MB.';
    return;
  }
  if (editingVehicleId.value) editConfirmation.value = true;
  else void saveVehicle();
}

async function saveVehicle(): Promise<void> {
  error.value = '';
  try {
    const photo = vehiclePhotoFile.value
      ? {
          data: await readFileAsBase64(vehiclePhotoFile.value),
          mimeType: vehiclePhotoFile.value.type || 'image/jpeg',
        }
      : undefined;

    if (editingVehicleId.value) {
      await api.patch(`/vehicles/${editingVehicleId.value}`, {
        ...vehicle.value,
        ...(photo ? { photo } : {}),
      });
      saved.value = 'Ficha del vehículo actualizada';
    } else {
      await api.post('/vehicles', { ...vehicle.value, photo });
      saved.value = 'Vehículo registrado y asociado al cliente';
    }
    vehicleDialog.value = false;
    resetVehicle();
    await load();
  } catch (cause) {
    error.value = errorMessage(cause);
  }
}

watch(
  () => route.query,
  query => {
    if (typeof query.q === 'string') searchQuery.value = query.q;
    if (query.action === 'new-customer') {
      resetCustomer();
      customerDialog.value = true;
    }
  },
  { immediate: true },
);

onMounted(load);
onBeforeUnmount(() => {
  clearVehiclePhotoPreview();
  clearPhotoModal();
});
</script>

<template>
  <div class="cm-page-header">
    <div>
      <div class="cm-kicker mb-1">DIRECTORIO Y FLOTA</div>
      <h1 class="cm-page-title">Clientes & Vehículos</h1>
      <p class="cm-page-subtitle">
        Gestiona el padrón de clientes con RFC y sus fichas vehiculares con VIN y fotografía.
      </p>
    </div>

    <div class="d-flex flex-wrap ga-2">
      <v-btn
        class="cm-pill-btn"
        prepend-icon="mdi-account-plus-outline"
        variant="outlined"
        @click="resetCustomer(); customerDialog = true"
      >
        Nuevo cliente
      </v-btn>
      <v-btn
        color="primary"
        prepend-icon="mdi-car-plus"
        variant="flat"
        @click="resetVehicle(); vehicleDialog = true"
      >
        Nuevo vehículo
      </v-btn>
    </div>
  </div>

  <v-alert v-if="error" class="mb-4" closable type="error" variant="tonal" @click:close="error = ''">
    {{ error }}
  </v-alert>
  <v-alert v-if="saved" class="mb-4" closable type="success" variant="tonal" @click:close="saved = ''">
    {{ saved }}
  </v-alert>

  <!-- Summary & Search Bar -->
  <v-row class="mb-3">
    <v-col cols="12" sm="4">
      <v-card class="cm-card pa-4">
        <div class="cm-kicker">CLIENTES REGISTRADOS</div>
        <div class="text-h4 font-weight-bold mt-1">{{ customers.length }}</div>
      </v-card>
    </v-col>
    <v-col cols="12" sm="4">
      <v-card class="cm-card pa-4">
        <div class="cm-kicker">VEHÍCULOS EN PADRÓN</div>
        <div class="text-h4 font-weight-bold mt-1">{{ vehicles.length }}</div>
      </v-card>
    </v-col>
    <v-col cols="12" sm="4">
      <v-card class="cm-card pa-4 d-flex align-center">
        <v-text-field
          v-model="searchQuery"
          density="compact"
          hide-details
          label="Filtrar por nombre, RFC, placa o VIN"
          prepend-inner-icon="mdi-magnify"
        />
      </v-card>
    </v-col>
  </v-row>

  <v-row>
    <v-col cols="12" lg="4">
      <v-card class="cm-card pa-4 fill-height">
        <div class="d-flex justify-space-between align-center mb-3">
          <h2 class="text-subtitle-1 font-weight-bold">Clientes</h2>
          <v-chip color="primary" size="x-small" variant="tonal">
            {{ filteredCustomers.length }}
          </v-chip>
        </div>

        <v-list bg-color="transparent" density="comfortable">
          <v-list-item
            v-for="item in filteredCustomers"
            :key="item._id"
            class="cm-customer-row mb-2 rounded-lg"
          >
            <template #prepend>
              <v-avatar color="primary" size="34" variant="tonal">
                <span class="text-caption font-weight-bold">
                  {{ item.name.slice(0, 2).toUpperCase() }}
                </span>
              </v-avatar>
            </template>
            <v-list-item-title class="font-weight-semibold">{{ item.name }}</v-list-item-title>
            <v-list-item-subtitle>
              <span v-if="item.rfc" class="cm-mono">{{ item.rfc }} · </span>{{ item.email }} · {{ item.phone }}
            </v-list-item-subtitle>
            <template #append>
              <v-btn
                aria-label="Editar cliente"
                icon="mdi-pencil-outline"
                size="small"
                variant="text"
                @click="openCustomerEditor(item)"
              />
            </template>
          </v-list-item>
          <div v-if="!filteredCustomers.length" class="text-body-2 text-medium-emphasis py-6 text-center">
            Sin clientes que coincidan con el filtro.
          </div>
        </v-list>
      </v-card>
    </v-col>

    <v-col cols="12" lg="8">
      <v-card class="cm-card pa-4 fill-height">
        <div class="d-flex justify-space-between align-center mb-3">
          <h2 class="text-subtitle-1 font-weight-bold">Vehículos registrados</h2>
          <v-chip color="success" size="x-small" variant="tonal">
            {{ filteredVehicles.length }} unidades
          </v-chip>
        </div>

        <v-table class="cm-table">
          <thead>
            <tr>
              <th>Placa</th>
              <th>Vehículo</th>
              <th>VIN</th>
              <th>Color</th>
              <th>Cliente</th>
              <th>Foto</th>
              <th class="text-right">Acción</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in filteredVehicles" :key="item._id">
              <td>
                <v-chip class="cm-mono" color="primary" size="small" variant="tonal">
                  {{ item.plate }}
                </v-chip>
              </td>
              <td class="font-weight-medium">
                {{ item.brand }} {{ item.model }} · {{ item.year }}
              </td>
              <td>
                <span class="cm-mono text-medium-emphasis">{{ item.vin }}</span>
              </td>
              <td>{{ item.color }}</td>
              <td>{{ item.customerId?.name || '—' }}</td>
              <td>
                <v-btn
                  v-if="item.hasPhoto"
                  color="success"
                  prepend-icon="mdi-image-outline"
                  size="x-small"
                  variant="tonal"
                  @click="viewVehiclePhoto(item)"
                >
                  Ver foto
                </v-btn>
                <v-chip v-else color="secondary" size="x-small" variant="tonal">
                  Sin foto
                </v-chip>
              </td>
              <td class="text-right">
                <v-btn
                  prepend-icon="mdi-pencil-outline"
                  size="small"
                  variant="text"
                  @click="openVehicleEditor(item)"
                >
                  Editar
                </v-btn>
              </td>
            </tr>
            <tr v-if="!filteredVehicles.length">
              <td class="text-center text-medium-emphasis py-6" colspan="7">
                No hay vehículos para mostrar.
              </td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </v-col>
  </v-row>

  <!-- Customer Dialog -->
  <v-dialog v-model="customerDialog" max-width="480">
    <v-card class="cm-card pa-2">
      <v-card-title class="font-weight-bold">
        {{ editingCustomerId ? 'Editar cliente' : 'Nuevo cliente' }}
      </v-card-title>
      <v-card-text class="pt-3">
        <v-text-field v-model="customer.name" class="mb-2" label="Nombre completo" :rules="[required]" />
        <v-text-field
          v-model="customer.rfc"
          class="mb-2"
          label="RFC"
          :rules="[required, rfcRule]"
          @update:model-value="value => (customer.rfc = String(value ?? '').toUpperCase())"
        />
        <v-text-field v-model="customer.email" class="mb-2" label="Correo" :rules="[required]" type="email" />
        <v-text-field v-model="customer.phone" label="Teléfono" :rules="[required]" />
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" @click="customerDialog = false; resetCustomer()">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" @click="saveCustomer">Guardar</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Vehicle Dialog -->
  <v-dialog v-model="vehicleDialog" max-width="560" scrollable>
    <v-card class="cm-card pa-2">
      <v-card-title class="font-weight-bold">
        {{ editingVehicleId ? 'Editar ficha de vehículo' : 'Nuevo vehículo' }}
      </v-card-title>
      <v-card-text class="pt-2" style="max-height: 75vh; overflow-y: auto">
        <p class="text-body-2 text-medium-emphasis mb-4">
          {{ editingVehicleId ? 'Actualiza los datos o reemplaza la fotografía si lo deseas.' : 'Todos los campos y la fotografía son obligatorios.' }}
        </p>
        <v-select
          v-model="vehicle.customerId"
          class="mb-2"
          item-title="name"
          item-value="_id"
          :items="customers"
          label="Cliente"
          :rules="[required]"
        />
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field v-model="vehicle.plate" label="Placa" :rules="[required]" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="vehicle.vin" label="VIN" :rules="[required]" />
          </v-col>
        </v-row>
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field v-model="vehicle.brand" label="Marca" :rules="[required]" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="vehicle.model" label="Modelo" :rules="[required]" />
          </v-col>
        </v-row>
        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model.number="vehicle.year"
              label="Año"
              :rules="[required, yearRule]"
              type="number"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="vehicle.color" label="Color" :rules="[required]" />
          </v-col>
        </v-row>

        <v-file-input
          accept="image/*"
          class="mt-2"
          :label="editingVehicleId ? 'Nueva fotografía del vehículo (opcional)' : 'Fotografía del vehículo (máx. 15 MB)'"
          prepend-icon="mdi-camera-outline"
          @update:model-value="onVehiclePhotoChange"
        />
        <div v-if="vehiclePhotoPreview" class="cm-photo-preview mt-2">
          <img alt="Vista previa del vehículo" :src="vehiclePhotoPreview" />
        </div>
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" @click="vehicleDialog = false; resetVehicle()">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" @click="requestVehicleSave">Guardar</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Vehicle Photo Viewer Modal -->
  <v-dialog v-model="photoModalOpen" max-width="640" @update:model-value="v => !v && clearPhotoModal()">
    <v-card class="cm-card pa-2">
      <v-card-title class="d-flex justify-space-between align-center">
        <span class="text-subtitle-1 font-weight-bold">{{ photoModalTitle }}</span>
        <v-btn icon="mdi-close" variant="text" @click="photoModalOpen = false; clearPhotoModal()" />
      </v-card-title>
      <v-card-text>
        <v-img v-if="photoModalUrl" class="rounded-lg" max-height="420" :src="photoModalUrl" />
      </v-card-text>
    </v-card>
  </v-dialog>

  <ConfirmEditDialog
    v-model="editConfirmation"
    message="¿Deseas confirmar la actualización de esta ficha de vehículo?"
    @confirm="saveVehicle"
  />
</template>

<style scoped>
.cm-customer-row {
  border: 1px solid var(--cm-border);
  background: rgba(148, 163, 184, 0.03);
}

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
