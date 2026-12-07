// Thin wrapper around fetch. Every server error becomes an ApiError with a clear message.
const TOKEN_KEY = 'autotrade_token';

export const session = {
  get token() {
    try {
      localStorage.removeItem(TOKEN_KEY); // clear any legacy persistent token
      return sessionStorage.getItem(TOKEN_KEY);
    } catch { return null; }
  },
  set(token) {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.setItem(TOKEN_KEY, token);
    } catch { /* storage can be blocked */ }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    } catch { /* ignore */ }
  },
};

export class ApiError extends Error {
  constructor(message, status, field) { super(message); this.status = status; this.field = field; }
}

async function request(method, url, body, { raw = false } = {}) {
  const headers = {};
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  if (session.token) headers.Authorization = `Bearer ${session.token}`;

  let res;
  try {
    res = await fetch(`/api${url}`, { method, headers, body: payload });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  if (raw && res.ok) return res.blob();
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    if (res.status === 401 && session.token) { session.clear(); window.dispatchEvent(new Event('auth:expired')); }
    throw new ApiError((data && data.error) || 'Something went wrong. Please try again.', res.status, data && data.field);
  }
  return data;
}

export const api = {
  get: (u) => request('GET', u),
  post: (u, b) => request('POST', u, b),
  put: (u, b) => request('PUT', u, b),
  patch: (u, b) => request('PATCH', u, b ?? {}),
  del: (u) => request('DELETE', u),
  blob: (u) => request('GET', u, undefined, { raw: true }),
};