import { api } from '../api.js';
import { esc, icon, money, ago, vehicleArt, imageDialog, toast, $, $$ } from '../ui.js';

export default async function admin({ root, go, state, isCurrent }) {
  if (!state.user) return go('/login?next=/admin', { replace: true });
  if (state.user.role !== 'admin') { root.innerHTML = '<div class="wrap page"><div class="empty"><h3>This page is for admins</h3><p>You do not have access.</p><a class="btn btn-primary" href="#/">Back to home</a></div></div>'; return; }

  let tab = 'cnic';
  let data = {};
  const photoUrls = new Map();
  const load = async () => {
    const [stats, verifications, ads] = await Promise.all([api.get('/admin/stats'), api.get('/admin/verifications'), api.get('/admin/pending-ads')]);
    data = { stats, verifications, ads };
  };
  await load();
  if (!isCurrent()) return;

  const draw = () => {
    const { stats, verifications, ads } = data;
    root.innerHTML = `<div class="wrap page"><div class="page-head"><h1>Admin dashboard</h1><p>Review CNIC requests and approve ads. Everything you decide notifies the user.</p></div>
      <div class="stat-strip"><div><strong class="num">${stats.pendingVerifications}</strong><span>CNIC requests waiting</span></div><div><strong class="num">${stats.pendingAds}</strong><span>ads waiting</span></div>
        <div><strong class="num">${stats.activeAds}</strong><span>ads live</span></div><div><strong class="num">${stats.verifiedUsers}</strong><span>verified users</span></div><div><strong class="num">${stats.openOffers}</strong><span>open offers</span></div></div>
      <div class="tabs" role="tablist"><button class="tab" role="tab" data-tab="cnic" aria-selected="${tab === 'cnic'}">CNIC requests<span class="n">${verifications.length}</span></button>
        <button class="tab" role="tab" data-tab="ads" aria-selected="${tab === 'ads'}">Pending ads<span class="n">${ads.length}</span></button></div>
      <div class="stack">${tab === 'cnic' ? (verifications.length ? verifications.map(vRow).join('') : empty('No CNIC requests waiting', 'New requests show up here.')) : (ads.length ? ads.map(aRow).join('') : empty('No ads waiting', 'New ads show up here for approval.'))}</div></div>`;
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
    <div><h3>${esc(a.title)}</h3><div style="font-family:var(--font-display);font-weight:600;margin-top:4px">${money(a.price)}</div>
      <div class="sub">${esc(a.category)}, ${a.year}, ${a.fuelAverage} km/l, ${esc(a.city)}</div><div class="sub">Seller: ${esc(a.seller.name)}${a.seller.verified ? ' (verified)' : ''}, posted ${ago(a.postedAt)}</div>
      <div class="reject-form" data-form hidden><input class="input" placeholder="Reason for rejecting (required)" aria-label="Reason"><button class="btn btn-danger btn-sm" data-confirm-reject>Confirm reject</button></div></div>
    <div class="actions"><button class="btn btn-ok btn-sm" data-approve-a="${a.id}">Approve</button><button class="btn btn-ghost btn-sm" data-reject-a="${a.id}">Reject</button></div></div></article>`;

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
    const rejecter = (attr, url, ok) => $$(`[${attr}]`, root).forEach((b) => b.addEventListener('click', () => {
      const row = b.closest('.item'); const form = $('[data-form]', row); form.hidden = !form.hidden; if (!form.hidden) $('input', form).focus();
      $('[data-confirm-reject]', form).onclick = () => decide(() => api.patch(`${url}/${b.getAttribute(attr)}`, { decision: 'reject', reason: $('input', form).value }), ok);
    }));
    rejecter('data-reject-v', '/admin/verifications', 'CNIC rejected. The user was told why.');
    rejecter('data-reject-a', '/admin/vehicles', 'Ad rejected. The owner was told why.');
  }
  draw();
}
