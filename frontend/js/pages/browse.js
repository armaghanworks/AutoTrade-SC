import { api } from '../api.js';
import { esc, icon, money, vehicleCard, confirmDialog, debounce, toast, suggestions, suggestBox, $, $$ } from '../ui.js';
import { state } from '../store.js';
import { placePicker } from '../places.js';

const RADIUS = [['', 'Any distance'], ['5', '5 km'], ['10', '10 km'], ['20', '20 km'], ['50', '50 km'], ['100', '100 km']];
const PRESETS_SALE = [['Any price', '', ''], ['Under 10 lakh', '', '1000000'], ['10 to 30 lakh', '1000000', '3000000'], ['30 to 60 lakh', '3000000', '6000000'], ['Above 60 lakh', '6000000', '']];
const PRESETS_RENT = [['Any price', '', ''], ['Under 5,000 / day', '', '5000'], ['5,000 to 10,000', '5000', '10000'], ['Above 10,000', '10000', '']];
const PAGE = 9;
const localToday = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in the visitor's own time zone

export default async function browse({ root, query, isCurrent }) {
  const f = { cat: query.cat || '', min: query.min || '', max: query.max || '', q: query.q || '', sort: query.sort || 'newest', verified: query.verified || '',
    lat: query.lat || '', lon: query.lon || '', place: query.place || '', radius: query.radius || '',
    type: String(query.type || '').toUpperCase() === 'RENT' ? 'RENT' : 'SALE', from: query.from || '', to: query.to || '',
    brand: query.brand || '', minYear: query.minYear || '', maxYear: query.maxYear || '' };
  const presets = () => (f.type === 'RENT' ? PRESETS_RENT : PRESETS_SALE);
  const catIdOf = (name) => (state.categories.find((c) => c.name === name) || {}).id || '';

  root.innerHTML = `<div class="wrap page">
    <div class="page-head"><h1 id="h-title"></h1><p id="h-sub"></p>
      <div class="segmented big" role="group" aria-label="Buy or rent" style="margin-top:18px"><button type="button" data-type="SALE" aria-pressed="false">Buy</button><button type="button" data-type="RENT" aria-pressed="false">${icon('key', 15)} Rent</button></div></div>
    <button class="btn btn-ghost filter-toggle" id="ftoggle" aria-expanded="false">${icon('search', 18)} Filters</button>
    <div class="layout-side">
      <aside class="panel sticky filters closed" id="filters" aria-label="Filters">
        <h2>Filters</h2>
        <div class="field"><span class="label">Type</span>
          <div class="segmented" role="group" aria-label="Vehicle type"><button type="button" data-cat="" aria-pressed="false">All</button><button type="button" data-cat="Car" aria-pressed="false">Cars</button><button type="button" data-cat="Bike" aria-pressed="false">Bikes</button></div></div>
        <div class="field"><label for="f-q">Search</label><input class="input" id="f-q" type="search" placeholder="Corolla, Honda, 125" value="${esc(f.q)}" list="kw" autocomplete="off"><datalist id="kw"></datalist></div>
        <div class="field"><label for="f-brand">Brand</label><select class="select" id="f-brand"></select></div>
        <div class="field"><span class="label">Model year</span><div class="row"><select class="select" id="f-ymin" aria-label="From year"></select><select class="select" id="f-ymax" aria-label="To year"></select></div></div>
        <div class="field"><label for="near-host">Near</label><div id="near-host"></div>
          <button class="btn btn-ghost btn-sm" id="f-gps" type="button" style="justify-self:start">${icon('pin', 16)} Use my location</button></div>
        <div class="field" id="radius-wrap" hidden><label for="f-radius">Within</label>
          <select class="select" id="f-radius">${RADIUS.map(([v, l]) => `<option value="${v}" ${v === f.radius ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field" id="date-field" hidden><span class="label">Free on these days</span>
          <div class="date-range"><label for="f-from">From</label><input class="input" id="f-from" type="date" value="${esc(f.from)}"><label for="f-to">To</label><input class="input" id="f-to" type="date" value="${esc(f.to)}"></div>
          <span class="hint">Only vehicles with no booking on any of these days are shown.</span></div>
        <div class="field"><span class="label" id="price-label">Price</span>
          <div class="chips" id="presets"></div>
          <div class="range-line" style="margin-top:12px"><label for="f-slider">Up to</label><output id="f-slider-out"></output></div><input type="range" id="f-slider">
          <div class="row" style="margin-top:10px"><input class="input" id="f-min" inputmode="numeric" placeholder="Min Rs" value="${esc(f.min)}" aria-label="Minimum price"><input class="input" id="f-max" inputmode="numeric" placeholder="Max Rs" value="${esc(f.max)}" aria-label="Maximum price"></div></div>
        <label class="switch"><span>Verified sellers only</span><input type="checkbox" id="f-ver" ${f.verified ? 'checked' : ''}></label>
        <div class="field" style="margin-top:14px"><label for="f-sort">Sort by</label>
          <select class="select" id="f-sort"><option value="newest">Newest first</option><option value="price_asc">Price, low to high</option><option value="price_desc">Price, high to low</option><option value="distance">Nearest first</option></select></div>
        <button class="btn btn-ghost btn-block" id="f-clear" type="button">Clear filters</button>
      </aside>
      <section aria-label="Results"><div class="assist-hint" id="assist-hint" hidden>${icon('spark', 16)} Not sure which one? <a class="link" href="#/for-you?goal=rent">Let the AI assistant pick a rental for you</a>, by daily budget and your days.</div><div class="result-bar"><strong id="count"></strong><span class="muted" id="hint"></span></div><div id="results"></div></section>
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

  const drawPresets = () => {
    $('#presets', root).innerHTML = presets().map(([l], i) => `<button type="button" class="chip" data-i="${i}" aria-pressed="false">${l}</button>`).join('');
    $$('#presets .chip', root).forEach((b) => b.addEventListener('click', () => { const [, a, z] = presets()[b.dataset.i]; f.min = a; f.max = z; $('#f-min', root).value = a; $('#f-max', root).value = z; load(); }));
  };
  const sync = () => {
    const rent = f.type === 'RENT';
    $$('[data-type]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === f.type)));
    $('#h-title', root).textContent = rent ? 'Rent a vehicle' : 'Browse vehicles';
    $('#h-sub', root).textContent = rent ? 'Cars and bikes by the day from verified owners. Booked days are shown on every ad, or search by the days you need.' : 'Every ad here is admin-approved, and every seller is CNIC verified.';
    $('#date-field', root).hidden = !rent;
    $('#assist-hint', root).hidden = !rent;
    $('#price-label', root).textContent = rent ? 'Rent per day' : 'Price';
    $('#f-min', root).placeholder = rent ? 'Min Rs / day' : 'Min Rs'; $('#f-max', root).placeholder = rent ? 'Max Rs / day' : 'Max Rs';
    $$('[data-cat]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === f.cat)));
    $$('#presets .chip', root).forEach((b) => { const [, a, z] = presets()[b.dataset.i]; b.setAttribute('aria-pressed', String(a === f.min && z === f.max)); });
    $('#radius-wrap', root).hidden = !f.lat;
    $('#f-sort option[value="distance"]', root).disabled = !f.lat;
    if (!f.lat && f.sort === 'distance') f.sort = 'newest';
    $('#f-sort', root).value = f.sort;
  };

  // Brand, year, keyword suggestions and the slider's range come from the live ads of the chosen type.
  const price = (v) => (f.type === 'RENT' ? v.rentPricePerDay : v.price);
  let top = 0;
  const paintSlider = () => {
    const s = $('#f-slider', root);
    s.value = f.max ? Math.min(Number(f.max), top) : top;
    s.style.setProperty('--pct', `${(s.value / (top || 1)) * 100}%`);
    $('#f-slider-out', root).textContent = f.max ? money(f.max) : 'Any price';
  };
  async function loadOptions() {
    const ads = await api.get(`/vehicles?listingType=${f.type}`).catch(() => []);
    if (!isCurrent()) return;
    const uniq = (list) => [...new Set(list)].sort();
    const fill = (sel, first, values, chosen) => { $(sel, root).innerHTML = `<option value="">${first}</option>` + values.map((x) => `<option value="${esc(x)}" ${String(x) === String(chosen) ? 'selected' : ''}>${esc(x)}</option>`).join(''); };
    const years = uniq(ads.map((v) => v.year)).reverse();
    fill('#f-brand', 'Any brand', uniq(ads.map((v) => v.brand)), f.brand);
    fill('#f-ymin', 'From', years, f.minYear);
    fill('#f-ymax', 'To', years, f.maxYear);
    $('#kw', root).innerHTML = suggestions(ads);
    const step = f.type === 'RENT' ? 500 : 50000;
    top = Math.ceil(Math.max(step, ...ads.map(price)) / step) * step;
    Object.assign($('#f-slider', root), { min: 0, max: top, step });
    paintSlider();
  }

  let seq = 0; let shown = PAGE;
  async function load() {
    paintSlider();
    sync();
    const params = new URLSearchParams();
    if (f.cat) params.set('categoryId', catIdOf(f.cat));
    if (f.min) params.set('minPrice', f.min); if (f.max) params.set('maxPrice', f.max);
    if (f.q) params.set('q', f.q); if (f.verified) params.set('verifiedOnly', '1');
    params.set('sort', f.sort); params.set('listingType', f.type);
    ['brand', 'minYear', 'maxYear'].forEach((k) => { if (f[k]) params.set(k, f[k]); });
    if (f.type === 'RENT' && f.from) { params.set('availableFrom', f.from); params.set('availableTo', f.to || f.from); }
    if (f.lat) { params.set('lat', f.lat); params.set('lon', f.lon); if (f.radius) params.set('radiusKm', f.radius); }
    const url = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'sort' && v === 'newest') && !(k === 'type' && v === 'SALE')));
    history.replaceState(null, '', `#/browse${url.toString() ? '?' + url : ''}`);

    shown = PAGE;
    const mine = ++seq; const box = $('#results', root);
    box.innerHTML = '<div class="grid-cards">' + '<div class="skeleton"></div>'.repeat(3) + '</div>';
    try {
      const list = await api.get(`/vehicles?${params}`);
      if (mine !== seq || !isCurrent()) return;
      const isAdmin = state.user && state.user.role === 'admin';
      const renderCard = (v) => isAdmin
        ? `<div style="display:flex;flex-direction:column;gap:8px">${vehicleCard(v)}<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" type="button" style="flex:1" data-admin-deactivate="${v.id}" data-title="${esc(v.title)}">Deactivate</button><button class="btn btn-danger btn-sm" type="button" style="flex:1" data-admin-delete="${v.id}" data-title="${esc(v.title)}">Delete</button></div></div>`
        : vehicleCard(v);
      $('#count', root).textContent = `${list.length} ${f.type === 'RENT' ? 'rental' : 'vehicle'}${list.length === 1 ? '' : 's'}`;
      $('#hint', root).textContent = f.lat ? `${f.sort === 'distance' ? 'nearest first' : 'distance shown'}, from ${f.place || 'your place'}${f.radius ? `, within ${f.radius} km` : ''}` : (f.max ? `up to ${money(f.max)}${f.type === 'RENT' ? ' per day' : ''}` : '');
      const paint = () => {
      box.innerHTML = list.length ? `<div class="grid-cards">${list.slice(0, shown).map(renderCard).join('')}</div>${list.length > shown ? `<div class="load-more"><button class="btn btn-ghost" type="button" id="more">Load more (${list.length - shown} left)</button></div>` : ''}`
        : `<div class="empty"><h3>No ${f.type === 'RENT' ? 'rentals' : 'vehicles'} match these filters</h3><p>${f.type === 'RENT' && f.from ? 'Try other days or a wider price range.' : f.lat ? 'Try a bigger distance, another place or a wider price range.' : 'Try a wider price range or another search.'}</p><button class="btn btn-primary" id="empty-clear">Clear filters</button></div>`;
      const ec = $('#empty-clear', root); if (ec) ec.addEventListener('click', clear);
      const more = $('#more', root);
      if (more) more.addEventListener('click', () => {
        more.disabled = true;
        $('.grid-cards', box).insertAdjacentHTML('beforeend', '<div class="skeleton"></div>'.repeat(3));
        setTimeout(() => { if (mine === seq) { shown += PAGE; paint(); } }, 300);
      });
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
      };
      paint();
    } catch (err) { if (mine === seq) box.innerHTML = `<div class="empty"><h3>Could not load vehicles</h3><p>${esc(err.message)}</p></div>`; }
  }
  const clear = () => {
    Object.assign(f, { cat: '', min: '', max: '', q: '', sort: 'newest', verified: '', lat: '', lon: '', place: '', radius: '', from: '', to: '', brand: '', minYear: '', maxYear: '' });
    ['#f-brand', '#f-ymin', '#f-ymax'].forEach((s) => { $(s, root).value = ''; });
    near.clear(); $('#f-radius', root).value = ''; $('#f-from', root).value = ''; $('#f-to', root).value = '';
    $('#f-q', root).value = ''; $('#f-min', root).value = ''; $('#f-max', root).value = ''; $('#f-sort', root).value = 'newest'; $('#f-ver', root).checked = false;
    load();
  };

  $$('[data-cat]', root).forEach((b) => b.addEventListener('click', () => { f.cat = b.dataset.cat; load(); }));
  // Buy / Rent: the price scale is different (total price vs per day), so the price boxes start again
  $$('[data-type]', root).forEach((b) => b.addEventListener('click', () => {
    if (f.type === b.dataset.type) return;
    Object.assign(f, { type: b.dataset.type, min: '', max: '', from: '', to: '', brand: '', minYear: '', maxYear: '' });
    $('#f-min', root).value = ''; $('#f-max', root).value = ''; $('#f-from', root).value = ''; $('#f-to', root).value = '';
    drawPresets(); loadOptions(); load();
  }));
  [['#f-brand', 'brand'], ['#f-ymin', 'minYear'], ['#f-ymax', 'maxYear']].forEach(([s, k]) => $(s, root).addEventListener('change', (e) => { f[k] = e.target.value; load(); }));
  $('#f-slider', root).addEventListener('input', (e) => { f.max = Number(e.target.value) >= top ? '' : e.target.value; f.min = ''; $('#f-min', root).value = ''; $('#f-max', root).value = f.max; paintSlider(); });
  $('#f-slider', root).addEventListener('change', () => load());
  const fromEl = $('#f-from', root); const toEl = $('#f-to', root);
  fromEl.min = localToday(); toEl.min = localToday();
  fromEl.addEventListener('change', () => { f.from = fromEl.value; if (f.to && f.to < f.from) { f.to = f.from; toEl.value = f.to; } toEl.min = f.from || localToday(); load(); });
  toEl.addEventListener('change', () => { f.to = toEl.value; if (f.to && !f.from) { f.from = f.to; fromEl.value = f.from; } load(); });
  drawPresets();
  await loadOptions();
  suggestBox($('#f-q', root));
  $('#f-q', root).addEventListener('input', debounce((e) => { f.q = e.target.value.trim(); load(); }));
  const num = (el, key) => el.addEventListener('input', debounce(() => { f[key] = el.value.replace(/[^\d]/g, ''); load(); }, 400));
  num($('#f-min', root), 'min'); num($('#f-max', root), 'max');
  $('#f-ver', root).addEventListener('change', (e) => { f.verified = e.target.checked ? '1' : ''; load(); });
  $('#f-sort', root).addEventListener('change', (e) => { f.sort = e.target.value; load(); });
  $('#f-clear', root).addEventListener('click', clear);
  const ft = $('#ftoggle', root); ft.addEventListener('click', () => { const c = $('#filters', root).classList.toggle('closed'); ft.setAttribute('aria-expanded', String(!c)); });
  await load();
}