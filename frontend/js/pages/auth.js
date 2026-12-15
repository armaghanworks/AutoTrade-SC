import { api } from '../api.js';
import { esc, icon, toast, showFieldErrors, $ } from '../ui.js';
import { setSession } from '../store.js';

// Demo accounts shown on the login page (they come from database/02_insert_data.sql).
// Set SHOW_DEMO_ACCOUNTS to false before real use; the admin is never listed here.
const SHOW_DEMO_ACCOUNTS = true;
const DEMO_PASSWORD = 'Demo1234';
const DEMO_ACCOUNTS = [
  { name: 'Muhammad Armaghan Khan', email: 'armaghan@autotrade.pk', tag: 'Verified', ok: true },
  { name: 'Muhammad Roman', email: 'roman@autotrade.pk', tag: 'Verified', ok: true },
  { name: 'New Visitor', email: 'newuser@autotrade.pk', tag: 'Not verified', ok: false },
];
const demoBox = () => !SHOW_DEMO_ACCOUNTS ? '' : `<div class="demo-box">
  <div class="demo-head">Demo accounts <span>Click one to fill the form</span></div>
  <div class="demo-list">${DEMO_ACCOUNTS.map((a) => `<button type="button" class="demo-acc" data-email="${esc(a.email)}">
    <span><strong>${esc(a.name)}</strong><small>${esc(a.email)}</small></span><em class="demo-tag ${a.ok ? 'ok' : 'warn'}">${esc(a.tag)}</em></button>`).join('')}</div>
  </p></div>`;

const side = (title) => `<div class="auth-side on-dark"><h1>${title}</h1><ul>
  <li>${icon('shield', 22)}<span>Sellers pass a CNIC check before they can post or make offers.</span></li>
  <li>${icon('eye', 22)}<span>Every ad is approved by an admin before anyone sees it.</span></li>
  <li>${icon('spark', 22)}<span>Tell the assistant your budget and it picks from live ads only.</span></li></ul></div>`;

function afterLogin(user, query, go) {
  toast(`Welcome back, ${user.name.split(' ')[0]}.`, 'ok');
  go(user.role === 'admin' ? '/admin' : (query.next || '/'));
}

export async function login({ root, query, go, state }) {
  if (state.user) return go('/', { replace: true });
  root.innerHTML = `<div class="auth">${side('Welcome back to AutoTrade.')}
    <div class="auth-form"><div class="auth-card">
      <h2>Log in</h2><p class="sub">New here? <a class="link" href="#/register${query.next ? '?next=' + encodeURIComponent(query.next) : ''}">Create an account</a></p>
      ${demoBox()}
      <form id="f" novalidate>
        <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required></div>
        <div class="error-text" id="form-error" role="alert" style="margin-bottom:12px"></div>
        <button class="btn btn-primary btn-block" type="submit">Log in</button>
      </form></div></div></div>`;
  const form = $('#f', root);
  root.querySelectorAll('.demo-acc').forEach((b) => b.addEventListener('click', () => {
    form.email.value = b.dataset.email; form.password.value = DEMO_PASSWORD;
    $('#form-error', root).textContent = ''; $('button[type="submit"]', form).focus();
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); $('#form-error', root).textContent = '';
    const btn = $('button', form); btn.disabled = true;
    try {
      const { token, user } = await api.post('/auth/login', { email: form.email.value, password: form.password.value });
      setSession(token, user); afterLogin(user, query, go);
    } catch (err) { $('#form-error', root).textContent = err.message; btn.disabled = false; }
  });
}

// Score from 0 to 4. The first rule matches what the server requires.
function strength(p) {
  if (!p) return [0, ''];
  if (p.length < 8 || !/[a-z]/i.test(p) || !/\d/.test(p)) return [1, 'Too weak'];
  const score = 2 + (p.length >= 12 ? 1 : 0) + ((/[a-z]/.test(p) && /[A-Z]/.test(p)) || /[^a-z0-9]/i.test(p) ? 1 : 0);
  return [score, ['Fair', 'Good', 'Strong'][score - 2]];
}

export async function register({ root, query, go, state }) {
  if (state.user) return go('/', { replace: true });
  root.innerHTML = `<div class="auth">${side('Join AutoTrade and trade with people who are checked.')}
    <div class="auth-form"><div class="auth-card">
      <h2>Create your account</h2><p class="sub">Already registered? <a class="link" href="#/login${query.next ? '?next=' + encodeURIComponent(query.next) : ''}">Log in</a></p>
      <form id="f" novalidate>
        <div class="field"><label for="name">Full name</label><input class="input" id="name" name="name" autocomplete="name" required></div>
        <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="phone">Mobile number</label><input class="input" id="phone" name="phone" inputmode="tel" placeholder="03XXXXXXXXX" autocomplete="tel" required></div>
        <div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="new-password" required><div class="meter" id="meter" data-score="0" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="meter-text" id="meter-text" aria-live="polite"></span><span class="hint">At least 8 characters, with a letter and a digit.</span></div>
        <div class="error-text" id="form-error" role="alert" style="margin-bottom:12px"></div>
        <button class="btn btn-primary btn-block" type="submit">Create account</button>
      </form></div></div></div>`;
  const form = $('#f', root);
  form.password.addEventListener('input', () => {
    const [score, label] = strength(form.password.value);
    $('#meter', root).dataset.score = score;
    $('#meter-text', root).textContent = label;
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); $('#form-error', root).textContent = ''; showFieldErrors(form, null);
    const btn = $('button', form); btn.disabled = true;
    try {
      await api.post('/auth/register', Object.fromEntries(new FormData(form)));
      const { token, user } = await api.post('/auth/login', { email: form.email.value, password: form.password.value });
      setSession(token, user);
      toast('Account created. Verify your CNIC to post ads and send offers.', 'ok');
      go(query.next || '/verify');
    } catch (err) {
      if (!showFieldErrors(form, err)) $('#form-error', root).textContent = err.message;
      btn.disabled = false;
    }
  });
}
