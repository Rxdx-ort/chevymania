<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, errorMessage } from '../api';
import { login, type CurrentUser } from '../auth';

type LoginResponse = { token: string; user: CurrentUser };

const router = useRouter();
const route = useRoute();
const email = ref('');
const password = ref('');
const loading = ref(false);
const error = ref('');
const success = computed(() => route.query.registered === '1'
  ? 'Tu cuenta fue creada correctamente. Ya puedes iniciar sesión.'
  : route.query.reason === 'session-expired'
    ? 'Tu sesión expiró. Inicia sesión nuevamente para continuar.'
    : '');

function validate(): boolean {
  if (!email.value.trim() || !password.value) {
    error.value = 'Ingresa tu correo y contraseña para continuar.';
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
  return true;
}

async function submit(): Promise<void> {
  if (!validate()) return;
  loading.value = true;
  error.value = '';
  try {
    const { data } = await api.post<LoginResponse>('/auth/login', { email: email.value.trim(), password: password.value });
    login(data.token, data.user);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/';
    await router.replace(redirect);
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <v-container class="auth-page d-flex align-center justify-center" fluid>
    <v-card class="auth-card" elevation="8" max-width="460" width="100%">
      <v-card-item>
        <template #prepend><v-icon color="primary" icon="mdi-car-wrench" size="32" /></template>
        <v-card-title>Acceso a Chevymania</v-card-title>
        <v-card-subtitle>Ingresa con tu cuenta para continuar.</v-card-subtitle>
      </v-card-item>
      <v-card-text>
        <v-alert v-if="success" class="mb-4" type="success" variant="tonal">{{ success }}</v-alert>
        <v-alert v-if="error" class="mb-4" type="error" variant="tonal">{{ error }}</v-alert>
        <v-form @submit.prevent="submit">
          <v-text-field v-model.trim="email" autocomplete="email" label="Correo" type="email" />
          <v-text-field v-model="password" autocomplete="current-password" label="Contraseña" type="password" />
          <v-btn block color="primary" :disabled="loading" :loading="loading" type="submit">Iniciar sesión</v-btn>
        </v-form>
      </v-card-text>
      <v-card-actions class="justify-center pb-5">
        <span class="text-body-2">¿Aún no tienes cuenta?</span>
        <v-btn color="primary" to="/register" variant="text">Crear cuenta</v-btn>
      </v-card-actions>
    </v-card>
  </v-container>
</template>

<style scoped>
.auth-page { min-height: 100vh; background: linear-gradient(135deg, #edf4fb, #f6f8fb); }
.auth-card { border-radius: 16px; }
</style>
