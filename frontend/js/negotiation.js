// Negotiation thread of one offer: price offers, counter offers and chat, for the seller and the buyer.
// The server decides who may do what (turns, lowest price, limits); this file only shows it and sends the actions.
import { api } from './api.js';
import { esc, moneyFull, ago, toast, confirmDialog, statusBadge } from './ui.js';
import { contactHtml, bindContact } from './contactbox.js';

const LABEL = { OFFER: 'Offer', COUNTER: 'Counter offer' };

export function mountThread(host, offerId, { onChange, pollMs = 8000 } = {}) {
  let data = null; let sig = ''; let showCounter = false;

  const signature = (d) => `${d.offer.status}|${d.offer.turn}|${d.offer.amount}|${d.events.length}|${d.offer.adStatus}|${d.contact ? `${d.contact.status}${d.contact.phone}` : ''}`;

  function eventHtml(e) {
    const who = e.mine ? 'You' : esc(e.senderName);
    if (e.kind === 'MESSAGE') return `<div class="neg-msg ${e.mine ? 'mine' : ''}"><div class="neg-bubble">${esc(e.message)}</div><small>${who}, ${ago(e.at)}</small></div>`;
    if (e.kind === 'OFFER' || e.kind === 'COUNTER') {
      return `<div class="neg-msg ${e.mine ? 'mine' : ''}"><div class="neg-bubble price"><small>${LABEL[e.kind]}</small><strong>${moneyFull(e.amount)}</strong>${e.message ? `<span>${esc(e.message)}</span>` : ''}</div><small>${who}, ${ago(e.at)}</small></div>`;
    }
    const text = { ACCEPT: `${who} accepted ${moneyFull(e.amount)}. The vehicle is sold.`, REJECT: `${who} did not accept ${moneyFull(e.amount)}.`, WITHDRAW: `${who} withdrew the offer.` }[e.kind];
    return `<div class="neg-sys">${text} <small>${ago(e.at)}</small></div>`;
  }

  function turnBadge(o) {
    if (o.status !== 'OPEN') return statusBadge(o.status, 'offer');
    return o.turn.toLowerCase() === o.you ? '<span class="badge badge-gold">Your turn</span>' : `<span class="badge badge-slate">Waiting for ${esc(o.otherName)}</span>`;
  }

  function draw() {
    const { offer: o, events } = data;
    const open = o.status === 'OPEN';
    const myTurn = open && o.turn.toLowerCase() === o.you;
    const adPaused = o.adStatus !== 'ACTIVE';
    const rejectBtn = o.you === 'seller' ? '<button class="btn btn-ghost btn-sm" data-act="reject">Reject</button>' : '<button class="btn btn-ghost btn-sm" data-act="withdraw">Withdraw</button>';
    host.innerHTML = `<div class="neg">
      <div class="neg-head"><div><small>Current price</small><strong>${moneyFull(o.amount)}</strong><small> asking ${moneyFull(o.askingPrice)}</small></div>${turnBadge(o)}</div>
      ${o.lowestPrice ? `<div class="neg-low">Your lowest acceptable price: <b>${moneyFull(o.lowestPrice)}</b> (buyers cannot see it)</div>` : ''}
      ${contactHtml(data.contact, o.otherName)}
      <div class="neg-log" role="log" aria-live="polite">${events.map(eventHtml).join('')}</div>
      ${open ? `
        ${adPaused ? '<div class="notice-box info">This ad is not live right now, so prices cannot change or be accepted. You can still chat.</div>' : ''}
        ${myTurn && !adPaused ? `<div class="neg-actions"><button class="btn btn-ok btn-sm" data-act="accept">Accept ${moneyFull(o.amount)}</button><button class="btn btn-primary btn-sm" data-act="toggle">Counter offer</button>${rejectBtn}</div>
          <form class="neg-counter" ${showCounter ? '' : 'hidden'} novalidate>
            <div class="neg-row"><input class="input" name="amount" inputmode="numeric" placeholder="Your price (Rs)" aria-label="Your counter price" autocomplete="off"><input class="input" name="note" maxlength="500" placeholder="Note (optional)" aria-label="Note with your counter offer"><button class="btn btn-primary btn-sm" type="submit">Send</button></div>
            <div class="error-text neg-err" role="alert"></div></form>`
        : `<div class="neg-actions"><span class="muted">${adPaused ? '' : `Waiting for ${esc(o.otherName)} to reply.`}</span>${rejectBtn}</div>`}
        <form class="neg-chat" novalidate><div class="neg-row"><input class="input" name="text" maxlength="500" placeholder="Write a message to ${esc(o.otherName)}" aria-label="Message" autocomplete="off"><button class="btn btn-ghost btn-sm" type="submit">Send</button></div></form>`
      : '<div class="neg-closed">This negotiation is finished.</div>'}
    </div>`;
    const log = host.querySelector('.neg-log'); if (log) log.scrollTop = log.scrollHeight;
    bind();
  }

  const changed = () => { if (onChange) onChange(); };
  async function run(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg, 'ok'); await load(true); changed(); } catch (err) { toast(err.message, 'bad'); } }

  function bind() {
    const o = data.offer;
    bindContact(host, data.contact, { vehicleId: o.vehicleId, otherName: o.otherName, done: async () => { await load(true); changed(); } });
    host.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const act = b.dataset.act;
      if (act === 'toggle') { showCounter = !showCounter; const f = host.querySelector('.neg-counter'); f.hidden = !showCounter; if (showCounter) f.amount.focus(); return; }
      if (act === 'accept') {
        if (await confirmDialog({ title: `Accept ${moneyFull(o.amount)}?`, text: o.you === 'seller' ? 'The vehicle will be marked as sold and the other offers will be closed.' : 'The seller will be told and the vehicle will be marked as sold.', confirmLabel: 'Accept' })) run(() => api.patch(`/offers/${offerId}/accept`), 'Accepted. The vehicle is sold.');
      } else if (act === 'reject') {
        if (await confirmDialog({ title: 'Reject this offer?', text: 'The buyer is told that the offer was not accepted.', confirmLabel: 'Reject', danger: true })) run(() => api.patch(`/offers/${offerId}/reject`), 'Offer rejected.');
      } else if (act === 'withdraw') {
        if (await confirmDialog({ title: 'Withdraw your offer?', text: 'The seller is told that you are no longer interested.', confirmLabel: 'Withdraw', danger: true })) run(() => api.patch(`/offers/${offerId}/withdraw`), 'Offer withdrawn.');
      }
    }));
    const counter = host.querySelector('.neg-counter');
    if (counter) counter.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = Number(String(counter.amount.value).replace(/[^\d.]/g, ''));
      const err = counter.querySelector('.neg-err'); err.textContent = '';
      try {
        await api.post(`/offers/${offerId}/counter`, { amount, message: counter.note.value.trim() || undefined });
        showCounter = false; toast('Counter offer sent.', 'ok'); await load(true); changed();
      } catch (ex) { err.textContent = ex.message; }
    });
    const chat = host.querySelector('.neg-chat');
    if (chat) chat.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = chat.text.value.trim(); if (!text) return;
      try { await api.post(`/offers/${offerId}/messages`, { text }); await load(true); } catch (ex) { toast(ex.message, 'bad'); }
    });
  }

  async function load(force = false) {
    try {
      const d = await api.get(`/offers/${offerId}/thread`);
      const s = signature(d);
      if (!force && s === sig && data) return;
      data = d; sig = s; draw();
    } catch (err) { if (!data) host.innerHTML = `<div class="notice-box bad">${esc(err.message)}</div>`; }
  }

  host.innerHTML = '<p class="muted">Loading…</p>';
  load(true);
  // Light "live" feel: look for new replies every few seconds while the thread is on screen.
  const timer = setInterval(() => {
    if (!host.isConnected) return clearInterval(timer);
    if (!host.hidden && !document.hidden && !(host.contains(document.activeElement) && document.activeElement.value)) load(false);
  }, pollMs);
  return { reload: () => load(true) };
}
