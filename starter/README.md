# Client site starter

The plumbing every Floyd Creative client site shares, and nothing else. There are no styles, fonts, colors or layout here, so each site's design starts fresh.

| What | Where |
| --- | --- |
| Deploy to GitHub Pages on every push to `main` | `.github/workflows/deploy.yml` |
| Monthly dependency update pull requests | `.github/dependabot.yml` |
| Business details: name, contact, address, hours, social, form key, captcha switch | `src/data/site.json` |
| Client editing screen | `.pages.yml` (Pages CMS) |
| Page shell: meta tags, social sharing, LocalBusiness structured data, skip link | `src/layouts/Base.astro`, `src/components/LocalBusiness.astro` |
| Contact form with honeypot, time check and optional hCaptcha | `src/components/ContactForm.astro`, `src/scripts/contact-form.ts` |
| Sitemap, robots.txt, 404 page | `astro.config.mjs`, `src/pages/` |
| Pre-launch checks | `scripts/prelaunch.mjs` (`npm run check:launch`) |
| Instructions for Claude Code | `CLAUDE.md` |

## Starting a new client site

1. The client creates a GitHub account (or organization) and invites you as a collaborator. Create a new repository there, named after the business.
2. Copy everything in this `starter/` folder into it, including the hidden `.github`, `.gitignore` and `.pages.yml`:
   ```bash
   cp -r starter/. ../new-client-site/
   ```
3. In `src/data/site.json`, set at least `name`, `url` and `description`. Set `schemaType` to the most specific type at [schema.org/LocalBusiness](https://schema.org/LocalBusiness), e.g. `Restaurant` or `Electrician`.
4. Add `public/CNAME` containing just the domain, e.g. `business.com`.
5. Replace `public/favicon.svg` with the client's mark.
6. Run `npm install`, then open Claude Code in the folder and paste the prompt from the prompt builder (run `npm run builder` in your copy of the floydcreativeak-site repository).
7. In the repository on GitHub: Settings, Pages, Source: **GitHub Actions**. Settings, Code security: turn on **Dependabot alerts**. Settings, Rules: protect `main` from deletion and force pushes.
8. Before launch: `npm run build`, then `npm run check:launch`. Fix every FAIL.

The full process, from DNS to handoff, is in the "New web client setup" document.

## The pre-launch check

`npm run check:launch` reads the built site in `dist/` and reports:

- **FAIL** (fix before launch): placeholder business details or favicon, a CNAME that doesn't match, missing or duplicate page titles, missing descriptions, not exactly one `<h1>`, images without alt text, form fields without labels, broken internal links or missing files, invalid structured data, leftover placeholder text, pages over 1 MB.
- **WARN** (look at it): no form key, captcha on, long titles or descriptions, no share image, skipped heading levels, vague alt text, pages over 500 KB, images over 400 KB.

Add `--external` to also check links to other sites: `npm run check:launch -- --external`.

It doesn't replace a Lighthouse run in Chrome, a keyboard-only run-through, a look on a real phone and a real test message through the form.
