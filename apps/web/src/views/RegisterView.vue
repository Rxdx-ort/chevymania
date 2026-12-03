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
const showPassword = ref(false);
const loading = ref(false);
const error = ref('');

function validate(): boolean {
  if (
    !firstName.value.trim() ||
    !lastName.value.trim() ||
    !email.value.trim() ||
    !password.value ||
    !passwordConfirmation.value
  ) {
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
  <v-container class="auth-shell d-flex align-center justify-center" fluid>
    <div class="auth-wrapper">
      <div class="auth-brand mb-6">
        <div class="auth-logo">
          <v-icon color="white" icon="mdi-car-wrench" size="26" />
        </div>
        <div>
          <div class="auth-brand-name">CHEVYMANIA</div>
          <div class="auth-brand-tag">ALTA DE CUENTA INVITADO</div>
        </div>
      </div>

      <v-card class="cm-card auth-card pa-2">
        <v-card-item>
          <v-card-title class="text-h5 font-weight-bold">Crear cuenta</v-card-title>
          <v-card-subtitle class="mt-1">
            Regístrate como invitado para solicitar acceso en la plataforma.
          </v-card-subtitle>
        </v-card-item>

        <v-card-text class="pt-3">
          <v-alert v-if="error" class="mb-4" type="error" variant="tonal">
            {{ error }}
          </v-alert>

          <v-form @submit.prevent="submit">
            <v-row dense>
              <v-col cols="12" sm="6">
                <v-text-field
                  v-model.trim="firstName"
                  autocomplete="given-name"
                  label="Nombre"
                />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field
                  v-model.trim="lastName"
                  autocomplete="family-name"
                  label="Apellidos"
                />
              </v-col>
            </v-row>
            <v-text-field
              v-model.trim="email"
              autocomplete="email"
              class="mb-1"
              label="Correo electrónico"
              prepend-inner-icon="mdi-email-outline"
              type="email"
            />
            <v-text-field
              v-model="password"
              :append-inner-icon="showPassword ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
              autocomplete="new-password"
              class="mb-1"
              label="Contraseña"
              prepend-inner-icon="mdi-lock-outline"
              :type="showPassword ? 'text' : 'password'"
              @click:append-inner="showPassword = !showPassword"
            />
            <v-text-field
              v-model="passwordConfirmation"
              autocomplete="new-password"
              class="mb-4"
              label="Confirmar contraseña"
              prepend-inner-icon="mdi-lock-check-outline"
              :type="showPassword ? 'text' : 'password'"
            />
            <v-btn
              block
              color="primary"
              :disabled="loading"
              :loading="loading"
              size="large"
              type="submit"
            >
              Crear cuenta
            </v-btn>
          </v-form>
        </v-card-text>

        <v-divider class="mx-4 opacity-20" />

        <v-card-actions class="justify-center py-4">
          <span class="text-body-2 text-medium-emphasis">¿Ya tienes cuenta?</span>
          <v-btn color="primary" to="/login" variant="text">Iniciar sesión</v-btn>
        </v-card-actions>
      </v-card>
    </div>
  </v-container>
</template>

<style scoped>
.auth-shell {
  min-height: 100vh;
  background:
    radial-gradient(circle at 15% 20%, rgba(99, 102, 241, 0.18), transparent 42%),
    radial-gradient(circle at 85% 80%, rgba(16, 185, 129, 0.12), transparent 40%),
    #070c18;
  padding: 24px;
}

.auth-wrapper {
  width: 100%;
  max-width: 520px;
}

.auth-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.auth-logo {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  background: linear-gradient(135deg, #4f46e5, #6366f1);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 24px rgba(99, 102, 241, 0.35);
}

.auth-brand-name {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #f8fafc;
}

.auth-brand-tag {
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: #94a3b8;
}

.auth-card {
  background: rgba(15, 23, 42, 0.92) !important;
  backdrop-filter: blur(12px);
}
</style>
