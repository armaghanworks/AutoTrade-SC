import { api } from '../api.js';
import { esc, icon, money, moneyFull, km, ago, vehicleArt, verifiedBadge, statusBadge, bookingBadge, confirmDialog, toast, $, $$, showFieldErrors, isRent, priceHtml, fmtDay, fmtRange, fmtWeekday, addDaysTo, daysBetween, lightbox } from '../ui.js';
import { markCards } from '../cardActions.js';
import { mountCalendar } from '../calendar.js';
import { mountThread } from '../negotiation.js';
import { mountBookingChat } from '../bookingchat.js';
import { state } from '../store.js';

const round = (n) => Math.round(n / 5000) * 5000;

// Recently viewed: the last 4 ad ids, newest first, kept in this browser.
function remember(vehicleId) {
  try {
    const old = JSON.parse(localStorage.getItem('at_recent')) || [];
    localStorage.setItem('at_recent', JSON.stringify([vehicleId, ...old.filter((x) => x !== vehicleId)].slice(0, 4)));
  } catch (e) { /* storage blocked: skip */ }
}

export default async function details({ root, params, query, go, isCurrent }) {
  const id = params[0];
  const v = await api.get(`/vehicles/${id}`);
  if (!isCurrent()) return;
  const u = state.user;
  const isOwner = u && u.id === v.seller.id;
  const rent = isRent(v);
  const isBuyerSide = u && u.role !== 'admin';
  const [myOffers, av, myBookings, wish] = await Promise.all([
    isBuyerSide && !rent ? api.get('/offers/mine').catch(() => []) : [],
    rent && v.status === 'ACTIVE' ? api.get(`/vehicles/${id}/availability`).catch(() => null) : null, // booked days + today + limits
    rent && isBuyerSide ? api.get('/bookings/mine').catch(() => []) : [],
    isBuyerSide && !isOwner && v.status === 'ACTIVE' ? api.get(`/wishlist/${id}`).catch(() => ({ saved: false, note: null })) : null,
  ]);
  if (!isCurrent()) return;
  document.title = `${v.title} | AutoTrade`;
  if (v.status === 'ACTIVE' && !isOwner && !(u && u.role === 'admin')) remember(v.id);
  const myLive = myBookings.filter((b) => b.vehicleId === v.id && ['REQUESTED', 'CONFIRMED', 'ACTIVE'].includes(b.status));
  const mine = myOffers.find((o) => o.vehicleId === v.id && o.status === 'OPEN');
  const specRows = [
    rent ? ['Rent', `${moneyFull(v.rentPricePerDay)} per day`] : null, rent ? ['Rental period', `${v.rentMinDays} to ${v.rentMaxDays} days`] : null,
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
    if (isOwner) return `<div class="notice-box info">This is your ad.</div><div class="actions" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-primary btn-sm" href="#/sell/edit/${v.id}">Edit ad</a><a class="btn btn-ghost btn-sm" href="#/my-ads">${rent ? 'Manage bookings' : 'See offers'}</a></div>`;
    if (!u) return `<p class="muted" style="margin-bottom:14px">Log in to ${rent ? 'request this vehicle' : 'send an offer'}.</p><a class="btn btn-primary btn-block" href="#/login?next=/vehicle/${v.id}">${rent ? 'Log in to book' : 'Log in to make an offer'}</a>`;
    if (!u.verified) return `<div class="notice-box info">${u.verificationStatus === 'PENDING' ? `Your CNIC is waiting for review. You can ${rent ? 'book' : 'send offers'} once it is approved.` : `${rent ? 'Bookings' : 'Offers'} are for verified users, so owners know who they are dealing with.`}</div><a class="btn btn-primary btn-block" href="#/verify">${u.verificationStatus === 'PENDING' ? 'See verification status' : 'Verify my CNIC'}</a>`;
    if (rent) return bookingPanel();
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

  // ---------- rentals ----------
  function bookingPanel() {
    if (!av) return '<div class="notice-box info">Booking is not available for this vehicle right now.</div>';
    const mineHtml = myLive.length ? `<div class="my-bookings-box"><div class="label">Your bookings on this vehicle</div>${myLive.map((b) => `
      <div class="mini-booking">
        <div><strong>${esc(fmtRange(b.startDate, b.endDate))}</strong> <span class="muted">· ${b.days} day${b.days > 1 ? 's' : ''} · ${moneyFull(b.totalPrice)}</span></div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${bookingBadge(b.status)}${b.pickupTime ? `<span class="muted" style="font-size:13px">Pickup ${esc(b.pickupTime)}</span>` : ''}
        ${b.status === 'REQUESTED' || (b.status === 'CONFIRMED' && b.paymentStatus === 'UNPAID') ? `<button type="button" class="btn btn-ghost btn-sm" data-cancel-booking="${b.id}">Cancel</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-chat-booking="${b.id}" aria-expanded="false">${icon('chat', 14)} Chat with ${esc(v.seller.name.split(' ')[0])}</button></div>
        <div class="neg-host" data-chat-box="${b.id}" hidden></div>
      </div>`).join('')}<a class="link" href="#/my-bookings" style="font-size:14px">See all my bookings</a></div>` : '';
    return `${mineHtml}<form id="book-form" novalidate>
      <div class="field"><label for="b-start">Start date</label><input class="input" id="b-start" name="startDate" type="date" min="${av.today}" max="${addDaysTo(av.today, av.maxAdvanceDays)}"></div>
      <div class="field"><label for="b-days">How many days?</label>
        <div class="stepper"><button type="button" data-step="-1" aria-label="One day less">&minus;</button><input class="input" id="b-days" name="days" type="number" inputmode="numeric" min="${av.minDays}" max="${av.maxDays}" value="${av.minDays}"><button type="button" data-step="1" aria-label="One day more">+</button></div>
        <div class="hint">This owner rents for ${av.minDays} to ${av.maxDays} days at a time.</div></div>
      <div id="book-summary" class="book-summary" aria-live="polite"></div>
      <div class="field"><label for="b-note">Message to the owner (optional)</label><input class="input" id="b-note" name="note" maxlength="300" placeholder="For example: I need it for a family trip" autocomplete="off"></div>
      <button class="btn btn-primary btn-block" type="submit">Send booking request</button>
      <ol class="how-it-works"><li>The owner confirms and sets a pickup time.</li><li>You pay the owner when you collect the vehicle.</li><li>The owner records the payment, hands over the vehicle and marks it returned.</li></ol>
    </form>`;
  }

  function availabilityPanel() {
    const a = av || v.availability;
    if (!rent || !a) return '';
    const banner = a.state === 'BOOKED_NOW'
      ? `<div class="notice-box bad">${icon('cal', 16)} ${a.overdue ? 'This vehicle has not been returned yet.' : 'Booked right now.'} Free again from <b>${esc(fmtDay(a.freeFrom, true))}</b>.</div>`
      : `<div class="notice-box ok">${icon('check', 16)} Available now.${a.nextBooking ? ` Next booked ${esc(fmtRange(a.nextBooking.startDate, a.nextBooking.endDate))}.` : ' No upcoming bookings.'}</div>`;
    const chips = a.ranges.length
      ? `<div class="label" style="margin:14px 0 8px">Booked days</div><div class="chips">${a.ranges.map((r) => `<span class="chip booked-chip">${esc(fmtRange(r.startDate, r.endDate))}</span>`).join('')}</div>`
      : '<p class="muted" style="margin-top:6px">Nothing is booked yet. Every day is free.</p>';
    return `<div class="panel" style="margin-top:26px"><h2>Availability</h2>${banner}${av ? '<div id="cal-host"></div>' : ''}${chips}</div>`;
  }

  // Numbers are saved as 03XXXXXXXXX; WhatsApp needs the country code (92) instead of the leading 0.
  function whatsApp(phone) {
    const number = String(phone).replace(/\D/g, '').replace(/^0/, '92');
    const text = encodeURIComponent(`Hello, I am interested in your ${v.title} on AutoTrade.`);
    return `<a class="btn btn-ok btn-sm" style="margin:6px 0" href="https://wa.me/${number}?text=${text}" target="_blank" rel="noopener">${icon('chat', 14)} WhatsApp</a>`;
  }

  // The owner's phone number is private: shown only if the owner allowed it to this person.
  function contactLine() {
    const c = v.contact;
    if (!c) return u && !isOwner ? '' : '<div class="muted" style="font-size:13px">Log in to chat with the seller.</div>';
    const first = esc(v.seller.name.split(' ')[0]);
    if (c.status === 'ALLOWED' && c.phone) return `${whatsApp(c.phone)}<div style="font-weight:700;margin-top:2px">${icon('phone', 14)} <a class="tel" href="tel:${esc(c.phone)}">${esc(c.phone)}</a> <span class="muted" style="font-weight:600;font-size:12.5px">shared by ${first}</span></div>`;
    const note = c.status === 'PENDING' ? `You asked ${first} for the number. Waiting for the answer.`
      : c.status === 'DECLINED' ? `${first} prefers to chat here instead of sharing a number.`
        : c.canRequest ? `Ask ${first} for the number in the chat ${rent ? 'under your booking' : 'below'}.`
          : `${rent ? 'Send a booking request' : 'Send an offer'}, then you can ask ${first} to share their number.`;
    return `<div class="muted" style="font-size:13px;margin-top:2px">${icon('lock', 13)} Phone number is private. ${note}</div>`;
  }

  function wishPanel() {
    if (isOwner || v.status !== 'ACTIVE' || (u && u.role === 'admin')) return '';
    if (!u) return `<div class="wish-box"><a class="btn btn-ghost btn-block" href="#/login?next=/vehicle/${v.id}">${icon('heart', 18)} Log in to save this vehicle</a></div>`;
    return '<div class="wish-box" id="wish-box"></div>';
  }

  // ---------- EMI calculator (vehicles for sale only) ----------
  function emiPanel() {
    if (rent || v.status === 'SOLD') return '';
    const slider = (key, label, min, max, step, value) => `<div class="field"><div class="range-line"><label for="emi-${key}">${label}</label><output id="emi-${key}-out"></output></div>
      <input type="range" id="emi-${key}" min="${min}" max="${max}" step="${step}" value="${value}"></div>`;
    return `<div class="panel" style="margin-top:26px" id="emi"><h2>Instalment calculator</h2>
      ${slider('down', 'Down payment', 10, 80, 5, 30)}${slider('months', 'Duration', 6, 60, 6, 36)}${slider('rate', 'Yearly interest rate', 0, 35, 0.5, 20)}
      <div class="emi-result" aria-live="polite"><span>Monthly instalment</span><strong id="emi-monthly"></strong></div>
      <p class="muted" id="emi-summary" style="font-size:14px"></p>
      <p class="muted" style="font-size:13px;margin-top:6px">An estimate only. Banks set their own rates and charges.</p></div>`;
  }

  function bindEmi() {
    const box = $('#emi', root);
    if (!box) return;
    const update = () => {
      const [downPct, months, rate] = ['down', 'months', 'rate'].map((k) => Number($(`#emi-${k}`, box).value));
      const down = Math.round((v.price * downPct) / 100);
      const loan = v.price - down;
      const r = rate / 1200; // monthly rate
      const monthly = r ? (loan * r) / (1 - (1 + r) ** -months) : loan / months;
      $('#emi-down-out', box).textContent = `${downPct}% (${moneyFull(down)})`;
      $('#emi-months-out', box).textContent = `${months} months`;
      $('#emi-rate-out', box).textContent = `${rate}%`;
      $('#emi-monthly', box).textContent = moneyFull(Math.round(monthly));
      $('#emi-summary', box).textContent = `Loan ${moneyFull(loan)}, total you pay ${moneyFull(Math.round(down + monthly * months))}.`;
      $$('input[type="range"]', box).forEach((i) => i.style.setProperty('--pct', `${((i.value - i.min) / (i.max - i.min)) * 100}%`));
    };
    box.addEventListener('input', update);
    update();
  }

  root.innerHTML = `<div class="wrap page">
    <a class="back" href="#/browse">${icon('back', 18)} Back to browse</a>
    <div class="detail">
      <div>
        <div class="gallery">${vehicleArt(v)}<button type="button" class="zoom" id="zoom" aria-label="View full screen">View full screen</button></div>
        ${availabilityPanel()}
        <div class="panel" style="margin-top:26px">
          <h2>Details</h2>
          <table class="specs"><tbody>${specRows.map(([a, b]) => `<tr><th>${a}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table>
          ${v.description ? `<h3 style="margin-top:26px">About this vehicle</h3><p style="margin-top:8px;line-height:1.7">${esc(v.description)}</p>` : ''}
        </div>
        ${emiPanel()}
      </div>
      <aside class="panel sticky">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">${statusBadge(v.status)}${v.seller.verified ? verifiedBadge() : ''}</div>
        <h1>${esc(v.title)}</h1>
        ${rent
    ? `<div class="big-price">${priceHtml(v)}</div><div class="muted" style="font-size:14px">For rent, ${v.rentMinDays} to ${v.rentMaxDays} days at a time. Posted ${ago(v.postedAt)}</div>`
    : `<div class="big-price">${money(v.price)}</div><div class="muted" style="font-size:14px">${moneyFull(v.price)} asking, posted ${ago(v.postedAt)}</div>`}
        <div class="facts"><span class="chip">${icon('cal', 14)} ${v.year}</span><span class="chip">${icon('gauge', 14)} ${km(v.kilometers)}</span><span class="chip">${icon('fuel', 14)} ${v.fuelAverage} km/l</span><span class="chip">${icon('pin', 14)} ${esc(v.city)}</span></div>
        <div class="seller"><span class="avatar">${esc(v.seller.name[0].toUpperCase())}</span>
          <div><strong>${esc(v.seller.name)}</strong><div class="muted" style="font-size:14px">${v.seller.verified ? 'CNIC verified seller' : 'Seller not verified'}</div>
          ${contactLine()}</div></div>
        <div class="offer-box" style="margin-top:22px"><h3>${u && u.role === 'admin' ? 'Admin actions' : isOwner ? 'Manage your ad' : rent ? 'Book this vehicle' : 'Make an offer'}</h3>${rent ? `<div class="asking">${moneyFull(v.rentPricePerDay)} per day</div>` : `<div class="asking">Asking ${moneyFull(v.price)}</div>`}${offerPanel()}</div>
        ${wishPanel()}
        ${v.status === 'ACTIVE' ? `<button class="btn btn-ghost btn-block" type="button" data-compare="${v.id}" aria-pressed="false" style="margin-top:12px">Compare</button>` : ''}
        ${v.status === 'ACTIVE' ? '<button class="btn btn-ghost btn-block" type="button" id="share" style="margin-top:12px">Copy share link</button>' : ''}
      </aside>
    </div></div>`;

  bindEmi();
  $('.gallery', root).addEventListener('click', () => lightbox(v));
  markCards();

  const shareBtn = $('#share', root);
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const link = `${window.location.origin}/#/vehicle/${v.id}`;
      try {
        await navigator.clipboard.writeText(link);
        toast('Link copied.', 'ok');
      } catch (e) { toast(`Copy this link: ${link}`, 'info'); }
    });
  }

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

  wireRental();
  wireWishlist();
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

  // ---------- rentals: calendar, live price, request ----------
  function wireRental() {
    if (!rent) return;
    $$('[data-cancel-booking]', root).forEach((b) => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'Cancel this booking?', text: 'The owner will be told. You can send a new request later.', confirmLabel: 'Cancel booking', danger: true })) return;
      try { await api.patch(`/bookings/${b.dataset.cancelBooking}/cancel`); toast('Booking cancelled.', 'ok'); go(`/vehicle/${v.id}`, { replace: true }); }
      catch (err) { toast(err.message, 'bad'); }
    }));
    $$('[data-chat-booking]', root).forEach((btn) => btn.addEventListener('click', () => {
      const box = $(`[data-chat-box="${btn.dataset.chatBooking}"]`, root);
      box.hidden = !box.hidden; btn.setAttribute('aria-expanded', String(!box.hidden));
      if (!box.hidden && !box.dataset.mounted) { box.dataset.mounted = '1'; mountBookingChat(box, btn.dataset.chatBooking, { onChange: () => go(`/vehicle/${v.id}`, { replace: true }) }); }
    }));
    if (!av) return;
    const form = $('#book-form', root);
    const calHost = $('#cal-host', root);
    const free = (start, days) => !av.ranges.some((r) => r.startDate <= addDaysTo(start, days - 1) && r.endDate >= start);
    const cal = calHost ? mountCalendar(calHost, { today: av.today, maxAdvanceDays: av.maxAdvanceDays, ranges: av.ranges, onPick: (day) => { if (form) { form.elements.startDate.value = day; refresh(); } } }) : null;
    if (!form) { if (cal) cal.setSelection(null, null); return; }

    // start on the first day that is really free for the shortest booking
    let first = av.today;
    for (let i = 0; i <= av.maxAdvanceDays && !free(first, av.minDays); i += 1) first = addDaysTo(first, 1);
    form.elements.startDate.value = first;
    // Coming from the assistant: #/vehicle/12?from=2026-12-20&days=3 fills the form with those days (the form still checks them)
    if (query && /^\d{4}-\d{2}-\d{2}$/.test(query.from || '') && query.from >= av.today) {
      form.elements.startDate.value = query.from;
      const n = Number(query.days);
      if (Number.isInteger(n)) form.elements.days.value = Math.min(av.maxDays, Math.max(av.minDays, n));
    }

    function check() {
      const start = form.elements.startDate.value;
      const days = Number(form.elements.days.value);
      if (!start) return { error: 'Choose a start date.' };
      if (start < av.today) return { error: 'The start date cannot be in the past.' };
      if (start > addDaysTo(av.today, av.maxAdvanceDays)) return { error: `You can book at most ${av.maxAdvanceDays} days ahead.` };
      if (!Number.isInteger(days) || days < av.minDays || days > av.maxDays) return { error: `Choose between ${av.minDays} and ${av.maxDays} days.` };
      const end = addDaysTo(start, days - 1);
      const clash = av.ranges.filter((r) => r.startDate <= end && r.endDate >= start);
      if (clash.length) return { error: `Already booked on ${clash.map((r) => fmtRange(r.startDate, r.endDate)).join(', ')}. Pick other days.`, start, end, bad: true };
      return { start, end, days, total: av.ratePerDay * days };
    }
    function refresh() {
      const r = check();
      const box = $('#book-summary', form);
      const submit = $('button[type=submit]', form);
      if (r.error) {
        box.innerHTML = `<div class="notice-box bad">${esc(r.error)}</div>`; submit.disabled = true;
        if (cal) cal.setSelection(r.start, r.end, true);
        return;
      }
      box.innerHTML = `<div class="summary-line"><span>${esc(fmtWeekday(r.start))} &rarr; ${esc(fmtWeekday(r.end))}</span><span>${r.days} day${r.days > 1 ? 's' : ''}</span></div>
        <div class="summary-total"><span>Total</span><strong>${moneyFull(r.total)}</strong></div><div class="hint">${moneyFull(av.ratePerDay)} x ${r.days}. You pay the owner at pickup.</div>`;
      submit.disabled = false;
      if (cal) cal.setSelection(r.start, r.end, false);
    }
    $$('[data-step]', form).forEach((b) => b.addEventListener('click', () => {
      const n = Math.min(av.maxDays, Math.max(av.minDays, (Number(form.elements.days.value) || av.minDays) + Number(b.dataset.step)));
      form.elements.days.value = n; refresh();
    }));
    form.elements.startDate.addEventListener('input', refresh);
    form.elements.days.addEventListener('input', refresh);
    refresh();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = check();
      if (r.error) { toast(r.error, 'bad'); return; }
      const btn = $('button[type=submit]', form); btn.disabled = true;
      try {
        await api.post(`/vehicles/${v.id}/bookings`, { startDate: r.start, days: r.days, note: form.elements.note.value.trim() || undefined });
        toast(`Request sent to ${v.seller.name}. You will be notified when they answer.`, 'ok');
        go('/my-bookings');
      } catch (err) {
        toast(err.message, 'bad'); btn.disabled = false;
        if (err.status === 409) go(`/vehicle/${v.id}`, { replace: true }); // somebody may have just booked: reload the calendar
      }
    });
  }

  // ---------- wishlist: private save + private note ----------
  function wireWishlist() {
    const host = $('#wish-box', root);
    if (!host) return;
    let item = wish || { saved: false, note: null };
    const IDEAS = ['1st priority to check', 'Call them to ask about the price', 'Compare with another one'];
    function draw() {
      if (!item.saved) {
        host.innerHTML = `<button type="button" class="btn btn-ghost btn-block" data-save>${icon('heart', 18)} Save to my wishlist</button>
          <p class="wish-privacy">${icon('lock', 14)} Private. ${rent ? 'The owner' : 'The seller'} never sees your wishlist or notes.</p>`;
        $('[data-save]', host).addEventListener('click', async (e) => {
          e.target.disabled = true;
          try { item = await api.post('/wishlist', { vehicleId: v.id }); toast('Saved to your wishlist.', 'ok'); draw(); setTimeout(() => $('#wish-note', host) && $('#wish-note', host).focus(), 50); }
          catch (err) { toast(err.message, 'bad'); e.target.disabled = false; }
        });
        return;
      }
      host.innerHTML = `<div class="wish-head"><strong class="wish-saved">${icon('heart', 18)} Saved to your wishlist</strong><button type="button" class="link-btn" data-remove>Remove</button></div>
        <div class="field" style="margin:10px 0 8px"><label for="wish-note">Your private note</label>
          <textarea class="textarea" id="wish-note" rows="3" maxlength="500" placeholder='For example: "1st priority to check, I will call them on Friday"'>${esc(item.note || '')}</textarea>
          <div class="chips">${IDEAS.map((t) => `<button type="button" class="chip" data-idea="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
        <div style="display:flex;gap:10px;align-items:center;justify-content:space-between"><span class="wish-privacy" style="margin:0">${icon('lock', 14)} Only you can see this.</span><button type="button" class="btn btn-primary btn-sm" data-note>Save note</button></div>`;
      const ta = $('#wish-note', host);
      $$('[data-idea]', host).forEach((c) => c.addEventListener('click', () => { ta.value = (ta.value.trim() ? `${ta.value.trim()}. ` : '') + c.dataset.idea; ta.focus(); }));
      $('[data-note]', host).addEventListener('click', async (e) => {
        e.target.disabled = true;
        try { item = await api.put(`/wishlist/${v.id}`, { note: ta.value }); toast('Note saved.', 'ok'); draw(); }
        catch (err) { toast(err.message, 'bad'); e.target.disabled = false; }
      });
      $('[data-remove]', host).addEventListener('click', async () => {
        if (item.note && !await confirmDialog({ title: 'Remove from wishlist?', text: 'Your private note for this vehicle will be deleted too.', confirmLabel: 'Remove', danger: true })) return;
        try { item = await api.del(`/wishlist/${v.id}`); toast('Removed from your wishlist.', 'info'); draw(); }
        catch (err) { toast(err.message, 'bad'); }
      });
    }
    draw();
  }
}

