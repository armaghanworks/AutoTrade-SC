// The phone-number box shown inside an offer chat and a rental chat.
// Numbers are private: the buyer / renter asks, the owner allows or declines. The server decides what is in `contact`;
// this file only shows it and sends the two actions (ask, answer).
import { api } from './api.js';
import { esc, icon, toast, confirmDialog } from './ui.js';

const tel = (n) => `<a class="tel" href="tel:${esc(n)}">${esc(n)}</a>`;

// contact: the object from the server (or null). otherName: the other person. 
export function contactHtml(contact, otherName) {
  if (!contact) return '';
  const who = esc(otherName);
  if (contact.you === 'buyer') {
    if (contact.status === 'ALLOWED' && contact.phone) return `<div class="contact-box ok">${icon('phone', 16)}<div><small>${who} shared their number</small><strong>${tel(contact.phone)}</strong></div></div>`;
    if (contact.status === 'PENDING') return `<div class="contact-box">${icon('phone', 16)}<div>You asked ${who} for their phone number. They will answer here. You can keep chatting meanwhile.</div></div>`;
    if (contact.status === 'DECLINED') return `<div class="contact-box">${icon('phone', 16)}<div>${who} prefers to chat here instead of sharing a number.</div></div>`;
    if (contact.canRequest) return `<div class="contact-box ask">${icon('phone', 16)}<div><strong>Prefer to call?</strong> Phone numbers are private. Ask ${who} to share theirs, they decide.
      <label class="check"><input type="checkbox" data-share> Also share my number with ${who}</label>
      <button type="button" class="btn btn-ghost btn-sm" data-ask>Ask for phone number</button></div></div>`;
    return '';
  }
  // the owner
  if (contact.status === 'PENDING') return `<div class="contact-box warn">${icon('phone', 16)}<div><strong>${who} asked for your phone number.</strong>${contact.buyerOffersNumber ? ' They offer to share theirs too.' : ''}
      <div class="contact-actions"><button type="button" class="btn btn-primary btn-sm" data-allow="true">Share my number</button><button type="button" class="btn btn-ghost btn-sm" data-allow="false">No, keep chatting</button></div></div></div>`;
  if (contact.status === 'ALLOWED') return `<div class="contact-box ok">${icon('phone', 16)}<div>You shared your number with ${who}.${contact.phone ? ` Their number: <strong>${tel(contact.phone)}</strong>` : ''}
      <div class="contact-actions"><button type="button" class="btn btn-ghost btn-sm" data-allow="false">Stop sharing</button></div></div></div>`;
  if (contact.status === 'DECLINED') return `<div class="contact-box">${icon('phone', 16)}<div>You chose not to share your number with ${who}.
      <div class="contact-actions"><button type="button" class="btn btn-ghost btn-sm" data-allow="true">Share it after all</button></div></div></div>`;
  return '';
}

// Wires the buttons inside `host`. vehicleId is needed to ask; the request id (from contact) to answer. done() reloads the chat.
export function bindContact(host, contact, { vehicleId, otherName, done }) {
  if (!contact) return;
  const ask = host.querySelector('[data-ask]');
  if (ask) ask.addEventListener('click', async () => {
    ask.disabled = true;
    try {
      await api.post(`/vehicles/${vehicleId}/phone-request`, { shareMine: Boolean(host.querySelector('[data-share]').checked) });
      toast(`Asked ${otherName} to share their number.`, 'ok'); done();
    } catch (err) { toast(err.message, 'bad'); ask.disabled = false; }
  });
  host.querySelectorAll('[data-allow]').forEach((b) => b.addEventListener('click', async () => {
    const allow = b.dataset.allow === 'true';
    if (!allow && contact.status === 'ALLOWED' && !await confirmDialog({ title: 'Stop sharing your number?', text: `${otherName} will no longer see it here. If they already saw it, they may still have it.`, confirmLabel: 'Stop sharing', danger: true })) return;
    b.disabled = true;
    try { await api.patch(`/phone-requests/${contact.requestId}`, { allow }); toast(allow ? 'Your number is shared.' : 'Okay, your number stays private.', 'ok'); done(); }
    catch (err) { toast(err.message, 'bad'); b.disabled = false; }
  }));
}
