<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, errorMessage } from '../api';

type RegisterResponse = { id: string; role: 'GUEST'; status: number };

const router = useRouter();
const firstName = ref('');
const lastName = ref('');
const email = ref('');
const password = ref('');
const passwordConfirmation = ref('');
const loading = ref(false);
const error = ref('');

function validate(): boolean {
  if (!firstName.value.trim() || !lastName.value.trim() || !email.value.trim() || !password.value || !passwordConfirmation.value) {
    error.value = 'Completa todos los campos para crear tu cuenta.';
    return false;
  }
  if (firstName.value.trim().length < 2 || lastName.value.trim().length < 1) {
    error.value = 'Ingresa un nombre y apellidos válidos.';
    return false;
  }
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) {
    error.value = 'Ingresa un correo con formato válido.';
    return false;
  }
  if (password.value.length < 8) {
    error.value = 'La contraseña debe tener al menos 8 caracteres.';
    return false;
  }
  if (password.value !== passwordConfirmation.value) {
    error.value = 'Las contraseñas no coinciden.';
    return false;
  }
  return true;
}

async function submit(): Promise<void> {
  if (!validate()) return;
  loading.value = true;
  error.value = '';
  try {
    await api.post<RegisterResponse>('/auth/register', {
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      email: email.value.trim(),
      password: password.value,
    });
    await router.replace({ path: '/login', query: { registered: '1' } });
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <v-container class="auth-page d-flex align-center justify-center" fluid>
    <v-card class="auth-card" elevation="8" max-width="560" width="100%">
      <v-card-item>
        <template #prepend><v-icon color="primary" icon="mdi-account-plus-outline" size="32" /></template>
        <v-card-title>Crear cuenta</v-card-title>
        <v-card-subtitle>Regístrate como invitado para acceder a la plataforma.</v-card-subtitle>
      </v-card-item>
      <v-card-text>
        <v-alert v-if="error" class="mb-4" type="error" variant="tonal">{{ error }}</v-alert>
        <v-form @submit.prevent="submit">
          <v-row>
            <v-col cols="12" sm="6"><v-text-field v-model.trim="firstName" autocomplete="given-name" label="Nombre" /></v-col>
            <v-col cols="12" sm="6"><v-text-field v-model.trim="lastName" autocomplete="family-name" label="Apellidos" /></v-col>
          </v-row>
          <v-text-field v-model.trim="email" autocomplete="email" label="Correo" type="email" />
          <v-text-field v-model="password" autocomplete="new-password" label="Contraseña" type="password" />
          <v-text-field v-model="passwordConfirmation" autocomplete="new-password" label="Confirmar contraseña" type="password" />
          <v-btn block color="primary" :disabled="loading" :loading="loading" type="submit">Crear cuenta</v-btn>
        </v-form>
      </v-card-text>
      <v-card-actions class="justify-center pb-5">
        <span class="text-body-2">¿Ya tienes cuenta?</span>
        <v-btn color="primary" to="/login" variant="text">Iniciar sesión</v-btn>
      </v-card-actions>
    </v-card>
  </v-container>
</template>

<style scoped>
.auth-page { min-height: 100vh; background: linear-gradient(135deg, #edf4fb, #f6f8fb); }
.auth-card { border-radius: 16px; }
</style>
