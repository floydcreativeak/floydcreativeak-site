# Floyd Creative print pieces

These are for handing out and printing. They aren't part of the website build, and nothing on the site links to them.

Finished files are in `pdf/`. The source for each one is in `src/`.

| File | Trim size | Bleed | Pages | Notes |
| --- | --- | --- | --- | --- |
| `business-card.pdf` | 3.5 × 2 in | 0.125 in | Front, back | Dark front with the logo. Contact details and QR code on the back. |
| `trifold-brochure.pdf` | 11 × 8.5 in | 0.125 in | Outside, inside | Roll fold. The left panel of the outside folds in, and it's 1/16 in narrower so it tucks in cleanly. |
| `tearoff-flyer.pdf` | 8.5 × 11 in | None | 1 | Made for a home or office printer: white paper, nothing within 0.35 in of the edge. Cut the 8 tabs along the dashed lines. |
| `poster-11x17.pdf` | 11 × 17 in | 0.125 in | 1 | Tabloid size, for bulletin boards and shop windows. |
| `postcard-6x4.pdf` | 6 × 4 in | 0.125 in | Front, back | Mailable at the USPS postcard rate. The right half of the back is left clear for the address and stamp. |
| `sticker-3in.pdf` | 3 in round | 0.125 in | Art, cut line | Page 2 is the cut line on its own, for printers that ask for one. |

The running-costs one-pager is one folder up, at `handouts/Floyd-Creative-Website-Running-Costs.pdf`, and is rebuilt by the same script.

## Sending to a printer

- Every page with bleed is already sized to include it, so it's 0.25 in larger than the trim size in each direction. Upload it as-is and tell the printer it has 0.125 in bleed. There are no crop marks on the pages.
- The colors are RGB, which online printers like Vistaprint and Sticker Mule accept. If a print shop asks for CMYK, convert the file in your design software before sending it.
- The QR code points to https://floydcreativeak.com.

## Editing in Illustrator, Affinity or InDesign

The PDFs open as vector files with live text. To edit the text without missing-font warnings, install these free fonts from Google Fonts first:

- **Montserrat Bold**: headlines
- **Inter** Regular, Medium and SemiBold: body text
- **IBM Plex Mono** Regular and Medium: labels, phone numbers, prices

Colors, from the website:

| Name | Hex | Used for |
| --- | --- | --- |
| Inlet | `#1E2D3A` | Text, dark backgrounds |
| Snowpack | `#F3F0E8` | Light backgrounds |
| Glacier | `#3A6684` | Accent, the logo mark on light backgrounds |
| Sky | `#9DB8CC` | The logo mark and accents on dark backgrounds |
| Spruce | `#4A5D4C` | Small labels |
| Rule | `#D9D2C3` | Lines and dividers |

## Rebuilding from source

The pieces can also be edited as HTML in `src/`, then rebuilt. From the repo root:

```bash
node handouts/print/build.mjs
```

To rebuild just one, add part of its name, for example `node handouts/print/build.mjs poster`. The logo comes straight from `src/data/logo.ts`, so it always matches the website.

The pricing figures were last updated in December 2026. When they change, update `handouts/running-costs.html`, `src/trifold-brochure.html`, `src/poster-11x17.html`, `src/postcard-6x4.html` and `src/tearoff-flyer.html`.

The fonts in `fonts/` are licensed under the SIL Open Font License (see `fonts/OFL-LICENSE.txt`).
