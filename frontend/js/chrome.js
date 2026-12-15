// Header (navigation, bell, user menu) and footer.
import { api } from './api.js';
import { state, onChange, logout } from './store.js';
import { esc, icon, ago, toast } from './ui.js';
import { go, parse } from './router.js';

const SUN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5"/></svg>';
const MOON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>';
const isDark = () => document.documentElement.dataset.theme === 'dark';
const themeLabel = () => (isDark() ? 'Switch to light mode' : 'Switch to dark mode');

const NAV = [['#/browse', 'Browse', '/browse'], ['#/for-you', 'For you', '/for-you'], ['#/sell', 'Sell', '/sell']];

export function renderHeader() {
  const u = state.user;
  const path = parse().path;
  const nav = u && u.role === 'admin' ? NAV.slice(0, 1) : NAV;
  const links = nav.map(([href, label, p]) => `<a href="${href}" ${path === p || path.startsWith(p + '/') ? 'aria-current="page"' : ''}>${label}</a>`).join('')
    + (u && u.role === 'admin' ? `<a href="#/admin" ${path === '/admin' ? 'aria-current="page"' : ''}>Admin</a>` : '');
  const right = u ? `
    <div class="user-menu" style="position:relative">
      <button class="icon-btn" id="bell" aria-label="Notifications, ${state.unread} unread" aria-expanded="false">${icon('bell', 20)}${state.unread ? `<span class="dot">${state.unread > 9 ? '9+' : state.unread}</span>` : ''}</button>
      <div class="dropdown" id="bell-panel" hidden></div>
    </div>
    <div class="user-menu">
      <button class="user-chip" id="user-btn" aria-expanded="false"><span class="avatar">${esc(u.name[0].toUpperCase())}</span><span class="uname">${esc(u.name.split(' ')[0])}</span>${icon('chev', 16)}</button>
      <div class="dropdown" id="user-panel" hidden>
        <header><span>${esc(u.name)}</span>${u.role === 'admin' ? '<span class="badge badge-ink">Admin</span>' : u.verified ? '<span class="badge badge-verified">Verified</span>' : '<span class="badge badge-gold">Not verified</span>'}</header>
        ${u.role === 'admin' ? '<a href="#/admin">' + icon('shield', 18) + ' Admin dashboard</a>' : `
        <a href="#/my-ads">${icon('list', 18)} My ads</a>
        <a href="#/my-offers">${icon('handshake', 18)} My offers</a>
        <a href="#/my-bookings">${icon('key', 18)} My bookings</a>
        <a href="#/wishlist">${icon('heart', 18)} Saved vehicles</a>
        ${u.verified ? '' : `<a href="#/verify">${icon('shield', 18)} Verify my CNIC</a>`}`}
        <button class="menu-item" id="logout">${icon('logout', 18)} Log out</button>
      </div>
    </div>` : `<a class="btn btn-ghost-light btn-sm" href="#/login">Log in</a><a class="btn btn-gold btn-sm" href="#/register">Join</a>`;

  document.getElementById('site-header').innerHTML = `
    <div class="wrap bar">
      <a class="brand" href="#/" aria-label="AutoTrade home"><span class="brand-mark">${icon('car', 20).replace('currentColor', '#C9A66B')}</span><span>Auto<b>Trade</b></span></a>
      <nav class="nav" id="nav" aria-label="Main">${links}</nav>
      <div class="header-actions"><button class="icon-btn" id="theme-btn" type="button" aria-label="${themeLabel()}" title="${themeLabel()}">${isDark() ? SUN : MOON}</button>${right}<button class="icon-btn menu-btn" id="menu-btn" aria-label="Open menu" aria-expanded="false">${icon('menu', 20)}</button></div>
    </div>`;
  bindHeader();
}

function closePanels() { document.querySelectorAll('.dropdown').forEach((d) => { d.hidden = true; }); document.querySelectorAll('#bell,#user-btn').forEach((b) => b && b.setAttribute('aria-expanded', 'false')); }

function toggle(btnId, panelId, onOpen) {
  const btn = document.getElementById(btnId); const panel = document.getElementById(panelId);
  if (!btn || !panel) return;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = panel.hidden;
    closePanels();
    panel.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    if (open && onOpen) onOpen(panel);
  });
}

