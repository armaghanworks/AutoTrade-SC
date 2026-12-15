// Heart (wishlist) and Compare buttons on vehicle cards, handled once for every page.
import { api } from './api.js';
import { state, onChange } from './store.js';
import { toast, confirmDialog, $$ } from './ui.js';

let saved = new Map(); // vehicle id -> private note

export function compareIds() {
  try { return JSON.parse(localStorage.getItem('at_compare')) || []; } catch (e) { return []; }
}
export function setCompare(ids) {
  try { localStorage.setItem('at_compare', JSON.stringify(ids)); } catch (e) { toast('Your browser is blocking storage, so compare is unavailable.', 'bad'); }
  markCards();
}

export function markCards() {
  const ids = compareIds();
  const admin = state.user && state.user.role === 'admin';
  $$('[data-heart]').forEach((b) => {
    const on = saved.has(Number(b.dataset.heart));
    b.hidden = admin;
    if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
  });
  $$('[data-compare]').forEach((b) => {
    const on = ids.includes(Number(b.dataset.compare));
    const text = on ? 'Added to compare' : 'Compare';
    if (b.textContent !== text) { b.textContent = text; b.setAttribute('aria-pressed', String(on)); }
  });
  let bar = document.getElementById('compare-bar');
  if (!bar) { bar = document.createElement('a'); bar.id = 'compare-bar'; bar.className = 'btn btn-gold compare-bar'; bar.href = '#/compare'; document.body.appendChild(bar); }
  const hide = !ids.length || location.hash.startsWith('#/compare');
  if (bar.hidden !== hide) bar.hidden = hide;
  const label = `Compare (${ids.length} of 2)`;
  if (bar.textContent !== label) bar.textContent = label;
}

export async function loadSaved() {
  const u = state.user;
  const items = u && u.role !== 'admin' ? await api.get('/wishlist').catch(() => []) : [];
  saved = new Map(items.map((i) => [i.vehicleId, i.note]));
  markCards();
}

document.addEventListener('click', async (e) => {
  const c = e.target.closest('[data-compare]');
  if (c) {
    const id = Number(c.dataset.compare); const ids = compareIds();
    if (ids.includes(id)) return setCompare(ids.filter((x) => x !== id));
    if (ids.length >= 2) return toast('You can compare two vehicles. Remove one first.', 'info');
    return setCompare([...ids, id]);
  }
  const h = e.target.closest('[data-heart]');
  if (!h) return;
  if (!state.user) { toast('Log in to save vehicles.', 'info'); location.hash = '#/login'; return; }
  const id = Number(h.dataset.heart);
  if (saved.has(id) && saved.get(id) && !await confirmDialog({ title: 'Remove from wishlist?', text: 'Your private note for this vehicle will be deleted too.', confirmLabel: 'Remove', danger: true })) return;
  try {
    if (saved.has(id)) { await api.del(`/wishlist/${id}`); saved.delete(id); toast('Removed from your wishlist.', 'info'); }
    else { await api.post('/wishlist', { vehicleId: id }); saved.set(id, null); toast('Saved to your wishlist.', 'ok'); }
    markCards();
  } catch (err) { toast(err.message, 'bad'); }
});

// Cards are drawn at many times by many pages, so re-mark them whenever the page content changes.
new MutationObserver(markCards).observe(document.getElementById('view'), { childList: true, subtree: true });
window.addEventListener('hashchange', markCards);
onChange(loadSaved);
