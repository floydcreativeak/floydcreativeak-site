# Notes for Claude Code

This is a client website for a small business, built by Floyd Creative LLC. It starts from a starter that only provides the plumbing. **Every site's design is unique.** Nothing here sets the look: no fonts, colors, layout, components or page structure. Build those fresh from the client's brief (the questionnaire prompt), not from any other client's site.

## What's already wired up, keep it working

- **Deploys:** `.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`.
- **Site details:** `src/data/site.json` holds name, contact details, address, hours, social links, the Web3Forms key and the captcha switch. Read from it; never hard-code these in pages. The client edits it in Pages CMS.
- **Pages CMS:** `.pages.yml` defines what the client can edit. When you add editable content (services, menu, team, posts), store it in `src/data/*.json` or a content collection, and add a matching entry to `.pages.yml` with a plain-language `description` on every field. Images uploaded through the CMS go to `src/assets/uploads`; render them with `astro:assets` `<Image>` so they're resized.
- **SEO:** `src/layouts/Base.astro` sets title, description, canonical, Open Graph and LocalBusiness JSON-LD (`src/components/LocalBusiness.astro`). Every page uses `Base` with its own `title` and `description`. Set `schemaType` in site.json to the most specific schema.org type that fits.
- **Contact form:** `src/components/ContactForm.astro` + `src/scripts/contact-form.ts`. Sends through Web3Forms with a honeypot, a time check and optional hCaptcha. Style it to fit; don't remove the spam checks, the `data-*` hooks or the status line.
- **Sitemap and robots.txt** are generated.

## Standards

- WCAG 2.2 AA: one `<h1>` per page, headings in order, labels on every field, visible focus, 4.5:1 text contrast, alt text on images, works with keyboard only, respects `prefers-reduced-motion`.
- Fast on a phone: aim for under 500 KB on a first visit. Self-host and subset fonts; no font CDNs. Avoid client-side frameworks unless a feature truly needs one.
- Third-party embeds (maps, booking, video) load lazily or on click.
- No secrets in the repository. The Web3Forms key and hCaptcha site key are public and fine.
- Plain, specific copy in the client's voice. No filler.

## Before calling it done

```
npm run build
npm run check:launch
```

Fix every FAIL. Look at each WARN.
