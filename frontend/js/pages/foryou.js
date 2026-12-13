import { api } from '../api.js';
import { esc, icon, money, moneyFull, km, vehicleArt, bindRange, toast, availabilityBadge, priceHtml, isRent, fmtRange, $, $$ } from '../ui.js';
import { state, catId } from '../store.js';
import { placePicker } from '../places.js';

// Slider ranges. BUY is a total price; RENT is a price per day.
const RANGES = {
  BUY: {
    Any: { min: 0, max: 100000000, step: 250000, budget: 5000000, fmin: 0, fmax: 80, fuel: 14 },
    Car: { min: 0, max: 100000000, step: 250000, budget: 5000000, fmin: 0, fmax: 50, fuel: 14 },
    Bike: { min: 0, max: 50000000, step: 50000, budget: 300000, fmin: 0, fmax: 80, fuel: 45 },
  },
  RENT: {
    Any: { min: 0, max: 50000, step: 500, budget: 8000, fmin: 0, fmax: 80, fuel: 12 },
    Car: { min: 0, max: 50000, step: 500, budget: 8000, fmin: 0, fmax: 50, fuel: 12 },
    Bike: { min: 0, max: 10000, step: 100, budget: 2000, fmin: 0, fmax: 80, fuel: 40 },
  },
};
const localToday = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in the visitor's own time zone

