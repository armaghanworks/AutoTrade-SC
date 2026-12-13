import { api } from '../api.js';
import { esc, icon, moneyFull, vehicleCard, toast, showFieldErrors, $, $$ } from '../ui.js';
import { placePicker } from '../places.js';

const BODY = ['Hatchback', 'Sedan', 'SUV', 'Crossover', 'Van', 'Pickup'];
const FUEL = ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'CNG'];
// Must match MIN_FLOOR_PERCENT in backend/src/utils/negotiation.js
const MIN_FLOOR_PERCENT = 85;
const fee = (cat, price) => (cat === 'Bike' ? Math.max(300, Math.round(price * 0.003)) : Math.max(1000, Math.round(price * 0.005)));

export default async function sell({ root, params, go, state: st, isCurrent }) {
  const editId = params[0];
  if (!st.user) return go(`/login?next=${encodeURIComponent(editId ? `/sell/edit/${editId}` : '/sell')}`, { replace: true });
  if (st.user.role === 'admin') { root.innerHTML = '<div class="wrap page"><div class="empty"><h3>Admins do not post ads</h3><p>Use the admin dashboard to review ads and CNIC requests.</p><a class="btn btn-primary" href="#/admin">Open dashboard</a></div></div>'; return; }
  if (!st.user.verified) {
    root.innerHTML = `<div class="wrap page"><div class="empty"><h3>Verify your CNIC to post ads</h3><p>It takes a minute, and it is what lets buyers trust your listing.</p><a class="btn btn-primary" href="#/verify">Verify my CNIC</a></div></div>`;
    return;
  }

  let ad = null;
  if (editId) {
    ad = await api.get(`/vehicles/${editId}`);
    if (!isCurrent()) return;
    if (ad.seller.id !== st.user.id) { root.innerHTML = '<div class="wrap page"><div class="empty"><h3>This is not your ad</h3><p>Only the owner can edit it.</p><a class="btn btn-primary" href="#/my-ads">My ads</a></div></div>'; return; }
  }
  const val = (k, d = '') => (ad && ad[k] != null ? esc(ad[k]) : d);
  let picked = ad ? { id: ad.locationId, city: ad.city } : null; // the saved location row this ad will point to
  let category = ad ? ad.category : 'Car';
  // 'SALE' or 'RENT'. #/sell?type=rent opens the form on the rent option. An existing ad keeps its type.
  let listingType = ad ? ad.listingType : (/[?&]type=rent/i.test(location.hash) ? 'RENT' : 'SALE');
  let photoUrl = ad ? ad.photoUrl : null;

  root.innerHTML = `<div class="wrap page">
    <div class="page-head"><h1>${ad ? 'Edit your ad' : 'Post a vehicle'}</h1><p>${ad ? 'Changes to a live ad apply straight away.' : 'An admin approves new ads before they go live. You will get a notification.'}</p></div>
    <div class="sell-grid">
      <form class="panel" id="sf" novalidate>
        <div class="form-section"><h3>What do you want to do?</h3>
          <div class="segmented" role="group" aria-label="Sell or rent out" style="margin-bottom:8px"><button type="button" data-type="SALE" aria-pressed="${listingType === 'SALE'}" ${ad ? 'disabled' : ''}>Sell it</button><button type="button" data-type="RENT" aria-pressed="${listingType === 'RENT'}" ${ad ? 'disabled' : ''}>${icon('key', 15)} Rent it out</button></div>
          <p class="muted" id="type-hint" style="font-size:13.5px;margin-bottom:20px"></p>
          <h3>About the vehicle</h3>
          <div class="segmented" role="group" aria-label="Vehicle type" style="margin-bottom:18px"><button type="button" data-cat="Car" aria-pressed="${category === 'Car'}">Car</button><button type="button" data-cat="Bike" aria-pressed="${category === 'Bike'}">Bike</button></div>
          <div class="field"><label for="title">Title</label><input class="input" id="title" name="title" value="${val('title')}" placeholder="Toyota Corolla Altis 2018"></div>
          <div class="row"><div class="field"><label for="brand">Brand</label><input class="input" id="brand" name="brand" value="${val('brand')}"></div><div class="field"><label for="model">Model</label><input class="input" id="model" name="model" value="${val('model')}"></div></div>
          <div class="row"><div class="field"><label for="year">Year</label><input class="input" id="year" name="year" inputmode="numeric" value="${val('year')}"></div>
            <div class="field"><label for="kilometers">Kilometers</label><input class="input" id="kilometers" name="kilometers" inputmode="numeric" value="${val('kilometers', '0')}"></div></div>
          <div id="sale-fields">
            <div class="field"><label for="price">Price (Rs)</label><input class="input" id="price" name="price" inputmode="numeric" value="${val('price')}"></div>
            <div class="field"><label for="lowestPrice">Lowest price you will accept (Rs)</label><input class="input" id="lowestPrice" name="lowestPrice" inputmode="numeric" value="${ad && ad.lowestPrice ? esc(Math.round(ad.lowestPrice)) : ''}" autocomplete="off">
              <span class="hint" id="lowest-hint">Hidden from buyers. An offer below this price is refused automatically. It must be at least ${MIN_FLOOR_PERCENT}% of your price.</span></div>
          </div>
          <div id="rent-fields" hidden>
            <div class="field"><label for="rentPricePerDay">Rent per day (Rs)</label><input class="input" id="rentPricePerDay" name="rentPricePerDay" inputmode="numeric" value="${ad && ad.rentPricePerDay ? esc(Math.round(ad.rentPricePerDay)) : ''}" autocomplete="off"></div>
            <div class="row"><div class="field"><label for="rentMinDays">Shortest rental (days)</label><input class="input" id="rentMinDays" name="rentMinDays" inputmode="numeric" value="${val('rentMinDays', '1')}"></div>
              <div class="field"><label for="rentMaxDays">Longest rental (days)</label><input class="input" id="rentMaxDays" name="rentMaxDays" inputmode="numeric" value="${val('rentMaxDays', '30')}"></div></div>
            <span class="hint">You confirm each request yourself and choose the pickup time. The renter pays you directly when they collect the vehicle, and you record it on AutoTrade.</span>
          </div>
        </div>
        <div class="form-section"><h3>Engine and fuel</h3>
          <div class="row"><div class="field"><label for="fuelType">Fuel</label><select class="select" id="fuelType" name="fuelType">${FUEL.map((f) => `<option ${ad && ad.fuelType === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
            <div class="field"><label for="fuelAverage">Fuel average (km/l)</label><input class="input" id="fuelAverage" name="fuelAverage" inputmode="decimal" value="${val('fuelAverage')}"></div></div>
          <div class="field" id="loc-field"><label for="loc-host">Where is the vehicle?</label><div id="loc-host"></div>
            <input type="hidden" name="locationId" value="${picked ? esc(picked.id) : ''}">
            <span class="hint">Type an area, city or landmark and choose from the list. Buyers near you will see how far away it is.</span></div>
          <div class="row" id="car-fields"><div class="field"><label for="bodyType">Body type</label><select class="select" id="bodyType" name="bodyType">${BODY.map((b) => `<option ${ad && ad.bodyType === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
            <div class="field"><label for="seats">Seats</label><input class="input" id="seats" name="seats" inputmode="numeric" value="${val('seats', '5')}"></div></div>
          <div class="field" id="bike-fields" hidden><label for="engineCC">Engine size (cc)</label><input class="input" id="engineCC" name="engineCC" inputmode="numeric" value="${val('engineCC', '125')}"></div>
        </div>
        <div class="form-section"><h3>Photo and description</h3>
          <div class="field"><div class="drop" id="drop"><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" aria-label="Choose a vehicle photo"><div id="drop-view">${icon('camera', 30)}<strong>Drag a photo here or click to choose</strong><small>JPG, PNG or WebP, up to 2 MB. Without a photo we show an illustration.</small></div></div></div>
          <div class="field"><label for="description">Description</label><textarea class="textarea" id="description" name="description" maxlength="1500" placeholder="Condition, service history, anything a buyer should know">${val('description')}</textarea></div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" type="submit">${ad ? 'Save changes' : 'Send for approval'}</button><a class="btn btn-ghost" href="#/my-ads">Cancel</a></div>
      </form>
      <aside class="panel sticky"><h2>Live preview</h2><div id="preview" style="pointer-events:none"></div>
        <div class="fee-note" id="fee"></div></aside>
    </div></div>`;

  const form = $('#sf', root);
  const f = (n) => form.elements[n].value;
  const preview = () => {
    const price = Number(f('price').replace(/\D/g, '')) || 0;
    const rate = Number(f('rentPricePerDay').replace(/\D/g, '')) || 0;
    const rent = listingType === 'RENT';
    const v = { id: 0, listingType, rentPricePerDay: rate, title: f('title') || 'Your vehicle title', brand: f('brand'), model: f('model'), price, kilometers: Number(f('kilometers')) || 0,
      fuelAverage: f('fuelAverage') || '0', city: picked ? picked.city : 'Choose a location', category, bodyType: f('bodyType'), engineCC: f('engineCC'), photoUrl, postedAt: null, seller: { verified: true } };
    $('#preview', root).innerHTML = vehicleCard(v, { href: '#/sell' });
    const basis = rent ? rate * 30 : price; // a rental's fee is worked out on about a month of rent (same as the server)
    $('#fee', root).innerHTML = basis ? `Estimated listing fee: <b>${moneyFull(fee(category, basis))}</b>. This is for information only, nothing is charged.` : `Enter ${rent ? 'the rent per day' : 'a price'} to see the estimated listing fee (information only, nothing is charged).`;
  };
  const swapType = () => {
    $('#sale-fields', root).hidden = listingType !== 'SALE'; $('#rent-fields', root).hidden = listingType !== 'RENT';
    $$('[data-type]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === listingType)));
    $('#type-hint', root).textContent = ad ? 'An ad cannot change between sale and rent. To switch, post a new ad.' : listingType === 'RENT' ? 'Renters send you a request for dates. You confirm, collect payment at handover and mark the vehicle returned.' : 'Buyers send offers. You can accept, decline or counter them.';
    preview();
  };
  $$('[data-type]', root).forEach((b) => b.addEventListener('click', () => { if (!ad) { listingType = b.dataset.type; swapType(); } }));
  const swap = () => {
    $('#car-fields', root).hidden = category !== 'Car'; $('#bike-fields', root).hidden = category !== 'Bike';
    $$('[data-cat]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === category)));
    preview();
  };
  $$('[data-cat]', root).forEach((b) => b.addEventListener('click', () => { category = b.dataset.cat; swap(); }));
  form.addEventListener('input', preview); form.addEventListener('change', preview);

  const drop = $('#drop', root); const input = $('input[type=file]', drop);
  input.addEventListener('change', () => {
    const file = input.files[0]; if (!file) return;
    photoUrl = URL.createObjectURL(file);
    $('#drop-view', root).innerHTML = `<img alt="Selected photo" src="${photoUrl}"><strong>${esc(file.name)}</strong><small>Click to change</small>`;
    preview();
  });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  swap(); swapType();

  // Lowest price: suggest 90% of the price until the seller types their own number. Buyers never see this field.
  const lowestInput = $('#lowestPrice', root); const priceInput = $('#price', root); let lowestTouched = Boolean(ad && ad.lowestPrice);
  lowestInput.addEventListener('input', () => { lowestTouched = true; });
  priceInput.addEventListener('input', () => {
    const p = Number(priceInput.value.replace(/\D/g, '')) || 0;
    if (!lowestTouched && p > 0) {
      lowestInput.value = Math.max(Math.ceil((p * MIN_FLOOR_PERCENT) / 100), Math.round((p * 0.9) / 1000) * 1000);
    }
    $('#lowest-hint', root).textContent = p > 0 ? `Hidden from buyers. An offer below this price is refused automatically. Allowed: ${moneyFull(Math.ceil((p * MIN_FLOOR_PERCENT) / 100))} to ${moneyFull(p)}.` : `Hidden from buyers. An offer below this price is refused automatically. It must be at least ${MIN_FLOOR_PERCENT}% of your price.`;
  });

  // Location: cities have an id already; a place from the place search is saved first (POST /locations) to get its id.
  const locInput = $('input[name="locationId"]', form);
  placePicker($('#loc-host', root), {
    value: ad ? ad.city : '',
    onPick: async (item) => {
      showFieldErrors(form, null);
      try {
        const loc = item.id ? { id: item.id, city: item.name } : await api.post('/locations', { name: item.name, latitude: item.latitude, longitude: item.longitude });
        picked = { id: loc.id, city: loc.city }; locInput.value = loc.id;
      } catch (err) { picked = null; locInput.value = ''; toast(err.message, 'bad'); }
      preview();
    },
    onClear: () => { picked = null; locInput.value = ''; preview(); },
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); showFieldErrors(form, null);
    const fd = new FormData(form);
    fd.set('category', category);
    fd.set('listingType', listingType);
    if (listingType === 'SALE') {
      fd.set('price', f('price').replace(/\D/g, ''));
      fd.set('lowestPrice', f('lowestPrice').replace(/\D/g, ''));
      ['rentPricePerDay', 'rentMinDays', 'rentMaxDays'].forEach((k) => fd.delete(k));
    } else {
      fd.set('rentPricePerDay', f('rentPricePerDay').replace(/\D/g, ''));
      ['price', 'lowestPrice'].forEach((k) => fd.delete(k));
    }
    if (category === 'Car') fd.delete('engineCC'); else { fd.delete('bodyType'); fd.delete('seats'); }
    if (!input.files[0]) fd.delete('photo');
    const btn = $('button[type=submit]', form); btn.disabled = true;
    try {
      if (ad) { await api.put(`/vehicles/${ad.id}`, fd); toast('Changes saved.', 'ok'); }
      else { const r = await api.post('/vehicles', fd); toast('Sent for approval. We will notify you when it is live.', 'ok'); }
      go('/my-ads');
    } catch (err) {
      if (!showFieldErrors(form, err)) toast(err.message, 'bad');
      btn.disabled = false;
    }
  });
}