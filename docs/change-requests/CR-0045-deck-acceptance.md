# CR-0045: the client-ready deck of the new dashboard, batch 7: acceptance

- **Asked:** the owner's brief of 26 Dec 2026 (see [CR-0035](CR-0035-client-ready-deck.md)): its acceptance checks run by themselves
  on every deck, no two slides of a deck say one figure two ways, and every slide is looked at in PowerPoint.
- **Status:** in review (W-269, branch `test/deck-acceptance`, 27 and 28 Dec 2026). Passes one and two are on main (28 Dec 2026). Pass three,
  part A (branch `test/deck-acceptance-3`, in review), repairs the checks after the review: the fee total of Cost Efficiency, blank lower
  parts of text pages, seven more readers. Part B follows the open pieces.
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
| No card that says only "NA"; no page whose content ends above the middle of its area; no page of which more than 30% is blank under its last line of text | `deck-acceptance.test.ts` |
| Every table, chart and text native: a chart has its workbook, none is drawn with shapes, a picture is artwork or a logo | `deck-acceptance.test.ts` |
| The rebalancing and proposed slides stand in the deck of a plan and in no other; the pair of a current and a proposed slide is laid out alike; a holding sold whole is shaded on Portfolio Actions and on the performance sheet, and no other fund is; tax and exit load are shown or said to be not assessed; the proposed snapshot follows the snapshot | `deck-acceptance.test.ts` |
| A slide the observations name is in the deck; the fund house advice does not contradict the plan of the same deck; every issuer is read against the single-issuer limit; the four additional tables stay out of the opening deck | `deck-acceptance.test.ts` |

## One figure, one value

`tests/acceptance/deck-acceptance-checks.ts` reads the file as written: the figures below, wherever a slide prints them, by what each is a figure of (the
portfolio's value, the classes, each holding's value, weight, XIRR and returns, the largest fund house, sector, stock and issuer, the highest
overlap, the cost, the duration, the yield to maturity, the furthest line behind its benchmark, the market caps, the ten largest stocks, the counts of funds, categories and stocks, the sectors, stocks, fund houses and lagging lines the snapshot names, each named issuer,
each class's share of a member's holdings, what the plan buys and sells by fund, the mix after the plan). Rules:

- The same figure is the same digits, in one unit and with the same decimals.
- A printed total is the sum of its printed parts, within half of the last digit for each part and for the total.
- A share or a count may differ between two slides only when their headers name different bases.
- Where the profile table's shares are not the asset allocation's, the slide says why.
- The closest pair of funds in the snapshot and in the observations is the pair of the matrix's highest overlap.
- The portfolio's value is the sum of the holdings uploaded.
- With the adviser's plan in the deck, the AI Analyst's plan is not among the slides the deck opens with; when both are ticked, that one
  says it is its own draft.

From the sentences of the observations it reads: the fall of a tenth and the debt held, the two largest fund houses together, the weight and value of a
scheme above its limit, the weight of a debt fund that trails, the value of a fund behind its peers, an issuer's share of the debt, the counts of funds,
stock positions and companies, the value of the largest category, the direct shares, the equity and debt with hybrid funds split, the cost above the
ceiling and the value whose fee is known.

Not read, so no test here compares them: in the observations, one fund house's value and count of schemes, the five largest lines together, what the debt lends
to banks, a company's total over shares, funds and debt, the tail of small lines, the gaps to a benchmark, a fund's share of the equity fund money, the share
of high-grade credit, the cost of Regular against Direct plans and the money above a range; the snapshot's count of fund houses; the names on the
same-job table and a fund's category from slide to slide; the ratings, maturities and durations of Debt Portfolio; the tables of PMS and AIF beyond value; the
sentences of the older Observations and SWOT pages; the AI Analyst's plan; the market slides. The commentary tests of CR-0041 hold the sentences against the
slides in their own way.

How the blank part is measured: the last line of text, not the foot of its box; each paragraph wrapped at whole words with Cambria's committed widths, a line
of 1.17 of the size, the paragraph's own indent and spacing. PowerPoint can wrap one line differently, about 4% of the content area.

Looks no test sees: a box wholly inside a table, another picture in the logo's place, a chart drawn from rectangles with other names, a blank right half. The advice
and issuer checks know several wordings, not every one.

A deck doctored for each figure and for each look shows that the check fails on it. A list of figures that must be found on two slides
stops a reader that has gone blind from passing.

## What fails today

`EXPECTED_GAPS` in `deck-acceptance.test.ts` names each place with the change request that closes it. The list is compared exactly: a new failure
fails, a gap that closes must leave the list. A wrong figure is never listed. After the second pass it held 21 lines (36
after the first); CR-0047, the deck follow-ups, closed nine of them and 12 are left. The counts of the 12 and of C-47's blank page fell because
those slides are off in the opening deck (D349): only the fully ticked decks still show the gaps.

- CR-0048, the rebuild of the four additional tables (Fund Quality and Risk, Cost Efficiency, Debt Portfolio, PMS and AIF): charts drawn from
  shapes, fund names over each other, two units in one table and half-empty last pages. Since CR-0047 the four are out of the opening deck; the
  analyst can tick them.
- CR-0049, no half-empty text pages: eleven lines, each with the measured share: Review Snapshot (33% to 44% of the content area blank on every deck), the
  Disclaimer, and on small decks or last pages the fund overview, MF analysis, same job, quants, overlap, performance, older Observations, Cost
  Efficiency and the AI Analyst's first page. [CR-0049](CR-0049-full-text-pages.md) closed ten of them and CR-0048, with
  the rebuild of that slide, the line of Cost Efficiency.
- CR-0046, the debt follow-ups: the Debt Portfolio slide does not read the sovereign, REITs and InvITs against the single-issuer limit.

## Not checked by a test

- How PowerPoint draws a chart's labels, and how a page looks as a whole: every slide of the four fully ticked decks was looked at in renders
  made by PowerPoint (`scripts/office/accept-pptx.ps1`). A test cannot see a label that runs into another inside a native chart.
- The commentary's sentences against the slides: the tests of batch 6.
- The slide types `NOT_EXERCISED` in `deck-client-ready.test.ts` names.
