import { api } from '../api.js';
import { esc, icon, money, moneyFull, km, ago, vehicleArt, verifiedBadge, statusBadge, confirmDialog, toast, $, $$, showFieldErrors } from '../ui.js';
import { mountThread } from '../negotiation.js';
import { state } from '../store.js';

const round = (n) => Math.round(n / 5000) * 5000;

export default async function details({ root, params, go, isCurrent }) {
  const id = params[0];
  const [v, myOffers] = await Promise.all([
    api.get(`/vehicles/${id}`),
    state.user && state.user.role !== 'admin' ? api.get('/offers/mine').catch(() => []) : Promise.resolve([]),
  ]);
  if (!isCurrent()) return;
  document.title = `${v.title} | AutoTrade`;
  const u = state.user;
  const isOwner = u && u.id === v.seller.id;
  const mine = myOffers.find((o) => o.vehicleId === v.id && o.status === 'OPEN');
  const specRows = [
    ['Type', v.category], ['Year', v.year], ['Mileage', km(v.kilometers)], ['Fuel', v.fuelType], ['Fuel average', `${v.fuelAverage} km/l`],
    v.category === 'Car' ? ['Body', v.bodyType] : ['Engine', `${v.engineCC} cc`], v.category === 'Car' ? ['Seats', v.seats] : null, ['City', v.city],
  ].filter(Boolean);

  function offerPanel() {
    if (u && u.role === 'admin') {
      const byAdmin = v.status === 'INACTIVE' && v.deactivatedBy === 'ADMIN';
      const statusNote = {
        ACTIVE: 'This ad is live. You can deactivate it or delete it permanently.',
        INACTIVE: byAdmin
          ? (v.reactivationNote ? `Seller requested reactivation: "${esc(v.reactivationNote)}"` : 'Deactivated by an admin. Waiting for the seller to submit a reactivation request.')
          : 'Deactivated by the seller.',
        PENDING: 'This ad is waiting for admin approval. Review it in the admin dashboard or delete it here.',
        SOLD: 'This vehicle has been marked as sold.',
        REJECTED: `Not approved: ${esc(v.rejectionReason || 'no reason given')}.`,
      }[v.status] || 'Admin controls for this ad.';
      return `<div class="notice-box info">${statusNote}</div>
        <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap">
          ${v.status === 'ACTIVE' ? '<button class="btn btn-ghost btn-sm" type="button" data-admin-deactivate>Deactivate ad</button>' : ''}
          ${byAdmin ? '<button class="btn btn-ok btn-sm" type="button" data-admin-reactivate>Approve activation</button>' : ''}
          <button class="btn btn-danger btn-sm" type="button" data-admin-delete>Delete ad</button>
        </div>`;
    }
    if (v.status === 'SOLD') return '<div class="notice-box bad">This vehicle has been sold.</div>';
    if (v.status === 'INACTIVE') {
      if (v.deactivatedBy === 'ADMIN') {
        return `${v.reactivationNote
          ? `<div class="notice-box info"><b>Reactivation request sent to admin:</b> "${esc(v.reactivationNote)}"</div>`
          : `<div class="notice-box bad">This ad was deactivated by an admin${v.rejectionReason ? `: ${esc(v.rejectionReason)}` : '.'} You need admin permission to make it live again.</div>`}
          <form id="reactivate-form" style="margin-top:10px" novalidate>
            <div class="field"><label for="react-msg">${v.reactivationNote ? 'Update message to admin' : 'Request reactivation from admin'}</label>
              <input class="input" id="react-msg" name="message" maxlength="500" value="${esc(v.reactivationNote || '')}" placeholder="Explain why this ad should be activated again" autocomplete="off"></div>
            <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-primary btn-sm" type="submit">${v.reactivationNote ? 'Update request' : 'Send request'}</button>
              <a class="btn btn-ghost btn-sm" href="#/sell/edit/${v.id}">Edit ad</a>
            </div>
          </form>`;
      }
      return `<div class="notice-box info">This ad is inactive: it is hidden from buyers and only you can see it.</div><div class="actions" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-primary btn-sm" href="#/my-ads">Activate in My ads</a><a class="btn btn-ghost btn-sm" href="#/sell/edit/${v.id}">Edit ad</a></div>`;
    }
    if (v.status === 'PENDING') return '<div class="notice-box info">This ad is waiting for admin approval, so it is only visible to you and admins.</div>';
    if (v.status === 'REJECTED') return `<div class="notice-box bad">Not approved: ${esc(v.rejectionReason || 'no reason given')}.</div>`;
    if (isOwner) return `<div class="notice-box info">This is your ad.</div><div class="actions" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-primary btn-sm" href="#/sell/edit/${v.id}">Edit ad</a><a class="btn btn-ghost btn-sm" href="#/my-ads">See offers</a></div>`;
    if (!u) return `<p class="muted" style="margin-bottom:14px">Log in to send an offer.</p><a class="btn btn-primary btn-block" href="#/login?next=/vehicle/${v.id}">Log in to make an offer</a>`;
    if (!u.verified) return `<div class="notice-box info">${u.verificationStatus === 'PENDING' ? 'Your CNIC is waiting for review. You can send offers once it is approved.' : 'Offers are for verified buyers, so sellers know who they are dealing with.'}</div><a class="btn btn-primary btn-block" href="#/verify">${u.verificationStatus === 'PENDING' ? 'See verification status' : 'Verify my CNIC'}</a>`;
    const minAllowed = Math.ceil(v.price * 0.85);
    const offerForm = `<form id="offer-form" novalidate>
        <div class="field"><label for="amount">${mine ? 'New offer (Rs)' : 'Your offer (Rs)'}</label><input class="input" id="amount" name="amount" inputmode="numeric" placeholder="${moneyFull(Math.max(minAllowed, round(v.price * 0.92)))}" autocomplete="off"></div>
        <div class="chips" style="margin-bottom:12px">${[0.95, 0.9, 0.85].map((p) => { const amt = Math.max(minAllowed, round(v.price * p)); return `<button type="button" class="chip" data-amt="${amt}">${moneyFull(amt)}</button>`; }).join('')}</div>
        <div class="field"><label for="message">Message to the seller (optional)</label><input class="input" id="message" name="message" maxlength="500" placeholder="For example: I can pay in cash this week" autocomplete="off"></div>
        <button class="btn btn-primary btn-block" type="submit">Send offer</button>
      </form>`;
    // With an open offer the buyer sees the conversation (counter offers and chat); a brand new offer is still possible.
    if (mine) return `<div id="neg-host" class="neg-host"></div><details class="neg-new"><summary>Send a new offer instead</summary>${offerForm}</details>`;
    return offerForm;
  }

  root.innerHTML = `<div class="wrap page">
    <a class="back" href="#/browse">${icon('back', 18)} Back to browse</a>
    <div class="detail">
      <div>
        <div class="gallery">${vehicleArt(v)}</div>
        <div class="panel" style="margin-top:26px">
          <h2>Details</h2>
          <table class="specs"><tbody>${specRows.map(([a, b]) => `<tr><th>${a}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table>
          ${v.description ? `<h3 style="margin-top:26px">About this vehicle</h3><p style="margin-top:8px;line-height:1.7">${esc(v.description)}</p>` : ''}
        </div>
      </div>
      <aside class="panel sticky">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">${statusBadge(v.status)}${v.seller.verified ? verifiedBadge() : ''}</div>
        <h1>${esc(v.title)}</h1>
        <div class="big-price">${money(v.price)}</div><div class="muted" style="font-size:14px">${moneyFull(v.price)} asking, posted ${ago(v.postedAt)}</div>
        <div class="facts"><span class="chip">${icon('cal', 14)} ${v.year}</span><span class="chip">${icon('gauge', 14)} ${km(v.kilometers)}</span><span class="chip">${icon('fuel', 14)} ${v.fuelAverage} km/l</span><span class="chip">${icon('pin', 14)} ${esc(v.city)}</span></div>
        <div class="seller"><span class="avatar">${esc(v.seller.name[0].toUpperCase())}</span>
          <div><strong>${esc(v.seller.name)}</strong><div class="muted" style="font-size:14px">${v.seller.verified ? 'CNIC verified seller' : 'Seller not verified'}</div>
          ${v.sellerPhone ? `<div style="font-weight:700;margin-top:2px">${esc(v.sellerPhone)}</div>` : u ? '<div class="muted" style="font-size:13px">Verified users can see the phone number.</div>' : ''}</div></div>
        <div class="offer-box" style="margin-top:22px"><h3>${u && u.role === 'admin' ? 'Admin actions' : isOwner ? 'Manage your ad' : 'Make an offer'}</h3><div class="asking">Asking ${moneyFull(v.price)}</div>${offerPanel()}</div>
      </aside>
    </div></div>`;

  const deactBtn = $('[data-admin-deactivate]', root);
  if (deactBtn) {
    deactBtn.addEventListener('click', async () => {
      if (!await confirmDialog({
        title: "Deactivate this user's ad?",
        text: 'It will be hidden from buyers and the owner will need admin permission to reactivate it.',
        confirmLabel: 'Deactivate',
      })) return;
      try {
        await api.patch(`/vehicles/${v.id}/deactivate`);
        toast('Ad deactivated.', 'ok');
        go(`/vehicle/${v.id}`, { replace: true });
      } catch (err) { toast(err.message, 'bad'); }
    });
  }

  const reactAdminBtn = $('[data-admin-reactivate]', root);
  if (reactAdminBtn) {
    reactAdminBtn.addEventListener('click', async () => {
      try {
        await api.patch(`/admin/vehicles/${v.id}/reactivate`, { decision: 'approve' });
        toast('Ad reactivated and live again.', 'ok');
        go(`/vehicle/${v.id}`, { replace: true });
      } catch (err) { toast(err.message, 'bad'); }
    });
  }

  const delBtn = $('[data-admin-delete]', root);
  if (delBtn) {
    delBtn.addEventListener('click', async () => {
      if (!await confirmDialog({
        title: "Delete this user's ad?",
        text: 'The ad and its offers will be permanently removed and the owner will be notified.',
        confirmLabel: 'Delete',
        danger: true,
      })) return;
      try {
        await api.del(`/vehicles/${v.id}`);
        toast('Ad deleted.', 'ok');
        go('/browse');
      } catch (err) { toast(err.message, 'bad'); }
    });
  }

  const reactForm = $('#reactivate-form', root);
  if (reactForm) {
    reactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.post(`/vehicles/${v.id}/reactivation-request`, { message: reactForm.message.value });
        toast('Reactivation request sent to admin.', 'ok');
        go(`/vehicle/${v.id}`, { replace: true });
      } catch (err) { if (!showFieldErrors(reactForm, err)) toast(err.message, 'bad'); }
    });
  }

  if (mine && $('#neg-host', root)) mountThread($('#neg-host', root), mine.id, { onChange: () => go(`/vehicle/${v.id}`, { replace: true }) });
  const form = $('#offer-form', root);
  if (!form) return;
  $$('[data-amt]', root).forEach((b) => b.addEventListener('click', () => { form.amount.value = b.dataset.amt; }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = Number(String(form.amount.value).replace(/[^\d.]/g, ''));
    const btn = $('button[type=submit]', form); btn.disabled = true;
    try {
      await api.post(`/vehicles/${v.id}/offers`, { amount, message: form.message.value.trim() || undefined });
      toast(`Offer of ${moneyFull(amount)} sent to ${v.seller.name}.`, 'ok');
      go(`/vehicle/${v.id}`, { replace: true });
    } catch (err) { if (!showFieldErrors(form, err)) toast(err.message, 'bad'); btn.disabled = false; }
  });
}