// The private wishlist: saved vehicles with the buyer's own notes. Nothing here is ever shown to a seller or owner.
import { api } from '../api.js';
import { esc, icon, ago, vehicleArt, priceText, isRent, confirmDialog, toast, $, $$ } from '../ui.js';

export default async function wishlist({ root, go, state, isCurrent }) {
  if (!state.user) return go(`/login?next=${encodeURIComponent('/wishlist')}`, { replace: true });
  if (state.user.role === 'admin') return go('/admin', { replace: true });
  let items = await api.get('/wishlist');
  if (!isCurrent()) return;
  let filter = 'ALL';
  const IDEAS = ['1st priority to check', 'Call them to ask about the price', 'Compare with another one'];

  const row = (it) => {
    const v = it.vehicle;
    const badge = it.available ? (isRent(v) ? `<span class="badge badge-rent">${icon('key', 13)} For rent</span>` : '')
      : `<span class="badge badge-slate">${it.adStatus === 'SOLD' ? 'Sold' : 'No longer available'}</span>`;
    const title = it.available ? `<a href="#/vehicle/${v.id}" style="text-decoration:none;color:inherit">${esc(v.title)}</a>` : esc(v.title);
    return `<article class="item wish-item${it.available ? '' : ' is-gone'}" data-v="${v.id}">
      <div class="item-main" style="grid-template-columns:130px minmax(0,1fr)">
        <a class="thumb" ${it.available ? `href="#/vehicle/${v.id}"` : 'aria-hidden="true" tabindex="-1"'}>${vehicleArt({ photoUrl: v.photoUrl, category: v.category, bodyType: v.bodyType, brand: v.brand, model: v.model, title: v.title })}</a>
        <div><h3>${title}</h3>
          <div class="sub"><b>${esc(priceText(v))}</b> · ${esc(v.city)} · saved ${ago(it.savedAt)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${badge}</div></div>
      </div>
      <div class="item-extra">
        <label class="label" for="note-${v.id}">${icon('lock', 14)} Your private note <span class="muted" style="font-weight:600">(only you can see this)</span></label>
        <textarea class="textarea" id="note-${v.id}" rows="2" maxlength="500" placeholder='For example: "1st priority to check, I will call them on Friday"' style="margin:8px 0">${esc(it.note || '')}</textarea>
        <div class="chips" style="margin-bottom:10px">${IDEAS.map((t) => `<button type="button" class="chip" data-idea="${esc(t)}">${esc(t)}</button>`).join('')}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-save="${v.id}">Save note</button><button class="btn btn-ghost btn-sm" data-remove="${v.id}">Remove from wishlist</button></div>
      </div></article>`;
  };

  function draw() {
    const count = (f) => items.filter((i) => (f === 'ALL' ? true : f === 'RENT' ? isRent(i.vehicle) : !isRent(i.vehicle))).length;
    const shown = items.filter((i) => filter === 'ALL' || (filter === 'RENT') === isRent(i.vehicle));
    root.innerHTML = `<div class="wrap page"><div class="page-head"><h1>Saved vehicles</h1><p>${icon('lock', 15)} Your private shortlist. Add notes to remember what to check or who to call. Sellers and owners never see this page.</p></div>
      ${items.length ? `<div class="tabs" role="tablist">${[['ALL', 'All'], ['SALE', 'To buy'], ['RENT', 'To rent']].map(([k, l]) => `<button class="tab" role="tab" aria-selected="${filter === k}" data-filter="${k}">${l}<span class="n">${count(k)}</span></button>`).join('')}</div>
        <div class="stack">${shown.length ? shown.map(row).join('') : '<div class="empty"><h3>Nothing here</h3><p>No saved vehicles in this group.</p></div>'}</div>`
    : `<div class="empty"><h3>Nothing saved yet</h3><p>Tap "Save to my wishlist" on any vehicle to keep it here with a note.</p><a class="btn btn-primary" href="#/browse">Browse vehicles</a></div>`}</div>`;
    $$('[data-filter]', root).forEach((b) => b.addEventListener('click', () => { filter = b.dataset.filter; draw(); }));
    $$('[data-idea]', root).forEach((c) => c.addEventListener('click', () => {
      const ta = $('textarea', c.closest('.item-extra'));
      ta.value = (ta.value.trim() ? `${ta.value.trim()}. ` : '') + c.dataset.idea; ta.focus();
    }));
    $$('[data-save]', root).forEach((b) => b.addEventListener('click', async () => {
      const id = Number(b.dataset.save); b.disabled = true;
      try {
        const res = await api.put(`/wishlist/${id}`, { note: $(`#note-${id}`, root).value });
        items.find((i) => i.vehicleId === id).note = res.note; toast('Note saved.', 'ok');
      } catch (err) { toast(err.message, 'bad'); }
      b.disabled = false;
    }));
    $$('[data-remove]', root).forEach((b) => b.addEventListener('click', async () => {
      const id = Number(b.dataset.remove);
      const it = items.find((i) => i.vehicleId === id);
      if (it.note && !await confirmDialog({ title: 'Remove from wishlist?', text: 'Your private note for this vehicle will be deleted too.', confirmLabel: 'Remove', danger: true })) return;
      try { await api.del(`/wishlist/${id}`); items = items.filter((i) => i.vehicleId !== id); toast('Removed from your wishlist.', 'info'); draw(); }
      catch (err) { toast(err.message, 'bad'); }
    }));
  }
  draw();
}
