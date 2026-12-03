import axios from 'axios';
import { logout } from './auth';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api' });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    const isLoginRequest = axios.isAxiosError(error) && error.config?.url?.includes('/auth/login');
    if (axios.isAxiosError(error) && error.response?.status === 401 && !isLoginRequest) {
      logout();
      window.location.assign('/login?reason=session-expired');
    }
    return Promise.reject(error);
  },
);

export function errorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) return 'Ocurrió un error inesperado. Intenta nuevamente.';
  if (!error.response) return 'No fue posible conectarse al servidor. Verifica tu conexión a internet e intenta nuevamente.';
  const response = error.response.data;
  if (response && typeof response === 'object' && 'error' in response && typeof response.error === 'string') return response.error;
  return 'No fue posible completar la operación. Intenta nuevamente.';
}
