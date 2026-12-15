import { api } from '../api.js';
import { esc, icon, money, vehicleCard, artSvg, heroArt, bindRange, toast, suggestions, suggestBox, $ } from '../ui.js';
import { state, catId } from '../store.js';

const CFG = {
  Car: { min: 0, max: 100000000, step: 250000, budget: 5000000, fmin: 0, fmax: 50, fuel: 14 },
  Bike: { min: 0, max: 50000000, step: 50000, budget: 300000, fmin: 0, fmax: 80, fuel: 45 },
};

// Loads the ads remembered by the details page; ads that are gone or no longer live are skipped.
async function showRecent(root, isCurrent) {
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem('at_recent')) || []; } catch (e) { return; }
  const ads = (await Promise.all(ids.map((id) => api.get(`/vehicles/${id}`).catch(() => null)))).filter((v) => v && v.status === 'ACTIVE');
  const box = $('#recent', root);
  if (!ads.length || !box || !isCurrent()) return;
  box.innerHTML = `<div class="wrap"><div class="section-head"><div><h2>Recently viewed</h2></div></div>
    <div class="grid-cards">${ads.map((v) => vehicleCard(v)).join('')}</div></div>`;
  box.hidden = false;
}

export default async function home({ root, go, isCurrent }) {
  const [vehicles, rentals, stats] = await Promise.all([api.get('/vehicles?sort=newest&listingType=SALE'), api.get('/vehicles?sort=newest&listingType=RENT'), api.get('/stats')]);
  if (!isCurrent()) return;
  const cars = vehicles.filter((v) => v.category === 'Car');
  const bikes = vehicles.filter((v) => v.category === 'Bike');
  const from = (list) => (list.length ? money(Math.min(...list.map((v) => v.price))) : '-');

  root.innerHTML = `
  <section class="hero on-dark">
    ${heroArt()}
    <div class="wrap hero-grid">
      <div>
        <h1 class="hero-in">Used cars and bikes, from sellers who are verified.</h1>
        <p class="lead hero-in d2">Every seller passes a CNIC check. Every ad is approved by an admin. Tell us your budget and our assistant picks the best matches from what is live right now.</p>
        <div class="hero-cta hero-in d2">
          <a class="btn btn-gold" href="#/browse">Browse vehicles</a>
          <a class="btn btn-ghost-light" href="#/browse?type=RENT">${icon('key', 17)} Rent a vehicle</a>
          <a class="btn btn-ghost-light" href="#/sell">Sell or rent out yours</a>
        </div>
        <form class="hero-search hero-in d2" id="hero-find" role="search"><input class="input" type="search" name="q" list="kw-home" placeholder="Search Corolla, Honda, 125" aria-label="Search vehicles" autocomplete="off"><datalist id="kw-home">${suggestions(vehicles)}</datalist><button class="btn btn-gold" type="submit">Search</button></form>
        <div class="hero-ledger hero-in d2">
          <div><strong class="num">${stats.activeAds}</strong><span>vehicles live</span></div>
          <div><strong class="num">${stats.verifiedUsers}</strong><span>verified sellers</span></div>
          <div><strong class="num">${stats.soldAds}</strong><span>already sold</span></div>
        </div>
      </div>
      <form class="console hero-in d2" id="console" aria-label="Find a vehicle">
        <h2>What are you looking for?</h2>
        <p class="sub">Move the sliders and watch the live ads that fit.</p>
        <div class="segmented" role="group" aria-label="Vehicle type"><button type="button" data-type="Car" aria-pressed="true">Car</button><button type="button" data-type="Bike" aria-pressed="false">Bike</button></div>
        <div class="ctl">
          <div class="ctl-head"><label for="c-budget">Budget</label><output id="o-budget"></output></div>
          <input type="range" id="c-budget">
          <input class="input" id="t-budget" inputmode="numeric" placeholder="Or enter exact price in Rs" aria-label="Exact budget in Rupees" style="margin-top:8px;background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.22)">
        </div>
        <div class="ctl"><div class="ctl-head"><label for="c-fuel">At least</label><output id="o-fuel"></output></div><input type="range" id="c-fuel"></div>
        <div class="console-result">
          <div class="count" id="r-count" aria-live="polite"></div>
          <p id="r-note"></p>
          <div class="console-actions">
            <a class="btn btn-gold" id="r-browse" href="#/browse">See these vehicles</a>
            <button type="button" class="btn btn-ghost-light" id="r-ai">${icon('spark', 18)} Let the assistant pick for me</button>
          </div>
        </div>
      </form>
    </div>
  </section>

  <section class="section" id="recent" style="padding-bottom:0" hidden></section>

  <section class="section">
    <div class="wrap">
      <div class="section-head"><div><h2>Just listed</h2><p>Fresh ads that an admin has approved, newest first.</p></div><a class="btn btn-ghost" href="#/browse">See all ${vehicles.length}</a></div>
      ${vehicles.length ? `<div class="grid-cards">${vehicles.slice(0, 8).map((v) => vehicleCard(v)).join('')}</div>`
        : '<div class="empty"><h3>No live ads yet</h3><p>Be the first to post one.</p><a class="btn btn-primary" href="#/sell">Post an ad</a></div>'}
    </div>
  </section>

  <section class="section" style="padding-top:0">
    <div class="wrap">
      <div class="section-head"><div><h2>Rent by the day</h2><p>Need a car or bike for a trip? Pick your days, send a request, and the owner confirms.</p></div><a class="btn btn-ghost" href="#/browse?type=RENT">See all ${rentals.length} rental${rentals.length === 1 ? '' : 's'}</a></div>
      ${rentals.length ? `<div class="grid-cards">${rentals.slice(0, 4).map((v) => vehicleCard(v)).join('')}</div>`
        : '<div class="empty"><h3>No rentals yet</h3><p>Own a car or bike that sits idle? Rent it out and earn from it.</p><a class="btn btn-primary" href="#/sell?type=rent">Rent out a vehicle</a></div>'}
    </div>
  </section>

  <section class="section band-ink">
    <div class="wrap">
      <div class="section-head" style="position:relative"><div><h2>Why people trust what they see here</h2><p style="color:rgba(255,255,255,.7)">The rules are enforced by the server, so nobody can skip them.</p></div></div>
      <div class="trust">
        <article><div class="ico">${icon('shield', 26)}</div><h3>Sellers are checked before they can post</h3><p>Posting an ad or sending an offer needs a verified CNIC. An admin compares the card with the details, then the photo is deleted. We keep only a scrambled fingerprint of the number and its last four digits.</p></article>
        <article><div class="ico">${icon('eye', 26)}</div><h3>Every ad is approved first</h3><p>New ads wait for an admin. Sold and rejected ads can never be bought.</p></article>
        <article><div class="ico">${icon('handshake', 26)}</div><h3>Offers, not phone tag</h3><p>Send a price, the seller answers. Accepting one closes the ad and tells everyone else.</p></article>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      <div class="section-head"><div><h2>Start with what you ride</h2></div></div>
      <div class="type-tiles">
        <a class="tile" href="#/browse?cat=Car"><div class="art">${artSvg({ kind: 'Car', bodyType: 'SUV', seed: 'tile-suv', label: 'Cars' })}</div><h3>Cars</h3><p>${cars.length} live, from ${from(cars)}</p></a>
        <a class="tile" href="#/browse?cat=Bike"><div class="art">${artSvg({ kind: 'Bike', seed: 'tile-bike-9', label: 'Bikes' })}</div><h3>Bikes</h3><p>${bikes.length} live, from ${from(bikes)}</p></a>
      </div>
    </div>
  </section>

  <section class="section" style="padding-top:0">
    <div class="wrap"><div class="cta-band">
      <div><h2>Selling or renting out? Get verified once, then post in minutes.</h2><p>Add photos, see a live preview, and answer offers and booking requests from one screen.</p></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-gold" href="#/sell">Post your vehicle</a><a class="btn btn-ghost-light" href="#/sell?type=rent">Rent it out</a></div>
    </div></div>
  </section>`;

  showRecent(root, isCurrent);
  $('#hero-find', root).addEventListener('submit', (e) => { e.preventDefault(); go(`/browse?q=${encodeURIComponent(e.target.q.value.trim())}`); });
  suggestBox($('#hero-find input', root));
  // ---- match console (works on the ads already loaded in the page) ----
  let type = 'Car';
  const budget = $('#c-budget', root);
  const budgetText = $('#t-budget', root);
  const fuel = $('#c-fuel', root);
  let currentBudget = CFG[type].budget;

  const update = () => {
    const b = currentBudget;
    const f = Number(fuel.value);
    $('#o-budget', root).textContent = money(b);
    $('#o-fuel', root).textContent = `${f} km/l`;
    const hits = vehicles.filter((v) => v.category === type && v.price <= b && v.fuelAverage >= f).sort((x, y) => x.price - y.price);
    $('#r-count', root).innerHTML = `${hits.length} <small>${type.toLowerCase()}${hits.length === 1 ? '' : 's'} fit</small>`;
    $('#r-note', root).textContent = hits.length ? `Cheapest is ${money(hits[0].price)} in ${hits[0].city}.` : 'Try a bigger budget or a lower fuel average.';
    const link = $('#r-browse', root); link.href = `#/browse?cat=${type}&max=${b}`; link.textContent = hits.length ? `See these ${hits.length} vehicles` : 'Browse all instead';
  };

  const setBudget = (val, { updateText = true } = {}) => {
    currentBudget = Math.max(0, Math.min(1e10, Math.round(Number(val) || 0)));
    budget.value = Math.min(currentBudget, Number(budget.max));
    const pct = ((Number(budget.value) - Number(budget.min)) / (Number(budget.max) - Number(budget.min))) * 100;
    budget.style.setProperty('--pct', `${pct}%`);
    if (updateText) budgetText.value = String(currentBudget);
    update();
  };

  const apply = (resetValues) => {
    const c = CFG[type];
    Object.assign(budget, { min: c.min, max: c.max, step: c.step });
    Object.assign(fuel, { min: c.fmin, max: c.fmax, step: 1 });
    if (resetValues) {
      setBudget(c.budget);
      fuel.value = c.fuel;
    } else {
      setBudget(currentBudget);
    }
    fuel.dispatchEvent(new Event('input'));
  };

  bindRange(budget, (val) => setBudget(val));
  bindRange(fuel, update);
  budgetText.addEventListener('input', () => {
    const digits = budgetText.value.replace(/\D/g, '');
    setBudget(digits === '' ? 0 : Number(digits), { updateText: false });
  });

  root.querySelectorAll('[data-type]').forEach((btn) => btn.addEventListener('click', () => {
    type = btn.dataset.type;
    root.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    apply(true);
  }));
  apply(true);

  $('#r-ai', root).addEventListener('click', async () => {
    if (!state.user) { toast('Log in and the assistant will use these numbers.', 'info'); return go('/login?next=/for-you'); }
    try {
      await api.put('/preferences', { goal: 'BUY', maxBudget: currentBudget, minFuelAvg: Number(fuel.value), categoryId: catId(type), locationId: '' });
      go('/for-you');
    } catch (err) { toast(err.message, 'bad'); }
  });
}