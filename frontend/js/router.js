// Hash router: #/path?query. Each page is an async function that draws into #view.
import { state } from './store.js';

const routes = [];
export const route = (pattern, page, title) => routes.push({ pattern, page, title });

export function parse() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  return { path: path || '/', query };
}

export function go(path, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', `#${path}`); else location.hash = path;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

let token = 0;
export async function render() {
  const { path, query } = parse();
  const view = document.getElementById('view');
  const my = ++token;
  for (const r of routes) {
    const m = path.match(r.pattern);
    if (!m) continue;
    document.title = `${r.title} | AutoTrade`;
    view.innerHTML = '<div class="wrap page"><div class="grid-cards">' + '<div class="skeleton"></div>'.repeat(3) + '</div></div>';
    try {
      await r.page({ root: view, params: m.slice(1), query, state, go, isCurrent: () => my === token });
    } catch (err) {
      if (my !== token) return;
      view.innerHTML = `<div class="wrap page"><div class="empty"><h3>That did not load</h3><p>${err.message || 'Please try again.'}</p><a class="btn btn-primary" href="#/">Back to home</a></div></div>`;
    }
    if (my === token) { window.scrollTo({ top: 0 }); window.dispatchEvent(new CustomEvent('route:done', { detail: path })); }
    return;
  }
  document.title = 'Not found | AutoTrade';
  view.innerHTML = '<div class="wrap page"><div class="empty"><h3>This page does not exist</h3><p>The link may be old or mistyped.</p><a class="btn btn-primary" href="#/">Back to home</a></div></div>';
}
