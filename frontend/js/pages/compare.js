// Two vehicles side by side. Rows whose values differ are highlighted.
import { api } from '../api.js';
import { esc, money, km, vehicleArt, priceText, isRent, $$ } from '../ui.js';
import { compareIds, setCompare } from '../cardActions.js';

export default async function compare({ root, go, isCurrent }) {
  const ids = compareIds();
  const found = await Promise.all(ids.map((id) => api.get(`/vehicles/${id}`).catch(() => null)));
  if (!isCurrent()) return;
  const ads = found.filter((v) => v && v.status === 'ACTIVE');
  if (ads.length !== ids.length) setCompare(ads.map((v) => v.id)); // forget sold or removed ads

  const rows = [
    ['Price', (v) => (isRent(v) ? priceText(v) : money(v.price))], ['Offered for', (v) => (isRent(v) ? 'Rent' : 'Sale')], ['Type', (v) => v.category],
    ['Brand', (v) => v.brand], ['Model', (v) => v.model], ['Year', (v) => v.year], ['Mileage', (v) => km(v.kilometers)], ['Fuel', (v) => v.fuelType],
    ['Fuel average', (v) => `${v.fuelAverage} km/l`], ['Body', (v) => v.bodyType || '-'], ['Seats', (v) => v.seats || '-'],
    ['Engine', (v) => (v.engineCC ? `${v.engineCC} cc` : '-')], ['City', (v) => v.city],
  ];
  const head = ads.map((v) => `<th scope="col"><div class="cmp-art">${vehicleArt(v)}</div><a class="link" href="#/vehicle/${v.id}">${esc(v.title)}</a><br><button type="button" class="btn btn-ghost btn-sm" data-drop="${v.id}">Remove</button></th>`).join('');
  const body = rows.map(([label, get]) => {
    const values = ads.map((v) => String(get(v)));
    const differs = values.length === 2 && values[0] !== values[1];
    return `<tr class="${differs ? 'differs' : ''}"><th scope="row">${label}</th>${values.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`;
  }).join('');

  root.innerHTML = `<div class="wrap page"><div class="page-head"><h1>Compare vehicles</h1><p>${ads.length === 2 ? 'Highlighted rows are different.' : ads.length ? 'Add one more vehicle to see the differences.' : 'Press Compare on any two vehicles.'}</p></div>
    ${ads.length ? `<div class="panel cmp-scroll"><table class="cmp"><thead><tr><td></td>${head}</tr></thead><tbody>${body}</tbody></table></div>` : ''}
    ${ads.length < 2 ? '<p style="margin-top:18px"><a class="btn btn-primary" href="#/browse">Browse vehicles</a></p>' : ''}</div>`;
  $$('[data-drop]', root).forEach((b) => b.addEventListener('click', () => { setCompare(compareIds().filter((x) => x !== Number(b.dataset.drop))); go('/compare', { replace: true }); }));
}
