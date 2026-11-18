export const ADMIN_USERNAME = 'admin';
export const ADMIN_PASSWORD = '1234';
export const ADMIN_SESSION_KEY = 'jcasama-admin-session';

export function hasAdminSession(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(ADMIN_SESSION_KEY) === 'active';
}

export function startAdminSession(): void {
  window.localStorage.setItem(ADMIN_SESSION_KEY, 'active');
}

export function endAdminSession(): void {
  window.localStorage.removeItem(ADMIN_SESSION_KEY);
}
