import { reactive } from 'vue';

export type Permission = string;
export type CurrentUser = { id: string; name: string; email: string; role: string; permissions: Permission[] };

function isCurrentUser(value: unknown): value is CurrentUser {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === 'string'
    && typeof user.name === 'string'
    && typeof user.email === 'string'
    && typeof user.role === 'string'
    && Array.isArray(user.permissions)
    && user.permissions.every(permission => typeof permission === 'string');
}

function readStoredUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem('user');
    const user: unknown = raw ? JSON.parse(raw) : null;
    return isCurrentUser(user) ? user : null;
  } catch {
    localStorage.removeItem('user');
    return null;
  }
}

export const auth = reactive<{ user: CurrentUser | null }>({ user: readStoredUser() });

export function hasSession(): boolean {
  return Boolean(auth.user && localStorage.getItem('token'));
}

export function login(token: string, user: CurrentUser): void {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  auth.user = user;
}

export function logout(): void {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  auth.user = null;
}
