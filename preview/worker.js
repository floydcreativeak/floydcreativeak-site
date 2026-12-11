// Private review preview for a client site (Cloudflare Workers, free plan).
//
// Who gets in, with no accounts:
// - Named reviewers: each gets a personal invite link (/?invite=<token>).
//   Their name goes on every comment, checked by this Worker, so it can't be faked.
//   You can revoke one person without affecting anyone else.
// - Optional shared password (REVIEW_KEY): typed on the gate page, or /?key=<REVIEW_KEY>.
//   The toolbar then asks the person for their name (unverified).
// Either way the browser is remembered for 30 days.
//
// For you only: the admin page at /review/admin (sign in with ADMIN_KEY), which
// calls these with Authorization: Bearer <ADMIN_KEY>:
//   GET  /review/admin/reviewers                 list reviewers
//   POST /review/admin/reviewers {name, email}   add one, returns their invite link
//   POST /review/admin/reviewers/<id>/revoke     shut one person out
//   POST /review/admin/reviewers/<id>/reissue    new link, old one stops working
//   POST /review/admin/reviewers/<id>/email {inviteUrl}  email them that link (Resend)
//   GET  /review/feedback                        everything sent so far
// scripts/reviewers.mjs and scripts/pull-feedback.mjs call these for you.
//
// Secrets (npx wrangler secret put NAME, or the dashboard; never committed):
//   ADMIN_KEY   required. Long random string, only you have it.
//   REVIEW_KEY  optional shared password, e.g. spruce-kayak-river-4821.
// Changing either one signs everybody out.
//   RESEND_API_KEY  optional. Lets the admin page email invite links, and emails
//                   NOTIFY_EMAIL whenever someone presses Send feedback.
//   NOTIFY_EMAIL    optional. Your inbox for those alerts; clients' replies go here too.
// MAIL_FROM (in wrangler.jsonc) is the sender, on the domain verified in Resend.
//
// Storage: the REVIEW_DATA KV namespace.
//   reviewer:<id>       { id, name, email, createdAt, revokedAt }
//   invite:<sha256>     <reviewer id>   (only a hash of each link's token is kept)
//   send:<time>_<rand>  one "Send feedback"

import ADMIN_HTML from './admin.html';
import ADMIN_JS from './admin.client.js';

const COOKIE = 'review_access';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const ADMIN_VIEW_SECONDS = 60 * 60 * 12; // 12 hours
const MAX_FEEDBACK_BYTES = 1024 * 1024;
const enc = new TextEncoder();