export default async function forYou({ root, go, query, state: st, isCurrent }) {
  if (!st.user) return go('/login?next=/for-you', { replace: true });
  if (st.user.role === 'admin') { root.innerHTML = '<div class="wrap page"><div class="empty"><h3>Recommendations are for buyers and renters</h3><a class="btn btn-primary" href="#/admin">Back to the dashboard</a></div></div>'; return; }
  const prefs = await api.get('/preferences');
  if (!isCurrent()) return;

  let type = prefs && prefs.categoryId ? (state.categories.find((c) => c.id === prefs.categoryId) || {}).name || 'Any' : 'Any';
  // What the assistant looks for: BUY (a car or bike to own) or RENT (to hire by the day). A link can open it on Rent: #/for-you?goal=rent
  let goal = String(query && query.goal || '').toUpperCase() === 'RENT' ? 'RENT' : (prefs && prefs.goal) || 'BUY';
  const savedLocName = prefs && prefs.locationName
    ? prefs.locationName
    : (prefs && prefs.locationId ? ((state.cities.find((c) => c.id === prefs.locationId) || {}).city || '') : '');

  root.innerHTML = `<div class="wrap page">
    <div class="page-head"><h1>Recommended for you</h1><p>Tell us what matters. The assistant reads the ads that are live right now and picks the best fits, to buy or to rent.</p></div>
    <div class="layout-side"><aside class="panel sticky"><h2>Your preferences</h2>
      <form id="pf" novalidate>
        <div class="field"><span class="label">I want to</span><div class="segmented" role="group" aria-label="Buy or rent"><button type="button" data-goal="BUY" aria-pressed="${goal === 'BUY'}">Buy</button><button type="button" data-goal="RENT" aria-pressed="${goal === 'RENT'}">${icon('key', 15)} Rent</button></div></div>
        <div class="field"><span class="label">Vehicle type</span><div class="segmented" role="group" aria-label="Vehicle type">${['Any', 'Car', 'Bike'].map((t) => `<button type="button" data-type="${t}" aria-pressed="${t === type}">${t}</button>`).join('')}</div></div>
        <div class="field">
          <div class="range-line"><label for="p-budget" id="budget-label">Budget up to</label><output id="o-budget"></output></div>
          <input type="range" id="p-budget">
          <input class="input" id="t-budget" inputmode="numeric" placeholder="Or enter exact price in Rs (e.g. 4500000)" aria-label="Exact budget in Rupees" style="margin-top:8px">
        </div>
        <div class="field" id="rent-dates" hidden><span class="label">Days you need it (optional)</span>
          <div class="date-range"><label for="p-from">From</label><input class="input" id="p-from" type="date" value="${prefs && prefs.rentFrom ? esc(prefs.rentFrom) : ''}"><label for="p-to">To</label><input class="input" id="p-to" type="date" value="${prefs && prefs.rentTo ? esc(prefs.rentTo) : ''}"></div>
          <span class="hint">If you choose days, only vehicles that are free on every one of them are suggested, with the total price.</span></div>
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
  // Each goal keeps its own budget, so switching Buy / Rent does not lose the other one.
  const budgets = { BUY: prefs && prefs.maxBudget != null ? prefs.maxBudget : RANGES.BUY[type].budget, RENT: prefs && prefs.rentMaxPerDay != null ? prefs.rentMaxPerDay : RANGES.RENT[type].budget };
  const hasSaved = (g) => Boolean(prefs) && (g === 'BUY' ? prefs.maxBudget != null : prefs.rentMaxPerDay != null);

  const syncSliderVisual = (el) => {
    const pct = ((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
    el.style.setProperty('--pct', `${pct}%`);
  };

  const setBudget = (val, { updateText = true } = {}) => {
    budgets[goal] = Math.max(0, Math.min(1e10, Math.round(Number(val) || 0)));
    budget.value = Math.min(budgets[goal], Number(budget.max));
    syncSliderVisual(budget);
    $('#o-budget', root).textContent = goal === 'RENT' ? `${moneyFull(budgets.RENT)} / day` : money(budgets.BUY);
    if (updateText) budgetText.value = String(budgets[goal]);
  };

  // reset = the vehicle type changed, so both budgets and the fuel average go back to sensible values for that type
  const paint = (reset) => {
    const c = RANGES[goal][type];
    $('#budget-label', root).textContent = goal === 'RENT' ? 'Rent per day up to' : 'Budget up to';
    budgetText.placeholder = goal === 'RENT' ? 'Or enter rent per day in Rs (e.g. 6000)' : 'Or enter exact price in Rs (e.g. 4500000)';
    $('#rent-dates', root).hidden = goal !== 'RENT';
    $$('[data-goal]', root).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.goal === goal)));
    Object.assign(budget, { min: c.min, max: c.max, step: c.step });
    Object.assign(fuel, { min: c.fmin, max: c.fmax, step: 1 });
    if (reset) {
      budgets.BUY = RANGES.BUY[type].budget; budgets.RENT = RANGES.RENT[type].budget;
      fuel.value = c.fuel;
    }
    setBudget(budgets[goal]);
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
    budgets.BUY = prefs.maxBudget != null ? prefs.maxBudget : RANGES.BUY[type].budget; budgets.RENT = prefs.rentMaxPerDay != null ? prefs.rentMaxPerDay : RANGES.RENT[type].budget;
    paint(false);
    fuel.value = Math.min(Math.max(prefs.minFuelAvg, Number(fuel.min)), Number(fuel.max));
    fuel.dispatchEvent(new Event('input'));
  }

  $$('[data-goal]', root).forEach((b) => b.addEventListener('click', () => { goal = b.dataset.goal; paint(false); }));
  const fromEl = $('#p-from', root); const toEl = $('#p-to', root);
  fromEl.min = localToday(); toEl.min = localToday();
  fromEl.addEventListener('change', () => { if (toEl.value && toEl.value < fromEl.value) toEl.value = fromEl.value; toEl.min = fromEl.value || localToday(); });
  toEl.addEventListener('change', () => { if (toEl.value && !fromEl.value) fromEl.value = toEl.value; });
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

  const card = (r) => {
    const rent = isRent(r);
    const href = `#/vehicle/${r.id}${rent && r.quote ? `?from=${r.quote.from}&days=${r.quote.days}` : ''}`; // opens the booking form with these days filled in
    return `<a class="rec" href="${href}">
    <div class="thumb">${vehicleArt(r)}</div>
    <div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="font-family:var(--font-body);font-weight:800;font-size:18px;letter-spacing:0">${esc(r.title)}</h3>${rent ? `<span class="badge badge-rent">${icon('key', 13)} For rent</span>${availabilityBadge(r.availability)}` : ''}</div>
      <div style="font-family:var(--font-display);font-weight:600;margin:4px 0">${priceHtml(r)}</div>
      ${rent && r.quote ? `<div class="quote-line">${icon('cal', 14)} <b>${moneyFull(r.quote.total)}</b> for ${r.quote.days} day${r.quote.days > 1 ? 's' : ''} (${esc(fmtRange(r.quote.from, r.quote.to))})</div>` : ''}
      <div class="muted" style="font-size:14px">${r.fuelAverage} km/l, ${km(r.kilometers)}, ${esc(r.city)}</div>
      <div class="reason">${esc(r.reason)}</div></div>
    <div class="ring-wrap"><div class="ring" style="--p:${r.matchPercent}"><b>${r.matchPercent}</b></div><span>match</span></div></a>`;
  };

  async function run() {
    const out = $('#out', root);
    out.innerHTML = `<div class="notice-box info">${icon('spark', 16)} Reading the live listings and picking your best matches...</div><div class="stack">${'<div class="skeleton" style="min-height:130px"></div>'.repeat(3)}</div>`;
    try {
      const common = { minFuelAvg: Number(fuel.value), categoryId: type === 'Any' ? '' : catId(type), locationId: locInput.value };
      if (goal === 'RENT' && toEl.value && fromEl.value && toEl.value < fromEl.value) { toast('The end date must be on or after the start date.', 'bad'); out.innerHTML = ''; return; }
      // The other goal's budget is not sent, so the server keeps it as it was
      const body = goal === 'RENT'
        ? { goal, rentMaxPerDay: budgets.RENT, rentFrom: fromEl.value || '', rentTo: fromEl.value ? (toEl.value || fromEl.value) : '', ...common }
        : { goal, maxBudget: budgets.BUY, ...common };
      await api.put('/preferences', body);
      const res = await api.get('/recommendations');
      if (!isCurrent()) return;
      out.innerHTML = `<div class="result-bar"><span class="source ${res.source}">${res.source === 'ai' ? icon('spark', 16) + ' Picked by the AI assistant from live ads' : 'Matched by rules, the AI assistant was not available'}</span><span class="muted">${res.items.length} ${goal === 'RENT' ? 'rental' : 'suggestion'}${res.items.length === 1 ? '' : 's'}</span></div>
        ${res.items.length ? `<div class="stack">${res.items.map(card).join('')}</div>`
          : goal === 'RENT'
            ? `<div class="empty"><h3>No rentals fit yet</h3><p>Try a higher daily budget, other days, a lower fuel average, or any vehicle type. Rentals that are booked on your days are left out on purpose.</p><a class="btn btn-primary" href="#/browse?type=RENT">Browse all rentals</a></div>`
            : `<div class="empty"><h3>No live ads fit yet</h3><p>Try a higher budget, a lower fuel average, or any vehicle type. New ads appear all the time.</p><a class="btn btn-primary" href="#/browse">Browse everything</a></div>`}`;
    } catch (err) {
      out.innerHTML = `<div class="empty"><h3>Could not get recommendations</h3><p>${esc(err.message)}</p></div>`;
      toast(err.message, 'bad');
    }
  }
  $('#pf', root).addEventListener('submit', (e) => { e.preventDefault(); run(); });
  if (hasSaved(goal)) run(); // a saved budget for this goal: show the answer straight away
  else $('#out', root).innerHTML = `<div class="empty"><h3>Set your preferences to begin</h3><p>${goal === 'RENT' ? 'Choose a rent per day (and the days you need, if you know them) on the left, then press Find my vehicles.' : 'Choose a budget and a fuel average on the left, then press Find my vehicles.'}</p></div>`;
}