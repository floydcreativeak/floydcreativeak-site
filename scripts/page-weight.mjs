// After the build, removes unused images, then measures two numbers for the footer:
//   page weight: what a first visit to the home page downloads (HTML, CSS,
//     JS and fonts gzip-compressed as served, plus the largest photo variant)
//   site weight: every file in the built site, compressed the same way
// and writes both into the built HTML.
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, relative } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const htmlPath = join(dist, 'index.html');
let html = readFileSync(htmlPath, 'utf8');

// Drop built images the page never references (e.g. extra images uploaded for
// a website project, which only branding projects show).
import { unlinkSync } from 'node:fs';
{
  const dir = join(dist, '_astro');
  const referenced = (f) => html.includes(`/_astro/${f}`) || html.includes(`/_astro/${encodeURI(f)}`);
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) {
      if (/\.(png|jpe?g|webp|avif|gif|svg)$/i.test(f) && !referenced(f)) unlinkSync(join(dir, f));
    }
  }
}

const TEXT = /\.(html|js|css|svg|json|txt|xml)$/;
const served = (file, buf = readFileSync(file)) => (TEXT.test(file) ? gzipSync(buf, { level: 9 }).length : buf.length);

// Page weight
let page = served(htmlPath);
const seen = new Set();
const refs = [...html.matchAll(/(?:src|href)="(\/[^"#?]+)"/g)].map((m) => m[1]).filter((r) => !/\.(webp|jpe?g|png|avif|gif)$/i.test(r));
const fonts = [...html.matchAll(/url\((?:'|")?(\/fonts\/[^'")]+)/g)].map((m) => m[1]);
// Photos: the largest variant of each <img>, except project images (marked
// data-deferred), which load only when someone scrolls to Work or opens one.
const images = [...html.matchAll(/<img\b[^>]*>/g)]
  .map((m) => m[0])
  .filter((tag) => !/\sdata-deferred\b/.test(tag))
  .flatMap((tag) => { const s = tag.match(/srcset="([^"]+)"/); return s ? [s[1].split(',').map((c) => c.trim().split(/\s+/)[0]).at(-1)] : []; });
for (const ref of [...refs, ...fonts, ...images]) {
  if (seen.has(ref)) continue;
  seen.add(ref);
  const file = join(dist, ref);
  if (existsSync(file) && !statSync(file).isDirectory()) page += served(file);
}

// Site weight: every file the site is made of.
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk(dist).filter((f) => relative(dist, f) !== 'CNAME');
const site = files.reduce((s, f) => s + served(f), 0);

const kb = (n) => Math.ceil(n / 1024);
html = html.replace('%%PAGE_WEIGHT%%', String(kb(page))).replace('%%SITE_WEIGHT%%', String(kb(site)));
writeFileSync(htmlPath, html);
console.log(`page-weight: first visit ${kb(page)} KB, whole site ${kb(site)} KB (${files.length} files)`);
