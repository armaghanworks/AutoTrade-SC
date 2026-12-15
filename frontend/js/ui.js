// Shared UI helpers: escaping, money, icons, toasts, dialogs, vehicle artwork and cards.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// Pakistani style amounts: lakh and crore.
export function money(n) {
  n = Number(n) || 0;
  const trim = (x) => String(+x.toFixed(2));
  if (n >= 1e7) return `Rs ${trim(n / 1e7)} crore`;
  if (n >= 1e5) return `Rs ${trim(n / 1e5)} lakh`;
  return `Rs ${n.toLocaleString('en-IN')}`;
}
export const moneyFull = (n) => `Rs ${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const km = (n) => `${Number(n || 0).toLocaleString('en-IN')} km`;

// ---------- rentals: whole days written 'YYYY-MM-DD' (same text the server uses) ----------
const DAY_MS = 86400000;
const dayDate = (s) => new Date(`${s}T00:00:00Z`);
export const addDaysTo = (s, n) => new Date(dayDate(s).getTime() + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((dayDate(b) - dayDate(a)) / DAY_MS);
export const fmtDay = (s, withYear = false) => dayDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
export const fmtWeekday = (s) => dayDate(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const fmtRange = (a, b) => (a === b ? fmtDay(a) : `${fmtDay(a)} to ${fmtDay(b)}`);

// The price a card or row should show: "Rs 25 lakh" for a sale, "Rs 5,000 / day" for a rental.
export const isRent = (v) => v && v.listingType === 'RENT';
export const priceText = (v) => (isRent(v) ? `${moneyFull(v.rentPricePerDay)} / day` : money(v.price));
export const priceHtml = (v) => (isRent(v) ? `${esc(moneyFull(v.rentPricePerDay))}<small class="per"> / day</small>` : esc(money(v.price)));

export function ago(sqlDate) {
  if (!sqlDate) return '';
  const d = new Date(sqlDate.replace(' ', 'T') + 'Z');
  const s = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hr ago`;
  const days = Math.round(h / 24); if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- icons (24px stroke icons) ----------
