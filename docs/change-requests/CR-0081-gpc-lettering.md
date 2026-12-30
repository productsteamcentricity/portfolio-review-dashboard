# CR-0081: the lettering of the "Centricity Global Private Client" logo, both dashboards

- **Request (the owner, 30 Dec 2026, with two versions of the logo from the company's own slides):** "make sure they are following
  the same font style on the portal as in these slides/reports. Only change the font style, no change in color".
- **Status:** in review (W-311, 30 Dec 2026).
- **Scope:** the picture of the third built-in logo, wherever either dashboard draws it: the logo choosers, the review bar, the market
  update previews and every deck. No figure, no sentence and no title changes. The other two logos are the same files, byte for byte, at the
  same places.

## What changes

| | Before (CR-0022) | Now |
| --- | --- | --- |
| The tagline's lettering | an ornate script that comes with Windows | the script of the company's own slides |
| Where it stands | under the word "Centricity", as wide as the word | as on the slides: it begins under the "C", its tall letters cross the foot of the word, and it runs past the "y" |
| Colours | mark and word white or black, the tagline gold `#BD9568` | the same; the green and the cream of the slides are not taken over |
| Shape of the picture | 3.6 to 1 (556 x 156 px) | 4.3 to 1 (1353 x 312 px: twice as fine, for print) |

**A picture, never a font.** That script is not installed with Windows, and the repository holds no font file. The letters are taken from
the artwork of the company's slides: `buildtools/logos/sources.json` holds two masks (white where there is ink), `gpcMark` for the mark and the
word and `gpcTagline` for the tagline, cut apart where they cross. `buildtools/logos/make-logos.mjs` colours them, puts the tagline over the word
and draws the two forms by arithmetic alone, so they come out the same on any machine. What served the old script only (the list of
installed faces, the candidates sheet, the sizes sheet) is gone from it.

**The strokes.** At slide size the hairlines of the artwork would vanish (0.3 px on a slide drawn 1600 px wide), so every stroke of the tagline is
made wider by the same amount on each side, to the weight of the heavier of the owner's two versions and no more (0.7 px at the thinnest, 1.4 px in
the middle). The 1.5 px of D247 was the Moderator's figure for the old script face and gives way to the owner's own versions (D524). The mark and
the word are not made wider.

## Size and room

The word "Centricity" stays as large as it was, to within 3%. The right edge and the centre line of the title bands are those of all three logos, as
before.

| Place | Before | Now | The word |
| --- | --- | --- | --- |
| Title band, both decks; the Disclaimer | 2.21 x 0.62 in | 2.60 x 0.60 in | 98% |
| Dividers' white corner, the current page's deck | 2.21 x 0.62 in | 2.60 x 0.60 in | 98% |
| Cover and dividers, the new dashboard's deck | 1.57 x 0.44 in | 1.91 x 0.44 in | 101% |
| Logo page (C-56) | 5.70 x 1.60 in | 6.94 x 1.60 in | 101% |
| Closing slide, the new dashboard's deck | 3.14 x 0.88 in | 3.82 x 0.88 in | 101% |
| Logo chooser and Market Update previews, the current page; Market Update previews, the new dashboard | 107 x 30 px | 130 x 30 px | 101% |
| Logo chooser; review bar, the new dashboard | 143 x 40; 100 x 28 px | 173 x 40; 121 x 28 px | 101% |
| Disclaimer tab, the current page | 14.4% of the slide's width | 17.6% (its limit is 19.5%) | 101% |

- **Titles:** the logo begins 0.12 in right of the title's box on both decks, so no title can meet it, whatever it says. The longest title on one line,
  taken with a page count of (10/12), ends 0.65 in before it on the current page's deck (the equity overview of the mutual fund analysis) and 0.61 in
  before it on the new one (Rebalance and Why).
- **Current page:** the limit of the title band, 2.6 in, was there already; on a divider's white corner the limit for this logo was 2.4 in and is 2.6 in. The
  five divider pictures are white from 3.4 to 12.3 in there; the logo stands from 9.55 to 12.15 in.
- **New dashboard:** `CHROME.logoBoxTall` is 2.6 in wide (759.6 to 946.8 pt; it was 178.8 pt), and the logo page gives this logo a room 7 in wide
  (`C56_LAYOUT.logoTall`; 5.8 in for the others). Every other box is unchanged.
- **Screens:** the picture is narrower than the Invictus logo at the same height, so it fits wherever that one does.

## Files

`buildtools/logos/` (`sources.json`, `make-logos.mjs`, `png.js`, `logos.json`), `tools/patches/2026-12-30-w311-gpc-lettering.js` (index.html),
`app/src/config/brand-logos.json` (through `scripts/vendor-extract.mjs`), `app/src/exports/pptx/chrome.ts`,
`app/src/exports/pptx/components/C-56-logo-page.ts`. Pinned by `tools/regression/CR-0022-logos.js`,
`tests/exports/pptx/logo-masters.test.ts`, `tests/exports/pptx/c56-logo-page.test.ts` and `tests/unit/scripts/make-logos.test.ts`, which makes the
picture from its masks again and compares it with the committed one, pixel by pixel.

`png.js` can now keep a large area of one colour apart when it chooses a palette (`apart`), so that the black of the word stays black beside the
gold; only this logo uses it.

## index.html

On the page of CR-0080 (MD5 `C62142B528532106A6428B79E3398294`, 15,977,489 bytes) the patch gives MD5 `28DA8F42BE4F0D3A6C0A8055DB107FBE`,
16,019,237 bytes (+41,748), SHA-256 `6f81c5d2d2f3a1ef8bf34154aec7b5c1e3921598ba03ff77814dd05ef85022b9`. The logo's two files are 29,795 and
29,681 bytes (they were 14,311 and 13,855). A second run of the patch writes nothing.

## Not done

- An uploaded logo, the Invictus logo and the OneDigital logo: nothing about them changes.
- The slides' green, cream and their own gold are not used: the request is the lettering, not the colours.
- Decks already downloaded keep the logo they were made with.
