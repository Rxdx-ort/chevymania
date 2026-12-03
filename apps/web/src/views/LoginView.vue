<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, errorMessage } from '../api';
import { login, type CurrentUser } from '../auth';

type LoginSuccessResponse = { token: string; user: CurrentUser; requiresTwoFactor?: false };
type TwoFactorChallengeResponse = {
  requiresTwoFactor: true;
  challengeToken: string;
  emailMasked: string;
  expiresInSeconds: number;
};
type LoginResponse = LoginSuccessResponse | TwoFactorChallengeResponse;

const router = useRouter();
const route = useRoute();
const email = ref('');
const password = ref('');
const otpCode = ref('');
const challengeToken = ref('');
const emailMasked = ref('');
const showPassword = ref(false);
const loading = ref(false);
const resending = ref(false);
const error = ref('');
const infoMessage = ref('');

const isTwoFactorStep = computed(() => Boolean(challengeToken.value));

const success = computed(() =>
  route.query.registered === '1'
    ? 'Tu cuenta fue creada correctamente. Ya puedes iniciar sesión.'
    : route.query.reason === 'session-expired'
      ? 'Tu sesión expiró. Inicia sesión nuevamente para continuar.'
      : '',
);

function validateCredentials(): boolean {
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

async function completeLogin(data: LoginSuccessResponse): Promise<void> {
  login(data.token, data.user);
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/';
  await router.replace(redirect);
}

async function submit(): Promise<void> {
  if (!validateCredentials()) return;
  loading.value = true;
  error.value = '';
  infoMessage.value = '';
  try {
    const { data } = await api.post<LoginResponse>('/auth/login', {
      email: email.value.trim(),
      password: password.value,
    });
    if ('requiresTwoFactor' in data && data.requiresTwoFactor) {
      challengeToken.value = data.challengeToken;
      emailMasked.value = data.emailMasked;
      otpCode.value = '';
      infoMessage.value = `Enviamos un código de 6 dígitos a ${data.emailMasked}.`;
      return;
    }
    await completeLogin(data);
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

async function verifyCode(): Promise<void> {
  const cleanCode = otpCode.value.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    error.value = 'Ingresa el código de 6 dígitos enviado a tu correo.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const { data } = await api.post<LoginSuccessResponse>('/auth/verify-2fa', {
      challengeToken: challengeToken.value,
      code: cleanCode,
    });
    await completeLogin(data);
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

async function resendCode(): Promise<void> {
  if (!challengeToken.value) return;
  resending.value = true;
  error.value = '';
  infoMessage.value = '';
  try {
    const { data } = await api.post<{ ok: boolean; emailMasked: string }>('/auth/resend-2fa', {
      challengeToken: challengeToken.value,
    });
    infoMessage.value = `Se envió un nuevo código a ${data.emailMasked}.`;
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    resending.value = false;
  }
}

function resetTwoFactor(): void {
  challengeToken.value = '';
  emailMasked.value = '';
  otpCode.value = '';
  error.value = '';
  infoMessage.value = '';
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
          <div class="auth-brand-tag">PLATAFORMA OPERATIVA DE TALLER</div>
        </div>
      </div>

      <v-card class="cm-card auth-card pa-2">
        <v-card-item>
          <v-card-title class="text-h5 font-weight-bold">
            {{ isTwoFactorStep ? 'Verificación de dos factores' : 'Iniciar sesión' }}
          </v-card-title>
          <v-card-subtitle class="mt-1">
            {{
              isTwoFactorStep
                ? `Ingresa el código enviado al correo ${emailMasked}.`
                : 'Accede al centro de control del taller mecánico.'
            }}
          </v-card-subtitle>
        </v-card-item>

        <v-card-text class="pt-3">
          <v-alert v-if="success" class="mb-4" type="success" variant="tonal">
            {{ success }}
          </v-alert>
          <v-alert v-if="infoMessage" class="mb-4" type="info" variant="tonal">
            {{ infoMessage }}
          </v-alert>
          <v-alert v-if="error" class="mb-4" type="error" variant="tonal">
            {{ error }}
          </v-alert>

          <v-form v-if="!isTwoFactorStep" @submit.prevent="submit">
            <v-text-field
              v-model.trim="email"
              autocomplete="email"
              class="mb-2"
              label="Correo electrónico"
              prepend-inner-icon="mdi-email-outline"
              type="email"
            />
            <v-text-field
              v-model="password"
              :append-inner-icon="showPassword ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
              autocomplete="current-password"
              class="mb-4"
              label="Contraseña"
              prepend-inner-icon="mdi-lock-outline"
              :type="showPassword ? 'text' : 'password'"
              @click:append-inner="showPassword = !showPassword"
            />
            <v-btn
              block
              color="primary"
              :disabled="loading"
              :loading="loading"
              size="large"
              type="submit"
            >
              Continuar
            </v-btn>
          </v-form>

          <v-form v-else @submit.prevent="verifyCode">
            <v-text-field
              v-model.trim="otpCode"
              autocomplete="one-time-code"
              class="mb-4"
              inputmode="numeric"
              label="Código de verificación (6 dígitos)"
              maxlength="6"
              prepend-inner-icon="mdi-shield-key-outline"
            />
            <v-btn
              block
              class="mb-2"
              color="primary"
              :disabled="loading"
              :loading="loading"
              size="large"
              type="submit"
            >
              Verificar y entrar
            </v-btn>
            <div class="d-flex justify-space-between align-center pt-1">
              <v-btn
                color="secondary"
                :disabled="resending"
                :loading="resending"
                size="small"
                variant="text"
                @click="resendCode"
              >
                Reenviar código
              </v-btn>
              <v-btn size="small" variant="text" @click="resetTwoFactor">
                Cambiar cuenta
              </v-btn>
            </div>
          </v-form>
        </v-card-text>

        <v-divider class="mx-4 opacity-20" />

        <v-card-actions class="justify-center py-4">
          <span class="text-body-2 text-medium-emphasis">¿Aún no tienes cuenta?</span>
          <v-btn color="primary" to="/register" variant="text">Crear cuenta de invitado</v-btn>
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
  max-width: 440px;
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
