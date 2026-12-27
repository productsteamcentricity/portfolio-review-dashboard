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
- `observations.ts`: one rule per finding of page 1 of the CIO pages. A rule whose figure is missing writes nothing.
- An item no rule has worded (a figure missing, a sentence refused, a sentence said already) keeps the engine's sentence on the screen's
  page and in the workbook, and is not ticked for the slide: the analyst may tick it or write his own. So the slide never prints the
  engine's raw sentence by itself, and nothing disappears unseen. That a rule's sentence is never refused for its words is held by a test.
- `page1.ts`: the page with those sentences. The findings, their order in the engine, their keys and an analyst's edits are untouched;
  the screen, the workbook and the slide print the same words. The engine's own run is not changed (`ui/store.ts cioRunOfState`), so its
  tests against the current page stand; the new dashboard shows `cioWordedRunOfState`. An analyst's own words are never reworded.
- `withoutRepeats` (observations.ts): on the Observations slide and in the workbook's Slide Text a closing sentence that two findings
  share is printed once. At most eight are ticked by default; a tick the analyst sets stands.
- `slide.ts`: the slide's order (allocation, concentration, diversification, performance, debt, cost) and the slide each observation
  names ("See Overlap Matrix."), at most two that are in this deck. The slides follow from the figures: `sources.ts` declares where each
  figure of an observation is printed, or what it is worked from, so a slide is named only for a figure it carries.
- `insight-lines.ts`: the line under the title of C-08, C-11 and C-15 in the deck (C-17's footnote keeps the highest overlap: D306). The screen keeps `views/insights.ts`.
- `fund-quality.ts`: the fund table of C-46 in the deck's figures (below).
- `snapshot.ts`: the lines of the Review Snapshot, each figure the view-model's of the slide it comes from.

## The slides

| Slide | Now | No longer on the slide |
| --- | --- | --- |
| C-07 Review Snapshot | one text box of labelled lines: value and gain, allocation, market caps, sectors, stocks, fund houses, highest overlap, return, lines furthest behind, debt funds | the tiles, the cards, the notes; a dash with a reason: a fact that is not known has no line |
| C-44 Portfolio Observations | one text box, six to eight observations of two or three lines, the finding in bold | the part headings, the numbers, the cut to six a slide |
| C-08, C-11, C-15 insight | what the shares mean, with none of the Snapshot's repeated (`commentary/insight-lines.ts`) | "breaches the per-AMC cap", "well diversified", "equity sleeve" |
| C-46 to C-53 | the engine's sentences in the deck's number style (`deckWords`); one footnote of two lines | "Reading", "basis points", "Rs", the separate line of the chart's source |
| C-13, C-14, C-45 | the footnote without the word "Family"; the deck of one client or adviser still names it, on C-07 and C-44 too | |
| C-16 | the footnote says that no other debt is in the averages when a hybrid fund's debt is not | |
| C-25 cost (and the screen) | "The weighted cost and the annual cost cover only the X% of the value that has a ratio." | "The weighted cost covers ...", which left the annual cost out |
| C-40 | "Provisional: prepared without the MF Screener pack; the plan can change once it is loaded." under the title; the same words on the screen and in the workbook | |

## One place for a figure

The Review Snapshot states the plain shares. The other places say what they mean and print none of them again:

| Fact | Kept on | Taken out of |
| --- | --- | --- |
| shares of the asset classes | C-07 | the first observation; the profile observation, unless it counts the hybrid funds' parts; the C-08 line |
| shares by market cap | C-07 | the C-08 line |
| each fund house's share | C-07 | the observation (it keeps the sum of the houses above the cap); the C-11 line |
| shares of the largest sectors, the ten largest stocks together | C-07 | the observation; the C-15 line |
| the largest stock's share | C-07 | the observation on one company |
| the highest overlap | C-07, C-17 (its own slide) | the observation |
| modified duration, the value of the debt | C-07, C-44 (first observation) | the debt observation |
| the cost as a rate, the part of it that is an assumed fee | C-47, C-25 | the observation (it gives the distance to the ceiling) |
| the value of the funds behind their benchmarks | C-46 | the observation |

The sentences of C-13 and C-14 are the current page's own and the reasons on C-40 restate the holding they are about: neither is part
of this rule.

## Rules

- **A figure is of what the sentence names.** The cost of the Regular plans beside "six of the funds" is the cost of those six; a cost of
  every plan is said as "across the whole portfolio". A total of printed shares is the sum of the shares as printed.
- **Advice does not contradict itself.** New money is suggested only for a fund, by name, that is ahead of its peers and that nothing
  else in the deck speaks against: not at or over the limit for one scheme, not of a house above the cap, not reduced or exited by the
  AI Analyst's plan or the scenario, not behind its benchmark on two printed periods or on the client's own purchases; and for none
  while the portfolio holds more equity than its profile allows or too little debt. With no fund left the clause is not written.
- **A sentence gives way to a printed figure.** "No fund trails its benchmark" is not written when the Performance slide prints a fund
  behind on two periods, however small the gap, nor beside the observation on the funds' standing against their peers, which then gives
  the widest printed gap. "The largest issuer" is the first row of Debt Analytics, the Government of India too, since government
  paper counts as an issuer (CR-0040, KI-577). An issuer is said to be inside the limit, by name or as "no issuer passes the limit", only
  where the IPS single-issuer row is within it; else the sentence stops at the high-grade share. Treasury Bills, a REIT or an InvIT in the
  first row is not named: the sentence then says that no issuer passes the limit.
- **One figure for a fund's gap to its benchmark:** C-46 prints the Regular figures' difference as the Performance slide has them, in the
  form of the other slides (bps under 1%, then a percentage), and its shares at two decimals. Beside main, 18 cells of the four test
  decks differ by one hundredth of a percent, the rounding of the two printed returns.

- **Highest overlap** is quoted among the equity funds on the Snapshot too (D306 of CR-0036, CR-0038), as the Overlap Matrix slide has it.
- **Returns of a fund** in an observation are the Regular plan's, as the Performance slide prints them (D293): gap MG-2 is
  closed for Portfolio Observations. The evidence lines of PERF-06 on the Observations slide (an analyst toggle) still read the plan
  held: on the Regular plan the rule would fire on other funds, so the deck and the workbook say "Direct plan" after the
  fund's name (`direct-plan.ts`; KI-566).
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

What left the deck with the rebuilt Snapshot (the Moderator's decision D332, on the brief's rules 3.6 and C4): "This deck has no
Observations slide.", "Some tests of this kind are not yet part of this review." and the lines of the kind (what could not be assessed,
found nothing, or is not printed). No slide and no notes page of any test family may print one: `NOT_ON_DECK` in
`tests/helpers/w115a-families.ts`, and the client-ready check of `tests/helpers/deck-checks.ts` for the two sentences. The analyst reads
on the screen, in the slide picker and in the workbook's Observations sheet that no observation is shown, how many tests could not be
evaluated and why (`tests/workflows/w-115d1b-one-voice.test.ts`). That some tests are not built yet was said on the Snapshot slide only:
no screen and no sheet said it before this record either (a follow-up below).

