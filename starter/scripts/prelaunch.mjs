// Pre-launch checks on the built site. Run `npm run build` first, then
// `npm run check:launch`. Add `--external` to also test outside links (slower).
//
// FAIL = fix before launch. WARN = look at it, it may be fine.
// Doesn't replace a look on real phones or a Lighthouse run in Chrome.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const checkExternal = process.argv.includes('--external');
const results = [];
const fail = (where, msg) => results.push(['FAIL', where, msg]);
const warn = (where, msg) => results.push(['WARN', where, msg]);

if (!existsSync(dist)) {
  console.error('No dist/ folder. Run `npm run build` first.');
  process.exit(1);
}

// ---------- Site details ----------
const site = JSON.parse(readFileSync(join(root, 'src/data/site.json'), 'utf8'));
const S = 'site.json';
if (!site.name || site.name === 'Business Name') fail(S, 'Business name is still the placeholder.');
if (!site.url || /example\.com/.test(site.url)) fail(S, 'url is still example.com. Set the live address, e.g. https://business.com');
if (!site.description || /^One sentence/.test(site.description)) fail(S, 'Description is still the placeholder.');
if (!site.formKey) warn(S, 'No Web3Forms key, so the contact form will not send. Ignore if the site has no form.');
if (!site.phone && !site.email) warn(S, 'No phone or email.');
if (site.captcha) warn(S, 'Captcha is on. Make sure hCaptcha is also enabled under Block Spam in Web3Forms, or every message will fail.');

const cname = join(root, 'public/CNAME');
if (!existsSync(cname)) warn('public/CNAME', 'Missing. Needed for a custom domain on GitHub Pages: one line, e.g. business.com');
else if (site.url && !site.url.includes(readFileSync(cname, 'utf8').trim())) fail('public/CNAME', `Doesn't match site.url (${site.url}).`);

const fav = join(root, 'public/favicon.svg');
if (existsSync(fav) && readFileSync(fav, 'utf8').includes('Placeholder')) fail('public/favicon.svg', 'Still the grey placeholder.');

