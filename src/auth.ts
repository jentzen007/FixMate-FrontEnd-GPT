// src/auth.ts
export type AuthUser = any;

const KEY = 'fixmate_user';

export function getUser(): AuthUser | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}

export function saveUser(u: AuthUser) {
  localStorage.setItem(KEY, JSON.stringify(u));
  // tell the rest of the app that auth changed
  window.dispatchEvent(new Event('fixmate-auth'));
}

export function clearUser() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event('fixmate-auth'));
}

export function landingFor(u: AuthUser): string {
  const r = (u?.role ?? u?.userRole ?? u?.userType ?? '').toString().toLowerCase();
  if (r === 'employer') return '/employer';
  if (r === 'employee') return '/worker';
  if (r === 'admin' || r === 'superadmin') return '/admin';
  return '/';
}