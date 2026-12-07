// Place picker: type an area, city or landmark and choose from suggestions.
// Suggestions = the fixed cities (instant, from our own list) + places from OpenStreetMap (through our server, /api/places).
// If the place search is down, the cities still work.
import { api } from './api.js';
import { esc, icon, debounce } from './ui.js';
import { state } from './store.js';

let counter = 0;

// item shape: { id?, name, latitude, longitude, detail? }   (id exists only for the fixed cities)
export function placePicker(host, { placeholder = 'Type an area, city or landmark', value = '', onPick, onClear } = {}) {
  const uid = `pp${++counter}`;
  host.innerHTML = `<div class="pp">
    <div class="pp-box">${icon('pin', 18)}
      <input class="input pp-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${uid}-list" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}" value="${esc(value)}" aria-label="${esc(placeholder)}">
      <button type="button" class="pp-clear" aria-label="Clear location" ${value ? '' : 'hidden'}>&times;</button></div>
    <ul class="pp-list" id="${uid}-list" role="listbox" hidden></ul></div>`;
  const input = host.querySelector('.pp-input');
  const clearBtn = host.querySelector('.pp-clear');
  const list = host.querySelector('.pp-list');

  let options = []; let active = -1; let picked = value ? { name: value } : null;
  let remote = { status: 'idle', items: [] }; // idle | loading | done | error
  let seq = 0;

  const open = (yes) => { list.hidden = !yes; input.setAttribute('aria-expanded', String(yes)); };
  const cityItems = (q) => state.locations
    .filter((l) => !q || l.city.toLowerCase().includes(q.toLowerCase()))
    .slice(0, q ? 4 : 6)
    .map((l) => ({ id: l.id, name: l.city, latitude: l.latitude, longitude: l.longitude, detail: 'City' }));

  function render() {
    const q = input.value.trim();
    const cities = cityItems(q);
    options = [...cities, ...remote.items];
    const row = (o, i) => `<li role="option" id="${uid}-o${i}" data-i="${i}" class="pp-opt ${i === active ? 'active' : ''}" aria-selected="${i === active}"><span>${icon('pin', 15)}</span><span><strong>${esc(o.name)}</strong>${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</span></li>`;
    let html = '';
    if (cities.length) html += `<li class="pp-head" role="presentation">${q ? 'Cities' : 'Popular cities'}</li>` + cities.map((o, i) => row(o, i)).join('');
    if (q.length >= 3) {
      html += '<li class="pp-head" role="presentation">Places</li>';
      if (remote.status === 'loading') html += '<li class="pp-note" role="presentation">Searching…</li>';
      else if (remote.status === 'error') html += '<li class="pp-note" role="presentation">Place search is unavailable right now. You can still pick a city.</li>';
      else if (remote.status === 'done' && !remote.items.length) html += '<li class="pp-note" role="presentation">No places found. Try another spelling.</li>';
      else html += remote.items.map((o, i) => row(o, cities.length + i)).join('');
      html += '<li class="pp-note pp-credit" role="presentation">Place search by OpenStreetMap, &copy; OpenStreetMap contributors</li>';
    } else if (q.length > 0) {
      html += '<li class="pp-note" role="presentation">Type at least 3 letters to search places.</li>';
    }
    list.innerHTML = html;
    if (active >= 0) input.setAttribute('aria-activedescendant', `${uid}-o${active}`); else input.removeAttribute('aria-activedescendant');
  }

  const search = debounce(async (q) => {
    const mine = ++seq;
    remote = { status: 'loading', items: [] }; render();
    try {
      const items = await api.get(`/places?q=${encodeURIComponent(q)}`);
      if (mine !== seq) return;
      remote = { status: 'done', items: items.map((p) => ({ name: p.name, latitude: p.latitude, longitude: p.longitude, detail: p.detail })) };
    } catch { if (mine !== seq) return; remote = { status: 'error', items: [] }; }
    render();
  }, 450);

  function pick(item) {
    picked = item; input.value = item.name; clearBtn.hidden = false; open(false); active = -1; seq += 1;
    if (onPick) onPick(item);
  }
  function clear({ silent = false } = {}) {
    picked = null; input.value = ''; clearBtn.hidden = true; remote = { status: 'idle', items: [] }; active = -1; seq += 1;
    render(); if (!silent && onClear) onClear();
  }

  input.addEventListener('focus', () => { render(); open(true); });
  input.addEventListener('input', () => {
    const q = input.value.trim();
    if (picked) { picked = null; if (onClear) onClear(); }
    clearBtn.hidden = !input.value;
    active = -1; seq += 1;
    remote = { status: q.length >= 3 ? 'loading' : 'idle', items: [] }; // "Searching…" shows while we wait for the pause in typing
    if (q.length >= 3) search(q);
    render(); open(true);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (list.hidden) { render(); open(true); }
      if (!options.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length; render();
      const el = list.querySelector('.pp-opt.active'); if (el) el.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      if (!list.hidden && active >= 0 && options[active]) { e.preventDefault(); pick(options[active]); }
    } else if (e.key === 'Escape') { open(false); }
  });
  list.addEventListener('pointerdown', (e) => { const li = e.target.closest('.pp-opt'); if (li) { e.preventDefault(); pick(options[Number(li.dataset.i)]); } });
  clearBtn.addEventListener('click', () => { clear(); input.focus(); });
  const outside = (e) => { if (!host.isConnected) return document.removeEventListener('pointerdown', outside); if (!host.contains(e.target)) open(false); };
  document.addEventListener('pointerdown', outside);

  return {
    // Fill the box from code (for example "My location") without calling onPick.
    set(item) { picked = item; input.value = item.name; clearBtn.hidden = false; open(false); },
    clear: () => clear({ silent: true }),
    get value() { return picked; },
  };
}
