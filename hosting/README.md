# Moving the live site from GitHub Pages to Cloudflare

Why: one platform for the site and the client previews, and the repo can go
private (free GitHub Pages needs a public repo).

1. **Test copy (now).** Every push to `main` also deploys the site to a
   Cloudflare Worker at https://next.floydcreativeak.com. The live domain
   is untouched. Compare the two.
2. **The swap.** In Cloudflare DNS, delete the four `@` A records
   (185.199.x.153) and the `www` CNAME. Then add `floydcreativeak.com` and
   `www.floydcreativeak.com` to `routes` in `hosting/wrangler.jsonc` and push
   to `main`. Cloudflare creates the new records and certificates in about
   a minute. Mail records (MX, TXT, `sig1._domainkey`) are never touched.
   To undo: remove the routes and put the GitHub records back.
3. **Clean up.** Remove `.github/workflows/deploy.yml` and `public/CNAME`,
   turn off Pages in the repo settings, then make the repo private.
