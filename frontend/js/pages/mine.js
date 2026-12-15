import { api } from '../api.js';
import { esc, icon, money, moneyFull, ago, vehicleArt, statusBadge, verifiedBadge, confirmDialog, toast, isRent, priceHtml, $, $$ } from '../ui.js';
import { mountOwnerBookings } from './bookings.js';
import { mountThread } from '../negotiation.js';

const needLogin = (go, path) => go(`/login?next=${encodeURIComponent(path)}`, { replace: true });

export async function myAds({ root, go, state, isCurrent }) {
  if (!state.user) return needLogin(go, '/my-ads');
  if (state.user.role === 'admin') return go('/admin', { replace: true });
  let ads = await api.get('/vehicles/mine');
  if (!isCurrent()) return;
  let offers = {};
  let bookings = {}; // rental ads: their booking requests, by ad id
  let tab = 'ACTIVE';
  const openExtras = new Set(); const openThreads = new Set(); // keep panels open when the page redraws
  const loadOffers = async () => {
    const live = ads.filter((a) => a.status === 'ACTIVE');
    const res = await Promise.all(live.map((a) => (isRent(a) ? api.get(`/vehicles/${a.id}/bookings`) : api.get(`/vehicles/${a.id}/offers`)).catch(() => [])));
    offers = Object.fromEntries(live.map((a, i) => [a.id, isRent(a) ? [] : res[i]]));
    bookings = Object.fromEntries(live.filter(isRent).map((a) => [a.id, res[live.indexOf(a)]]));
  };
  await loadOffers();

  const TABS = [['ACTIVE', 'Live'], ['INACTIVE', 'Inactive'], ['PENDING', 'Waiting for approval'], ['SOLD', 'Sold'], ['REJECTED', 'Not approved']];
  const draw = () => {
    const open = Object.values(offers).flat().filter((o) => o.status === 'OPEN').length;
    const requests = Object.values(bookings).flat().filter((b) => b.status === 'REQUESTED').length;
    const waiting = [open ? `<b>${open} open offer${open === 1 ? '' : 's'}</b>` : '', requests ? `<b>${requests} booking request${requests === 1 ? '' : 's'}</b>` : ''].filter(Boolean).join(' and ');
    const list = ads.filter((a) => a.status === tab);
    root.innerHTML = `<div class="wrap page">
      <div class="page-head" style="display:flex;justify-content:space-between;align-items:end;gap:16px;flex-wrap:wrap"><div><h1>My ads</h1><p>${waiting ? `${waiting} waiting for your answer.` : 'Manage your listings, offers and rental bookings.'}</p></div><a class="btn btn-primary" href="#/sell">${icon('plus', 18)} Post a vehicle</a></div>
      <div class="stat-row">${[['Total ads', ads.length], ['Live', ads.filter((a) => a.status === 'ACTIVE').length], ['Sold', ads.filter((a) => a.status === 'SOLD').length]].map(([l, n]) => `<div class="panel"><strong class="num">${n}</strong><span>${l}</span></div>`).join('')}</div>
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button class="tab" role="tab" aria-selected="${tab === k}" data-tab="${k}">${l}<span class="n">${ads.filter((a) => a.status === k).length}</span></button>`).join('')}</div>
      <div class="stack">${list.length ? list.map(adRow).join('') : `<div class="empty"><h3>Nothing here yet</h3><p>${tab === 'ACTIVE' ? 'Approved ads appear here.' : 'Ads with this status appear here.'}</p>${tab === 'ACTIVE' ? '<a class="btn btn-primary" href="#/sell">Post a vehicle</a>' : ''}</div>`}</div></div>`;
    bind();
  };

  const adRow = (a) => {
    const os = (offers[a.id] || []);
    const openOffers = os.filter((o) => o.status === 'OPEN');
    const rent = isRent(a);
    const bks = bookings[a.id] || [];
    const newReq = bks.filter((b) => b.status === 'REQUESTED').length;
    const running = bks.filter((b) => b.status === 'ACTIVE').length; const upcoming = bks.filter((b) => b.status === 'CONFIRMED').length;
    const sold = (id) => (rent ? '' : `<button class="btn btn-ok btn-sm" data-sold="${id}">Mark as sold</button>`); // a rental is hidden, never "sold"
    const adminLocked = a.status === 'INACTIVE' && a.deactivatedBy === 'ADMIN';
    return `<article class="item" data-ad="${a.id}">
      <div class="item-main">
        <a class="thumb" href="#/vehicle/${a.id}" aria-label="Open ${esc(a.title)}">${vehicleArt(a)}</a>
        <div><h3>${esc(a.title)}</h3><div style="font-family:var(--font-display);font-weight:600;margin-top:4px">${priceHtml(a)}</div>
          <div class="sub">${statusBadge(a.status)}${rent ? ` <span class="badge badge-rent">${icon('key', 13)} For rent</span>` : ''} <span style="margin-left:6px">${esc(a.city)}, posted ${ago(a.postedAt)}</span></div>
          ${rent && a.status === 'ACTIVE' ? `<div class="sub" style="margin-top:4px">${a.rentMinDays} to ${a.rentMaxDays} days per booking${upcoming ? ` · ${upcoming} confirmed` : ''}${running ? ` · ${running} out now` : ''}</div>` : ''}
          ${a.lowestPrice ? `<div class="sub" style="margin-top:4px">Lowest price you accept: <b>${moneyFull(a.lowestPrice)}</b> <span class="muted">(hidden from buyers)</span></div>` : ''}
          ${a.status === 'INACTIVE' && !adminLocked ? `<div class="notice-box info" style="margin:10px 0 0">Hidden from buyers. Nobody can ${rent ? 'book it' : 'send offers'} until you activate it.</div>` : ''}
          ${adminLocked && !a.reactivationNote ? `<div class="notice-box bad" style="margin:10px 0 0">Deactivated by an admin${a.rejectionReason ? `: ${esc(a.rejectionReason)}` : '.'} You need admin approval before this ad can go live again.</div>` : ''}
          ${adminLocked && a.reactivationNote ? `<div class="notice-box info" style="margin:10px 0 0"><b>Reactivation request sent to admin:</b> "${esc(a.reactivationNote)}"</div>` : ''}
          ${adminLocked ? `<div class="reject-form" data-react-form hidden style="margin-top:10px"><input class="input" maxlength="500" value="${esc(a.reactivationNote || '')}" placeholder="Write a message to admin explaining why this ad should be reactivated" aria-label="Reactivation request message"><button class="btn btn-primary btn-sm" type="button" data-send-react="${a.id}">Send request</button></div>` : ''}
          ${a.status === 'REJECTED' ? `<div class="notice-box bad" style="margin:10px 0 0">Reason: ${esc(a.rejectionReason || 'none given')}</div>` : ''}</div>
        <div class="actions">
          ${a.status === 'ACTIVE' ? `<button class="btn ${rent && newReq ? 'btn-primary' : 'btn-ghost'} btn-sm" data-offers="${a.id}" aria-expanded="${openExtras.has(a.id)}">${rent ? `Bookings${newReq ? ` (${newReq} new)` : ''}` : `Offers (${openOffers.length})`}</button><button class="btn btn-ghost btn-sm" data-deactivate="${a.id}">Deactivate</button>${sold(a.id)}` : ''}
          ${a.status === 'INACTIVE' && !adminLocked ? `<button class="btn btn-primary btn-sm" data-activate="${a.id}">Activate</button>${sold(a.id)}` : ''}
          ${adminLocked ? `<button class="btn btn-primary btn-sm" type="button" data-req-activate="${a.id}">${a.reactivationNote ? 'Update request' : 'Request activation'}</button>${sold(a.id)}` : ''}
          ${['ACTIVE', 'INACTIVE', 'PENDING'].includes(a.status) ? `<a class="btn btn-ghost btn-sm" href="#/sell/edit/${a.id}">Edit</a>` : ''}
          <button class="btn btn-danger btn-sm" data-del="${a.id}">Delete</button>
        </div></div>
      <div class="item-extra" id="extra-${a.id}" ${openExtras.has(a.id) ? '' : 'hidden'}>${rent ? `<div data-bookings="${a.id}"></div>` : offerList(a, os)}</div></article>`;
  };
  const offerList = (a, os) => os.length ? os.map((o) => `<div class="offer-block"><div class="offer-row"><div><b>${moneyFull(o.amount)}</b> from ${esc(o.buyerName)} ${o.buyerVerified ? verifiedBadge() : ''}<div class="muted" style="font-size:13px">${ago(o.createdAt)} (asking ${moneyFull(a.price)})</div>${o.phoneStatus === 'PENDING' ? `<span class="badge badge-gold" style="margin-top:6px">${icon('phone', 13)} Asked for your number</span>` : ''}</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${o.status === 'OPEN'
        ? `${o.turn === 'SELLER' ? '<span class="badge badge-gold">Your turn</span>' : '<span class="badge badge-slate">Waiting for buyer</span>'}<button class="btn btn-primary btn-sm" data-negotiate="${o.id}" aria-expanded="${openThreads.has(o.id)}">Negotiate</button>`
        : `${statusBadge(o.status, 'offer')}<button class="btn btn-ghost btn-sm" data-negotiate="${o.id}" aria-expanded="${openThreads.has(o.id)}">View chat</button>`}</div></div>
      <div class="neg-host" id="neg-${o.id}" ${openThreads.has(o.id) ? '' : 'hidden'}></div></div>`).join('')
    : '<p class="muted">No offers yet. Buyers will appear here as they send them.</p>';

  const refresh = async () => { ads = await api.get('/vehicles/mine'); await loadOffers(); draw(); };
  const act = async (fn, okMsg) => { try { await fn(); toast(okMsg, 'ok'); await refresh(); } catch (err) { toast(err.message, 'bad'); } };

  // The booking manager of a rental ad. After any action the whole page is refreshed so counts stay right.
  const mountBookings = (id) => { const host = $(`[data-bookings="${id}"]`, root); if (host) mountOwnerBookings(host, id, { onChange: refresh }); };

  function bind() {
    $$('[data-tab]', root).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; draw(); }));
    $$('[data-offers]', root).forEach((b) => b.addEventListener('click', () => {
      const box = $(`#extra-${b.dataset.offers}`, root); box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden));
      if (box.hidden) openExtras.delete(Number(b.dataset.offers)); else { openExtras.add(Number(b.dataset.offers)); mountBookings(Number(b.dataset.offers)); }
    }));
    openExtras.forEach((id) => mountBookings(id));
    // Negotiate: open the conversation of one offer under its row (counter offers, chat, accept, reject).
    const mount = (id) => mountThread($(`#neg-${id}`, root), id, { onChange: refresh });
    $$('[data-negotiate]', root).forEach((b) => b.addEventListener('click', () => {
      const id = Number(b.dataset.negotiate); const host = $(`#neg-${id}`, root);
      host.hidden = !host.hidden; b.setAttribute('aria-expanded', String(!host.hidden));
      if (host.hidden) openThreads.delete(id); else { openThreads.add(id); mount(id); }
    }));
    openThreads.forEach((id) => { if ($(`#neg-${id}`, root)) mount(id); });
    $$('[data-deactivate]', root).forEach((b) => b.addEventListener('click', async () => {
      if (await confirmDialog({ title: 'Deactivate this ad?', text: 'It is hidden from buyers and cannot get new offers or booking requests. Waiting booking requests are declined. You can activate it again any time.', confirmLabel: 'Deactivate' })) act(() => api.patch(`/vehicles/${b.dataset.deactivate}/deactivate`), 'Ad deactivated. Only you can see it now.');
    }));
    $$('[data-activate]', root).forEach((b) => b.addEventListener('click', () => act(() => api.patch(`/vehicles/${b.dataset.activate}/activate`), 'Ad is live again.')));
    $$('[data-req-activate]', root).forEach((b) => b.addEventListener('click', () => {
      const row = b.closest('.item');
      const form = $('[data-react-form]', row);
      form.hidden = !form.hidden;
      if (!form.hidden) $('input', form).focus();
    }));
    $$('[data-send-react]', root).forEach((b) => b.addEventListener('click', () => {
      const row = b.closest('.item');
      const message = $('input', $('[data-react-form]', row)).value;
      act(() => api.post(`/vehicles/${b.dataset.sendReact}/reactivation-request`, { message }), 'Reactivation request sent to admin.');
    }));
    $$('[data-sold]', root).forEach((b) => b.addEventListener('click', async () => {
      if (await confirmDialog({ title: 'Mark as sold?', text: 'The ad leaves the listings and open offers are closed. This cannot be undone.', confirmLabel: 'Mark as sold' })) act(() => api.patch(`/vehicles/${b.dataset.sold}/sold`), 'Marked as sold.');
    }));
    $$('[data-del]', root).forEach((b) => b.addEventListener('click', async () => {
      if (await confirmDialog({ title: 'Delete this ad?', text: 'The ad and its offers are removed for good.', confirmLabel: 'Delete', danger: true })) act(() => api.del(`/vehicles/${b.dataset.del}`), 'Ad deleted.');
    }));
    $$('[data-accept]', root).forEach((b) => b.addEventListener('click', async () => {
      if (await confirmDialog({ title: 'Accept this offer?', text: 'The ad is marked as sold and every other open offer is closed.', confirmLabel: 'Accept offer' })) act(() => api.patch(`/offers/${b.dataset.accept}/accept`), 'Offer accepted. The ad is now sold.');
    }));
    $$('[data-reject]', root).forEach((b) => b.addEventListener('click', () => act(() => api.patch(`/offers/${b.dataset.reject}/reject`), 'Offer rejected.')));
  }
  draw();
}