export default {
  async fetch(request, rawEnv, ctx) {
    // Keys pasted into the Cloudflare dashboard often pick up a stray space or line break.
    const env = Object.assign(Object.create(rawEnv), {
      ADMIN_KEY: (rawEnv.ADMIN_KEY || '').trim(),
      REVIEW_KEY: (rawEnv.REVIEW_KEY || '').trim(),
      RESEND_API_KEY: (rawEnv.RESEND_API_KEY || '').trim(),
      NOTIFY_EMAIL: (rawEnv.NOTIFY_EMAIL || '').trim(),
    });
    if (!env.ADMIN_KEY || !env.REVIEW_DATA) return text('This preview is not set up yet.', 503);
    const url = new URL(request.url);

    // The admin page itself is public HTML; everything it does needs ADMIN_KEY.
    if (url.pathname === '/review/admin' && request.method === 'GET') return adminAsset(ADMIN_HTML, 'text/html; charset=utf-8');
    if (url.pathname === '/review/admin.js' && request.method === 'GET') return adminAsset(ADMIN_JS, 'text/javascript; charset=utf-8');

    if (url.pathname.startsWith('/review/admin/') || (url.pathname === '/review/feedback' && request.method === 'GET')) {
      if (!safeEqual(bearer(request), env.ADMIN_KEY)) return json({ error: 'not_allowed' }, 401);
      return admin(request, env, url);
    }

    // Personal invite link.
    const invite = url.searchParams.get('invite');
    if (invite !== null) {
      const id = await env.REVIEW_DATA.get(`invite:${await sha256(invite)}`);
      const reviewer = id && (await getReviewer(env, id));
      if (!reviewer || reviewer.revokedAt) return gatePage(env, url, 'This invite link no longer works. Ask me for a new one.', 401);
      url.searchParams.delete('invite');
      return signIn(env, url.pathname + url.search, 'r', reviewer.id);
    }

    // Shared password, as a link or typed on the gate page.
    const linkKey = url.searchParams.get('key');
    if (linkKey !== null) {
      if (!env.REVIEW_KEY || !safeEqual(linkKey, env.REVIEW_KEY)) return gatePage(env, url, 'That link is not right. Type the password instead.', 401);
      url.searchParams.delete('key');
      return signIn(env, url.pathname + url.search, 's', 'shared');
    }
    if (url.pathname === '/review/enter' && request.method === 'POST') {
      const form = await request.formData();
      const next = safePath(form.get('next'));
      if (!env.REVIEW_KEY || !safeEqual(String(form.get('key') || '').trim(), env.REVIEW_KEY)) {
        return gatePage(env, new URL(next, url), 'That password did not match. Check the email I sent you.', 401);
      }
      return signIn(env, next, 's', 'shared');
    }

    const who = await session(request, env);
    if (!who) return gatePage(env, url, '', 401);

    if (url.pathname === '/review/feedback' && request.method === 'POST') return saveFeedback(request, env, who, url, ctx);

    const response = privateHeaders(await env.ASSETS.fetch(request));
    const isHtml = (response.headers.get('content-type') || '').includes('text/html');
    // Named reviewers: hand their name to the toolbar so it never asks.
    if (who.reviewer && isHtml) {
      const name = inlineJson(who.reviewer.name);
      return new HTMLRewriter()
        .on('head', { element(e) { e.prepend(`<script>try{localStorage.setItem("an-author",${name})}catch(e){}</script>`, { html: true }); } })
        .transform(response);
    }
    // You, opened from the admin page: load every reviewer's latest comments
    // into the toolbar so they show in place on the page.
    if (who.admin && isHtml) {
      const comments = inlineJson(await latestComments(env));
      return new HTMLRewriter()
        .on('script[src="/review/annotate.js"]', {
          element(e) {
            const project = inlineJson(e.getAttribute('data-project') || url.host);
            e.before(`<script>try{var k="annotate:"+${project},s=${comments},ids={};s.forEach(function(c){ids[c.id]=1});var d=JSON.parse(localStorage.getItem(k)||"null")||{};var mine=(d.comments||[]).filter(function(c){return c&&!ids[c.id]});d.comments=s.concat(mine);localStorage.setItem(k,JSON.stringify(d));localStorage.setItem("an-author","Liam");}catch(e){}</script>`, { html: true });
          },
        })
        .transform(response);
    }
    return response;
  },
};

// ---- sessions -------------------------------------------------------------

