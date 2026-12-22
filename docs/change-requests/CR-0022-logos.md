# CR-0022: the review's logo on every slide layout, on both dashboards

- **Asked:** 18 Dec 2026, the owner: the logo with its tagline on the deck's slides (content slides, dividers, the foot band),
  transparent, and a third built-in logo, Centricity Global Private Client. The tagline's form was settled on 21 Dec 2026 (D247,
  "option (d)": the tagline's strokes thickened, the divider logo as large as on the title band).
- **Status:** in review, in one combined release, `release/batch-4` (CR-0020 stages 2 and 3 and the current dashboard's pages 1 and 2, CR-0022, CR-0025 and CR-0027 together), until the Moderator marks it published; it waits for the owner's check in PowerPoint (a
  sample deck of each dashboard, made from a synthetic family) and is released only on his word after that check.
- **Review:** one independent review of the code and the slides (rounds 1 to 3); every follow-up taken up in this change.

## What changes

1. **Each built-in logo has two forms**, a light one (white) for a dark ground and a dark one (black) for a light ground, both
   on a transparent ground, as PNG pictures (the word mark's typeface is not on every PC, so the logo is never live text).
   `buildtools/logos/make-logos.mjs` makes them from `buildtools/logos/sources.json` into `buildtools/logos/logos.json`. An
   uploaded logo is placed as given.
2. **A third built-in logo, Centricity Global Private Client**, its tagline "Global Private Client" in the house gold under the
   word mark, stroked in the same gold so that it stays readable at slide size and when projected.
3. **The logo is an object of the slide layout** in every deck of both dashboards (the full deck, the picker's deck and a single
   slide), never of the slide. It sits on each slide layout that carries it, not once on the slide master: three layouts in the
   current dashboard's deck and two in the new dashboard's (below), so View > Slide Master changes or removes it once on each
   layout, for every slide on that layout. A layout is written only when a
   slide uses it.
   - Current dashboard: "Content, dark title band" (the black title band, its gold rule, the foot band and the light form at the
     right of the band: every content slide); "Picture, logo on a dark band" (the Disclaimer); "Picture, logo on a light corner"
     (the five section dividers, the first slide included: the dark form at the upper right, left of the picture's thin vertical line, with no
     black plate behind a built-in logo). A full-slide picture is the slide's background, so the layout's logo stands on it.
   - New dashboard: "Content, dark title band" (every content slide, the CIO pages C-44 and C-45 included, and on `release/batch-4` the eight further CIO pages C-46 to C-53, W-243) and "Divider, dark
     foot band" (the title slide, the section dividers and the closing slide). The title, the footnote and the preview marker
     stay on the slide. The cover carries no logo, as before.
   - The current dashboard's Thank You slide and Market Update pictures carry no logo, as before.
   - The current dashboard's two CIO slides (CR-0020: Portfolio Observations and Funds doing the same job) are content slides
     on "Content, dark title band" (W-243, release/batch-4).
4. **The logo choosers:** the new dashboard has no "No logo" choice, starts on Invictus and shows the chosen logo in both forms;
   the current page's sidebar shows the chosen logo in both forms.

Nothing else on a slide changes: compared with main's decks slide by slide on the two parity books of both dashboards, every
slide is main's slide with the title band, gold rule, foot band and logo moved from the slide to its layout (and a full-slide
picture from the slide to its background, the same picture bytes); every other object, note and chart is the same and in the
same order.

## Files

`tools/patches/2026-12-18-logos-masters.js` (index.html), `buildtools/logos/`, `scripts/vendor-extract.mjs`
(`app/src/config/brand-logos.json`), `app/src/exports/pptx/chrome.ts` (`chromeSlide`, `layoutOf`),
`app/src/exports/pptx/components/placeholder-chrome.ts`, the content components, `app/src/views/logo.ts`, `app/src/ui/store.ts`,
`app/src/ui/components/logo-picker.tsx`. Pinned by `tools/regression/CR-0022-logos.js`, `tests/exports/pptx/logo-masters.test.ts`
and `tests/unit/ui/logo-picker.test.ts`.

## index.html

On main's page of 21 Dec 2026 (MD5 `CAE808D0191324B7988F5A180114E5A4`, 14,841,303 bytes) the patch gives MD5
`E2B7652783687863F65DC8EC3ED71317`, 14,944,443 bytes (+103,140: six logo pictures in place of two), SHA-256
`a8be83397e450a90621dca58f5b71566c963cc32ea1422516c555ac311ad0772`.
