<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api, errorMessage } from '../api';
import ConfirmEditDialog from '../components/ConfirmEditDialog.vue';

type Customer = { _id: string; name: string; email: string; phone: string };
type Vehicle = { _id: string; plate: string; vin: string; brand: string; model: string; year: number; color: string; customerId?: Customer };
type VehicleForm = Omit<Vehicle, '_id' | 'customerId'> & { customerId: string };

const currentYear = new Date().getFullYear();
const customers = ref<Customer[]>([]);
const vehicles = ref<Vehicle[]>([]);
const error = ref('');
const saved = ref('');
const customerDialog = ref(false);
const vehicleDialog = ref(false);
const editConfirmation = ref(false);
const editingVehicleId = ref<string | null>(null);
const customer = ref({ name: '', email: '', phone: '' });
const vehicle = ref<VehicleForm>({ customerId: '', plate: '', vin: '', brand: '', model: '', year: currentYear, color: '' });
const required = (value: unknown) => !!String(value ?? '').trim() || 'Campo obligatorio';
const yearRule = (value: number) => (Number.isInteger(Number(value)) && Number(value) >= 1886 && Number(value) <= currentYear + 1) || `Año entre 1886 y ${currentYear + 1}`;

function resetVehicle() {
  editingVehicleId.value = null;
  vehicle.value = { customerId: '', plate: '', vin: '', brand: '', model: '', year: currentYear, color: '' };
}

function openVehicleEditor(item: Vehicle) {
  editingVehicleId.value = item._id;
  vehicle.value = { customerId: item.customerId?._id || '', plate: item.plate, vin: item.vin, brand: item.brand, model: item.model, year: item.year, color: item.color };
  vehicleDialog.value = true;
}

async function load() {
  try {
    [customers.value, vehicles.value] = (await Promise.all([api.get('/customers'), api.get('/vehicles')])).map(response => response.data);
  } catch (cause) { error.value = errorMessage(cause); }
}

async function saveCustomer() {
  if (!customer.value.name.trim() || !customer.value.email.trim() || !customer.value.phone.trim()) {
    error.value = 'Completa nombre, correo y teléfono del cliente.';
    return;
  }
  error.value = '';
  try {
    await api.post('/customers', customer.value);
    customerDialog.value = false;
    customer.value = { name: '', email: '', phone: '' };
    saved.value = 'Cliente creado';
    await load();
  } catch (cause) { error.value = errorMessage(cause); }
}

function requestVehicleSave() {
  if (Object.values(vehicle.value).some(value => String(value ?? '').trim() === '')) {
    error.value = 'Completa todos los datos del vehículo y selecciona un cliente.';
    return;
  }
  if (editingVehicleId.value) editConfirmation.value = true;
  else void saveVehicle();
}

async function saveVehicle() {
  try {
    if (editingVehicleId.value) {
      await api.patch(`/vehicles/${editingVehicleId.value}`, vehicle.value);
      saved.value = 'Ficha del vehículo actualizada';
    } else {
      await api.post('/vehicles', vehicle.value);
      saved.value = 'Vehículo registrado y asociado al cliente';
    }
    vehicleDialog.value = false;
    resetVehicle();
    await load();
  } catch (cause) { error.value = errorMessage(cause); }
}

onMounted(load);
</script>

<template>
  <div class="d-flex align-center mb-5">
    <h1 class="text-h4">Clientes y vehículos</h1><v-spacer />
    <v-btn color="primary" class="mr-2" @click="customerDialog = true">Nuevo cliente</v-btn>
    <v-btn color="secondary" @click="resetVehicle(); vehicleDialog = true">Nuevo vehículo</v-btn>
  </div>
  <v-alert v-if="error" type="error" closable @click:close="error = ''">{{ error }}</v-alert>
  <v-alert v-if="saved" type="success" closable @click:close="saved = ''">{{ saved }}</v-alert>
  <v-row class="mt-2"><v-col cols="12" md="5"><v-card title="Clientes"><v-list><v-list-item v-for="item in customers" :key="item._id" :title="item.name" :subtitle="`${item.email} · ${item.phone}`" /></v-list></v-card></v-col>
    <v-col cols="12" md="7"><v-card title="Vehículos"><v-table><thead><tr><th>Placa</th><th>Vehículo</th><th>Características</th><th>Cliente</th><th>Acción</th></tr></thead><tbody><tr v-for="item in vehicles" :key="item._id"><td>{{ item.plate }}</td><td>{{ item.brand }} {{ item.model }} {{ item.year }}</td><td>VIN: {{ item.vin }} · Color: {{ item.color }}</td><td>{{ item.customerId?.name || '—' }}</td><td><v-btn size="small" variant="text" @click="openVehicleEditor(item)">Editar</v-btn></td></tr></tbody></v-table></v-card></v-col></v-row>
  <v-dialog v-model="customerDialog" max-width="500"><v-card title="Nuevo cliente"><v-card-text><v-text-field v-model="customer.name" label="Nombre" /><v-text-field v-model="customer.email" label="Correo" /><v-text-field v-model="customer.phone" label="Teléfono" /></v-card-text><v-card-actions><v-spacer /><v-btn @click="customerDialog = false">Cancelar</v-btn><v-btn color="primary" @click="saveCustomer">Guardar</v-btn></v-card-actions></v-card></v-dialog>
  <v-dialog v-model="vehicleDialog" max-width="550"><v-card :title="editingVehicleId ? 'Editar ficha de vehículo' : 'Nuevo vehículo'"><v-card-text><p class="text-body-2 mb-4">Todos los campos son obligatorios.</p><v-select v-model="vehicle.customerId" label="Cliente" :items="customers" item-title="name" item-value="_id" :rules="[required]" /><v-row><v-col><v-text-field v-model="vehicle.plate" label="Placa" :rules="[required]" /></v-col><v-col><v-text-field v-model="vehicle.vin" label="VIN" :rules="[required]" /></v-col></v-row><v-row><v-col><v-text-field v-model="vehicle.brand" label="Marca" :rules="[required]" /></v-col><v-col><v-text-field v-model="vehicle.model" label="Modelo" :rules="[required]" /></v-col></v-row><v-row><v-col><v-text-field v-model.number="vehicle.year" label="Año" type="number" :rules="[required, yearRule]" /></v-col><v-col><v-text-field v-model="vehicle.color" label="Color" :rules="[required]" /></v-col></v-row></v-card-text><v-card-actions><v-spacer /><v-btn @click="vehicleDialog = false; resetVehicle()">Cancelar</v-btn><v-btn color="primary" @click="requestVehicleSave">Guardar</v-btn></v-card-actions></v-card></v-dialog>
  <ConfirmEditDialog v-model="editConfirmation" message="¿Deseas confirmar la actualización de esta ficha de vehículo?" @confirm="saveVehicle" />
</template>
