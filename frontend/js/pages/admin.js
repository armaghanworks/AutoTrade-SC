import { api } from '../api.js';
import { esc, icon, money, priceHtml, ago, vehicleArt, imageDialog, confirmDialog, toast, $, $$ } from '../ui.js';

export default async function admin({ root, go, state, isCurrent }) {
  if (!state.user) return go('/login?next=/admin', { replace: true });
  if (state.user.role !== 'admin') { root.innerHTML = '<div class="wrap page"><div class="empty"><h3>This page is for admins</h3><p>You do not have access.</p><a class="btn btn-primary" href="#/">Back to home</a></div></div>'; return; }

  let tab = 'cnic';
  let data = {};
  const photoUrls = new Map();
  const load = async () => {
    const [stats, verifications, ads, liveAds, inactiveAds] = await Promise.all([
      api.get('/admin/stats'),
      api.get('/admin/verifications'),
      api.get('/admin/pending-ads'),
      api.get('/admin/ads?status=ACTIVE'),
      api.get('/admin/ads?status=INACTIVE'),
    ]);
    inactiveAds.sort((a, b) => Number(Boolean(b.reactivationNote)) - Number(Boolean(a.reactivationNote)));
    data = { stats, verifications, ads, liveAds, inactiveAds };
  };
  await load();
  if (!isCurrent()) return;

  const draw = () => {
    const { stats, verifications, ads, liveAds, inactiveAds } = data;
    const reactCount = inactiveAds.filter((a) => a.deactivatedBy === 'ADMIN' && a.reactivationNote).length;
    const body = {
      cnic: verifications.length ? verifications.map(vRow).join('') : empty('No CNIC requests waiting', 'New requests show up here.'),
      ads: ads.length ? ads.map(aRow).join('') : empty('No ads waiting', 'New ads show up here for approval.'),
      live: liveAds.length ? liveAds.map((a) => manageRow(a, true)).join('') : empty('No live ads', 'Approved user ads appear here.'),
      inactive: inactiveAds.length ? inactiveAds.map((a) => manageRow(a, false)).join('') : empty('No inactive ads', 'Deactivated user ads appear here.'),
    }[tab];

    root.innerHTML = `<div class="wrap page"><div class="page-head"><h1>Admin dashboard</h1><p>Review CNIC requests, approve pending ads, or manage user listings and reactivation requests.</p></div>
      <div class="stat-strip"><div><strong class="num">${stats.pendingVerifications}</strong><span>CNIC requests waiting</span></div><div><strong class="num">${stats.pendingAds}</strong><span>ads waiting</span></div>
        <div><strong class="num">${stats.activeAds}</strong><span>ads live</span></div><div><strong class="num">${stats.verifiedUsers}</strong><span>verified users</span></div><div><strong class="num">${stats.openOffers}</strong><span>open offers</span></div></div>
      <div class="tabs" role="tablist">
        <button class="tab" role="tab" data-tab="cnic" aria-selected="${tab === 'cnic'}">CNIC requests<span class="n">${verifications.length}</span></button>
        <button class="tab" role="tab" data-tab="ads" aria-selected="${tab === 'ads'}">Pending ads<span class="n">${ads.length}</span></button>
        <button class="tab" role="tab" data-tab="live" aria-selected="${tab === 'live'}">Live ads<span class="n">${liveAds.length}</span></button>
        <button class="tab" role="tab" data-tab="inactive" aria-selected="${tab === 'inactive'}">Inactive ads<span class="n">${inactiveAds.length}</span>${reactCount ? `<span class="badge badge-gold" style="margin-left:6px">${reactCount} request${reactCount === 1 ? '' : 's'}</span>` : ''}</button>
      </div>
      <div class="stack">${body}</div></div>`;
    bind();
    if (tab === 'cnic') verifications.forEach(loadPhoto);
  };
  const empty = (t, p) => `<div class="empty"><h3>${t}</h3><p>${p}</p></div>`;

  const vRow = (r) => `<article class="item" data-req="${r.id}"><div class="item-main" style="grid-template-columns:150px minmax(0,1fr) auto">
    <div class="admin-photo" id="photo-${r.id}" title="Click to enlarge">Loading photo</div>
    <div><h3>${esc(r.name)}</h3><div class="sub">${esc(r.email)}</div><div class="sub">CNIC ending <b>${esc(r.cnicLast4)}</b>, submitted ${ago(r.submittedAt)}</div>
      <div class="reject-form" data-form hidden><input class="input" placeholder="Reason for rejecting (required)" aria-label="Reason"><button class="btn btn-danger btn-sm" data-confirm-reject>Confirm reject</button></div></div>
    <div class="actions"><button class="btn btn-ok btn-sm" data-approve-v="${r.id}">Approve</button><button class="btn btn-ghost btn-sm" data-reject-v="${r.id}">Reject</button></div></div></article>`;

  const aRow = (a) => `<article class="item" data-ad="${a.id}"><div class="item-main">
    <a class="thumb" href="#/vehicle/${a.id}">${vehicleArt(a)}</a>
    <div><h3><a href="#/vehicle/${a.id}" style="text-decoration:none;color:inherit">${esc(a.title)}</a></h3><div style="font-family:var(--font-display);font-weight:600;margin-top:4px">${priceHtml(a)}</div>
      <div class="sub">${esc(a.category)}, ${a.year}, ${a.fuelAverage} km/l, ${esc(a.city)}</div><div class="sub">Seller: ${esc(a.seller.name)}${a.seller.verified ? ' (verified)' : ''}, posted ${ago(a.postedAt)}</div>
      <div class="reject-form" data-form hidden><input class="input" placeholder="Reason for rejecting (required)" aria-label="Reason"><button class="btn btn-danger btn-sm" data-confirm-reject>Confirm reject</button></div></div>
    <div class="actions"><button class="btn btn-ok btn-sm" data-approve-a="${a.id}">Approve</button><button class="btn btn-ghost btn-sm" data-reject-a="${a.id}">Reject</button><button class="btn btn-danger btn-sm" data-delete-a="${a.id}" data-title="${esc(a.title)}">Delete</button></div></div></article>`;

  const manageRow = (a, canDeactivate) => {
    const byAdmin = !canDeactivate && a.deactivatedBy === 'ADMIN';
    return `<article class="item" data-ad="${a.id}"><div class="item-main">
      <a class="thumb" href="#/vehicle/${a.id}">${vehicleArt(a)}</a>
      <div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:4px">
          ${byAdmin ? '<span class="badge badge-slate">Deactivated by admin</span>' : ''}
          ${byAdmin && a.reactivationNote ? '<span class="badge badge-gold">Reactivation requested</span>' : ''}
        </div>
        <h3><a href="#/vehicle/${a.id}" style="text-decoration:none;color:inherit">${esc(a.title)}</a></h3><div style="font-family:var(--font-display);font-weight:600;margin-top:4px">${priceHtml(a)}</div>
        <div class="sub">${esc(a.category)}, ${a.year}, ${a.fuelAverage} km/l, ${esc(a.city)}</div><div class="sub">Seller: ${esc(a.seller.name)}${a.seller.verified ? ' (verified)' : ''}, posted ${ago(a.postedAt)}</div>
        ${byAdmin && a.reactivationNote ? `<div class="notice-box info" style="margin:10px 0 0"><b>Seller request:</b> "${esc(a.reactivationNote)}"</div>` : ''}
        ${byAdmin ? '<div class="reject-form" data-form hidden><input class="input" placeholder="Reason for declining (required)" aria-label="Reason"><button class="btn btn-danger btn-sm" data-confirm-reject>Confirm decline</button></div>' : ''}
      </div>
      <div class="actions">
        ${canDeactivate ? `<button class="btn btn-ghost btn-sm" data-deactivate-a="${a.id}" data-title="${esc(a.title)}">Deactivate</button>` : ''}
        ${byAdmin ? `<button class="btn btn-ok btn-sm" data-approve-react="${a.id}">Approve activation</button>` : ''}
        ${byAdmin && a.reactivationNote ? `<button class="btn btn-ghost btn-sm" data-reject-react="${a.id}">Decline</button>` : ''}
        <button class="btn btn-danger btn-sm" data-delete-a="${a.id}" data-title="${esc(a.title)}">Delete</button>
      </div></div></article>`;
  };

  async function loadPhoto(r) {
    const box = $(`#photo-${r.id}`, root); if (!box) return;
    try {
      if (!photoUrls.has(r.id)) photoUrls.set(r.id, URL.createObjectURL(await api.blob(`/admin/verifications/${r.id}/photo`)));
      const url = photoUrls.get(r.id);
      box.innerHTML = `<img src="${url}" alt="CNIC photo of ${esc(r.name)}">`;
      box.addEventListener('click', () => imageDialog(url, `CNIC photo of ${r.name}`));
    } catch { box.textContent = 'Photo not available'; }
  }

  const decide = async (fn, ok) => { try { await fn(); toast(ok, 'ok'); await load(); draw(); } catch (err) { toast(err.message, 'bad'); } };
  function bind() {
    $$('[data-tab]', root).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; draw(); }));
    $$('[data-approve-v]', root).forEach((b) => b.addEventListener('click', () => decide(() => api.patch(`/admin/verifications/${b.dataset.approveV}`, { decision: 'approve' }), 'CNIC approved. The user is now verified.')));
    $$('[data-approve-a]', root).forEach((b) => b.addEventListener('click', () => decide(() => api.patch(`/admin/vehicles/${b.dataset.approveA}`, { decision: 'approve' }), 'Ad approved and live.')));
    $$('[data-approve-react]', root).forEach((b) => b.addEventListener('click', () => decide(() => api.patch(`/admin/vehicles/${b.dataset.approveReact}/reactivate`, { decision: 'approve' }), 'Ad reactivated and live again.')));
    const rejecter = (attr, url, suffix, ok) => $$(`[${attr}]`, root).forEach((b) => b.addEventListener('click', () => {
      const row = b.closest('.item'); const form = $('[data-form]', row); form.hidden = !form.hidden; if (!form.hidden) $('input', form).focus();
      $('[data-confirm-reject]', form).onclick = () => decide(() => api.patch(`${url}/${b.getAttribute(attr)}${suffix}`, { decision: 'reject', reason: $('input', form).value }), ok);
    }));
    rejecter('data-reject-v', '/admin/verifications', '', 'CNIC rejected. The user was told why.');
    rejecter('data-reject-a', '/admin/vehicles', '', 'Ad rejected. The owner was told why.');
    rejecter('data-reject-react', '/admin/vehicles', '/reactivate', 'Reactivation request declined. The owner was notified.');

    $$('[data-deactivate-a]', root).forEach((b) => b.addEventListener('click', async () => {
      if (!await confirmDialog({
        title: `Deactivate "${b.dataset.title}"?`,
        text: 'It will be hidden from buyers and the owner will need admin approval to reactivate it.',
        confirmLabel: 'Deactivate',
      })) return;
      decide(() => api.patch(`/vehicles/${b.dataset.deactivateA}/deactivate`), 'Ad deactivated. The owner was notified.');
    }));

    $$('[data-delete-a]', root).forEach((b) => b.addEventListener('click', async () => {
      if (!await confirmDialog({
        title: `Delete "${b.dataset.title}"?`,
        text: 'The ad and its offers will be permanently removed and the owner will be notified.',
        confirmLabel: 'Delete',
        danger: true,
      })) return;
      decide(() => api.del(`/vehicles/${b.dataset.deleteA}`), 'Ad deleted. The owner was notified.');
    }));
  }
  draw();
}