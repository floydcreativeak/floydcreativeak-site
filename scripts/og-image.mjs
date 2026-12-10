// Makes public/og.png, the 1200 x 630 picture shown when the site is shared.
// Run after changing the logo or tagline: node scripts/og-image.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/data/logo.ts'), 'utf8');
const paths = [...src.matchAll(/'(M [^']+)'/g)].map((m) => m[1]);
const mark = paths.pop();
const font = readFileSync(join(root, 'public/fonts/montserrat-var.woff2')).toString('base64');

const html = `<!doctype html><html><head><style>
@font-face { font-family: M; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }
html, body { margin: 0; width: 1200px; height: 630px; }
body { background: #F3F0E8; color: #1E2D3A; display: grid; place-items: center; font-family: M, sans-serif; position: relative; overflow: hidden; }
.wrap { display: grid; justify-items: center; gap: 36px; }
svg { width: 640px; height: auto; display: block; }
p { margin: 0; font-size: 44px; font-weight: 600; letter-spacing: -0.01em; }
.bar { position: absolute; left: 0; right: 0; bottom: 0; height: 18px; background: #3A6684; }
</style></head><body>
<div class="wrap">
  <svg viewBox="0 0 452 286" aria-hidden="true">
    ${paths.map((d) => `<path d="${d}" fill="#1E2D3A"/>`).join('')}
    <path d="${mark}" fill="#3A6684"/>
  </svg>
  <p>Websites built in Kenai, Alaska</p>
</div>
<div class="bar"></div>
</body></html>`;

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, 'public/og.png') });
await browser.close();
console.log('Wrote public/og.png');
