// Rentals: the renter's "My bookings" page and the owner's booking manager (shown under a rental ad in "My ads").
import { api } from '../api.js';
import { mountBookingChat } from '../bookingchat.js';
import { esc, icon, moneyFull, ago, vehicleArt, verifiedBadge, bookingBadge, confirmDialog, formDialog, toast, fmtWeekday, fmtDay, $, $$ } from '../ui.js';

const STEPS = ['Requested', 'Confirmed', 'Paid', 'Picked up', 'Returned'];
const METHODS = [['CASH', 'Cash'], ['BANK', 'Bank transfer'], ['JAZZCASH', 'JazzCash'], ['EASYPAISA', 'Easypaisa'], ['OTHER', 'Other']];
const methodLabel = (m) => (METHODS.find(([k]) => k === m) || [, m])[1];
const needLogin = (go, path) => go(`/login?next=${encodeURIComponent(path)}`, { replace: true });

// how far along a booking is (index into STEPS); null for bookings that ended without a rental
function stage(b) {
  if (b.status === 'REQUESTED') return 0;
  if (b.status === 'CONFIRMED') return b.paymentStatus === 'PAID' ? 2 : 1;
  if (b.status === 'ACTIVE') return 3;
  if (b.status === 'COMPLETED') return 4;
  return null;
}
const stepsHtml = (b) => {
  const at = stage(b);
  if (at === null) return '';
  return `<ol class="steps" aria-label="Booking progress">${STEPS.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><i></i><span>${s}</span></li>`).join('')}</ol>`;
};
const dates = (b) => `${esc(fmtWeekday(b.startDate))} &rarr; ${esc(fmtWeekday(b.endDate))}`;
const payBadge = (b) => (b.paymentStatus === 'PAID' ? `<span class="badge badge-verified">Paid${b.paymentMethod ? ` · ${esc(methodLabel(b.paymentMethod))}` : ''}</span>`
  : b.paymentStatus === 'REFUNDED' ? '<span class="badge badge-rose">Refund due</span>' : '');

// ============================================================ renter: My bookings
export async function myBookings({ root, go, state, isCurrent }) {
  if (!state.user) return needLogin(go, '/my-bookings');
  if (state.user.role === 'admin') return go('/admin', { replace: true });
  let list = await api.get('/bookings/mine');
  if (!isCurrent()) return;

  const refresh = async () => { list = await api.get('/bookings/mine'); draw(); };

  const detail = (b) => {
    const owner = b.owner;
    const lines = [];
    if (b.status === 'REQUESTED') lines.push(`<div class="notice-box info">Waiting for <b>${esc(owner.name)}</b> to confirm. If they do not answer before the start date, the request expires.</div>`);
    if (b.status === 'CONFIRMED') {
      lines.push(`<div class="notice-box ok">${icon('check', 16)} Confirmed by ${esc(owner.name)}.${b.pickupTime ? ` Pickup at <b>${esc(b.pickupTime)}</b> on ${esc(fmtDay(b.startDate))}.` : ` Pickup on ${esc(fmtDay(b.startDate))}.`} ${esc(b.city)}.</div>`);
      lines.push(b.paymentStatus === 'PAID'
        ? `<p class="muted">Your payment of <b>${moneyFull(b.totalPrice)}</b> is recorded. Bring your CNIC to collect the vehicle.</p>`
        : `<p class="muted">Pay <b>${moneyFull(b.totalPrice)}</b> to ${esc(owner.name)} when you collect the vehicle. They record the payment here before handing it over.</p>`);
    }
    if (b.status === 'ACTIVE') lines.push(b.overdue
      ? `<div class="notice-box bad">This rental ended on ${esc(fmtDay(b.endDate))}. Please return the vehicle to ${esc(owner.name)} as soon as you can.</div>`
      : `<div class="notice-box info">You have the vehicle. Please return it by <b>${esc(fmtDay(b.endDate))}</b>.</div>`);
    if (b.status === 'COMPLETED') lines.push('<p class="muted">Returned. Thanks for renting with AutoTrade.</p>');
    if (['DECLINED', 'CANCELLED', 'EXPIRED'].includes(b.status)) {
      const who = { RENTER: 'by you', OWNER: 'by the owner', ADMIN: 'because the ad was taken down', SYSTEM: 'automatically' }[b.cancelledBy] || '';
      lines.push(`<p class="muted">${b.status === 'DECLINED' ? 'Declined' : b.status === 'EXPIRED' ? 'Expired' : 'Cancelled'} ${who}.${b.ownerNote ? ` Note: ${esc(b.ownerNote)}` : ''}</p>`);
      if (b.paymentStatus === 'REFUNDED') lines.push(`<div class="notice-box bad">Your payment of ${moneyFull(b.totalPrice)} was recorded, so the owner must return it to you.${b.contact && b.contact.phone ? ` Contact: ${esc(b.contact.phone)}` : ''}</div>`);
    }
    if (b.ownerNote && ['CONFIRMED', 'ACTIVE'].includes(b.status)) lines.push(`<p><b>Note from the owner:</b> ${esc(b.ownerNote)}</p>`);
    if (b.contact && b.contact.phone) lines.push(`<p><b>Owner phone:</b> <a class="tel" href="tel:${esc(b.contact.phone)}">${esc(b.contact.phone)}</a> <span class="muted">(shared by the owner)</span></p>`);
    if (b.renterNote) lines.push(`<p class="muted"><b>Your message:</b> ${esc(b.renterNote)}</p>`);
    return lines.join('');
  };

  const row = (b) => {
    const canCancel = b.status === 'REQUESTED' || (b.status === 'CONFIRMED' && b.paymentStatus === 'UNPAID');
    return `<article class="item booking" data-booking="${b.id}">
      <div class="item-main" style="grid-template-columns:130px minmax(0,1fr) auto">
        <a class="thumb" href="#/vehicle/${b.vehicleId}" aria-label="Open ${esc(b.title)}">${vehicleArt({ photoUrl: b.photoUrl, category: b.category, brand: b.title, model: '', title: b.title })}</a>
        <div><h3><a href="#/vehicle/${b.vehicleId}" style="text-decoration:none;color:inherit">${esc(b.title)}</a></h3>
          <div class="sub">${dates(b)} · ${b.days} day${b.days > 1 ? 's' : ''}</div>
          <div class="sub"><b>${moneyFull(b.totalPrice)}</b> <span class="muted">(${moneyFull(b.dailyRate)} per day)</span> · requested ${ago(b.createdAt)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${bookingBadge(b.status)}${payBadge(b)}</div></div>
        <div class="actions"><button class="btn btn-ghost btn-sm" data-chat="${b.id}" aria-expanded="false">${icon('chat', 15)} Chat${b.contact && b.contact.status === 'ALLOWED' ? ' · number shared' : ''}</button>${canCancel ? `<button class="btn btn-ghost btn-sm" data-cancel="${b.id}">Cancel booking</button>` : ''}
          ${b.status === 'CONFIRMED' && b.paymentStatus === 'PAID' ? '<span class="muted" style="font-size:13px;max-width:170px;text-align:right">Payment recorded. Contact the owner to cancel.</span>' : ''}</div>
      </div>
      <div class="item-extra">${stepsHtml(b)}${detail(b)}<div class="neg-host" data-chat-host="${b.id}" hidden></div></div></article>`;
  };

  function draw() {
    const live = list.filter((b) => ['REQUESTED', 'CONFIRMED', 'ACTIVE'].includes(b.status));
    const past = list.filter((b) => !['REQUESTED', 'CONFIRMED', 'ACTIVE'].includes(b.status));
    root.innerHTML = `<div class="wrap page"><div class="page-head"><h1>My bookings</h1><p>Vehicles you asked to rent. Track each request from confirmation to return.</p></div>
      ${list.length ? `${live.length ? `<h2 class="section-title">Active and upcoming</h2><div class="stack">${live.map(row).join('')}</div>` : ''}
        ${past.length ? `<h2 class="section-title" style="margin-top:34px">History</h2><div class="stack">${past.map(row).join('')}</div>` : ''}`
    : `<div class="empty"><h3>No bookings yet</h3><p>Find a car or bike to rent by the day, pick your dates and send a request.</p><a class="btn btn-primary" href="#/browse?type=RENT">Browse rentals</a></div>`}</div>`;
    $$('[data-chat]', root).forEach((b) => b.addEventListener('click', () => {
      const box = $(`[data-chat-host="${b.dataset.chat}"]`, root);
      box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden));
      if (!box.hidden && !box.dataset.mounted) { box.dataset.mounted = '1'; mountBookingChat(box, b.dataset.chat, { onChange: refresh }); }
    }));
    $$('[data-cancel]', root).forEach((b) => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'Cancel this booking?', text: 'The owner will be told and the dates become free again.', confirmLabel: 'Cancel booking', danger: true })) return;
      try { await api.patch(`/bookings/${b.dataset.cancel}/cancel`); toast('Booking cancelled.', 'ok'); await refresh(); } catch (err) { toast(err.message, 'bad'); await refresh(); }
    }));
  }
  draw();
}

// ============================================================ owner: manage the bookings of one rental ad
export async function mountOwnerBookings(host, vehicleId, { onChange } = {}) {
  host.innerHTML = '<p class="muted">Loading bookings...</p>';
  let list;
  try { list = await api.get(`/vehicles/${vehicleId}/bookings`); } catch (err) { host.innerHTML = `<p class="muted">${esc(err.message)}</p>`; return; }

  const order = { REQUESTED: 0, ACTIVE: 1, CONFIRMED: 2 };
  list.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || (a.startDate < b.startDate ? -1 : 1));

  const run = async (fn, okMsg) => {
    try { await fn(); toast(okMsg, 'ok'); } catch (err) { toast(err.message, 'bad'); }
    if (onChange) onChange(); else mountOwnerBookings(host, vehicleId, { onChange });
  };

  const actions = (b) => {
    if (b.status === 'REQUESTED') return `<button class="btn btn-primary btn-sm" data-act="accept" data-id="${b.id}">Accept</button><button class="btn btn-ghost btn-sm" data-act="decline" data-id="${b.id}">Decline</button>`;
    if (b.status === 'CONFIRMED') {
      const pay = b.paymentStatus === 'PAID' ? '' : `<button class="btn btn-primary btn-sm" data-act="pay" data-id="${b.id}">Record payment</button>`;
      const hand = b.paymentStatus === 'PAID'
        ? `<button class="btn btn-ok btn-sm" data-act="handover" data-id="${b.id}" ${b.canHandOver ? '' : `disabled title="Handover opens on ${esc(fmtDay(b.startDate))}"`}>Hand over vehicle</button>` : '';
      return `${pay}${hand}<button class="btn btn-danger btn-sm" data-act="cancel" data-id="${b.id}">Cancel</button>`;
    }
    if (b.status === 'ACTIVE') return `<button class="btn btn-ok btn-sm" data-act="return" data-id="${b.id}">Mark as returned</button>`;
    return '';
  };

  const hint = (b) => {
    if (b.status === 'REQUESTED') return 'Accepting confirms these days and declines other requests for the same days.';
    if (b.status === 'CONFIRMED' && b.paymentStatus !== 'PAID') return `Collect ${moneyFull(b.totalPrice)} from ${esc(b.renter.name)}, then record it. Handover unlocks after that.`;
    if (b.status === 'CONFIRMED' && !b.canHandOver) return `Payment recorded. Handover opens on ${esc(fmtDay(b.startDate))}.`;
    if (b.status === 'CONFIRMED') return 'Payment recorded. You can hand over the vehicle now.';
    if (b.status === 'ACTIVE') return b.overdue ? 'This rental has passed its end date and the vehicle is not marked as returned.' : `Due back ${esc(fmtDay(b.endDate))}. Mark it returned when you have it.`;
    if (b.paymentStatus === 'REFUNDED') return `Payment was recorded, so you must return ${moneyFull(b.totalPrice)} to the renter.`;
    return '';
  };

  host.innerHTML = list.length ? list.map((b) => `<div class="offer-block booking-block">
      <div class="offer-row">
        <div><b>${esc(b.renter.name)}</b> ${b.renter.verified ? verifiedBadge() : ''}
          <div>${dates(b)} · ${b.days} day${b.days > 1 ? 's' : ''} · <b>${moneyFull(b.totalPrice)}</b></div>
          ${b.contact && b.contact.phone ? `<div class="muted" style="font-size:13.5px">${icon('phone', 13)} <a class="tel" href="tel:${esc(b.contact.phone)}">${esc(b.contact.phone)}</a> (shared by the renter)</div>` : ''}
          ${b.contact && b.contact.status === 'PENDING' ? `<div style="margin-top:6px"><span class="badge badge-gold">${icon('phone', 13)} Asked for your number</span></div>` : ''}
          ${b.renterNote ? `<div class="muted" style="font-size:13.5px">"${esc(b.renterNote)}"</div>` : ''}
          ${b.pickupTime ? `<div class="muted" style="font-size:13.5px">Pickup ${esc(b.pickupTime)}${b.ownerNote ? ` · ${esc(b.ownerNote)}` : ''}</div>` : ''}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${bookingBadge(b.status)}${payBadge(b)}</div></div>
      ${stepsHtml(b)}
      ${hint(b) ? `<p class="muted" style="font-size:13.5px;margin:8px 0">${hint(b)}</p>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${actions(b)}<button class="btn btn-ghost btn-sm" data-chat="${b.id}" aria-expanded="false">${icon('chat', 15)} Chat</button></div><div class="neg-host" data-chat-host="${b.id}" hidden></div></div>`).join('')
    : '<p class="muted">No booking requests yet. Renters will appear here when they send one.</p>';

  const find = (id) => list.find((b) => b.id === Number(id));
  $$('[data-chat]', host).forEach((btn) => btn.addEventListener('click', () => {
    const box = $(`[data-chat-host="${btn.dataset.chat}"]`, host);
    box.hidden = !box.hidden; btn.setAttribute('aria-expanded', String(!box.hidden));
    if (!box.hidden && !box.dataset.mounted) { box.dataset.mounted = '1'; mountBookingChat(box, btn.dataset.chat, { onChange }); }
  }));
  $$('[data-act]', host).forEach((btn) => btn.addEventListener('click', async () => {
    const b = find(btn.dataset.id); const id = b.id;
    switch (btn.dataset.act) {
      case 'accept': {
        const v = await formDialog({ title: 'Accept this booking?', text: `${b.renter.name} wants ${fmtDay(b.startDate)} to ${fmtDay(b.endDate)} (${b.days} days, ${moneyFull(b.totalPrice)}). Tell them when to come.`,
          confirmLabel: 'Confirm booking',
          fields: [{ name: 'pickupTime', label: 'Pickup time (optional)', type: 'time' }, { name: 'note', label: 'Message for the renter (optional)', type: 'textarea', maxlength: 300, placeholder: 'Where to meet, what to bring (CNIC, driving licence)' }] });
        if (v) run(() => api.patch(`/bookings/${id}/accept`, { pickupTime: v.pickupTime || undefined, note: v.note || undefined }), 'Booking confirmed. These days now show as booked.');
        break;
      }
      case 'decline': {
        const v = await formDialog({ title: 'Decline this request?', text: `${b.renter.name} will be told.`, confirmLabel: 'Decline request',
          fields: [{ name: 'reason', label: 'Reason (optional)', type: 'text', maxlength: 300, placeholder: 'For example: the car is in the workshop' }] });
        if (v) run(() => api.patch(`/bookings/${id}/decline`, { reason: v.reason || undefined }), 'Request declined.');
        break;
      }
      case 'pay': {
        const v = await formDialog({ title: 'Record payment', text: `Only record this after you have received ${moneyFull(b.totalPrice)} from ${b.renter.name}. AutoTrade does not move the money, it keeps the record.`,
          confirmLabel: 'Payment received', fields: [{ name: 'method', label: 'How did they pay?', type: 'select', options: METHODS, value: 'CASH' }] });
        if (v) run(() => api.patch(`/bookings/${id}/payment`, { method: v.method }), 'Payment recorded. You can hand over the vehicle on the start date.');
        break;
      }
      case 'handover':
        if (await confirmDialog({ title: 'Hand over the vehicle?', text: `Give ${b.renter.name} the keys. Check their CNIC and driving licence first. The booking becomes active.`, confirmLabel: 'Hand over' })) run(() => api.patch(`/bookings/${id}/handover`), 'Vehicle handed over.');
        break;
      case 'return':
        if (await confirmDialog({ title: 'Mark as returned?', text: 'Do this once you have the vehicle back. The remaining days (if returned early) become free again.', confirmLabel: 'Mark as returned' })) run(() => api.patch(`/bookings/${id}/return`), 'Marked as returned. The rental is complete.');
        break;
      case 'cancel':
        if (await confirmDialog({ title: 'Cancel this booking?', text: b.paymentStatus === 'PAID' ? `You already recorded a payment. If you cancel, you must give ${moneyFull(b.totalPrice)} back to ${b.renter.name}.` : `${b.renter.name} will be told and the dates become free again.`, confirmLabel: 'Cancel booking', danger: true })) run(() => api.patch(`/bookings/${id}/cancel`), 'Booking cancelled.');
        break;
      default:
    }
  }));
}
