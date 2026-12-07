import { api } from '../api.js';
import { esc, icon, money, vehicleCard, confirmDialog, debounce, toast, $, $$ } from '../ui.js';
import { state } from '../store.js';
import { placePicker } from '../places.js';

const RADIUS = [['', 'Any distance'], ['5', '5 km'], ['10', '10 km'], ['20', '20 km'], ['50', '50 km'], ['100', '100 km']];
const PRESETS = [['Any price', '', ''], ['Under 10 lakh', '', '1000000'], ['10 to 30 lakh', '1000000', '3000000'], ['30 to 60 lakh', '3000000', '6000000'], ['Above 60 lakh', '6000000', '']];

export default async function browse({ root, query, isCurrent }) {
  const f = { cat: query.cat || '', min: query.min || '', max: query.max || '', q: query.q || '', sort: query.sort || 'newest', verified: query.verified || '',
    lat: query.lat || '', lon: query.lon || '', place: query.place || '', radius: query.radius || '' };
  const catIdOf = (name) => (state.categories.find((c) => c.name === name) || {}).id || '';

  root.innerHTML = `<div class="wrap page">
    <div class="page-head"><h1>Browse vehicles</h1><p>Every ad here is admin-approved, and every seller is CNIC verified.</p></div>
    <button class="btn btn-ghost filter-toggle" id="ftoggle" aria-expanded="false">${icon('search', 18)} Filters</button>
    <div class="layout-side">
      <aside class="panel sticky filters closed" id="filters" aria-label="Filters">
        <h2>Filters</h2>
        <div class="field"><span class="label">Type</span>
          <div class="segmented" role="group" aria-label="Vehicle type"><button type="button" data-cat="" aria-pressed="false">All</button><button type="button" data-cat="Car" aria-pressed="false">Cars</button><button type="button" data-cat="Bike" aria-pressed="false">Bikes</button></div></div>
        <div class="field"><label for="f-q">Search</label><input class="input" id="f-q" type="search" placeholder="Corolla, Honda, 125" value="${esc(f.q)}"></div>
        <div class="field"><label for="near-host">Near</label><div id="near-host"></div>
          <button class="btn btn-ghost btn-sm" id="f-gps" type="button" style="justify-self:start">${icon('pin', 16)} Use my location</button></div>
        <div class="field" id="radius-wrap" hidden><label for="f-radius">Within</label>
          <select class="select" id="f-radius">${RADIUS.map(([v, l]) => `<option value="${v}" ${v === f.radius ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><span class="label">Price</span>
          <div class="chips" id="presets">${PRESETS.map(([l, a, b], i) => `<button type="button" class="chip" data-i="${i}" aria-pressed="false">${l}</button>`).join('')}</div>
          <div class="row" style="margin-top:10px"><input class="input" id="f-min" inputmode="numeric" placeholder="Min Rs" value="${esc(f.min)}" aria-label="Minimum price"><input class="input" id="f-max" inputmode="numeric" placeholder="Max Rs" value="${esc(f.max)}" aria-label="Maximum price"></div></div>
        <label class="switch"><span>Verified sellers only</span><input type="checkbox" id="f-ver" ${f.verified ? 'checked' : ''}></label>
        <div class="field" style="margin-top:14px"><label for="f-sort">Sort by</label>
          <select class="select" id="f-sort"><option value="newest">Newest first</option><option value="price_asc">Price, low to high</option><option value="price_desc">Price, high to low</option><option value="distance">Nearest first</option></select></div>
        <button class="btn btn-ghost btn-block" id="f-clear" type="button">Clear filters</button>
      </aside>
      <section aria-label="Results"><div class="result-bar"><strong id="count"></strong><span class="muted" id="hint"></span></div><div id="results"></div></section>
    </div></div>`;

  $('#f-sort', root).value = f.sort;

  // "Near": a typed place, a city, or the browser location. Picking one sorts nearest first; clearing goes back to newest.
  const setNear = (lat, lon, place) => {
    Object.assign(f, { lat: String(lat), lon: String(lon), place });
    if (f.sort === 'newest') f.sort = 'distance';
    load();
  };
  const near = placePicker($('#near-host', root), {
    placeholder: 'A place, area or city', value: f.lat ? f.place : '',
    onPick: (item) => setNear(item.latitude, item.longitude, item.name),
    onClear: () => { Object.assign(f, { lat: '', lon: '', place: '', radius: '' }); $('#f-radius', root).value = ''; load(); },
  });
  $('#f-gps', root).addEventListener('click', () => {
    if (!('geolocation' in navigator)) return toast('Your browser cannot share its location. Type a place instead.', 'bad');
    const btn = $('#f-gps', root); btn.disabled = true;
    navigator.geolocation.getCurrentPosition((pos) => {
      btn.disabled = false;
      const lat = Math.round(pos.coords.latitude * 1e4) / 1e4; const lon = Math.round(pos.coords.longitude * 1e4) / 1e4;
      near.set({ name: 'My location', latitude: lat, longitude: lon });
      setNear(lat, lon, 'My location');
    }, (err) => {
      btn.disabled = false;
      toast(err.code === 1 ? 'Location access is blocked. Allow it in your browser, or type a place instead.' : 'Could not get your location. Type a place instead.', 'bad');
    }, { timeout: 10000, maximumAge: 300000 });
  });
  $('#f-radius', root).addEventListener('change', (e) => { f.radius = e.target.value; load(); });

  const sync = () => {
    $$('[data-cat]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === f.cat)));
    $$('#presets .chip', root).forEach((b) => { const [, a, z] = PRESETS[b.dataset.i]; b.setAttribute('aria-pressed', String(a === f.min && z === f.max)); });
    $('#radius-wrap', root).hidden = !f.lat;
    $('#f-sort option[value="distance"]', root).disabled = !f.lat;
    if (!f.lat && f.sort === 'distance') f.sort = 'newest';
    $('#f-sort', root).value = f.sort;
  };

  let seq = 0;
  async function load() {
    sync();
    const params = new URLSearchParams();
    if (f.cat) params.set('categoryId', catIdOf(f.cat));
    if (f.min) params.set('minPrice', f.min); if (f.max) params.set('maxPrice', f.max);
    if (f.q) params.set('q', f.q); if (f.verified) params.set('verifiedOnly', '1');
    params.set('sort', f.sort);
    if (f.lat) { params.set('lat', f.lat); params.set('lon', f.lon); if (f.radius) params.set('radiusKm', f.radius); }
    const url = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'sort' && v === 'newest')));
    history.replaceState(null, '', `#/browse${url.toString() ? '?' + url : ''}`);

    const mine = ++seq; const box = $('#results', root);
    box.innerHTML = '<div class="grid-cards">' + '<div class="skeleton"></div>'.repeat(3) + '</div>';
    try {
      const list = await api.get(`/vehicles?${params}`);
      if (mine !== seq || !isCurrent()) return;
      const isAdmin = state.user && state.user.role === 'admin';
      const renderCard = (v) => isAdmin
        ? `<div style="display:flex;flex-direction:column;gap:8px">${vehicleCard(v)}<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" type="button" style="flex:1" data-admin-deactivate="${v.id}" data-title="${esc(v.title)}">Deactivate</button><button class="btn btn-danger btn-sm" type="button" style="flex:1" data-admin-delete="${v.id}" data-title="${esc(v.title)}">Delete</button></div></div>`
        : vehicleCard(v);
      $('#count', root).textContent = `${list.length} vehicle${list.length === 1 ? '' : 's'}`;
      $('#hint', root).textContent = f.lat ? `${f.sort === 'distance' ? 'nearest first' : 'distance shown'}, from ${f.place || 'your place'}${f.radius ? `, within ${f.radius} km` : ''}` : (f.max ? `up to ${money(f.max)}` : '');
      box.innerHTML = list.length ? `<div class="grid-cards">${list.map(renderCard).join('')}</div>`
        : `<div class="empty"><h3>No vehicles match these filters</h3><p>${f.lat ? 'Try a bigger distance, another place or a wider price range.' : 'Try a wider price range or another search.'}</p><button class="btn btn-primary" id="empty-clear">Clear filters</button></div>`;
      const ec = $('#empty-clear', root); if (ec) ec.addEventListener('click', clear);
      if (isAdmin) {
        $$('[data-admin-deactivate]', box).forEach((b) => b.addEventListener('click', async () => {
          if (!await confirmDialog({
            title: `Deactivate "${b.dataset.title}"?`,
            text: 'It will be hidden from buyers and the owner will be notified.',
            confirmLabel: 'Deactivate',
          })) return;
          try {
            await api.patch(`/vehicles/${b.dataset.adminDeactivate}/deactivate`);
            toast('Ad deactivated.', 'ok');
            load();
          } catch (err) { toast(err.message, 'bad'); }
        }));
        $$('[data-admin-delete]', box).forEach((b) => b.addEventListener('click', async () => {
          if (!await confirmDialog({
            title: `Delete "${b.dataset.title}"?`,
            text: 'The ad and its offers will be permanently removed and the owner will be notified.',
            confirmLabel: 'Delete',
            danger: true,
          })) return;
          try {
            await api.del(`/vehicles/${b.dataset.adminDelete}`);
            toast('Ad deleted.', 'ok');
            load();
          } catch (err) { toast(err.message, 'bad'); }
        }));
      }
    } catch (err) { if (mine === seq) box.innerHTML = `<div class="empty"><h3>Could not load vehicles</h3><p>${esc(err.message)}</p></div>`; }
  }
  const clear = () => {
    Object.assign(f, { cat: '', min: '', max: '', q: '', sort: 'newest', verified: '', lat: '', lon: '', place: '', radius: '' });
    near.clear(); $('#f-radius', root).value = '';
    $('#f-q', root).value = ''; $('#f-min', root).value = ''; $('#f-max', root).value = ''; $('#f-sort', root).value = 'newest'; $('#f-ver', root).checked = false;
    load();
  };

  $$('[data-cat]', root).forEach((b) => b.addEventListener('click', () => { f.cat = b.dataset.cat; load(); }));
  $$('#presets .chip', root).forEach((b) => b.addEventListener('click', () => { const [, a, z] = PRESETS[b.dataset.i]; f.min = a; f.max = z; $('#f-min', root).value = a; $('#f-max', root).value = z; load(); }));
  $('#f-q', root).addEventListener('input', debounce((e) => { f.q = e.target.value.trim(); load(); }));
  const num = (el, key) => el.addEventListener('input', debounce(() => { f[key] = el.value.replace(/[^\d]/g, ''); load(); }, 400));
  num($('#f-min', root), 'min'); num($('#f-max', root), 'max');
  $('#f-ver', root).addEventListener('change', (e) => { f.verified = e.target.checked ? '1' : ''; load(); });
  $('#f-sort', root).addEventListener('change', (e) => { f.sort = e.target.value; load(); });
  $('#f-clear', root).addEventListener('click', clear);
  const ft = $('#ftoggle', root); ft.addEventListener('click', () => { const c = $('#filters', root).classList.toggle('closed'); ft.setAttribute('aria-expanded', String(!c)); });
  await load();
}