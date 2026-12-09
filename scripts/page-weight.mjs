// After the build, totals what a first visit to the home page downloads
// (HTML, CSS, JS and fonts gzip-compressed as served, plus the largest
// photo variant) and writes the figure into the footer.
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const htmlPath = join(dist, 'index.html');
let html = readFileSync(htmlPath, 'utf8');

const gz = (buf) => gzipSync(buf, { level: 9 }).length;
let total = gz(Buffer.from(html));
const seen = new Set();

const refs = [...html.matchAll(/(?:src|href)="(\/[^"#?]+)"/g)].map((m) => m[1]);
const fonts = [...html.matchAll(/url\((?:'|")?(\/fonts\/[^'")]+)/g)].map((m) => m[1]);
const images = new Map();
for (const m of html.matchAll(/srcset="([^"]+)"/g)) {
  const candidates = m[1].split(',').map((c) => c.trim().split(/\s+/)[0]);
  const largest = candidates.at(-1);
  images.set(m[1], largest);
}

for (const ref of [...refs, ...fonts, ...images.values()]) {
  if (seen.has(ref)) continue;
  seen.add(ref);
  const file = join(dist, ref);
  if (!existsSync(file) || statSync(file).isDirectory()) continue;
  const buf = readFileSync(file);
  total += /\.(js|css|svg|html)$/.test(ref) ? gz(buf) : buf.length;
}

const kb = Math.ceil(total / 1024);
html = html.replace('%%PAGE_WEIGHT%%', String(kb));
writeFileSync(htmlPath, html);
console.log(`page-weight: ${kb} KB across ${seen.size + 1} files`);
