// Builds the print pieces in src/ into PDFs in pdf/, plus the running-costs one-pager.
// Run from the repo root: node handouts/print/build.mjs
// Each src/*.html file sets its own @page size (trim size plus bleed where it has one).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'src');
const out = join(here, 'pdf');
mkdirSync(out, { recursive: true });

// Logo paths from the website, so print and web always match.
const logoTs = readFileSync(join(here, '../../src/data/logo.ts'), 'utf8');
const paths = [...logoTs.matchAll(/'(M [^']+)'/g)].map((m) => m[1]);
const mark = paths.at(-1);
const letters = paths.slice(0, -1);

const logo = (ink, accent, cls = 'logo') =>
  `<svg class="${cls}" viewBox="0 0 452 286" xmlns="http://www.w3.org/2000/svg">` +
  letters.map((d) => `<path d="${d}" fill="${ink}"/>`).join('') +
  `<path d="${mark}" fill="${accent}"/></svg>`;
// The mark alone, cropped to its own bounds.
const markSvg = (fill, cls = 'mark') =>
  `<svg class="${cls}" viewBox="150 2 152 218" xmlns="http://www.w3.org/2000/svg"><path d="${mark}" fill="${fill}"/></svg>`;
const qr = (file, cls = 'qr') =>
  readFileSync(join(src, file), 'utf8')
    .replace(/width="(\d+)" height="\1"/, (_, n) => `viewBox="0 0 ${n} ${n}" class="${cls}" shape-rendering="crispEdges"`)
    .replace(' class="segno"', '');

const tokens = {
  '{{LOGO}}': logo('#1E2D3A', '#3A6684'),
  '{{LOGO_LIGHT}}': logo('#F3F0E8', '#9DB8CC'),
  '{{MARK}}': markSvg('#3A6684'),
  '{{MARK_D}}': mark,
  '{{MARK_INK}}': markSvg('#1E2D3A'),
  '{{MARK_LIGHT}}': markSvg('#F3F0E8'),
  '{{QR}}': qr('qr.svg'),
  '{{QR_LIGHT}}': qr('qr-light.svg'),
};

import { writeQuestionnaireHtml } from './questionnaire.mjs';

// Prices stay out of the public repo. With prices.local.json (gitignored) present,
// priced copies of the pieces that use them are also written to local/ (gitignored).
// The copies in pdf/ always print the prices blank.
const blankPrices = { PRICE_HOURLY: '$', PRICE_MONTHLY: '$', PLAN_HOURS: '___ hours', REPLY_TIME: '___ business days' };
const pricesFile = join(here, 'prices.local.json');
const prices = existsSync(pricesFile) ? { ...blankPrices, ...JSON.parse(readFileSync(pricesFile, 'utf8')) } : null;
const fill = (html, values) => Object.entries(values).reduce((h, [k, v]) => h.split(`{{${k}}}`).join(v), html);
const localOut = join(here, 'local');

const only = process.argv[2];
// The printable questionnaire is generated from the same questions as /start/.
writeQuestionnaireHtml();
const files = readdirSync(src).filter((f) => f.endsWith('.html') && (!only || f.includes(only)));
const browser = await chromium.launch();
for (const f of files) {
  let html = readFileSync(join(src, f), 'utf8');
  for (const [k, v] of Object.entries(tokens)) html = html.split(k).join(v);
  // Write next to src so relative font and css paths still resolve.
  const page_path = join(src, `.${f}`);
  const priced = html.includes('{{PRICE_');
  writeFileSync(page_path, fill(html, blankPrices));
  const page = await browser.newPage();
  await page.goto('file://' + page_path);
  await page.evaluate(() => document.fonts.ready);
  const name = f.replace('.html', '.pdf');
  // Long documents get page numbers in the footer.
  const titles = { 'client-questionnaire.html': 'New website questionnaire', 'client-handbook.html': 'Your website handbook' };
  const footer = titles[f]
    ? { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: `<div style="width:100%;font:7pt monospace;color:#55616B;padding:0 0.65in;display:flex;justify-content:space-between"><span>Floyd Creative \u00b7 ${titles[f]}</span><span><span class="pageNumber"></span> of <span class="totalPages"></span></span></div>` }
    : {};
  await page.pdf({ path: join(out, name), printBackground: true, preferCSSPageSize: true, ...footer });
  if (priced && prices) {
    mkdirSync(localOut, { recursive: true });
    writeFileSync(page_path, fill(html, prices));
    await page.reload();
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({ path: join(localOut, name), printBackground: true, preferCSSPageSize: true, ...footer });
    console.log('built local/' + name, '(with prices)');
  }
  await page.close();
  rmSync(page_path);
  console.log('built', name);
}
// The running-costs one-pager lives one folder up and has its logo inline.
if (!only || 'running-costs'.includes(only)) {
  const page = await browser.newPage();
  await page.goto('file://' + join(here, '../running-costs.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: join(here, '../Floyd-Creative-Website-Running-Costs.pdf'), printBackground: true, preferCSSPageSize: true });
  await page.close();
  console.log('built Floyd-Creative-Website-Running-Costs.pdf');
}
await browser.close();
