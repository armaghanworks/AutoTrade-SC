import { api } from '../api.js';
import { esc, icon, toast, $ } from '../ui.js';
import { state, loadUser, emit } from '../store.js';

const stepsHtml = (st) => {
  const done = (n) => (st === 'VERIFIED' ? 'done' : n === 1 && st === 'PENDING' ? 'done' : n === 2 && st === 'PENDING' ? 'now' : n === 1 ? 'now' : '');
  const mark = (n) => (done(n) === 'done' ? icon('check', 16) : n);
  return `<div class="steps">
    <div class="step ${done(1)}"><span class="dotn">${mark(1)}</span><div><strong>Send your CNIC</strong><span>Number and a photo of the card</span></div></div>
    <div class="step ${st === 'VERIFIED' ? 'done' : done(2)}"><span class="dotn">${st === 'VERIFIED' ? icon('check', 16) : 2}</span><div><strong>An admin reviews it</strong><span>Usually quick. You get a notification</span></div></div>
    <div class="step ${st === 'VERIFIED' ? 'done' : ''}"><span class="dotn">${st === 'VERIFIED' ? icon('check', 16) : 3}</span><div><strong>You get the Verified badge</strong><span>Post ads and send offers</span></div></div></div>`;
};

export default async function verify({ root, go, state: st0, isCurrent }) {
  if (!st0.user) return go('/login?next=/verify', { replace: true });
  if (st0.user.role === 'admin') return go('/admin', { replace: true });
  const status = await api.get('/verification/mine');
  if (!isCurrent()) return;
  const s = status.status;

  let body;
  if (s === 'VERIFIED') {
    body = `<div class="notice-box ok" style="font-size:16px">${icon('shield', 18)} Your account is verified. You can post ads and send offers.</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><a class="btn btn-primary" href="#/sell">Post a vehicle</a><a class="btn btn-ghost" href="#/browse">Browse vehicles</a></div>`;
  } else if (s === 'PENDING') {
    body = `<div class="notice-box info" style="font-size:16px">${icon('clock', 18)} Your request is waiting for an admin. We will notify you as soon as it is decided.</div><a class="btn btn-ghost" href="#/browse" style="margin-top:14px">Browse while you wait</a>`;
  } else {
    body = `${s === 'REJECTED' ? `<div class="notice-box bad">Your last request was not approved: ${esc(status.reason || 'no reason given')}. You can send it again.</div>` : ''}
      <form id="vf" novalidate>
        <div class="field"><label for="cnic">CNIC number</label><input class="input" id="cnic" name="cnic" inputmode="numeric" placeholder="35202-1234567-1" maxlength="15" autocomplete="off"><span class="hint">13 digits. One CNIC can be linked to one account.</span></div>
        <div class="field"><span class="label">Photo of the card (front)</span>
          <div class="drop" id="drop"><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" aria-label="Choose a photo of your CNIC"><div id="drop-view">${icon('camera', 30)}<strong>Drop the photo here or click to choose</strong><small>JPG, PNG or WebP, up to 2 MB</small></div></div></div>
        <div class="notice-box info" style="font-size:13.5px">We store only a scrambled fingerprint of your number and its last four digits. The photo is deleted as soon as an admin decides.</div>
        <button class="btn btn-primary btn-block" type="submit">Send for review</button>
      </form>`;
  }

  root.innerHTML = `<div class="wrap page"><div class="page-head"><h1>Verify your identity</h1><p>A quick CNIC check keeps buyers and sellers honest. It is not an official NADRA check.</p></div>
    <div class="layout-side" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)">
      <div class="panel">${body}</div>
      <div class="panel"><h2>How it works</h2>${stepsHtml(s)}</div></div></div>`;

  const form = $('#vf', root);
  if (!form) return;
  const drop = $('#drop', root); const input = $('input[type=file]', drop);
  const show = () => {
    const f = input.files[0]; if (!f) return;
    $('#drop-view', root).innerHTML = `<img alt="Selected card photo" src="${URL.createObjectURL(f)}"><strong>${esc(f.name)}</strong><small>Click to change</small>`;
  };
  input.addEventListener('change', show);
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  $('#cnic', root).addEventListener('input', (e) => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 13);
    e.target.value = [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-');
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(); fd.append('cnic', form.cnic.value);
    if (input.files[0]) fd.append('photo', input.files[0]);
    const btn = $('button[type=submit]', form); btn.disabled = true;
    try {
      await api.post('/verification', fd);
      toast('Sent. An admin will review it soon.', 'ok');
      await loadUser(); emit(); go('/verify', { replace: true });
    } catch (err) { toast(err.message, 'bad'); btn.disabled = false; }
  });
}
