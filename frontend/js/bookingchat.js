// Chat of one rental booking, for its owner and renter only. Same look as the offer chat.
// The server decides who may read and write (and makes it read-only once the booking is over).
import { api } from './api.js';
import { esc, moneyFull, ago, toast, fmtRange, bookingBadge } from './ui.js';
import { contactHtml, bindContact } from './contactbox.js';

export function mountBookingChat(host, bookingId, { onChange, pollMs = 8000 } = {}) {
  let data = null; let sig = '';
  const signature = (d) => `${d.booking.status}|${d.messages.length}|${d.contact ? d.contact.status : ''}|${d.contact ? d.contact.phone : ''}`;

  function draw() {
    const { booking: b, messages, contact } = data;
    const first = b.renterNote ? `<div class="neg-msg ${b.you === 'renter' ? 'mine' : ''}"><div class="neg-bubble price"><small>Booking request</small><strong>${esc(fmtRange(b.startDate, b.endDate))}</strong><span>${esc(b.renterNote)}</span></div><small>${esc(b.requestedBy)}, ${ago(b.requestedAt)}</small></div>` : '';
    const log = messages.map((m) => `<div class="neg-msg ${m.mine ? 'mine' : ''}"><div class="neg-bubble">${esc(m.text)}</div><small>${m.mine ? 'You' : esc(m.senderName)}, ${ago(m.at)}</small></div>`).join('');
    host.innerHTML = `<div class="neg">
      <div class="neg-head"><div><small>${esc(fmtRange(b.startDate, b.endDate))}</small><strong>${moneyFull(b.totalPrice)}</strong><small> ${b.days} day${b.days > 1 ? 's' : ''}</small></div>${bookingBadge(b.status)}</div>
      <div id="contact-slot">${contactHtml(contact, b.otherName)}</div>
      <div class="neg-log" role="log" aria-live="polite">${first}${log || (first ? '' : `<div class="neg-sys">No messages yet. Say hello to ${esc(b.otherName)}.</div>`)}</div>
      ${b.open
    ? `<form class="neg-chat" novalidate><div class="neg-row"><input class="input" name="text" maxlength="500" placeholder="Write a message to ${esc(b.otherName)}" aria-label="Message" autocomplete="off"><button class="btn btn-ghost btn-sm" type="submit">Send</button></div></form>`
    : '<div class="neg-closed">This booking is finished, so the chat is read-only.</div>'}
    </div>`;
    const logEl = host.querySelector('.neg-log'); if (logEl) logEl.scrollTop = logEl.scrollHeight;
    bindContact(host, contact, { vehicleId: b.vehicleId, otherName: b.otherName, done: async () => { await load(true); if (onChange) onChange(); } });
    const form = host.querySelector('.neg-chat');
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = form.elements.text.value.trim(); if (!text) return;
      try { await api.post(`/bookings/${bookingId}/messages`, { text }); await load(true); } catch (err) { toast(err.message, 'bad'); }
    });
  }

  async function load(force = false) {
    try {
      const d = await api.get(`/bookings/${bookingId}/messages`);
      const s = signature(d);
      if (!force && s === sig && data) return;
      data = d; sig = s; draw();
    } catch (err) { if (!data) host.innerHTML = `<div class="notice-box bad">${esc(err.message)}</div>`; }
  }

  host.innerHTML = '<p class="muted">Loading…</p>';
  load(true);
  // look for new messages every few seconds while the chat is on screen (not while someone is typing)
  const timer = setInterval(() => {
    if (!host.isConnected) return clearInterval(timer);
    if (!host.hidden && !document.hidden && !(host.contains(document.activeElement) && document.activeElement.value)) load(false);
  }, pollMs);
  return { reload: () => load(true) };
}