async function secret(env) {
  return crypto.subtle.importKey('raw', enc.encode(`${env.ADMIN_KEY}|${env.REVIEW_KEY || ''}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function sign(env, payload) {
  const sig = await crypto.subtle.sign('HMAC', await secret(env), enc.encode(`v1.${payload}`));
  return b64url(new Uint8Array(sig));
}

async function signIn(env, next, kind, id, maxAge = MAX_AGE) {
  const value = `${kind}.${id}.${await sign(env, `${kind}.${id}`)}`;
  return new Response(null, {
    status: 303,
    headers: {
      Location: safePath(next),
      'Set-Cookie': `${COOKIE}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

// Returns { reviewer } for a named reviewer, { shared: true } for the password, or null.
async function session(request, env) {
  const [kind, id, sig] = cookie(request, COOKIE).split('.');
  if (!kind || !id || !sig || !safeEqual(sig, await sign(env, `${kind}.${id}`))) return null;
  if (kind === 's') return env.REVIEW_KEY ? { shared: true } : null;
  if (kind === 'a') return Number(id) > Date.now() / 1000 ? { admin: true } : null;
  if (kind === 'r') {
    const reviewer = await getReviewer(env, id);
    return reviewer && !reviewer.revokedAt ? { reviewer } : null;
  }
  return null;
}

// ---- feedback -------------------------------------------------------------

async function saveFeedback(request, env, who, url, ctx) {
  if (!/^application\/json/i.test(request.headers.get('content-type') || '')) return text('Expected JSON', 415);
  const body = await request.text();
  if (body.length > MAX_FEEDBACK_BYTES) return text('Too large', 413);
  let data;
  try { data = JSON.parse(body); } catch { return text('Bad JSON', 400); }
  if (data?.kind !== 'annotate-export' || !Array.isArray(data.comments)) return text('Not review feedback', 422);
  // Who sent it comes from the session, not from what the browser says.
  const sentBy = who.reviewer
    ? { verified: true, id: who.reviewer.id, name: who.reviewer.name, email: who.reviewer.email }
    : { verified: false, via: 'shared password', name: String(data.comments[0]?.author || 'Unknown').slice(0, 80) };
  if (who.reviewer) for (const c of data.comments) { c.author = who.reviewer.name; c.authorId = who.reviewer.id; }
  const record = { receivedAt: new Date().toISOString(), sentBy, ...data };
  const key = `send:${record.receivedAt}_${crypto.randomUUID().slice(0, 8)}`;
  await env.REVIEW_DATA.put(key, JSON.stringify(record), {
    metadata: { page: String(data.page || ''), count: data.comments.length, by: sentBy.name },
  });
  if (env.RESEND_API_KEY && env.NOTIFY_EMAIL) ctx?.waitUntil(feedbackAlert(env, url, record).catch(() => {}));
  return json({ ok: true, id: key });
}

// ---- admin ----------------------------------------------------------------

async function admin(request, env, url) {
  const parts = url.pathname.split('/').filter(Boolean); // review, admin, reviewers, <id>, <action>
  const method = request.method;

  if (url.pathname === '/review/feedback') {
    const sends = [];
    for (const k of await listKeys(env, 'send:')) sends.push({ id: k.name.slice(5), ...k.metadata, data: await env.REVIEW_DATA.get(k.name, 'json') });
    return json({ sends });
  }
  // Opens the preview as you, with everyone's comments shown in place (12 hours).
  if (parts[2] === 'view' && method === 'POST') {
    const until = Math.floor(Date.now() / 1000) + ADMIN_VIEW_SECONDS;
    return signIn(env, '/', 'a', String(until), ADMIN_VIEW_SECONDS);
  }
  // Every reviewer's latest comments as one file the toolbar's Import accepts.
  if (parts[2] === 'export' && method === 'GET') {
    const comments = await latestComments(env);
    const project = String(comments[0]?.page || '').split(':')[0] || '';
    return json({ annotate: '1.6.0', schema: 2, kind: 'annotate-export', scope: 'site', project, exportedAt: new Date().toISOString(), comments });
  }
  if (parts[2] !== 'reviewers') return json({ error: 'not_found' }, 404);

  if (parts.length === 3 && method === 'GET') {
    const reviewers = [];
    for (const k of await listKeys(env, 'reviewer:')) reviewers.push(await env.REVIEW_DATA.get(k.name, 'json'));
    return json({ reviewers, canEmail: canEmail(env) });
  }
  if (parts.length === 3 && method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const name = String(body?.name || '').trim().slice(0, 80);
    const email = String(body?.email || '').trim().slice(0, 200);
    if (!name) return json({ error: 'name_required' }, 422);
    const reviewer = { id: `rvr_${randomToken(9)}`, name, email, createdAt: new Date().toISOString(), revokedAt: null };
    await env.REVIEW_DATA.put(`reviewer:${reviewer.id}`, JSON.stringify(reviewer));
    return json({ reviewer, inviteUrl: await newInvite(env, url, reviewer) }, 201);
  }
  const reviewer = parts[3] && (await getReviewer(env, parts[3]));
  if (!reviewer) return json({ error: 'reviewer_not_found' }, 404);
  if (parts[4] === 'revoke' && method === 'POST') {
    reviewer.revokedAt = new Date().toISOString();
    await env.REVIEW_DATA.put(`reviewer:${reviewer.id}`, JSON.stringify(reviewer));
    await dropInvites(env, reviewer.id);
    return json({ reviewer });
  }
  if (parts[4] === 'reissue' && method === 'POST') {
    reviewer.revokedAt = null;
    await env.REVIEW_DATA.put(`reviewer:${reviewer.id}`, JSON.stringify(reviewer));
    await dropInvites(env, reviewer.id);
    return json({ reviewer, inviteUrl: await newInvite(env, url, reviewer) });
  }
  // Emails a reviewer their link. Only a live invite for this same reviewer is
  // accepted, so this can't be used to send anything else to anyone else.
  if (parts[4] === 'email' && method === 'POST') {
    if (!canEmail(env)) return json({ error: 'email_not_set_up' }, 501);
    if (!reviewer.email) return json({ error: 'no_email' }, 422);
    let body;
    try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
    let link;
    try { link = new URL(String(body?.inviteUrl || '')); } catch { return json({ error: 'bad_link' }, 422); }
    const token = link.searchParams.get('invite') || '';
    const owner = token && (await env.REVIEW_DATA.get(`invite:${await sha256(token)}`));
    if (link.origin !== url.origin || link.pathname !== '/' || owner !== reviewer.id || reviewer.revokedAt) return json({ error: 'bad_link' }, 422);
    const first = reviewer.name.split(' ')[0];
    const sent = await sendMail(env, {
      to: reviewer.email,
      subject: 'Your website preview is ready',
      text: `Hi ${first},\n\nYour website preview is ready. This link is just for you, no login needed:\n\n${link.href}\n\nTap Review in the bottom corner, then drop a pin, circle something or draw on the page and type what you'd change. Press Send feedback when you're done.\n\nThanks,\nLiam\nFloyd Creative`,
      html: `<div style="font:16px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1d2a33;max-width:520px">
<p>Hi ${esc(first)},</p>
<p>Your website preview is ready. This link is just for you, no login needed:</p>
<p><a href="${esc(link.href)}" style="display:inline-block;background:#3A6684;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Open my preview</a></p>
<p>Tap <b>Review</b> in the bottom corner, then drop a pin, circle something or draw on the page and type what you'd change. Press <b>Send feedback</b> when you're done.</p>
<p>Thanks,<br>Liam<br><span style="color:#5b6b76">Floyd Creative</span></p></div>`,
    });
    if (!sent.ok) return json({ error: 'send_failed', detail: sent.detail }, 502);
    return json({ ok: true, to: reviewer.email });
  }
  return json({ error: 'not_found' }, 404);
}

// ---- email (Resend) ------------------------------------------------------

function canEmail(env) { return Boolean(env.RESEND_API_KEY && env.MAIL_FROM); }

async function sendMail(env, { to, subject, text, html }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html, ...(env.NOTIFY_EMAIL ? { reply_to: env.NOTIFY_EMAIL } : {}) }),
  });
  if (res.ok) return { ok: true };
  const data = await res.json().catch(() => ({}));
  return { ok: false, detail: String(data.message || res.status).slice(0, 200) };
}

