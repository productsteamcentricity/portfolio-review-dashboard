# CR-0041: the client-ready deck of the new dashboard, batch 6: the commentary

- **Asked:** the owner's brief of 26 Dec 2026 (see [CR-0035](CR-0035-client-ready-deck.md)): Portfolio Observations, the Review Snapshot
  and the sentences on the slides read as an adviser wrote them: what is so, why it matters, what we would do, each with its figure.
- **Status:** in review (W-266, branch `feat/deck-commentary`, 27 Dec 2026).
- **Scope:** words, order and number of sentences. No figure, selection or verdict changes. The current dashboard and its insights
  bundle do not change: `node scripts/build-insights-legacy.mjs --check` passes with the bundle as it was.

## How a sentence is made

A rules layer, `app/src/commentary/`; there is no language model in the product.

- `say.ts`: every figure a sentence prints goes through one formatter and is kept in a list. A sentence that holds a number not on that
  list, a word of the program, a dash, a difference in points, or a word of the no-advice guard (`ADVICE_WORDS`) is not printed.
- `observations.ts`: one rule per finding of page 1 of the CIO pages. A rule whose figure is missing writes nothing; the engine's own
  sentence then stands, in the deck's number style.
- `page1.ts`: the page with those sentences. The findings, their order in the engine, their keys and an analyst's edits are untouched;
  the screen, the workbook and the slide print the same words. The engine's own run is not changed (`ui/store.ts cioRunOfState`), so its
  tests against the current page stand; the new dashboard shows `cioWordedRunOfState`. An analyst's own words are never reworded.
- `withoutRepeats` (observations.ts): on the Observations slide and in the workbook's Slide Text a closing sentence that two findings
  share is printed once. At most eight are ticked by default; a tick the analyst sets stands.
- `slide.ts`: the slide's order (allocation, concentration, diversification, performance, debt, cost) and the slide each observation
  names ("See Overlap Matrix."), only one that is in this deck.
- `snapshot.ts`: the lines of the Review Snapshot, each figure the view-model's of the slide it comes from.

## The slides

| Slide | Now | No longer on the slide |
| --- | --- | --- |
| C-07 Review Snapshot | one text box of labelled lines: value and gain, allocation, market caps, sectors, stocks, fund houses, highest overlap, return, lines furthest behind, debt funds | the tiles, the cards, the notes; a dash with a reason: a fact that is not known has no line |
| C-44 Portfolio Observations | one text box, six to eight observations of two or three lines, the finding in bold | the part headings, the numbers, the cut to six a slide |
| C-08, C-11, C-15, C-17 insight | the finding first, then what follows from it (`views/insights.ts`) | "breaches the per-AMC cap", "well diversified", "equity sleeve" |
| C-46 to C-53 | the engine's sentences in the deck's number style (`deckWords`); one footnote of two lines | "Reading", "basis points", "Rs", the separate line of the chart's source |
| C-13, C-14, C-45 | the footnote without the word "Family"; the deck of one client or adviser still names it, on C-07 and C-44 too | |
| C-16 | the footnote says that no other debt is in the averages when a hybrid fund's debt is not | |
| C-25 cost (and the screen) | "The weighted cost and the annual cost cover only the X% of the value that has a ratio." | "The weighted cost covers ...", which left the annual cost out |
| C-40 | "Provisional: prepared without the MF Screener pack; the plan can change once it is loaded." under the title; the same words on the screen and in the workbook | |

## Rules

- **Highest overlap** is quoted among the equity funds on the Snapshot too (D306 of CR-0036, CR-0038), as the Overlap Matrix slide has it.
- **Returns of a fund** in an observation are the Regular plan's, as the Performance slide prints them (D293): gap MG-2 is
  closed for Portfolio Observations. The evidence lines of PERF-06 on the Observations slide (an analyst toggle) still read the plan
  held: on the Regular plan the rule would fire on other funds (KI-566).
- **The equity share** in the commentary of the new dashboard is the asset class's, as the Asset Allocation slide prints it, or the
  sentence says that it counts what the hybrid funds hold (MG-1); the current page keeps its two readings (KI-565).
- **An index fund or ETF** is never called behind its benchmark or put up for review (D312); a fund no signal judges is "not scored
  against active peers" (D316).
- **A date** is written one way: what it is the date of, "as on", the day.
- **What new money could do** stands only in a With Rebalancing deck, as before.

## Acceptance

Row AC-03 of the regression test plan asked for every Review Only fact "as a value or as a status with a footnote, never dropped". The
owner's brief replaces that for the deck: a fact without a figure has no line, and no slide explains what the deck lacks. The screen
keeps its statuses. `tests/acceptance/ac-03-review-only.test.ts` follows the brief.

## Tests

- `tests/acceptance/deck-commentary.test.ts`: eight decks: every figure of a Snapshot line is on its slide; every observation names a slide
  that prints a figure of it; no sentence is said twice; the words, the dates, the provisional line.
- `tests/unit/commentary/commentary.test.ts`: the formatter, the refusal, the observations of eight synthetic books against sums by hand.
- `tests/acceptance/deck-client-ready.test.ts`: the expected gaps are 6 (30 before this record's base, 19 after batch 5); object ceilings lowered (C-07 63 to 7, C-44 15 to 7, C-46 to
  C-49 by one).
- `tests/parity/insights.parity.test.ts`: the insight lines hold the current page's figures and names; the words are no longer its.

## Follow-ups

- The engine's sentences on C-46 to C-49 keep one-decimal percentages (their figures are the engine's text). KI-582.
- `components/C-07-review-snapshot.ts` draws no deck any more; its helpers are still tested. Remove it with batch 7.