By decision D334, on rule 3.6: "Not counted among the top three sectors: Others ..." has left the deck. It may, because on every test family whose
Snapshot names sectors the part without a sector is smaller than the last one named; the scans hold that. The row "Overlap: no finding on the
data supplied ..." gave way to the highest overlap, held against the Overlap slide, and "the asset allocation is drawn for the family only" to
the client's own allocation. The review against the risk profile reads "Reviewed against the Balanced risk profile, the portfolio leans on
equity alone." on Asset Allocation. The scans list every required sentence a deck lacks, not the first.

Two lines in the engine's own words left the observations through the rule that an item without words of its own is not ticked by default:
a line on the largest holding (family F14) and one on two fund houses above the cap (family-a-all-classes), which two worded bullets of the
same slide say. The digests of those decks were taken again for that reason as well as for the reworded sentences.

After the merge of CR-0040 (main d95c44eb) the debt sentence names the Government of India where it is the first row of the issuer table.
On the large test book an issuer above the limit through its bonds is now said on the slide. The digests of the seven files of whole decks
were taken again on top of that record's, for the wording of this record only; the figures in them are that record's.

## Tests

- `tests/helpers/commentary-checks.ts`: the checks as functions of a text and a deck. Every figure is found in the row of its slide that
  carries the name it is said of, or is worked out again from the slides or the holdings; a claim is held against the slide it speaks of;
  opposite advice on one fund, house or plan line; one figure of one subject on two slides. A limit is not a figure of the portfolio.
- `tests/acceptance/deck-commentary.test.ts`: those checks over eight decks, and each of them failing on broken sentences (a swapped pair, a
  cost of every fund said of six, two wrong figures beside a right one); no sentence is said twice; the words, the dates, the coverage note.
- `tests/unit/commentary/commentary.test.ts`: the formatter, the refusal, the observations of eight synthetic books against sums by hand.
- `tests/unit/commentary/every-rule.test.ts`: every rule, for a strength and for a finding, in every branch, with invented figures that satisfy
  it, passes the word rules; no literal of a rule holds a banned word; a rule without a case here fails the test.
- `tests/acceptance/deck-commentary-books.test.ts`, `deck-commentary-no-cost.test.ts`: a spread of synthetic books of 4 to 40 holdings
  (`tests/helpers/varied-books.ts`) with and without a risk profile, the MF Screener pack and the cost data, and the rebalancing deck built
  first in its process: no bullet in the engine's words, none refused, no figure twice (except where Fund Quality and Risk or Debt Details
  repeats it in the engine's own finding: a follow-up), no opposite advice, every limit the profile's.
- `tests/acceptance/deck-client-ready.test.ts`: the expected gaps are 6 (30 before this record's base, 19 after batch 5); object ceilings lowered (C-07 63 to 7, C-44 15 to 7, C-46 to
  C-49 by one).
- `tests/parity/insights.parity.test.ts`: the insight lines hold the current page's figures and names; the words are no longer its.

## Follow-ups

- Batch B7: when the unclassified bucket is at least as large as the third named sector, the sector sentence says the sectors are of the
  classified part. No test family has it.
- For the owner: should the analyst's screen say which tests of a kind do not exist yet? The deck no longer does.
- On other books than the eight named ones a company's, a fund's or the debt's figure of Portfolio Observations can stand in an engine
  finding of C-46 or C-48 too, a stock's gap on C-07 in one of C-46, and, when the file names no fund house for some funds, a house's
  share on C-07 in the line of C-11.
- The checks do not hold a count in words ("six funds") against its source, nor work out again the share of the gain, the value of a
  group of funds, a sector's distance above its limit and the weighted cost on books other than the eight.
- The engine's sentences on C-46 to C-49 keep one-decimal percentages, except the share of the equity fund money. KI-582.
- `components/C-07-review-snapshot.ts` draws no deck any more, but the insights bundle of the current page is built through it
  (`legacy-entry.ts` reaches `C-14-swot.ts`, which reads its title): removing it, or moving that constant, changes the bundle's bytes.
  It goes at the switch-over, with the tests that read a card through it.
