# Private review preview

A private copy of the site where clients review it by clicking, drawing and
commenting. No accounts for the client: each person opens their own invite
link, and their name goes on every comment they leave. A shared password is
optional, for anyone you didn't invite by name.

How it fits together:

- `npm run build:review` builds the site into `dist-review/` with the review
  toolbar (`src/components/ReviewLayer.astro`) and every page set to noindex.
  The normal `npm run build` and the live site never include the toolbar.
- `preview/worker.js` is a Cloudflare Worker that serves `dist-review/`,
  lets in only invited people (or the shared password), and stores each
  "Send feedback" in Cloudflare KV with the sender's verified name.
- `/review/admin` on the preview is a web page for you: sign in with
  `ADMIN_KEY` to add reviewers, copy or email their links, remove access and
  read feedback. Works on a phone. (`npm run reviewer` does the same from a terminal.)
- Pushing to the `preview` branch deploys it (`.github/workflows/preview.yml`).
- `npm run feedback` downloads what clients sent into `review-feedback/`.

Everything here runs on Cloudflare's free plan.

## One-time setup (about 20 minutes)

1. **Cloudflare account.** Sign up free at dash.cloudflare.com. Note the
   Account ID (Workers & Pages, right-hand side).
2. **API token.** My Profile > API Tokens > Create Token > "Edit Cloudflare
   Workers" template. Add Account > Workers KV Storage > Edit too. Copy it.
3. **GitHub secrets.** In the repo: Settings > Secrets and variables > Actions.
   Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. **Storage.** Workers & Pages > KV > Create namespace, name it
   `floydcreativeak-review`. Paste its ID into `preview/wrangler.jsonc`
   in place of `REPLACE_WITH_KV_ID` (an ID, not a secret).
5. **First deploy.** Push to the `preview` branch. The Action publishes the
   Worker at `floydcreativeak-preview.<your-subdomain>.workers.dev`.
6. **Keys.** Workers & Pages > floydcreativeak-preview > Settings >
   Variables and Secrets. Add as **Secrets**:
   - `ADMIN_KEY` (required): a long random string, only for you. It adds
     reviewers and reads feedback. Keep it in your password manager.
   - `REVIEW_KEY` (optional): a shared password, e.g. `spruce-kayak-river-4821`.
     Leave it out if everyone gets a named link.
   Until `ADMIN_KEY` exists the preview shows "not set up yet".
7. **Optional own address.** Once floydcreativeak.com's DNS is on Cloudflare,
   uncomment `routes` in `wrangler.jsonc` and push again.

## Each review round

1. Push the work to the `preview` branch.
2. Add each person who should review (set `PREVIEW_URL` and
   `REVIEW_ADMIN_KEY` first, or ask Claude to):
   `npm run reviewer -- add "Jane Smith" jane@example.com`
   It prints Jane's personal link. Email it to her.
3. She clicks Review, drops pins, circles or draws, types a note, and presses
   Send feedback. She is never asked for her name.
4. `npm run feedback` saves everything sent into `review-feedback/`, one file
   per send, with who sent it. Claude turns that into a change list.
5. Someone shouldn't have access any more: `npm run reviewer -- revoke <id>`.
   Lost link: `npm run reviewer -- reissue <id>`.
6. After sign-off, change `ADMIN_KEY` to sign everyone out at once.

## How safe it is

- The whole site, including the toolbar script, returns a "private preview"
  page until someone signs in. Search engines are told not to index it.
- Invite links are random 32-character tokens. Only a hash of each is stored,
  and the token is removed from the address bar right after it is checked.
- The cookie is signed, HttpOnly and Secure, and is checked against the
  reviewer list on every request, so a revoke works straight away.
- The name on a named reviewer's feedback comes from the server, not the browser.
- A forwarded link still works for whoever gets it, under the original
  person's name. That's the trade-off for no logins: revoke and reissue if it
  happens. For named people only, put Cloudflare Access (free up to 50 users,
  emails a one-time code) in front instead.

## Test it locally

```sh
npm run build:review
cd preview
printf 'REVIEW_KEY=test-key\nADMIN_KEY=admin-key\n' > .dev.vars
npx wrangler dev
# in another terminal, from the repo root:
PREVIEW_URL=http://localhost:8787 REVIEW_ADMIN_KEY=admin-key npm run reviewer -- add "Test Person"
```

Open the link it prints, or `http://localhost:8787/?key=test-key`.