const P = {
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  car: '<path d="M4 16l1.6-4.6A2 2 0 017.5 10h9a2 2 0 011.9 1.4L20 16"/><path d="M3 16h18v3a1 1 0 01-1 1h-1.5a1 1 0 01-1-1v-1h-11v1a1 1 0 01-1 1H4a1 1 0 01-1-1v-3z"/><circle cx="7.5" cy="13.5" r=".6"/><circle cx="16.5" cy="13.5" r=".6"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l3.5-7h4l4.5 7M9.5 9L8 6.5H6M13.5 9l1-2.5h2"/>',
  bell: '<path d="M6 9a6 6 0 1112 0c0 5 2 6.5 2 6.5H4S6 14 6 9z"/><path d="M10 19a2 2 0 004 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  gauge: '<path d="M4.5 17a8.500 8.500 0 1115 0"/><path d="M12 13l3.500-4"/>',
  fuel: '<path d="M6 20V5a1 1 0 011-1h7a1 1 0 011 1v15M4 20h12"/><path d="M15 9h2.500a1.500 1.500 0 011.500 1.500V16a1.500 1.500 0 003 0V9l-3-3"/><path d="M8 8h5"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2.500"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  spark: '<path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800L12 3z"/><path d="M18.500 16l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7.7-1.800z"/>',
  logout: '<path d="M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h4M15 8l4 4-4 4M19 12H9"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  tag: '<path d="M3 12V4.500A1.500 1.500 0 014.500 3H12l9 9-8.500 8.500L3 12z"/><circle cx="8" cy="8" r="1.200"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  camera: '<path d="M4 8h3l1.500-2h7L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13" r="3.500"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  handshake: '<path d="M3 11l4-4 5 2 5-2 4 4-8 8-3-1-3-3"/><path d="M9 14l2 2M12 11l3 3"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  heart: '<path d="M12 20.500s-7.500-4.600-9.200-9.400C1.700 7.800 3.800 4.500 7 4.500c2 0 3.400 1.100 5 3 1.600-1.900 3-3 5-3 3.200 0 5.300 3.300 4.200 6.600-1.700 4.800-9.200 9.400-9.200 9.400z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
  phone: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 005.500 5.500L15 13.500l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
};
export const icon = (name, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// ---------- toasts and dialogs ----------
export function toast(message, kind = 'info') {
  const root = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `<span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, 4600);
}

function openModal(html, { onClose } = {}) {
  const root = $('#modal-root');
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = html;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', onKey);
  root.appendChild(back);
  return { back, close };
}

export function confirmDialog({ title, text, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const { back, close } = openModal(`<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h3>${esc(title)}</h3><p>${esc(text)}</p>
      <div class="actions"><button class="btn btn-ghost" data-no>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${esc(confirmLabel)}</button></div></div>`,
    { onClose: () => resolve(false) });
    $('[data-yes]', back).addEventListener('click', () => { resolve(true); back.remove(); });
    $('[data-no]', back).addEventListener('click', close);
    $('[data-yes]', back).focus();
  });
}

export function imageDialog(src, label) {
  const { back, close } = openModal(`<div class="modal wide" role="dialog" aria-modal="true" aria-label="${esc(label)}"><img src="${esc(src)}" alt="${esc(label)}"></div>`);
  back.addEventListener('click', close);
}

// ---------- vehicle artwork (used when a seller has not uploaded a photo) ----------
const PALETTES = [
  ['#0F1B3D', '#2E4BA0', '#9DB8FF'], ['#171C28', '#3A4358', '#CBD2E2'], ['#2A0F1B', '#8A2142', '#F5B3C4'],
  ['#0B2A24', '#1D6B56', '#A6EBD3'], ['#2A1C0B', '#93601F', '#F3D096'], ['#1A1030', '#5B3B9E', '#CDBDFF'],
];
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const CAR_SHAPES = {
  sedan: { body: 'M30 140 L30 118 Q32 104 52 100 L110 90 Q140 62 190 60 L250 60 Q292 62 318 90 L352 100 Q372 106 372 124 L372 140 Z', glass: ['M120 90 Q144 68 188 66 L206 66 L206 90 Z', 'M214 66 L250 66 Q282 68 304 90 L214 90 Z'] },
  hatch: { body: 'M32 140 L32 120 Q34 104 54 100 L112 92 Q136 58 180 56 L268 56 Q300 60 324 98 L350 104 Q370 110 370 126 L370 140 Z', glass: ['M122 92 Q142 66 180 62 L204 62 L204 92 Z', 'M212 62 L266 62 Q292 66 312 92 L212 92 Z'] },
  suv: { body: 'M28 142 L28 112 Q30 98 50 94 L100 86 L128 52 L292 52 L328 90 L356 98 Q374 104 374 122 L374 142 Z', glass: ['M136 58 L204 58 L204 86 L112 86 Z', 'M212 58 L288 58 L316 86 L212 86 Z'] },
  pickup: { body: 'M26 142 L26 100 L120 100 L120 70 Q124 56 144 54 L230 54 Q262 56 284 84 L350 96 Q372 102 372 124 L372 142 Z', glass: ['M150 62 L226 62 Q250 64 266 86 L150 86 Z'] },
};
const shapeFor = (bodyType) => ({ Hatchback: 'hatch', Sedan: 'sedan', SUV: 'suv', Crossover: 'suv', Van: 'suv', Pickup: 'pickup' }[bodyType] || 'sedan');

function carGroup(shapeKey, tint) {
  const s = CAR_SHAPES[shapeKey];
  const wheel = (cx) => `<circle cx="${cx}" cy="142" r="27" fill="#0A0F1E"/><circle cx="${cx}" cy="142" r="19" fill="none" stroke="${tint}" stroke-opacity=".55" stroke-width="3"/><circle cx="${cx}" cy="142" r="8" fill="${tint}" fill-opacity=".85"/>`;
  return `<path d="${s.body}" fill="url(#bd)"/>${s.glass.map((g) => `<path d="${g}" fill="#0A1024" fill-opacity=".62"/>`).join('')}
    <path d="M40 124 L360 124" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
    <rect x="356" y="108" width="17" height="8" rx="3" fill="#FFF3C4"/><rect x="26" y="108" width="9" height="8" rx="3" fill="#FF5C7A"/>${wheel(110)}${wheel(292)}`;
}
function bikeGroup(tint) {
  const wheel = (cx) => `<circle cx="${cx}" cy="132" r="36" fill="none" stroke="#0A0F1E" stroke-width="9"/><circle cx="${cx}" cy="132" r="30" fill="none" stroke="${tint}" stroke-opacity=".5" stroke-width="2"/><circle cx="${cx}" cy="132" r="7" fill="${tint}"/>`;
  return `${wheel(96)}${wheel(306)}
    <path d="M96 132 L150 98 L214 98 L262 104 L306 132 M150 98 L170 136 M262 104 L254 70 L278 66" fill="none" stroke="${tint}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M128 90 Q160 80 198 88 L198 98 L128 100 Z" fill="url(#bd)"/><path d="M198 84 Q228 72 254 92 L250 106 L206 102 Z" fill="url(#bd)"/>
    <rect x="168" y="106" width="56" height="34" rx="9" fill="#0A0F1E" stroke="${tint}" stroke-opacity=".6" stroke-width="2"/><path d="M168 140 L120 148" stroke="${tint}" stroke-width="6" stroke-linecap="round"/>
    <circle cx="288" cy="86" r="8" fill="#FFF3C4"/>`;
}

export function artSvg({ kind = 'Car', bodyType, seed = '0', label = '' }) {
  const [c0, c1, tint] = PALETTES[hash(seed) % PALETTES.length];
  const uid = 'a' + hash(seed + kind) % 100000 + Math.floor(Math.random() * 1000);
  const body = kind === 'Bike' ? bikeGroup(tint) : carGroup(shapeFor(bodyType), tint);
  return `<svg viewBox="0 0 400 275" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(label || kind)}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>
      <linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".96"/><stop offset="1" stop-color="${tint}"/></linearGradient>
      <radialGradient id="gl${uid}" cx=".75" cy=".05" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="400" height="275" fill="url(#bg${uid})"/><rect width="400" height="275" fill="url(#gl${uid})"/>
    <path d="M0 208 H400" stroke="#fff" stroke-opacity=".1"/><ellipse cx="200" cy="212" rx="160" ry="11" fill="#000" fill-opacity=".38"/>
    <g transform="translate(0 36)">${body}</g></svg>`;
}

export function vehicleArt(v) {
  if (v.photoUrl) return `<img src="${esc(v.photoUrl)}" alt="${esc(v.title)}" loading="lazy">`;
  return artSvg({ kind: v.category, bodyType: v.bodyType, seed: `${v.brand}${v.model}`, label: v.title });
}

// Large faint silhouette for the hero, with one light sweep across the body on load.
export function heroArt() {
  const s = CAR_SHAPES.sedan;
  return `<svg class="hero-art" viewBox="0 0 400 200" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs><clipPath id="hc"><path d="${s.body}"/></clipPath>
    <linearGradient id="hs" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <path d="${s.body}" fill="#fff"/><circle cx="110" cy="142" r="27" fill="#fff"/><circle cx="292" cy="142" r="27" fill="#fff"/>
    <g clip-path="url(#hc)"><g class="sweep"><rect x="0" y="40" width="90" height="120" fill="url(#hs)" transform="skewX(-18)"/></g></g></svg>`;
}

// ---------- badges and cards ----------
export const verifiedBadge = () => `<span class="badge badge-verified">${icon('shield', 14)} Verified</span>`;
export function statusBadge(status) {
  const map = { ACTIVE: ['badge-verified', 'Live'], PENDING: ['badge-gold', 'Waiting for approval'], INACTIVE: ['badge-slate', 'Inactive'], SOLD: ['badge-slate', 'Sold'], REJECTED: ['badge-rose', 'Not approved'],
    OPEN: ['badge-gold', 'Open'], ACCEPTED: ['badge-verified', 'Accepted'], DECLINED: ['badge-slate', 'Closed'], REPLACED: ['badge-slate', 'Replaced'], WITHDRAWN: ['badge-slate', 'Withdrawn'] };
  const [cls, text] = map[status] || ['badge-slate', status];
  const label = status === 'REJECTED' && arguments[1] === 'offer' ? 'Not accepted' : text;
  return `<span class="badge ${cls}">${label}</span>`;
}

// Public "is it free?" picture of a rental, built from the dates the server sends (never names).
export function availabilityBadge(av) {
  if (!av) return '';
  if (av.state === 'BOOKED_NOW') return `<span class="badge badge-rose">${icon('cal', 13)} Booked · free from ${esc(fmtDay(av.freeFrom))}</span>`;
  return `<span class="badge badge-verified">${icon('check', 13)} Available now</span>`;
}
export const nextBookedLine = (av) => (av && av.state === 'AVAILABLE' && av.nextBooking ? `Next booked ${fmtRange(av.nextBooking.startDate, av.nextBooking.endDate)}` : '');

export function bookingBadge(status) {
  const map = { REQUESTED: ['badge-gold', 'Waiting for owner'], CONFIRMED: ['badge-verified', 'Confirmed'], ACTIVE: ['badge-gold', 'Vehicle is out'], COMPLETED: ['badge-slate', 'Completed'],
    DECLINED: ['badge-slate', 'Declined'], CANCELLED: ['badge-slate', 'Cancelled'], EXPIRED: ['badge-slate', 'Expired'] };
  const [cls, text] = map[status] || ['badge-slate', status];
  return `<span class="badge ${cls}">${text}</span>`;
}

// A small form in a dialog. fields: [{ name, label, type: 'text'|'time'|'select'|'textarea', options: [[value, label]], placeholder, maxlength, value, hint }]
// Resolves with { name: value } or null if cancelled.
export function formDialog({ title, text, fields, confirmLabel = 'Save' }) {
  return new Promise((resolve) => {
    const input = (f) => {
      const common = `name="${esc(f.name)}" id="fd-${esc(f.name)}"`;
      if (f.type === 'select') return `<select class="select" ${common}>${f.options.map(([v, l]) => `<option value="${esc(v)}"${v === f.value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      if (f.type === 'textarea') return `<textarea class="textarea" ${common} rows="3" maxlength="${f.maxlength || 300}" placeholder="${esc(f.placeholder || '')}">${esc(f.value || '')}</textarea>`;
      return `<input class="input" ${common} type="${f.type || 'text'}" maxlength="${f.maxlength || 100}" placeholder="${esc(f.placeholder || '')}" value="${esc(f.value || '')}">`;
    };
    const { back, close } = openModal(`<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}
      <form class="stack" data-form novalidate>${fields.map((f) => `<div class="field"><label for="fd-${esc(f.name)}">${esc(f.label)}</label>${input(f)}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</div>`).join('')}
      <div class="actions"><button type="button" class="btn btn-ghost" data-no>Cancel</button><button class="btn btn-primary" type="submit">${esc(confirmLabel)}</button></div></form></div>`,
    { onClose: () => resolve(null) });
    $('[data-no]', back).addEventListener('click', close);
    $('[data-form]', back).addEventListener('submit', (e) => {
      e.preventDefault();
      resolve(Object.fromEntries(new FormData(e.target).entries()));
      close();
    });
    const first = $('input, select, textarea', back); if (first) first.focus();
  });
}

export function vehicleCard(v, { href } = {}) {
  const spec = v.category === 'Bike' ? `${v.engineCC} cc` : v.bodyType;
  const rent = isRent(v);
  const next = rent ? nextBookedLine(v.availability) : '';
  // The heart and compare buttons sit beside the link (a button cannot live inside a link). Clicks are handled in cardActions.js.
  const actions = v.id ? `<div class="card-actions"><button type="button" class="card-btn" data-heart="${v.id}" aria-label="Save ${esc(v.title)}" aria-pressed="false">${icon('heart', 18)}</button><button type="button" class="card-btn text" data-compare="${v.id}" aria-pressed="false">Compare</button></div>` : '';
  return `<div class="vwrap"><a class="vcard${rent ? ' is-rent' : ''}" href="${href || `#/vehicle/${v.id}`}" aria-label="${esc(v.title)}, ${esc(priceText(v))}, ${esc(v.city)}">
    <div class="art">${vehicleArt(v)}</div>
    <div class="tag">${rent ? `<span class="badge badge-rent">${icon('key', 13)} For rent</span>` : ''}${rent ? availabilityBadge(v.availability) : ''}${v.distanceKm != null ? `<span class="badge badge-slate">${v.distanceKm} km away</span>` : ''}</div>
    <div class="body">
      <div class="price">${priceHtml(v)}</div>
      <div class="name">${esc(v.title)}</div>
      <div class="meta"><span>${icon('gauge', 15)}${km(v.kilometers)}</span><span>${icon('fuel', 15)}${v.fuelAverage} km/l</span><span>${esc(spec || '')}</span></div>
      ${next ? `<div class="avail-line">${icon('cal', 14)} ${esc(next)}</div>` : ''}
      <div class="where"><span>${icon('pin', 14)} ${esc(v.city)}</span><span>${ago(v.postedAt)}</span></div>
    </div></a>${actions}</div>`;
}

// Keeps the filled part of a range input in sync (used by the CSS gradient).
export function bindRange(input, onChange) {
  const paint = () => { const pct = ((input.value - input.min) / (input.max - input.min)) * 100; input.style.setProperty('--pct', pct + '%'); };
  input.addEventListener('input', () => { paint(); if (onChange) onChange(Number(input.value)); });
  paint();
}

export function showFieldErrors(form, err) {
  $$('.field.invalid', form).forEach((f) => { f.classList.remove('invalid'); const e = $('.error-text', f); if (e) e.textContent = ''; });
  if (!err || !err.field) return false;
  const lower = err.field.charAt(0).toLowerCase() + err.field.slice(1);
  const camel = err.field.split(' ').map((w, i) => (i ? w.charAt(0).toUpperCase() + w.slice(1) : w.toLowerCase())).join('');
  const alias = { city: 'locationId' };
  const input = [err.field, lower, camel, alias[camel]].map((k) => k && $(`[name="${k}"]`, form)).find(Boolean);
  if (!input) return false;
  const field = input.closest('.field');
  if (field) { field.classList.add('invalid'); let e = $('.error-text', field); if (!e) { e = document.createElement('div'); e.className = 'error-text'; field.appendChild(e); } e.textContent = err.message; }
  input.focus();
  return true;
}

// Keyword suggestions for a <datalist>: brands, "brand model" pairs and ad titles.
export const suggestions = (ads) => [...new Set(ads.flatMap((v) => [v.brand, `${v.brand} ${v.model}`, v.title]))].sort().map((t) => `<option value="${esc(t)}"></option>`).join('');

export function lightbox(v) {
  const { back, close } = openModal(`<div class="modal wide lightbox" role="dialog" aria-modal="true" aria-label="${esc(v.title)}"><button type="button" class="btn btn-ghost btn-sm" data-close>Close</button>${vehicleArt(v)}</div>`);
  const x = $('[data-close]', back); x.addEventListener('click', close); x.focus();
}

// White suggestion dropdown that replaces the browser's dark datalist popup.
export function suggestBox(input) {
  const data = input.list;
  input.removeAttribute('list');
  const box = document.createElement('div');
  box.className = 'pp sg';
  input.before(box);
  const list = document.createElement('ul');
  list.className = 'pp-list';
  list.hidden = true;
  box.append(input, list);
  const show = () => {
    const q = input.value.trim().toLowerCase();
    const items = [...data.options].map((o) => o.value).filter((t) => t.toLowerCase().includes(q)).slice(0, 8);
    list.replaceChildren(...items.map((t) => {
      const li = document.createElement('li');
      li.className = 'pp-opt';
      li.textContent = t;
      li.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        input.value = t;
        input.dispatchEvent(new Event('input'));
        list.hidden = true;
      });
      return li;
    }));
    list.hidden = !items.length;
  };
  input.addEventListener('focus', show);
  input.addEventListener('input', show);
  input.addEventListener('blur', () => { list.hidden = true; });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') list.hidden = true; });
}