# CR-0035: the client-ready deck of the new dashboard, batch 1: foundations

- **Asked:** the owner's brief of 26 Dec 2026: the new dashboard's PowerPoint export must go to a client as it is generated, with no
  reformatting, no internal wording and few, native, editable objects.
- **Status:** in review (W-259, branch `feat/deck-foundations-b1` from `origin/main` `63b723c7`, 26 Dec 2026).
- **Scope of batch 1:** what the later batches build on, for the new dashboard's deck only. No figure, sentence or calculation is
  changed; the screens and the current dashboard are as they were. Later: B2 data corrections, B3 cover, dividers, market and
  closing slides, B4 allocation and analytics slides, B5 tables, B6 commentary, B7 rebalancing and acceptance.

## What was built (`app/src/exports/pptx/`)

| Part | Rule |
| --- | --- |
| `fit.ts` | One helper sizes a table, a block of text or a chart to its room. Content area x 0.10 to 13.23 in, y 1.00 to 6.88. A table: type 10 to 14 pt (a dense one down to 9), rows 0.26 to 0.55 in, a dense one down to 0.233 in only where that saves a slide; bullets 12 to 16 pt; chart labels 9 to 12. The fewest slides first, then the fewest wrapped rows, then the largest type; the rows then grow to fill the slide. A further slide only when the rows do not fit at the least size, by the existing pagination, spread evenly. The result says when a single row is taller than its slide (`fits`) |
| `table-style.ts` | One style per row (header, asset class, product, grand total, category, benchmark, exit, body), three border variants, four borders a cell, the cell margins and the negative-return colour |
| `native-objects.ts` | Native bar, column, 100% stacked, pie and doughnut charts with their labels, on a dark or a light panel; a KPI strip as one table row; an insight line as one text box |
| `deck-format.ts` | Amounts in Rs Lakh or Rs Crore with one unit a slide, percentages at two decimals, dates; a difference below 1% in bps, from 1% as a percentage; "NA" or "-" where there is no value |
| `client-plan.ts` | The deck's order, divider titles and default-off slides, plain values; `deck-manifest.ts` keeps the catalogue of slides with their titles and rules, and refuses a plan that loses or doubles one |
| `config/deck-tokens.json` | The colours and sizes of the above in one place, among them the dark ground `#161616` of the market slides |

Two slides use the fit helper: Holdings (C-21) and Performance (C-22; C-23 follows it). The other slides move over in their batch.

The current dashboard bundles part of `app/src` (its insight engine, `scripts/build-insights-legacy.mjs`), and that bundle reaches
`tokens.json`, `slide-manifest.json`, `deck-manifest.ts`, `chrome.ts` and `fit.ts`. What only this deck needs is therefore in
`client-plan.ts` and `deck-tokens.json`, and constants computed at import are marked pure: the bundle stays byte for byte as
it is, which a test and CI check.

## The default deck

One divider per section, in this order. A slide with no data is left out, as before; no slide type is deleted.

| Section | Slides |
| --- | --- |
| (front) | cover C-01, title C-02 |
| Market Update | C-04 |
| Portfolio Update | C-07, C-08, C-18, C-10, C-11, C-45, C-24, C-19, C-44, C-52, and C-13, C-14 where section 3 has them ticked |
| Portfolio Holdings & Analytics | C-21, C-51, C-15, C-50, C-16, C-48, C-17, C-46, C-49 |
| Rebalancing Opportunities (With Rebalancing only) | C-27, C-15 to C-17 after the plan |
| Annexure | C-22, C-23 (With Rebalancing only), C-47, C-53 |
| (end) | disclaimer C-05, closing C-06 |

Off by default, one tick in the slide picker each: C-09, C-12, C-20 (current and proposed), C-24's tree page, C-25, C-26, C-28 to
C-43 (of these C-28, C-29, C-34 to C-38 and C-40 are built today).

C-02 stays on although the brief has one cover: it is the only front slide with the as-on date, the family label and the scope's
name. Batch B3 switches it off when the new cover carries the name and the date. The CIO pages C-46 to C-53 follow the ticks of
their own lines on screen, as before: a page with a ticked line, some are ticked by default, is in the deck, with no second tick.

A With Rebalancing deck no longer carries C-28 (Rebalancing holdings) and C-29 (Rebalancing impact) unless they are ticked; both were
in it before. The brief's order names neither.

The section downloads on screen go from at most nine to at most six: Review snapshot, Observations, and Analytics and overlap are no
longer sections of their own (their slides are in Portfolio Update and in Portfolio Holdings & Analytics). The Performance sheets are
in the Annexure's download. The files are named after the new section titles, for example `..._Portfolio_Update_...`.

A ticked toggle is in the full deck and in its section's download, at its place in the order.

## The checks

`tests/helpers/deck-checks.ts`, run by `tests/acceptance/deck-client-ready.test.ts` on three synthetic books (4, 56 and 16 holdings)
and a With Rebalancing deck, by default and with every toggle ticked: a footnote of two lines at most, no em or en dash, no "pp", "p.p.", "pts" or
"percentage points", nothing outside the slide, no internal wording (the preview marker on the release channel among it), empty
speaker notes, a ceiling of objects per slide type. What fails today is a list of 51 expected gaps, each with the batch that closes
it and the number of places that fail, compared exactly: it can only get shorter, and the ceilings can only be lowered.

No test deck holds these slide types, so nothing above has checked them: C-20:proposed, C-24:tree, C-30 to C-39, C-41 to C-43 and
C-50 to C-53. Of these C-34 to C-38 and C-50 to C-53 are built. The test names each one.

## Decisions this replaces, for the deck only

- The fixed 9 pt table type and the measured 16.8 pt row (design system 2.2 and 7; Phase 9 of the first brief).
- The slide order of Q-32, D142 and CR-0020 and "every slide by default" (Q-40); IPS, Quants and Cost were in the default deck.
- The em dash for a missing value stays on the slides until their batch; it is among the expected gaps.

## Tests

`tests/exports/pptx/fit.test.ts`, `table-style-and-format.test.ts`, `native-objects.test.ts`, `tokens.test.ts`,
`c21-holdings.test.ts`; `tests/acceptance/deck-client-ready.test.ts`. Tests that read every slide type now tick the toggles first
(`tests/helpers/every-slide.ts`); order and section pins follow the table above.
