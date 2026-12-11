# Private review preview

A password-protected copy of the site where clients review it by clicking,
drawing and commenting. No accounts for the client: they open an invite link,
or type the password from your email.

How it fits together:

- `npm run build:review` builds the site into `dist-review/` with the review
  toolbar (`src/components/ReviewLayer.astro`) and every page set to noindex.
  The normal `npm run build` and the live site never include the toolbar.
- `preview/worker.js` is a Cloudflare Worker that serves `dist-review/`,
  locks it behind the password, and stores each "Send feedback" in Cloudflare KV.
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
4. **Feedback storage.** Workers & Pages > KV > Create namespace, name it
   `floydcreativeak-feedback`. Paste its ID into `preview/wrangler.jsonc`
   in place of `REPLACE_WITH_KV_ID` (an ID, not a secret).
5. **First deploy.** Push to the `preview` branch. The Action publishes the
   Worker at `floydcreativeak-preview.<your-subdomain>.workers.dev`.
6. **Passwords.** Workers & Pages > floydcreativeak-preview > Settings >
   Variables and Secrets. Add two **Secrets**:
   - `REVIEW_KEY`: what clients use, e.g. `spruce-kayak-river-4821`
     (four random words or more).
   - `ADMIN_KEY`: a different long random string, only for you.
   Until `REVIEW_KEY` exists the preview shows "not set up yet".
7. **Optional own address.** Once floydcreativeak.com's DNS is on Cloudflare,
   uncomment `routes` in `wrangler.jsonc` and push again.

## Each review round

1. Push the work to the `preview` branch.
2. Email the client the invite link `https://<preview address>/?key=<REVIEW_KEY>`
   and the password on its own line, in case the link gets mangled.
3. The client clicks Review, drops pins, circles or draws, types a note, and
   presses Send feedback.
4. Run `PREVIEW_URL=https://<preview address> REVIEW_ADMIN_KEY=<ADMIN_KEY> npm run feedback`,
   or ask Claude to, and have Claude turn `review-feedback/` into a change list.
5. To lock the preview after sign-off, change `REVIEW_KEY`. Every saved
   session stops working at once.

## How safe it is

- The whole site, including the toolbar script, returns a password page until
  the key matches. Search engines are told not to index it.
- The cookie stores a hash of the key, not the key, and is HttpOnly and Secure.
  The invite key is removed from the address bar right after it is checked.
- Feedback can only be sent by someone who got in, and only read with `ADMIN_KEY`.
- Anyone the client forwards the link to can get in. That's the trade-off for
  no logins. If a client needs named people only, put Cloudflare Access
  (free up to 50 users, emails a one-time code) in front instead.

## Test it locally

```sh
npm run build:review
cd preview
printf 'REVIEW_KEY=test-key\nADMIN_KEY=admin-key\n' > .dev.vars
npx wrangler dev
```

Open `http://localhost:8787/?key=test-key`.
