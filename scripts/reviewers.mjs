// Manage who can open the review preview. Each person gets a personal link;
// their name goes on every comment they leave.
//
//   npm run reviewer -- list
//   npm run reviewer -- add "Jane Smith" jane@example.com
//   npm run reviewer -- revoke <id>      (that person can't get in any more)
//   npm run reviewer -- reissue <id>     (new link; the old one stops working)
//
// Needs PREVIEW_URL and REVIEW_ADMIN_KEY in the environment.
const base = process.env.PREVIEW_URL;
const key = process.env.REVIEW_ADMIN_KEY;
if (!base || !key) {
  console.error('Set PREVIEW_URL and REVIEW_ADMIN_KEY first.');
  process.exit(1);
}
const [cmd, a, b] = process.argv.slice(2);

async function call(method, path, body) {
  const res = await fetch(new URL(path, base), {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Failed (HTTP ${res.status}): ${data.error || 'unknown error'}`);
    process.exit(1);
  }
  return data;
}

if (cmd === 'list') {
  const { reviewers } = await call('GET', '/review/admin/reviewers');
  if (!reviewers.length) console.log('No reviewers yet.');
  for (const r of reviewers) console.log(`${r.id}  ${r.name}${r.email ? ` <${r.email}>` : ''}${r.revokedAt ? '  (revoked)' : ''}`);
} else if (cmd === 'add' && a) {
  const { reviewer, inviteUrl } = await call('POST', '/review/admin/reviewers', { name: a, email: b || '' });
  console.log(`Added ${reviewer.name} (${reviewer.id})\nTheir link: ${inviteUrl}`);
} else if ((cmd === 'revoke' || cmd === 'reissue') && a) {
  const { reviewer, inviteUrl } = await call('POST', `/review/admin/reviewers/${encodeURIComponent(a)}/${cmd}`);
  console.log(cmd === 'revoke' ? `${reviewer.name} can no longer open the preview.` : `New link for ${reviewer.name}: ${inviteUrl}`);
} else {
  console.error('Usage: npm run reviewer -- list | add "Name" [email] | revoke <id> | reissue <id>');
  process.exit(1);
}
