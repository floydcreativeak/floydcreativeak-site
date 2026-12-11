// Private review preview for a client site (Cloudflare Workers, free plan).
//
// What it does:
// - Locks the whole preview. A client gets in with an invite link
//   (https://<preview>/?key=<REVIEW_KEY>) or by typing the same key on a
//   small "enter password" page. No account, no login.
// - Remembers them with a cookie for 30 days. Changing REVIEW_KEY locks
//   everyone out at once.
// - Receives "Send feedback" from the review layer at POST /review/feedback
//   and saves each send in the FEEDBACK KV namespace.
// - Lets you (not clients) list everything sent: GET /review/feedback with
//   "Authorization: Bearer <ADMIN_KEY>".
//
// Secrets (set with `npx wrangler secret put NAME`, never committed):
//   REVIEW_KEY  what the client uses. A long passphrase, e.g. spruce-kayak-river-4821
//   ADMIN_KEY   only you use it, to pull feedback.

const COOKIE = 'review_access';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const MAX_FEEDBACK_BYTES = 1024 * 1024;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!env.REVIEW_KEY) return text('This preview is not set up yet.', 503);

    // Pulling feedback is for you only, with its own key.
    if (url.pathname === '/review/feedback' && request.method === 'GET') {
      if (!env.ADMIN_KEY || !safeEqual(bearer(request), env.ADMIN_KEY)) return text('Not allowed', 401);
      return listFeedback(env);
    }

    const token = await accessToken(env.REVIEW_KEY);

    // Invite link: check the key, set the cookie, then drop the key from the address bar.
    const linkKey = url.searchParams.get('key');
    if (linkKey !== null) {
      if (!safeEqual(linkKey, env.REVIEW_KEY)) return gatePage(url, 'That link has expired or is not right. Type the password instead.', 401);
      url.searchParams.delete('key');
      return redirect(url.pathname + url.search, token);
    }

    // Typed password from the gate page.
    if (url.pathname === '/review/enter' && request.method === 'POST') {
      const form = await request.formData();
      const next = safePath(form.get('next'));
      if (!safeEqual(String(form.get('key') || '').trim(), env.REVIEW_KEY)) {
        return gatePage(new URL(next, url), 'That password did not match. Check the email I sent you.', 401);
      }
      return redirect(next, token);
    }

    if (!safeEqual(cookie(request, COOKIE), token)) return gatePage(url, '', 401);

    if (url.pathname === '/review/feedback' && request.method === 'POST') {
      return saveFeedback(request, env);
    }

    const response = await env.ASSETS.fetch(request);
    return privateHeaders(response);
  },
};

async function saveFeedback(request, env) {
  if (!env.FEEDBACK) return text('Feedback storage is not connected', 500);
  if (!/^application\/json/i.test(request.headers.get('content-type') || '')) return text('Expected JSON', 415);
  const body = await request.text();
  if (body.length > MAX_FEEDBACK_BYTES) return text('Too large', 413);
  let data;
  try { data = JSON.parse(body); } catch { return text('Bad JSON', 400); }
  if (data?.kind !== 'annotate-export' || !Array.isArray(data.comments)) return text('Not review feedback', 422);
  const stamp = new Date().toISOString();
  const key = `${stamp}_${crypto.randomUUID().slice(0, 8)}`;
  await env.FEEDBACK.put(key, body, { metadata: { page: String(data.page || ''), count: data.comments.length } });
  return Response.json({ ok: true, id: key });
}

async function listFeedback(env) {
  if (!env.FEEDBACK) return text('Feedback storage is not connected', 500);
  const sends = [];
  let cursor;
  do {
    const page = await env.FEEDBACK.list({ cursor });
    for (const k of page.keys) sends.push({ id: k.name, ...k.metadata, data: await env.FEEDBACK.get(k.name, 'json') });
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return Response.json({ sends }, { headers: { 'Cache-Control': 'no-store' } });
}

// The cookie holds a hash of the key, never the key itself.
async function accessToken(key) {
  const mac = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', mac, new TextEncoder().encode('review-access-v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  a = String(a ?? ''); b = String(b ?? '');
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function cookie(request, name) {
  const all = request.headers.get('cookie') || '';
  for (const part of all.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function bearer(request) {
  const h = request.headers.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

// Only same-site paths, so the form can't be used to bounce people elsewhere.
function safePath(value) {
  const s = String(value || '/');
  return s.startsWith('/') && !s.startsWith('//') ? s : '/';
}

function redirect(location, token) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: safePath(location),
      'Set-Cookie': `${COOKIE}=${token}; Max-Age=${MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax`,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

function privateHeaders(response) {
  const r = new Response(response.body, response);
  r.headers.set('X-Robots-Tag', 'noindex, nofollow');
  r.headers.set('Cache-Control', 'private, no-store');
  r.headers.set('Referrer-Policy', 'no-referrer');
  return r;
}

function text(body, status) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function gatePage(url, message, status) {
  const next = esc(safePath(url.pathname + url.search));
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Website preview</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#F3F0E8,#121C24);--ink:light-dark(#1E2B35,#E9E5DA);--line:light-dark(#CFC8B8,#34444F);--accent:light-dark(#3A6684,#8FB4CF);--on:light-dark(#F8F6F0,#121C24)}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:17px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
main{width:100%;max-width:400px}h1{font-size:28px;line-height:1.15;margin:0 0 8px}p{margin:0 0 20px}
label{display:block;font-weight:600;margin-bottom:6px}input{width:100%;font:inherit;padding:12px 14px;border:1.5px solid var(--line);border-radius:10px;background:transparent;color:inherit}
input:focus-visible,button:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
button{margin-top:14px;width:100%;min-height:48px;font:inherit;font-weight:600;border:0;border-radius:10px;background:var(--accent);color:var(--on);cursor:pointer}
.msg{color:light-dark(#9B2C1F,#F2A391);font-weight:600}
</style></head><body><main>
<h1>Your website preview</h1>
<p>This preview is private. Use the link from my email, or type the password from it here.</p>
${message ? `<p class="msg" role="alert">${esc(message)}</p>` : ''}
<form method="post" action="/review/enter">
<input type="hidden" name="next" value="${next}">
<label for="key">Password</label>
<input id="key" name="key" type="password" autocomplete="current-password" required autofocus>
<button type="submit">Open the preview</button>
</form></main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' } });
}