function bindHeader() {
  const nav = document.getElementById('nav'); const mb = document.getElementById('menu-btn');
  const tb = document.getElementById('theme-btn');
  tb.addEventListener('click', () => {
    const dark = !isDark();
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('at_theme', dark ? 'dark' : 'light'); } catch (e) { /* storage blocked: theme lasts until reload */ }
    tb.innerHTML = dark ? SUN : MOON;
    tb.setAttribute('aria-label', themeLabel()); tb.title = themeLabel();
  });
  mb.addEventListener('click', () => { const o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', String(o)); });
  nav.addEventListener('click', () => nav.classList.remove('open'));
  toggle('user-btn', 'user-panel');
  toggle('bell', 'bell-panel', drawNotices);
  const lo = document.getElementById('logout');
  if (lo) lo.addEventListener('click', () => { logout(); toast('You are logged out.', 'info'); go('/'); });
}
document.addEventListener('click', (e) => { if (!e.target.closest('.user-menu')) closePanels(); });

function drawNotices(panel = document.getElementById('bell-panel')) {
  if (!panel) return;
  const items = state.notices;
  panel.innerHTML = `<header><span>Notifications</span>${state.unread ? '<button class="btn btn-ghost btn-sm" id="read-all">Mark all read</button>' : ''}</header>
    <div class="list">${items.length ? items.map((n) => `<a class="notice ${n.read ? '' : 'unread'}" href="${esc(n.link || '#/')}" data-id="${n.id}">${esc(n.message)}<small>${ago(n.createdAt)}</small></a>`).join('')
      : '<p class="notice muted">Nothing yet. Offers, approvals and verification results will show up here.</p>'}</div>`;
  const all = panel.querySelector('#read-all');
  if (all) all.addEventListener('click', async (e) => { e.stopPropagation(); await api.patch('/notifications/read-all'); await refreshNotices(false); });
  panel.querySelectorAll('a.notice').forEach((a) => a.addEventListener('click', async () => {
    const id = a.dataset.id; closePanels(); await api.patch(`/notifications/${id}/read`).catch(() => {}); refreshNotices(false);
  }));
}

// Polls the server every 5 seconds (FR-NOT-2). New items raise a toast.
let timer = null; let lastTopId = null;
export async function refreshNotices(announce = true) {
  if (!state.user) return;
  try {
    const data = await api.get('/notifications');
    const top = data.items[0];
    if (announce && lastTopId !== null && top && top.id > lastTopId) {
      data.items.filter((n) => n.id > lastTopId && !n.read).slice(0, 2).forEach((n) => toast(n.message, 'info'));
    }
    lastTopId = top ? top.id : lastTopId ?? 0;
    const changed = data.unread !== state.unread;
    state.unread = data.unread; state.notices = data.items;
    if (changed) renderHeader(); else drawNotices();
  } catch { /* the page keeps the last count and retries */ }
}
export function startPolling() {
  stopPolling(); lastTopId = null;
  if (!state.user) return;
  refreshNotices(false);
  timer = setInterval(refreshNotices, 5000);
}
export function stopPolling() { if (timer) clearInterval(timer); timer = null; }

export function renderFooter() {
  document.getElementById('site-footer').innerHTML = `<div class="wrap">
    <div class="foot">
      <div style="max-width:340px"><a class="brand" href="#/">Auto<b style="color:#C9A66B">Trade</b></a>
        <p style="margin-top:14px">Used cars and bikes from CNIC-verified sellers. Every ad is approved and every offer is on record.</p></div>
      <div><h4>Buy</h4><a href="#/browse">Browse vehicles</a><a href="#/for-you">Get recommendations</a><a href="#/my-offers">My offers</a><a href="#/wishlist">Saved vehicles</a></div>
      <div><h4>Rent</h4><a href="#/browse?type=RENT">Rent a vehicle</a><a href="#/sell?type=rent">Rent out yours</a><a href="#/my-bookings">My bookings</a></div>
      <div><h4>Sell</h4><a href="#/verify">Get verified</a><a href="#/sell">Post an ad</a><a href="#/my-ads">My ads</a></div>
      <p class="legal">AutoTrade is a university project (Software Construction Lab, Bahria University Islamabad). Identity checks make fraud harder to commit and easier to trace; they do not replace meeting in person and inspecting a vehicle.</p>
    </div></div>`;
}

onChange(() => { renderHeader(); startPolling(); });

// Back-to-top button: appears after scrolling down.
const topBtn = document.createElement('button');
topBtn.type = 'button';
topBtn.className = 'to-top';
topBtn.hidden = true;
topBtn.setAttribute('aria-label', 'Back to top');
topBtn.textContent = '\u2191';
topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
window.addEventListener('scroll', () => { topBtn.hidden = window.scrollY < 400; }, { passive: true });
document.body.appendChild(topBtn);
