import { api } from '../api.js';
import { esc, icon, money, km, vehicleArt, bindRange, toast, $, $$ } from '../ui.js';
import { state, catId } from '../store.js';
import { placePicker } from '../places.js';

const RANGES = {
  Any: { min: 0, max: 100000000, step: 250000, budget: 5000000, fmin: 0, fmax: 80, fuel: 14 },
  Car: { min: 0, max: 100000000, step: 250000, budget: 5000000, fmin: 0, fmax: 50, fuel: 14 },
  Bike: { min: 0, max: 50000000, step: 50000, budget: 300000, fmin: 0, fmax: 80, fuel: 45 },
};

export default async function forYou({ root, go, state: st, isCurrent }) {
  if (!st.user) return go('/login?next=/for-you', { replace: true });
  if (st.user.role === 'admin') { root.innerHTML = '<div class="wrap page"><div class="empty"><h3>Recommendations are for buyers</h3><a class="btn btn-primary" href="#/admin">Back to the dashboard</a></div></div>'; return; }
  const prefs = await api.get('/preferences');
  if (!isCurrent()) return;

  let type = prefs && prefs.categoryId ? (state.categories.find((c) => c.id === prefs.categoryId) || {}).name || 'Any' : 'Any';
  const savedLocName = prefs && prefs.locationName
    ? prefs.locationName
    : (prefs && prefs.locationId ? ((state.cities.find((c) => c.id === prefs.locationId) || {}).city || '') : '');

  root.innerHTML = `<div class="wrap page">
    <div class="page-head"><h1>Recommended for you</h1><p>Tell us what matters. The assistant reads the ads that are live right now and picks the best fits.</p></div>
    <div class="layout-side"><aside class="panel sticky"><h2>Your preferences</h2>
      <form id="pf" novalidate>
        <div class="field"><span class="label">Vehicle type</span><div class="segmented" role="group" aria-label="Vehicle type">${['Any', 'Car', 'Bike'].map((t) => `<button type="button" data-type="${t}" aria-pressed="${t === type}">${t}</button>`).join('')}</div></div>
        <div class="field">
          <div class="range-line"><label for="p-budget">Budget up to</label><output id="o-budget"></output></div>
          <input type="range" id="p-budget">
          <input class="input" id="t-budget" inputmode="numeric" placeholder="Or enter exact price in Rs (e.g. 4500000)" aria-label="Exact budget in Rupees" style="margin-top:8px">
        </div>
        <div class="field"><div class="range-line"><label for="p-fuel">Fuel average at least</label><output id="o-fuel"></output></div><input type="range" id="p-fuel"></div>
        <div class="field" id="loc-field">
          <label for="loc-host">Your location</label>
          <div id="loc-host"></div>
          <input type="hidden" id="p-city" value="${prefs && prefs.locationId ? esc(prefs.locationId) : ''}">
          <span class="hint">Type an area, city or landmark, pick a suggestion, or use current location. Leave empty for anywhere.</span>
        </div>
        <button class="btn btn-primary btn-block" type="submit">${icon('spark', 18)} Find my vehicles</button>
      </form></aside>
      <section aria-live="polite" id="out"></section></div></div>`;

  const budget = $('#p-budget', root);
  const budgetText = $('#t-budget', root);
  const fuel = $('#p-fuel', root);
  let currentBudget = RANGES[type].budget;

  const syncSliderVisual = (el) => {
    const pct = ((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
    el.style.setProperty('--pct', `${pct}%`);
  };

  const setBudget = (val, { updateText = true } = {}) => {
    currentBudget = Math.max(0, Math.min(1e10, Math.round(Number(val) || 0)));
    budget.value = Math.min(currentBudget, Number(budget.max));
    syncSliderVisual(budget);
    $('#o-budget', root).textContent = money(currentBudget);
    if (updateText) budgetText.value = String(currentBudget);
  };

  const paint = (reset) => {
    const c = RANGES[type];
    Object.assign(budget, { min: c.min, max: c.max, step: c.step });
    Object.assign(fuel, { min: c.fmin, max: c.fmax, step: 1 });
    if (reset) {
      setBudget(c.budget);
      fuel.value = c.fuel;
    } else {
      setBudget(currentBudget);
    }
    fuel.dispatchEvent(new Event('input'));
  };

  bindRange(budget, (val) => setBudget(val));
  bindRange(fuel, () => { $('#o-fuel', root).textContent = `${fuel.value} km/l`; });
  budgetText.addEventListener('input', () => {
    const digits = budgetText.value.replace(/\D/g, '');
    setBudget(digits === '' ? 0 : Number(digits), { updateText: false });
  });

  paint(true);
  if (prefs) {
    setBudget(prefs.maxBudget);
    fuel.value = Math.min(Math.max(prefs.minFuelAvg, Number(fuel.min)), Number(fuel.max));
    fuel.dispatchEvent(new Event('input'));
  }

  $$('[data-type]', root).forEach((b) => b.addEventListener('click', () => {
    type = b.dataset.type;
    $$('[data-type]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    paint(true);
  }));

  const locInput = $('#p-city', root);
  placePicker($('#loc-host', root), {
    value: savedLocName,
    onPick: async (item) => {
      try {
        const loc = item.id
          ? { id: item.id, city: item.name }
          : await api.post('/locations', { name: item.name, latitude: item.latitude, longitude: item.longitude });
        locInput.value = loc.id;
      } catch (err) {
        locInput.value = '';
        toast(err.message, 'bad');
      }
    },
    onClear: () => { locInput.value = ''; },
  });

  const card = (r) => `<a class="rec" href="#/vehicle/${r.id}">
    <div class="thumb">${vehicleArt(r)}</div>
    <div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="font-family:var(--font-body);font-weight:800;font-size:18px;letter-spacing:0">${esc(r.title)}</h3></div>
      <div style="font-family:var(--font-display);font-weight:600;margin:4px 0">${money(r.price)}</div>
      <div class="muted" style="font-size:14px">${r.fuelAverage} km/l, ${km(r.kilometers)}, ${esc(r.city)}</div>
      <div class="reason">${esc(r.reason)}</div></div>
    <div class="ring-wrap"><div class="ring" style="--p:${r.matchPercent}"><b>${r.matchPercent}</b></div><span>match</span></div></a>`;

  async function run() {
    const out = $('#out', root);
    out.innerHTML = `<div class="notice-box info">${icon('spark', 16)} Reading the live listings and picking your best matches...</div><div class="stack">${'<div class="skeleton" style="min-height:130px"></div>'.repeat(3)}</div>`;
    try {
      const body = { maxBudget: currentBudget, minFuelAvg: Number(fuel.value), categoryId: type === 'Any' ? '' : catId(type), locationId: locInput.value };
      await api.put('/preferences', body);
      const res = await api.get('/recommendations');
      if (!isCurrent()) return;
      out.innerHTML = `<div class="result-bar"><span class="source ${res.source}">${res.source === 'ai' ? icon('spark', 16) + ' Picked by the AI assistant from live ads' : 'Matched by rules, the AI assistant was not available'}</span><span class="muted">${res.items.length} suggestion${res.items.length === 1 ? '' : 's'}</span></div>
        ${res.items.length ? `<div class="stack">${res.items.map(card).join('')}</div>`
          : `<div class="empty"><h3>No live ads fit yet</h3><p>Try a higher budget, a lower fuel average, or any vehicle type. New ads appear all the time.</p><a class="btn btn-primary" href="#/browse">Browse everything</a></div>`}`;
    } catch (err) {
      out.innerHTML = `<div class="empty"><h3>Could not get recommendations</h3><p>${esc(err.message)}</p></div>`;
      toast(err.message, 'bad');
    }
  }
  $('#pf', root).addEventListener('submit', (e) => { e.preventDefault(); run(); });
  if (prefs) run();
  else $('#out', root).innerHTML = `<div class="empty"><h3>Set your preferences to begin</h3><p>Choose a budget and a fuel average on the left, then press Find my vehicles.</p></div>`;
}