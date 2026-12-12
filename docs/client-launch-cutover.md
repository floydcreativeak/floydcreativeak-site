# Client launch cutover

Client sites are built in my accounts and move into the client's own accounts at launch, once the final payment is in. After cutover the client owns everything and I stay on as a collaborator (care plan) or leave (pay-as-you-go).

No prices or client details go in this repo. Log each client in the private tracker.

## Before the launch call

- [ ] Final invoice paid.
- [ ] Client has signed off on the preview.
- [ ] `npm run build` and `npm run check:launch` pass, and the preview is current.
- [ ] Client knows who controls their domain registrar, and can log in to it.
- [ ] Note the domain's existing DNS records, especially email (MX, SPF, DKIM, DMARC). Screenshot them.
- [ ] Web3Forms key is in the client's name and the test message reached them.

## On the launch call (about 20 minutes, screen-share)

The client types every password. I never hold one.

- [ ] Client creates a GitHub account with their business email. Two-step login on.
- [ ] Client creates a Cloudflare account with the same email. Two-step login on.
- [ ] Client adds me: GitHub collaborator on the repo (after transfer), Cloudflare member with access to Workers and DNS.
- [ ] Client adds their domain to Cloudflare, or transfers it to Cloudflare Registrar, and updates the nameservers at their registrar if needed.

## Cutover

- [ ] Transfer the repo from my account to theirs: repo **Settings → Danger zone → Transfer ownership**. History, issues and Actions come with it. Keep it private.
- [ ] Accept the collaborator invite on the transferred repo.
- [ ] In their Cloudflare account, go to **Workers & Pages → Create → Import a repository**, connect their GitHub through Cloudflare's GitHub app (only that one repo), and pick the transferred repo. Settings: Worker name exactly as `name` in `wrangler.jsonc` (or the build fails), build command `npm run build`, deploy command `npx wrangler deploy`, production branch `main`. Cloudflare then builds and deploys on every push to `main`. No API token or GitHub secrets are needed.
- [ ] While they're signed in to GitHub, the client also approves the Claude GitHub app on that repo (needed for care-plan changes).
- [ ] Once the domain shows Active in their Cloudflare: in `wrangler.jsonc`, uncomment `routes` (the starter already has the domain and `www` filled in) and set `workers_dev` to `false`. Push and confirm the build succeeds. The deploy attaches both addresses with certificates, and `worker.js` sends `www` to the bare domain.
- [ ] Check DNS: email records unchanged (grey cloud), and the domain and `www` now show as Worker custom domains.
- [ ] Migrations: test the top old addresses in `public/_redirects` and keep the old host running for two weeks.
- [ ] Open the live domain on a phone and a computer, with and without `www`. Send a real form message.
- [ ] Reconnect Pages CMS: client signs in at app.pagescms.org with their GitHub and opens the repo. Make one small edit together.
- [ ] Add the domain to Google Search Console and submit the sitemap.

## Handoff

- [ ] Fill in the client handbook (`handouts/print/pdf/client-handbook.pdf`), section 05 "Your accounts": login emails and renewal dates, never passwords. This is the client's "website keys" sheet.
- [ ] Care plan: send the sign-up link for billing and terms. Pay-as-you-go: confirm the hourly arrangement in writing.
- [ ] Log the client, domain, renewal date and plan in floyd-studio, `clients/<slug>/status.md`.
- [ ] Add the transferred repo (its new owner/name) under Project settings so Claude sessions can reach it.

## Clean up my side

- [ ] Delete the preview Worker, its GitHub connection and any preview DNS record from my Cloudflare account.
- [ ] Remove any client secrets or keys from my machine.
- [ ] Pay-as-you-go clients: ask whether they want me kept on as a collaborator. If not, they remove me.

## If a client later leaves the care plan

- [ ] Send an updated accounts page from the handbook.
- [ ] They remove my GitHub and Cloudflare access, or I stay on as pay-as-you-go.
- [ ] Nothing moves and the site stays online.

## Fallback: client won't create accounts

Only on the care plan. The repo moves to the `floydcreativeak` GitHub org instead of the client's account, and the site stays in my Cloudflare account. The domain and Web3Forms key are still in the client's name. If they leave, run the cutover above at that point.
