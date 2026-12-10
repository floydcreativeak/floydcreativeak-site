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
| `window-sticker.pdf` | 4 × 1.75 in, rounded | 0.125 in | Dark, light, cut line | "Website by Floyd Creative" decal for a client's door or window. Dark for most glass, light for tinted glass. |
| `client-questionnaire.pdf` | 8.5 × 11 in | None | 17 | The paper version of the client questionnaire at floydcreativeak.com/start/. Generated from `src/data/questionnaire.json`, so edit the questions there and rebuild. |
| `aframe-sign-24x36.pdf` | 24 × 36 in | 0.125 in | 1 | Insert for a standard A-frame sign. Keeps everything 1.5 in from the edge to clear the frame's lip. Print two for both sides. |
| `client-handbook.pdf` | 8.5 × 11 in | None | 5 | Give one to each client at handoff. How to edit in Pages CMS, what to send you, account safety, an accounts table to fill in, review request messages. Fill in the cover and the "Your support" and "Reply time" lines per client. |
| `care-plan.pdf` | 8.5 × 11 in | None | 1 | As-needed hourly vs. monthly care plan. The copy here prints the prices blank; see "Prices" below for the priced copy. |
| `review-kit.pdf` | 3.5 × 2 in card, 5 × 7 in sign | 0.125 in | Card front, card back, sign | For a **client's** business, not yours: a card to hand customers and a counter sign, both asking for a Google review. Replace `[Business name]` and `[phone]`, recolor to their brand, and put their review QR code in the dashed square (see below). |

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

### What to expect when you open one

- **Illustrator:** use File > Open, not Place. Multi-page PDFs ask which page to open, so each page opens as its own document.
- **Affinity Designer or Publisher:** open the PDF directly. If it asks, choose to keep text editable rather than converting it to curves.
- Text comes in as one text object per line, not as linked text boxes. Short edits like a phone number or price are easy. Rewriting a paragraph means fixing the line breaks by hand, or joining the lines into one text box first.
- Letter-spaced labels, like `WEBSITES · LOGOS`, may come in as separate characters. Retyping those is usually quicker than editing them.
- The logo, QR code and shapes come in as editable vectors. Rounded panels and the cut lines are plain paths.

## Rebuilding from source

The pieces can also be edited as HTML in `src/`, then rebuilt. From the repo root:

```bash
node handouts/print/build.mjs
```

To rebuild just one, add part of its name, for example `node handouts/print/build.mjs poster`. The logo comes straight from `src/data/logo.ts`, so it always matches the website.

The pricing figures were last updated in December 2026. When they change, update `handouts/running-costs.html`, `src/trifold-brochure.html`, `src/poster-11x17.html`, `src/postcard-6x4.html` and `src/tearoff-flyer.html`.

The fonts in `fonts/` are licensed under the SIL Open Font License (see `fonts/OFL-LICENSE.txt`).

## Making a client's review QR code

1. In the client's Google Business Profile, choose **Ask for reviews** and copy the link.
2. Make the QR code (uses the free `segno` Python package: `pip install segno`):
   ```bash
   python3 -m segno "https://g.page/r/THEIR-LINK/review" --scale 10 --border 2 -o review-qr.svg
   ```
3. Place `review-qr.svg` over the dashed square on the card front and the sign, and delete the square.
4. Scan the printed proof with a phone before ordering the full run.

## Prices

Prices are kept off GitHub. `src/care-plan.html` has placeholders, and the copy in `pdf/` prints them blank.

To get a priced copy, put `prices.local.json` in this folder (git ignores it):

```json
{ "PRICE_HOURLY": "$65", "PRICE_MONTHLY": "$75", "PLAN_HOURS": "1 hour", "REPLY_TIME": "2 business days" }
```

Then `node handouts/print/build.mjs care-plan` also writes `local/care-plan.pdf` with the prices filled in. The `local/` folder is ignored by git too, so it never gets pushed.
