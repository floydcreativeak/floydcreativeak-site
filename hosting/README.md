# Moving the live site from GitHub Pages to Cloudflare

Why: one platform for the site and the client previews, and the repo can go
private (free GitHub Pages needs a public repo).

1. **Test copy (now).** Every push to `main` also deploys the site to a
   Cloudflare Worker at https://next.floydcreativeak.com. The live domain
   is untouched. Compare the two.
2. **The swap (no downtime).** `hosting/wrangler.jsonc` routes
   `floydcreativeak.com/*` and `www.floydcreativeak.com/*` to the Worker.
   Routes only see traffic that passes through Cloudflare, so nothing changes
   until, in Cloudflare DNS, the four `@` A records and the `www` CNAME are
   switched from DNS only (grey) to **Proxied (orange)**. That switch is
   instant and the record values stay as they are. Mail records (MX, TXT,
   `sig1._domainkey`) stay grey. To undo: switch those five back to grey.
3. **Clean up.** Remove `.github/workflows/deploy.yml` and `public/CNAME`,
   turn off Pages in the repo settings, then make the repo private.
