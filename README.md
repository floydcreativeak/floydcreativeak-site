# floydcreativeak.com

One-page static site for Floyd Creative, built with [Astro](https://astro.build).

## Develop

```bash
npm install
npm run dev
```

`npm run build` writes the site to `dist/` and then fills in the footer's page-weight figure.

## How it's put together

- `src/components/`: one file per section. Every section except the header is marked `data-sketch`: it starts as a pencil sketch and ink in when scrolled into view.
- `src/components/AlaskaMap.astro` and `Timeline.astro`: the About figure. The state outline is real Census data (us-atlas), simplified and projected at build time, so no map code ships to visitors. Both read from `src/data/places.ts`.
- `src/scripts/main.ts`: sketch-to-ink, the "Show sketch" switch, light/dark, the mobile menu, live Kenai daylight (SunCalc), current weather from the National Weather Service station at the Kenai airport (free, no key; hidden if it fails), and the branding image viewer.
- `src/content/work/`: one Markdown file per project, with images in `images/`. The schema is in `src/content.config.ts`.
- `src/data/site.json`: phone, email and social links, used by Contact.
- `src/styles/global.css`: colors, type, layout, and the sketch-to-ink system.
- `public/fonts/`: self-hosted fonts, subset by `scripts/subset-fonts.sh`.

With reduced motion turned on, every section is shown finished and nothing animates.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`. In the repository's Settings → Pages, set **Source** to **GitHub Actions**.

## Editing projects and contact details (Pages CMS)

`.pages.yml` sets up [Pages CMS](https://pagescms.org), a free editor that saves straight to this repository.

1. Go to app.pagescms.org and sign in with GitHub. Allow it access to this repository.
2. Open the repository on the `main` branch.
3. **Work → Add an entry.** Fill in the form and upload the main image, then **Save**. The site redeploys in about two minutes.

How projects show up:

- **Website:** the card shows the screenshot and links to the live site (new tab). A link is required.
- **Branding:** the card opens a larger image viewer with the main image plus any "More images".
- **Draft** is on for new projects. Turn it off when the project is ready to show.
- Order: lowest **Sort order** first, then newest year first.
- With no published projects, the section shows three "coming soon" frames.

**Contact details** edits the phone, email and social links in `src/data/site.json`.

Images can also be added by hand: put the file in `src/content/work/images/` and give its file name in the project's `image` field. A missing image stops the build with a message naming the project, and the live site stays as it was.