async function feedbackAlert(env, url, record) {
  if (!env.MAIL_FROM) return;
  const who = record.sentBy?.name || 'Someone';
  const page = String(record.page || '').replace(/^[^:]*:/, '') || '/';
  const lines = record.comments.slice(0, 20).map((c) => `- ${String(c.text || '(drawing, no text)').slice(0, 300)}`);
  const more = record.comments.length > 20 ? `\n...and ${record.comments.length - 20} more` : '';
  const admin = `${url.origin}/review/admin`;
  await sendMail(env, {
    to: env.NOTIFY_EMAIL,
    subject: `${who} sent ${record.comments.length} comment${record.comments.length === 1 ? '' : 's'} on ${url.host}`,
    text: `${who} pressed Send feedback on ${url.host}, page ${page}.\n\n${lines.join('\n')}${more}\n\nSee them in place: ${admin}`,
    html: `<div style="font:15px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1d2a33;max-width:560px">
<p><b>${esc(who)}</b> pressed Send feedback on ${esc(url.host)}, page ${esc(page)}.</p>
<ol>${record.comments.slice(0, 20).map((c) => `<li>${esc(String(c.text || '(drawing, no text)').slice(0, 300))}</li>`).join('')}</ol>${more ? `<p>${esc(more.trim())}</p>` : ''}
<p><a href="${esc(admin)}">Open the preview admin</a> and tap "See all comments on the site".</p></div>`,
  });
}

