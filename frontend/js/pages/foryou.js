import { api } from '../api.js';
import { esc, icon, money, km, vehicleArt, verifiedBadge, bindRange, toast, $, $$ } from '../ui.js';
import { state, cityOptions, catId } from '../store.js';

const RANGES = {
  Any: { min: 100000, max: 12000000, step: 50000, budget: 4000000, fmin: 8, fmax: 70, fuel: 14 },
  Car: { min: 500000, max: 12000000, step: 250000, budget: 5000000, fmin: 8, fmax: 25, fuel: 14 },
  Bike: { min: 50000, max: 600000, step: 10000, budget: 300000, fmin: 30, fmax: 70, fuel: 45 },
};

export default async function forYou({ root, go, state: st, isCurrent }) {
  if (!st.user) return go('/login?next=/for-you', { replace: true });
  if (st.user.role === 'admin') { root.innerHTML = '<div class="wrap page"><div class="empty"><h3>Recommendations are for buyers</h3><a class="btn btn-primary" href="#/admin">Back to the dashboard</a></div></div>'; return; }
  const prefs = await api.get('/preferences');
  if (!isCurrent()) return;

  let type = prefs && prefs.categoryId ? (state.categories.find((c) => c.id === prefs.categoryId) || {}).name || 'Any' : 'Any';
  root.innerHTML = `<div class="wrap page">
    <div class="page-head"><h1>Recommended for you</h1><p>Tell us what matters. The assistant reads the ads that are live right now and picks the best fits.</p></div>
    <div class="layout-side"><aside class="panel sticky"><h2>Your preferences</h2>
      <form id="pf" novalidate>
        <div class="field"><span class="label">Vehicle type</span><div class="segmented" role="group" aria-label="Vehicle type">${['Any', 'Car', 'Bike'].map((t) => `<button type="button" data-type="${t}" aria-pressed="${t === type}">${t}</button>`).join('')}</div></div>
        <div class="field"><div class="range-line"><label for="p-budget">Budget up to</label><output id="o-budget"></output></div><input type="range" id="p-budget"></div>
        <div class="field"><div class="range-line"><label for="p-fuel">Fuel average at least</label><output id="o-fuel"></output></div><input type="range" id="p-fuel"></div>
        <div class="field"><label for="p-city">Your city</label><select class="select" id="p-city">${cityOptions(prefs && prefs.locationId, 'Anywhere')}</select><span class="hint">Ads in your city score higher.</span></div>
        <button class="btn btn-primary btn-block" type="submit">${icon('spark', 18)} Find my vehicles</button>
      </form></aside>
      <section aria-live="polite" id="out"></section></div></div>`;

  const budget = $('#p-budget', root); const fuel = $('#p-fuel', root);
  const paint = (reset) => {
    const c = RANGES[type];
    Object.assign(budget, { min: c.min, max: c.max, step: c.step }); Object.assign(fuel, { min: c.fmin, max: c.fmax, step: 1 });
    if (reset) { budget.value = c.budget; fuel.value = c.fuel; }
    budget.dispatchEvent(new Event('input')); fuel.dispatchEvent(new Event('input'));
  };
  const labels = () => { $('#o-budget', root).textContent = money(budget.value); $('#o-fuel', root).textContent = `${fuel.value} km/l`; };
  bindRange(budget, labels); bindRange(fuel, labels);
  paint(true);
  if (prefs) { budget.value = Math.min(Math.max(prefs.maxBudget, budget.min), budget.max); fuel.value = Math.min(Math.max(prefs.minFuelAvg, fuel.min), fuel.max); budget.dispatchEvent(new Event('input')); fuel.dispatchEvent(new Event('input')); }
  $$('[data-type]', root).forEach((b) => b.addEventListener('click', () => { type = b.dataset.type; $$('[data-type]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); paint(true); }));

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
      const body = { maxBudget: Number(budget.value), minFuelAvg: Number(fuel.value), categoryId: type === 'Any' ? '' : catId(type), locationId: $('#p-city', root).value };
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
