// Small shared state: the logged-in user, lookup lists and the unread notification count.
import { api, session } from './api.js';

export const state = { user: null, categories: [], locations: [], unread: 0, notices: [] };
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = () => listeners.forEach((fn) => fn(state));

export async function loadLookups() {
  [state.categories, state.locations] = await Promise.all([api.get('/categories'), api.get('/locations')]);
}

export async function loadUser() {
  if (!session.token) { state.user = null; return; }
  try { state.user = (await api.get('/auth/me')).user; } catch { state.user = null; }
}

export function setSession(token, user) { session.set(token); state.user = user; state.unread = 0; state.notices = []; emit(); }
export function logout() { session.clear(); state.user = null; state.unread = 0; state.notices = []; emit(); }
export const catId = (name) => (state.categories.find((c) => c.name === name) || {}).id;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const cityOptions = (selected, placeholder = 'Any city') =>
  `<option value="">${placeholder}</option>` + state.locations.map((l) => `<option value="${l.id}" ${String(selected) === String(l.id) ? 'selected' : ''}>${esc(l.city)}</option>`).join('');