// Each Send carries the sender's whole page, so later sends repeat earlier
// comments. Keep the newest copy of each comment.
async function latestComments(env) {
  const byId = new Map();
  for (const k of await listKeys(env, 'send:')) {
    const send = await env.REVIEW_DATA.get(k.name, 'json');
    for (const c of send?.comments || []) if (c && typeof c.id === 'string') byId.set(`${send.sentBy?.id || ''}|${c.id}`, c);
  }
  return [...byId.values()];
}

function inlineJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

async function newInvite(env, url, reviewer) {
  const token = randomToken(24);
  await env.REVIEW_DATA.put(`invite:${await sha256(token)}`, reviewer.id, { metadata: { reviewer: reviewer.id } });
  return `${url.origin}/?invite=${token}`;
}

async function dropInvites(env, reviewerId) {
  for (const k of await listKeys(env, 'invite:')) if (k.metadata?.reviewer === reviewerId) await env.REVIEW_DATA.delete(k.name);
}

async function getReviewer(env, id) {
  return /^rvr_[A-Za-z0-9_-]{1,40}$/.test(id) ? env.REVIEW_DATA.get(`reviewer:${id}`, 'json') : null;
}

async function listKeys(env, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await env.REVIEW_DATA.list({ prefix, cursor });
    keys.push(...page.keys);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return keys;
}

function adminAsset(body, type) {
  return new Response(body, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}

// ---- helpers --------------------------------------------------------------

function randomToken(bytes) { return b64url(crypto.getRandomValues(new Uint8Array(bytes))); }
function b64url(bytes) { return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function sha256(s) { return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))); }

function safeEqual(a, b) {
  const x = enc.encode(String(a ?? '')), y = enc.encode(String(b ?? ''));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function cookie(request, name) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function bearer(request) {
  const h = request.headers.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

// Only same-site paths, so the form can't bounce people elsewhere.
function safePath(value) {
  const s = String(value || '/');
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') ? s : '/';
}

function privateHeaders(response) {
  const r = new Response(response.body, response);
  r.headers.set('X-Robots-Tag', 'noindex, nofollow');
  r.headers.set('Cache-Control', 'private, no-store');
  r.headers.set('Referrer-Policy', 'no-referrer');
  return r;
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

function text(body, status) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function gatePage(env, url, message, status) {
  const next = esc(safePath(url.pathname + url.search));
  const form = env.REVIEW_KEY
    ? `<form method="post" action="/review/enter">
<input type="hidden" name="next" value="${next}">
<label for="key">Password</label>
<input id="key" name="key" type="password" autocomplete="current-password" required autofocus>
<button type="submit">Open the preview</button>
</form>`
    : '';
  const intro = env.REVIEW_KEY
    ? 'This preview is private. Use the link from my email, or type the password from it here.'
    : 'This preview is private. Open it with the personal link from my email.';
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
<p>${intro}</p>
${message ? `<p class="msg" role="alert">${esc(message)}</p>` : ''}
${form}
</main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' } });
}
