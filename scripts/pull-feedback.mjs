// Downloads everything clients sent from the review preview and saves it as
// one file per send in review-feedback/. Claude reads these to make the change list.
//
//   PREVIEW_URL=https://<your preview address> REVIEW_ADMIN_KEY=<ADMIN_KEY> npm run feedback
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const base = process.env.PREVIEW_URL;
const key = process.env.REVIEW_ADMIN_KEY;
if (!base || !key) {
  console.error('Set PREVIEW_URL and REVIEW_ADMIN_KEY first.');
  process.exit(1);
}
const res = await fetch(new URL('/review/feedback', base), { headers: { Authorization: `Bearer ${key}` } });
if (!res.ok) {
  console.error(`Could not fetch feedback: HTTP ${res.status}`);
  process.exit(1);
}
const { sends } = await res.json();
mkdirSync('review-feedback', { recursive: true });
let added = 0;
for (const s of sends) {
  const file = `review-feedback/${s.id.replace(/[:.]/g, '-')}.json`;
  if (existsSync(file)) continue;
  writeFileSync(file, JSON.stringify(s.data, null, 2) + '\n');
  added++;
}
const total = sends.reduce((n, s) => n + (s.count || 0), 0);
const people = [...new Set(sends.map((s) => s.by).filter(Boolean))].join(', ');
console.log(`${sends.length} sends, ${total} comments${people ? ` from ${people}` : ''}. ${added} new file(s) in review-feedback/.`);
