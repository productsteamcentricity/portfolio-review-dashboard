# CR-0045: the client-ready deck of the new dashboard, batch 7: acceptance

- **Asked:** the owner's brief of 26 Dec 2026 (see [CR-0035](CR-0035-client-ready-deck.md)): its acceptance checks run by themselves
  on every deck, no two slides of a deck say one figure two ways, and every slide is looked at in PowerPoint.
- **Status:** in review (W-269, branch `test/deck-acceptance`, 27 and 28 Dec 2026). Both passes done: the second is on main with batches 1 to 7
  part one, CR-0040 and CR-0044.
- **Scope:** tests only. No source file, figure, sentence, screen, slide or workbook changes, on either dashboard.

## The acceptance checks

Eight decks on the release channel: the small, large and family books of `tests/fixtures/deck-books.ts` and the With Rebalancing deck, each as
the page opens and with every slide ticked.

| Check | Where |
| --- | --- |
| The cover, with and without a chosen name; its artwork's places | `deck-acceptance.test.ts` |
| No "Preview build" text in any part of the file | `deck-client-ready.test.ts` |
| The chosen logo, once on every slide, in its box on the content slides | `deck-acceptance.test.ts` |
| No object outside the slide | `deck-client-ready.test.ts` |
| No object covers another; no text taller than its box; no table past the content area; no two texts run together | `deck-acceptance.test.ts` |
| A footnote of two lines at most; no dash, "pp" or "percentage point"; a difference in bps under 1% | `deck-client-ready.test.ts` |
| One slide each for the MF overview, MF analysis, same job, equity, debt and overlap, and for each proposed one | `deck-acceptance.test.ts` |
| Observations and Snapshot: a title and one text box | `deck-acceptance.test.ts` |
| No card that says only "NA"; no page whose content ends above the middle of its area | `deck-acceptance.test.ts` |
| Every table, chart and text native: a chart has its workbook, none is drawn with shapes, a picture is artwork or a logo | `deck-acceptance.test.ts` |
| The rebalancing and proposed slides stand in the deck of a plan and in no other; the pair of a current and a proposed slide is laid out alike; a holding sold whole is shaded on Portfolio Actions and on the performance sheet, and no other fund is; tax and exit load are shown or said to be not assessed; the proposed snapshot follows the snapshot | `deck-acceptance.test.ts` |
| A slide the observations name is in the deck; the fund house advice does not contradict the plan of the same deck; every issuer is read against the single-issuer limit; the four additional tables stay out of the opening deck | `deck-acceptance.test.ts` |

## One figure, one value

`tests/acceptance/deck-acceptance-checks.ts` reads the file as written: every figure that more than one slide prints, by what it is a figure of (the
portfolio's value, the classes, each holding's value, weight, XIRR and returns, the largest fund house, sector, stock and issuer, the highest
overlap, the cost, the duration, the yield to maturity, the furthest line behind its benchmark, the market caps, the ten largest stocks, the counts of funds, the mix after the plan). Rules:

- The same figure is the same digits, in one unit and with the same decimals.
- A printed total is the sum of its printed parts, within half of the last digit for each part and for the total.
- A share or a count may differ between two slides only when their headers name different bases.
- Where the profile table's shares are not the asset allocation's, the slide says why.
- The closest pair of funds in the snapshot and in the observations is the pair of the matrix's highest overlap.
- The portfolio's value is the sum of the holdings uploaded.
- With the adviser's plan in the deck, the AI Analyst's plan is not among the slides the deck opens with; when both are ticked, that one
  says it is its own draft.

A deck doctored for each figure and for each look shows that the check fails on it. A list of figures that must be found on two slides
stops a reader that has gone blind from passing.

## What fails today

`EXPECTED_GAPS` in `deck-acceptance.test.ts` names each place with the change request that closes it. The list is compared exactly: a new failure
fails, a gap that closes must leave the list. A wrong figure is never listed. After the second pass it held 21 lines (36
after the first); CR-0047, the deck follow-ups, closed nine of them and 12 are left. The counts of the 12 fell because
those slides are off in the opening deck (D349): only the fully ticked decks still show the gaps.

- CR-0048, the rebuild of the four additional tables (Fund Quality and Risk, Cost Efficiency, Debt Portfolio, PMS and AIF): charts drawn from
  shapes, fund names over each other, two units in one table and half-empty last pages. Since CR-0047 the four are out of the opening deck; the
  analyst can tick them.
- CR-0046, the debt follow-ups: the Debt Portfolio slide does not read the sovereign, REITs and InvITs against the single-issuer limit.

## Not checked by a test

- How PowerPoint draws a chart's labels, and how a page looks as a whole: every slide of the four fully ticked decks was looked at in renders
  made by PowerPoint (`scripts/office/accept-pptx.ps1`). A test cannot see a label that runs into another inside a native chart.
- The commentary's sentences against the slides: the tests of batch 6.
- The slide types `NOT_EXERCISED` in `deck-client-ready.test.ts` names.