// ---------- Built files ----------
const files = [];
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  statSync(p).isDirectory() ? walk(p) : files.push(p);
});
walk(dist);
const html = files.filter((f) => f.endsWith('.html'));
const exists = (urlPath) => {
  const clean = decodeURI(urlPath.split(/[?#]/)[0]);
  const p = join(dist, clean);
  return existsSync(p) && statSync(p).isFile()
    || existsSync(join(p, 'index.html'))
    || existsSync(p + '.html');
};

if (!existsSync(join(dist, 'sitemap-index.xml'))) fail('dist', 'No sitemap-index.xml. Is @astrojs/sitemap in astro.config.mjs?');
if (!existsSync(join(dist, 'robots.txt'))) warn('dist', 'No robots.txt.');
if (!existsSync(join(dist, '404.html'))) warn('dist', 'No 404 page.');

const titles = new Map();
const descriptions = new Map();
const external = new Set();
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(2).find((v) => v !== undefined);
const text = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

for (const file of html) {
  const where = '/' + relative(dist, file).replace(/index\.html$/, '').replace(/\.html$/, '');
  const src = readFileSync(file, 'utf8');
  const is404 = /404\.html$/.test(file);
  const noindex = /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(src);

  if (!/<html[^>]+lang=/i.test(src)) fail(where, 'No lang attribute on <html>.');

  const title = text(src.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  if (!title) fail(where, 'No <title>.');
  else if (!is404 && !noindex) {
    if (titles.has(title)) fail(where, `Same title as ${titles.get(title)}: "${title}"`);
    titles.set(title, where);
    if (title.length > 65) warn(where, `Title is ${title.length} characters; Google cuts off around 60.`);
  }

  const desc = src.match(/<meta[^>]+name=["']description["'][^>]*>/i)?.[0];
  const descText = desc ? attr(desc, 'content') ?? '' : '';
  if (!descText) fail(where, 'No meta description.');
  else if (!is404 && !noindex) {
    if (descriptions.has(descText)) warn(where, `Same description as ${descriptions.get(descText)}.`);
    descriptions.set(descText, where);
    if (descText.length > 160) warn(where, `Description is ${descText.length} characters; aim for under 160.`);
  }

  if (!is404 && !/<meta[^>]+property=["']og:image["']/i.test(src)) warn(where, 'No social share image (og:image).');

  const h1s = src.match(/<h1[\s>]/gi)?.length ?? 0;
  if (h1s !== 1) fail(where, `Has ${h1s} <h1> headings; each page needs exactly one.`);
  const levels = [...src.matchAll(/<h([1-6])[\s>]/gi)].map((m) => +m[1]);
  levels.forEach((l, i) => { if (i && l > levels[i - 1] + 1) warn(where, `Heading jumps from h${levels[i - 1]} to h${l}.`); });

  if (!/id=["']main["']/.test(src)) warn(where, 'No element with id="main" for the skip link.');

  for (const [tag] of src.matchAll(/<img\b[^>]*>/gi)) {
    const alt = attr(tag, 'alt');
    const name = attr(tag, 'src') ?? '';
    if (alt === undefined) fail(where, `Image with no alt text: ${name}`);
    else if (/\.(jpe?g|png|webp|avif)/i.test(alt) || /^(image|photo|picture|img)$/i.test(alt)) warn(where, `Alt text doesn't describe the image: "${alt}"`);
  }

  for (const [tag] of src.matchAll(/<(input|textarea|select)\b[^>]*>/gi)) {
    if (/type=["']?(hidden|submit|button|checkbox)/i.test(tag) && /botcheck|hidden|submit|button/i.test(tag)) continue;
    const id = attr(tag, 'id');
    const labelled = attr(tag, 'aria-label') || attr(tag, 'aria-labelledby') || (id && new RegExp(`<label[^>]+for=["']${id}["']`).test(src));
    if (!labelled) fail(where, `Form field with no label: ${tag.slice(0, 60)}…`);
  }

  for (const m of src.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(m[1]); } catch { fail(where, 'Structured data (JSON-LD) is not valid JSON.'); }
  }

  const body = text(src.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ''));
  for (const [re, label] of [[/lorem ipsum/i, 'lorem ipsum'], [/\bTODO\b|\bTBD\b/, 'TODO/TBD'], [/\[(?:business|name|phone|email|address|placeholder)[^\]]*\]/i, 'a [bracketed] placeholder'], [/Business Name/, '"Business Name"']]) {
    if (re.test(body)) fail(where, `Page text still has ${label}.`);
  }

  for (const [tag] of src.matchAll(/<a\b[^>]*>/gi)) {
    const href = attr(tag, 'href');
    if (!href) { warn(where, `Link with no href: ${tag.slice(0, 60)}`); continue; }
    if (/^(mailto:|tel:|sms:|#|javascript:)/i.test(href)) {
      if (/^tel:/i.test(href) && !/^tel:\+?[\d-]+$/.test(href)) warn(where, `Phone link may not dial: ${href}`);
      if (href.startsWith('#') && href.length > 1 && !new RegExp(`id=["']${href.slice(1)}["']`).test(src)) fail(where, `Link to ${href}, but nothing on the page has that id.`);
      continue;
    }
    if (/^https?:\/\//i.test(href)) {
      const u = new URL(href);
      if (site.url && u.host === new URL(site.url).host) { if (!exists(u.pathname)) fail(where, `Broken link: ${href}`); }
      else external.add(href);
      if (/target=["']_blank/.test(tag) && !/rel=["'][^"']*noopener/.test(tag)) warn(where, `Opens a new tab without rel="noopener": ${href}`);
      continue;
    }
    const path = href.startsWith('/') ? href : join(dirname('/' + relative(dist, file)), href);
    if (!exists(path)) fail(where, `Broken link: ${href}`);
  }

  for (const [, ref] of src.matchAll(/<(?:link|script|img|source|video|audio|iframe)\b[^>]*?\s(?:src|href)=["'](\/[^"'#?]+)/gi)) {
    if (!exists(ref)) fail(where, `Missing file: ${ref}`);
  }

  // What a first visit downloads: the page plus same-site CSS, JS and images it references.
  let bytes = gzipSync(src).length;
  const seen = new Set();
  for (const [, ref] of src.matchAll(/\s(?:src|href)=["'](\/[^"'#?]+\.(?:css|js|woff2|jpe?g|png|webp|avif|svg))/g)) {
    if (seen.has(ref) || !exists(ref)) continue;
    seen.add(ref);
    const buf = readFileSync(join(dist, ref));
    bytes += /\.(css|js|svg)$/.test(ref) ? gzipSync(buf).length : buf.length;
  }
  if (bytes > 1_000_000) fail(where, `First visit downloads about ${(bytes / 1e6).toFixed(1)} MB. Shrink images.`);
  else if (bytes > 500_000) warn(where, `First visit downloads about ${Math.round(bytes / 1000)} KB. Under 500 KB is a good target.`);
}

for (const f of files) {
  const size = statSync(f).size;
  if (/\.(jpe?g|png|webp|avif|gif)$/i.test(f) && size > 400_000) warn('/' + relative(dist, f), `Image is ${Math.round(size / 1000)} KB. Over 400 KB slows phones down.`);
}

if (checkExternal && external.size) {
  console.log(`Checking ${external.size} outside links…`);
  await Promise.all([...external].map(async (href) => {
    try {
      let res = await fetch(href, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(10000) });
      if (res.status === 405 || res.status === 403) res = await fetch(href, { redirect: 'follow', signal: AbortSignal.timeout(10000) });
      if (res.status >= 400) fail('outside link', `${href} returned ${res.status}.`);
    } catch (e) {
      warn('outside link', `${href} could not be reached (${e.name === 'TimeoutError' ? 'timed out' : e.message}).`);
    }
  }));
} else if (external.size) {
  console.log(`${external.size} outside links not checked. Run with --external to check them.`);
}

// ---------- Report ----------
const fails = results.filter((r) => r[0] === 'FAIL');
const warns = results.filter((r) => r[0] === 'WARN');
for (const [level, where, msg] of [...fails, ...warns]) console.log(`${level}  ${where.padEnd(18)} ${msg}`);
console.log(`\n${html.length} pages checked: ${fails.length} to fix, ${warns.length} to look at.`);
console.log('Still to do by hand: Lighthouse in Chrome (mobile), keyboard-only run-through, a real phone, and a test form send.');
process.exit(fails.length ? 1 : 0);
