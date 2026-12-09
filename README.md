# floydcreativeak.com

One-page static site for Floyd Creative, built with [Astro](https://astro.build).

## Develop

```bash
npm install
npm run dev
```

`npm run build` writes the site to `dist/` and then fills in the footer's page-weight figure.

## How it's put together

- `src/components/`: one file per section. About and Process are marked `data-sketch`: they start as a pencil sketch and ink in when scrolled into view.
- `src/components/AlaskaMap.astro` and `Timeline.astro`: the About figure. The state outline is real Census data (us-atlas), simplified and projected at build time, so no map code ships to visitors. Both read from `src/data/places.ts`.
- `src/scripts/main.ts`: sketch-to-ink, the "Show sketch" switch, light/dark, the mobile menu, and live Kenai daylight (SunCalc), and current weather from the National Weather Service station at the Kenai airport (free, no key; hidden if it fails).
- `src/styles/global.css`: colors, type, layout, and the sketch-to-ink system.
- `public/fonts/`: self-hosted fonts, subset by `scripts/subset-fonts.sh`.

With reduced motion turned on, every section is shown finished and nothing animates.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`. In the repository's Settings → Pages, set **Source** to **GitHub Actions**.

## To do

- Replace the placeholder projects in `src/components/Work.astro`.