export async function myOffers({ root, go, state, isCurrent }) {
  if (!state.user) return needLogin(go, '/my-offers');
  if (state.user.role === 'admin') return go('/admin', { replace: true });
  const list = await api.get('/offers/mine');
  if (!isCurrent()) return;
  const open = new Set();
  const turn = (o) => (o.status !== 'OPEN' ? statusBadge(o.status, 'offer') : o.turn === 'BUYER' ? '<span class="badge badge-gold">Your turn</span>' : '<span class="badge badge-slate">Waiting for seller</span>');
  root.innerHTML = `<div class="wrap page"><div class="page-head"><h1>My offers</h1><p>Every offer you have sent. Open one to chat with the seller and answer counter offers.</p></div>
    <div class="stack">${list.length ? list.map((o) => `<article class="item"><div class="item-main" style="grid-template-columns:120px minmax(0,1fr) auto">
      <a class="thumb" href="#/vehicle/${o.vehicleId}" aria-label="Open ${esc(o.title)}">${vehicleArt({ photoUrl: o.photoUrl, category: o.category, brand: o.title, model: '', title: o.title })}</a>
      <div><h3><a href="#/vehicle/${o.vehicleId}" style="text-decoration:none;color:inherit">${esc(o.title)}</a></h3><div class="sub">Current price <b>${moneyFull(o.amount)}</b> against ${moneyFull(o.askingPrice)} asking, ${ago(o.createdAt)}</div></div>
      <div class="actions" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${turn(o)}<button class="btn ${o.status === 'OPEN' ? 'btn-primary' : 'btn-ghost'} btn-sm" data-negotiate="${o.id}" aria-expanded="false">${o.status === 'OPEN' ? 'Negotiate' : 'View chat'}</button></div></div>
      <div class="item-extra neg-host" id="neg-${o.id}" hidden></div></article>`).join('')
      : '<div class="empty"><h3>No offers yet</h3><p>Found something you like? Open it and send the seller an offer.</p><a class="btn btn-primary" href="#/browse">Browse vehicles</a></div>'}</div></div>`;
  const reload = async () => { if (!isCurrent()) return; const fresh = await api.get('/offers/mine'); list.splice(0, list.length, ...fresh); };
  root.querySelectorAll('[data-negotiate]').forEach((b) => b.addEventListener('click', () => {
    const id = Number(b.dataset.negotiate); const host = root.querySelector(`#neg-${id}`);
    host.hidden = !host.hidden; b.setAttribute('aria-expanded', String(!host.hidden));
    if (!host.hidden && !open.has(id)) { open.add(id); mountThread(host, id, { onChange: reload }); }
  }));
}