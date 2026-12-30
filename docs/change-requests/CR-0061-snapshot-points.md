# CR-0061: what the Review Snapshot and the Portfolio Observations call out

- **Asked (the Moderator, 29 Dec 2026, D452 to D455):** the Review Snapshot of the client deck named a small category of funds beside a much larger one,
  said nothing of the large-cap funds, of the asset classes that are not held or of an index-like return, and printed two counts of the equity look-through
  without saying why they differ; each paragraph of the Portfolio Observations ended with "Refer to" and the title of a slide.
- **Added (the Moderator, 30 Dec 2026, D468):** a review made without a transactions file has no return of the whole portfolio, so the row on active fees of
  section 4 could not print there. Section 11 gives it a rule on the funds' own figures.
- **Added (the Moderator, 30 Dec 2026, D480):** on a book that breaks no limit of a fund house or a scheme, the row on the funds of one category is among
  the six rows also where the review has a transactions file: section 7.
- **Changed after the review (the Moderator, 30 Dec 2026, D484):** which rows have a seat (a breach of a limit before every softer row, then the return or
  the fees, then the funds of one category that holds a fifth of the equity fund money or more), and six sentences that said more than their figure
  shows: sections 7 and 12.
- **Changed (the Moderator, 30 Dec 2026, D489):** the row on the active large caps has its seat right after the funds of one category, before small holdings
  and every other finding that breaches no limit: section 7. With it, beside a plan that leaves nothing invested no step is advised, and a line of cash is
  never called a sector: section 13.
- **Changed (the Moderator, 30 Dec 2026, D505):** the headline of the row of section 11 and the words of "Our view" on it name their basis, "since
  purchase": section 13, point 6.
- **Changed after the second reading of the review (the Moderator, 30 Dec 2026, D521):** a finding is judged by itself, the parts the engine merged into
  it apart, so that a breach of a limit is not hidden behind a softer row; a row loses one sentence at a time for room; the large caps are named among the
  funds behind also where a fund was bought in the last year; the yield to maturity and the modified duration of the debt are always on the slide where
  they exist; and nothing outside its own limit stands under "What is working": section 14.
- **Status:** in review (W-287, 30 Dec 2026).
- **Scope:** the new dashboard's deck (Review Snapshot C-07, Portfolio Observations C-44) and their tests. The screen and the workbook print the same
  paragraphs, so the two counts read the same there. **No engine calculation changes:** every figure already had its function, named below. The current
  dashboard's `index.html` and its insights bundle are unchanged.

Every example below is of an invented book of the tests (`crowdedBook` in `tests/helpers/argument-books.ts`): four Mid Cap funds that hold most of the money,
three small Large & Mid Cap funds, two funds each of three more categories, an index fund, two hybrid funds and next to no debt held directly.

## 1. The funds of one category (D452)

**Why the small category was named.** The engine has one finding for each category that three funds share (or two large ones), in the alphabetical order of
the category. The Snapshot keeps one finding of each kind, the first it meets, so "Large & Mid Cap" stood before "Mid Cap" whatever money each held.

**Rule.** The row is written from the categories that two or more equity funds share, an index fund left out (as the engine's own test groups them). It leads
with the category that **holds the most money** (a tie: the one with more funds). Its figure is that category's number of funds, its caption the category, and
its first sentence gives the money, the share of the equity fund money, and then **every other repeated category** in one clause, the one with the most funds
first. The row is printed where the engine has a finding of the kind, as before. What the plan does is said of the funds of the leading category.

| | Figure | Text |
| --- | --- | --- |
| Before | 3, "funds in one category" | All are Large & Mid Cap funds: ₹0.76 Cr, or 5.39% of the equity fund money. 59 companies are in two or more of them. |
| Now | 4, "Mid Cap funds" | The four Mid Cap funds hold ₹7.62 Cr, 53.92% of the equity fund money; also Large & Mid Cap (three funds), Flexi Cap (two), Large Cap (two) and Small Cap (two). |

## 2. Active fees for index-like large caps (D453)

**Rule.** Where active Large Cap funds are held, a row "Active fees for index-like large caps" is printed when either holds:

1. their three-year alpha, weighted by value, prints below zero. The figure is the Alpha column of the weighted analytics
   (`weightedAnalytics` in `app/src/views/weighted-analytics.ts`, read through `alphaOf` in `app/src/views/snapshot-measures.ts`): the alpha of MF Analysis
   for each fund, times its value, over the value. It is used only where **each** of the funds has an alpha on file;
2. the funds behind their benchmark **on the client's own cash flows** hold more than half of the value of these funds. A fund is behind where every one of
   its holdings has an XIRR and a benchmark XIRR in the facts of the review (the base file's XIRR and BMXIRR columns, or the transactions file's), has been
   held a year or more, and its benchmark is ahead by 0.10% a year or more as printed. Nothing is pooled or averaged.

"Index-like" rests on the result (no alpha, or a return behind the benchmark), not on what the funds hold. Where neither figure exists there is no row.
Two funds or more "trail their benchmarks"; one fund "is behind its benchmark", for on this slide "trails its benchmarks" is said of the return of the
whole portfolio, and the checks of the slide read it so.

**The words.** On the cash flows the figure is the funds behind, of the active Large Cap funds held ("2 of 2", "1 of 2"), with the caption "large cap funds
behind"; the text says the same count in words and then the value of all of them. One fund held in one account has its two returns as the figure. On the
alpha the figure is the alpha, with the caption "three-year alpha, two funds"; the text gives the value of the funds and says of the alpha only that it is
below zero ("... and their alpha, weighted by value, is below zero."), and a second sentence says who also trails on the cash flows.

**Worked figure (the second invented book of section 7, with a transactions file).** Its two active Large Cap funds have an XIRR of 9.45% and 10.60% a year,
against 11.65% and 11.40% for their benchmarks in the base file. With a transactions file whose benchmarks are 0.60% a year lower (11.05% and 10.80%) both
funds are still behind: the figure is "2 of 2" and the text "Both active Large Cap funds trail their benchmarks on the client's own cash flows (XIRR). The
two together hold ₹1.42 Cr." With benchmarks 1.50% a year lower (10.15% and 9.90%) only the first fund is behind. It holds more than half of the value of
the two, so the row is printed: "1 of 2", "One of the two active Large Cap funds is behind its benchmark on the client's own cash flows (XIRR). The two
together hold ₹1.42 Cr." The row does not rest on the alpha in either: that figure is used only where each of the funds has one on file and the weighted
figure prints below zero.

**Where it stands.** Its seat is right after the funds of one category (section 7, D489). On the first invented book it has no row: without a transactions
file the row of section 11 names the large caps ("Both Large Cap funds are among them."), and with one the six seats go to the row that opens the slide, to
four breaches of limits and to the funds of one category.

**In the plan:** what the adviser's plan does with these funds ("Exits one of the two funds"; "Adds to one of the two funds" is said too, and is not counted
as an answer to the point); else the step "Compare them with an index fund". A row on the funds behind (section 6) that speaks of exactly these funds gives
way to this one; and this one gives way to "A large holding that trails" where that row is of the same fund and is among the six, for it gives the fund's
size as well.

## 3. Fixed income, and the classes that are not held (D454)

**Rule.** Something is missing from the mix where debt held directly prints under 5% of the portfolio, or where a class the limits give room to (equity,
commodities, REITs and InvITs) is not held directly. Then:

- where a class is outside its range, **that row says both**: its first sentence ends with what is missing;
- else a row of its own. Where debt is under 5% it is headed "No fixed income held directly" (none), "Little fixed income held directly" (hybrid funds are
  held, and the debt with what they hold is 5% of the portfolio or more, or is not known) or "Fixed income is almost absent"; its figure is the share held
  directly, and with the debt inside the hybrid funds the text gives the figure of the profile's own row. Where debt is enough and a class is not held, it
  is headed "Asset classes not held directly".

| | Text of "Equity above its range" |
| --- | --- |
| Before | The Balanced profile asks for 40% to 60%: the distance is ₹5.86 Cr. Debt is below the range as well. New money alone would not close it. |
| Now | The Balanced profile asks for 40% to 60%: the distance is ₹5.86 Cr. Debt (0.10% held directly) is below its range too, and no commodities or REITs/InvITs are held directly. |

Debt is itself outside its range there, so the sentence says so with the share held directly; the row's last sentence ("New money alone would not close
it.") has no room on a slide of six rows. Without a profile the same book has the row of its own: "Little fixed income held directly", 0.10% "in debt held
directly", "Little stands between the equity and a fall in the market. No commodities or REITs/InvITs are held directly." In the row that says both, the
debt inside the hybrid funds is not added: the row has two lines.

## 4. Active fees, index returns (D455)

**Rule.** A row "Active fees, index returns" is printed where all of these hold:

- the review has the portfolio's XIRR and its benchmarks' XIRR **on the same cash flows**: the headline of the Returns view
  (`computeScopeReturns` in `app/src/engine/returns/scope.ts`, shown by `app/src/views/returns.ts`), with a benchmark for every flow;
- most equity funds are active: the test of the Observations' own lead on the fees (`mostlyActive` in `app/src/commentary/combined.ts`: four or more
  equity funds, three quarters of them active, holding a fifth of the portfolio);
- the portfolio is no more than 1.00% a year ahead of the benchmarks as printed, or behind them.

It gives the two returns, the number of active funds of all the equity funds, and where the portfolio stands; it takes the place of the row on a return
behind the benchmarks. In the plan: the exits among the active funds. Beside it the first card gives the gain in money, so the return is said once.

**Worked figure (the invented book with a transactions file).** Portfolio 14.81% a year, the same money in the benchmarks 14.33%: 0.48% ahead, so the row
is printed: "13 of the 14 equity funds are active, and since purchase (XIRR) the portfolio is only 48 bps a year ahead of the same money placed in the
benchmarks." With the benchmarks at 13.43% the portfolio is 1.38% ahead and there is no row.

**Two pairs of figures.** The Portfolio Observations open with the return of the **active funds alone** against their benchmarks (their own paragraph,
unchanged); this row gives the return of the **whole portfolio**, as the rule asks. Each says whose it is.

**What the engine does not give.** Without a transactions file there is no portfolio-level XIRR and no benchmark XIRR of the portfolio: the engine states
"not available" and never averages the holdings' own figures. Each holding's XIRR and benchmark XIRR and its value exist, and nothing was computed from them.
So this row is printed only in a review with a transactions file. Without one, section 11.

## 5. Stock positions and different companies

Both counts are of one set of holdings: every holding the look-through lists companies for, each company once for each holding. The old sentence named the
equity funds beside a count that also took in the hybrid funds. The words now say whose the counts are (the equity funds; the equity and hybrid funds; with the
shares held directly; or the funds and portfolios looked through) and why they differ.

| | Sentence |
| --- | --- |
| Before, Observations | 14 equity funds and 1,248 stock positions resolve to 475 unique companies, so the average company is held through more than two different holdings. |
| Before, Snapshot, in the row "More funds than separate ideas" (14, "equity funds held") | Their 1,248 stock positions come down to 475 companies. |
| Now, Observations | The equity and hybrid funds hold 1,248 stock positions between them, but only 475 different companies: the same company is held by several funds. |
| Now, Snapshot, in the same row, on the second invented book of section 7 | Only 478 different companies stand behind the 1,136 stock positions of the equity and hybrid funds: the same company is held by several funds. |

The Observations go on: "The average company is held through more than two different holdings." The Snapshot has a sentence of its own because no sentence
of a deck is printed on two slides, and a shorter one where the counts take in portfolios or shares held directly ("... of the funds, portfolios and shares
held: the same company is held more than once."). On a slide of six rows it fills the two lines of its row, and the row's second sentence ("Another equity
fund would mostly add the same shares again, for one more fee.") is then left out, as the slide does with any second sentence that has no room. The labels of
the Equity Analytics table are unchanged, and so is "unique companies" in the paragraph on the sector tilt, which gives one count only.

The Snapshot's sentence is quoted from the second invented book because on the first one the row "More funds than separate ideas" has no seat (section 7):
its slide is full of breaches of limits, the row that opens it and the funds of one category, and the two counts are then said in the Observations alone.
The second book's Observations say "1,136 stock positions between them, but only 478 different companies".

## 6. Other changes

- **No "Refer to".** A paragraph of the Portfolio Observations is its text and nothing after it, on the slide as on the screen and in the workbook.
- **The largest sector** is said in the card of the market-cap shares where it is within its limit: "The largest sector is Bank: 14.77% of the equity,
  within the limit of 35% for one sector." Above its limit it is a row, as before.
- **The debt in one card:** its yield to maturity, its modified duration and, where the credit held is mostly high grade, that share. "It is the steady part
  of the return" is not said beside a row on how little debt is held. (Section 14: the card is not printed where an issuer is above its limit or the
  duration is outside the profile's range; the two figures then stand at the foot of the slide.)
- **The funds behind in one row.** The funds behind their benchmark on two or more periods and the funds behind their category peers were two rows. They are
  one: the measure that finds more funds leads with its figure, and the other is said in its text.

## 7. Which rows are printed when more qualify than fit

Six rows fit. The seats go in this order (D484, D489): a value below its cost; the finding that opens the Observations; every row whose finding breaches a
stated limit **by itself**, by the engine's own test read on the finding without the parts merged into it (`breachesAlone`, section 14: a company, an
issuer, a sector, a fund house, one scheme, a class outside its range, the cost above its ceiling); the return against the benchmarks (section 4, or the return behind them; without a return of the whole portfolio, the row of section 11); the
row on the funds of one category, where the category with the most money holds 20% or more of the equity fund money as printed; the row on the active large
caps (section 2); then the other findings of the engine, the most important first, as before. What the mix lacks, where no class is outside its range, is no
finding of the engine: it stands among those others before the first finding that the order of the Observations puts after it, and classes that are not
held directly, beside debt enough, come last, as in the Observations. A finding that breaches a stated limit by itself is therefore never missing while a
softer row is printed, and a softer row is any row whose own finding breaches nothing, whatever the engine merged into that finding. (Until section 14
the seat went by the merged finding, and a breach could stand behind the softer row of the finding that carried it.) Where more findings breach a limit
than there are seats, the ones without a row have no softer row before them. The
active large caps are never missing while a row seated behind them is printed; and a row of the slide's own may be missing from a slide that is full, and
only then. The rows are printed as before: as far as the return in the order above, and the rest in the order of the Observations, where the active large
caps stand before the results of single funds.

**The active large caps before small holdings (D489, the Moderator, 30 Dec 2026).** The owner's second point is the result of the large-cap funds. Their row
stood among the other findings, behind "Small holdings that change little", and lost its seat to them on a full slide. It now has the seat right after the
funds of one category. Breaches of limits still come first. Where the category with the most money holds less than a fifth of the equity fund money, and so
has no seat of its own, the large caps are seated before it.

On the invented book with the Balanced profile the six rows were: the funds of one category, the fund houses, the scheme above its limit, equity above its
range, cost above the ceiling, the funds behind. They are now: the funds of one category, the active funds behind their benchmark (section 11; it names the
large caps), the fund houses, the scheme above its limit, equity above its range and cost above the ceiling. The row on the funds behind is the one that
gives way.

With a transactions file the same book opens its Observations with the active fees, so the slide opens with the row of section 4. The other five are the
fund houses, the scheme above its limit, equity above its range and cost above the ceiling, which are breaches of limits, and the funds of one category,
which hold more than a fifth of the equity fund money. The slide is full there: the active large caps, which breach no limit, have no row, and the row
"More funds than separate ideas", which opened that slide before, has none either. The Observations say both.

**A category with a fifth of the equity fund money has a seat (D480 and D484, the Moderator, 30 Dec 2026).** The owner's first point is the category that
holds the most money. Its row has a seat after the breaches of limits and the row on the return or the fees, before the other findings, where that
category holds 20% or more of the equity fund money as printed (`CROWD_SEAT`). Below a fifth it stands among the other findings in the engine's order. The
row "Our view" speaks of is printed in any case. (D480 first let small holdings and the funds behind give way before it; the seat replaces that rule.)

Example: a second invented book (`fiveMidCapBook`) that breaks no limit of a house or a scheme: five Mid Cap funds of five fund houses with 49.56% of the
equity fund money, no scheme with a tenth of the portfolio, no fund house with a fifth, two Large Cap funds behind their benchmarks, equity above its range
and cost above its ceiling. With a transactions file the six rows are: the active fees (section 4), "More funds than separate ideas", "Several funds doing
one job" (5, "Mid Cap funds"), equity above its range, cost above the ceiling and the active large caps ("2 of 2", D489). "Small holdings that change
little" and the funds behind have no row there. Where the portfolio is well ahead of its benchmarks there is no row on the fees, and the six are "More funds
than separate ideas", the category, small holdings, equity above its range, cost above the ceiling and the active large caps (one of the two is behind its
benchmark on the client's own cash flows). More than 1.00% a year behind, the first row is headed "Active fees, no better than the index" (section 12).
Without a transactions file the category opens the slide, as it opens the Observations, and the six are the category, the active funds behind (section 11;
it names the large caps), "More funds than separate ideas", small holdings, equity above its range and cost above the ceiling.

"Our view" speaks of the first row. Where the Observations open with the weak funds of one category and the first row leads with another category (the one
with the most money), "Our view" takes the words of that row. "The plan ... acts on N of the M points" counts the printed rows the plan answers, as before.

## 8. What is not done

- A review with a transactions file whose benchmark flows are incomplete has no row on active fees: the portfolio's two returns are then not on the same
  flows (section 4), and the rule of section 11 is for a review that has no return of the whole portfolio.
- The Portfolio Observations have no paragraph on the active funds behind their benchmark (section 11) or on the active large caps (section 2): both are
  rows of the Review Snapshot.
- "Other" is no asset class of the app: the classes named as missing are equity, commodities, REITs and InvITs, beside the debt.
- The row on the funds of one category does not say which of them are weak; the Observations do.
- The Equity Analytics slide keeps its two labels. The current dashboard is unchanged.
- Section 14: a modified duration above the profile's range (the engine has a finding on it) and a share of large, mid or small companies outside its
  range have no row on the Snapshot. They are no longer under "What is working", and the duration stands at the foot.
- Section 14: beside a plan whose look-through has no yield or no duration of the debt after the plan, the strip, which prints pairs, has neither; the
  figure of today is then on the slide only where the card on the debt gives it.
- Section 14: a company above its limit that is held several ways keeps the headline "One company in many places"; its first sentence states the limit.
  A way of holding it that prints as "₹0.00 Cr" is still listed in its second sentence, as before.

## 9. Tests

`tests/acceptance/deck-snapshot-points.test.ts` builds the invented book with and without a transactions file and a plan. The checks of the slide
(`tests/helpers/snapshot-checks.ts`) work each new figure and count out again, and hold every deck of the suite to the three rules both ways: a row is
printed where its rule holds and nowhere else. Each new check is shown failing on a changed slide.

Section 11: `tests/unit/commentary/snapshot-design.test.ts` changes one return or one holding period of the invented book at a time and reads the row both
ways (half by number, half by value alone, under half, too little that can be compared, a fund left out, a return of the whole portfolio, too few funds,
one or two funds behind, one large fund that the row on a large holding speaks of);
`ownRowFaults` works the rule out again from the holdings for every deck of the suite.

Section 7, D480, D484 and D489: `tests/acceptance/deck-snapshot-category.test.ts` builds the second invented book four ways (no transactions file; the
portfolio a little ahead of its benchmarks, well ahead, and more than 1.00% a year behind) and reads the six rows of each; `ownRowFaults` holds every deck of
the suite to the seats: no breach of a limit without a row while a softer row is printed, no softer row before a category with a fifth of the equity fund
money, and no row seated behind the active large caps while their row is missing.

Section 13: the same file builds that book beside a plan of one row (the tag of the large-cap row, from the plan's own result) and beside a plan that sells
every holding (the tags, "Our view", the next steps and the Observations' paragraph on the plan). `tests/unit/commentary/snapshot-design.test.ts` and
`tests/unit/commentary/every-rule.test.ts` read the plan that leaves nothing invested against one that leaves money invested, the word "exits", and the line
of cash in each of the four places. The check of a figure "k of n" is shown failing on "2 of 2" and "1 of 3" where one of two funds is behind, on another
value, and on the same counts in words.

Section 14: `tests/acceptance/deck-snapshot-breaches.test.ts` builds four generated books of the spread (point 1, and point 4 beside an issuer above its
limit) and `tests/acceptance/deck-snapshot-room.test.ts` one more and the second invented book three ways (with a fund bought 200 days before the close,
under the Balanced profile, and with a bond fund beside it: points 2 to 5); each rule is read on the printed slide. Three checks are new in `tests/helpers/snapshot-checks.ts`, and every deck of the suite is held to them through `snapshotSlideFaults`:
`breachFaults` (each finding that breaches a limit by itself against the printed words: named with its limit, or counted by the row of the largest of its
kind, or of the one the Observations open with; missing
only from a slide with nothing softer; no amount of one company in two rows; no card that praises the debt beside an issuer above its limit),
`droppedFaults` (no sentence with a fact a ruling asks for among those a row loses for room) and `debtFigureFaults` (the yield and the duration on a card
or in the strip wherever the engine has them). `ownRowFaults` judges a finding by itself in its check of the seats, `workingFaults` reads the verdict of
the profile's own table for the duration and the market-cap shares, and the check of "Our view" (`leadFaults`) follows the issuer's row where the company
row gave way to it. Each is shown failing on a changed slide. `tests/unit/commentary/snapshot-design.test.ts` reads the choice of the finding, the count of
the others and the sentences on the classes outside their ranges on invented findings.

## 10. Digests

Re-taken once, in a commit of their own, after comparing every hashed file of the base and of the head part by part: the whole XML of each slide and of each
notes page, every other part of a deck, and every cell of each sheet.

- 205 decks are hashed by the five digest files of `tests/integration`; 190 moved. In them only two slides moved: the Portfolio Observations (190 decks) and the
  Review Snapshot (185). No slide count, no notes page, no chart and no other slide moved.
- 116 workbooks; 102 moved, each in the Audit Log's line on the deck (its size and digest); in two of them the Portfolio Observations sheet as well (the two
  counts in words).
- `tests/parity/cio-batch4-step2-pins.json`: the 22 decks and the 11 workbooks moved, the five workbook values of UTC with them. These decks are hashed inside
  the app and were not unzipped.
- No view-model digest and no digest of the engine's texts moved.

Section 14 moves the Review Snapshot of the decks it changes. Those digests are not re-taken on this branch: by the Moderator's order of 30 Dec 2026 no
open branch makes digests, and the join of the deck pieces takes them once on its joined tree.

## 11. Active fees where the review has no return of the whole portfolio (D468)

**Asked (the Moderator, 30 Dec 2026).** A review made without a transactions file has no XIRR of the whole portfolio and none of its benchmarks, so the row
of section 4 cannot print there. The holdings' own figures can still say whether the active funds earned their fee.

**Rule.** A row "Active funds behind their benchmark since purchase" (one fund behind: "An active fund behind its benchmark since purchase") is printed
where all of these hold:

- the review has no return of the whole portfolio and of its benchmarks. Where it has both, section 4 decides, whichever way, and this row is not printed;
- most equity funds are active (`mostlyActive`, as in section 4);
- each equity fund is read on **its own** figures, as in section 2: every holding of it has an XIRR and a benchmark XIRR in the facts of the review (the base
  file's XIRR and BMXIRR columns) and has been held a year or more; such a fund "can be compared", and it is behind where its benchmark is ahead by 0.10% a
  year or more as printed. Only **active** funds are counted as behind: an index fund trails its index by its own cost, which says nothing about active fees;
- the active funds behind are at least half of the active funds that can be compared **by number**, or hold at least half of **their value**;
- the equity funds that can be compared, active or not, hold 90% or more of the equity fund money (`FLOWS_COVER`).

Funds are counted and their values added. No XIRR is pooled or averaged, and no return of the portfolio is worked out (`feesByFundsRow` and `onOwnFlows` in
`app/src/commentary/snapshot-rows.ts`; the figures are `facts.detail.holdings[id].returns`, the ones section 2 reads).

The figure is "N of M": the active funds behind, of the active funds that can be compared. The text gives the active funds of all the equity funds, the count
again and the share of the equity fund money that the funds behind hold; where its second sentence names the large caps, it gives the count and the share
and leaves out the active funds of all the equity funds (section 14, point 3). In the plan: what the plan does with the funds behind; else the step "Test these
funds against an index fund".

**Worked figure (the invented book, no transactions file).** 14 equity funds, 13 of them active, each held a year or more. Seven active funds are behind
their benchmark by 0.10% a year or more (16.40% against 16.90%, for one; 9.45% against 11.65%, for another). The index fund is behind as well (10.90%
against 11.00%) and is not counted. The seven hold ₹7.16 Cr of the ₹14.13 Cr in equity funds: 50.68%. Seven of 13 is at least half, so the row is printed:
"7 of 13 | active funds behind | Active funds behind their benchmark since purchase | Seven of the 13 active funds, 50.68% of the equity fund money, trail
their benchmarks since purchase (XIRR). Both Large Cap funds are among them." (figure, caption, headline and text).

The same book with one thing changed at a time:

| Changed | Behind, of those compared | Their share | Row |
|---|---|---|---|
| three of the seven are ahead instead | 4 of 13 | 15.20% of the value of the 13 | none |
| only the four Mid Cap funds are behind | 4 of 13 | 55.12% of the value of the 13 (53.92% of the equity fund money) | printed, by value |
| only three Mid Cap funds are behind | 3 of 13 | 44.10% of the value of the 13 | none |
| the largest fund was bought within the year | 6 of 12 | the funds that can be compared hold 82.62% of the equity fund money | none |
| a small fund was bought within the year | 7 of 12 | they hold 98.47% | printed: "Seven of the 12 active funds that can be compared" |
| the review has the return of the whole portfolio | | | none (section 4 decides) |

**Beside the other rows on results.** No two rows say the same fact of the same funds.

- The row of section 4 (the portfolio's own return) is never beside this one.
- The active large caps (section 2): where this row is printed it says who trails on the cash flows, so the large-cap row then rests on the three-year
  alpha alone and is printed only where that is below zero. Where the large caps are behind by the rule of section 2, the second sentence of this row names
  them ("Both Large Cap funds are among them."), unless the row on a large holding that trails is among the six and says it of each of them. Otherwise the
  second sentence is "An index fund follows its benchmark at a lower cost."
- The funds that have not kept up (section 6) are read on another measure, the scheme's own returns over one, three and five years and its rank among its
  peers. That row stays, and the order of section 7 decides whether it is printed.
- A large holding that trails gives the size and the gap of one holding. This row gives way to it where every fund it would count is that holding's and
  that row is among the six.

**Words.** "since purchase (XIRR)" is the slide's name for the client's own cash flows, as in the rows beside it. A row has two lines on a slide of six
rows. With the active funds of all the equity funds in the first sentence, the sentence on the large caps fitted them only where every fund could be
compared: with "that can be compared" it was the sentence the slide left out. Where the large caps are named, the first sentence is therefore the count
and the share alone, and both sentences fit a full slide also where a fund was bought in the last year. On the second invented book (`fiveMidCapBook`)
with one of its funds bought 200 days before the close: "Seven of the 12 active funds that can be compared, 52.96% of the equity fund money, trail their
benchmarks since purchase (XIRR). Both Large Cap funds are among them." (section 14, point 3).

**Where it stands.** It is printed in the place of the row of section 4: after a value below its cost and after the row "Our view" speaks of, before the
other findings. Its seat comes after the breaches of limits (section 7), so a slide that is full of them has no such row.
Where it is the first point, "Our view" says which half the rule found: "The portfolio is in gain, but half or more of its active funds trail their
benchmarks since purchase." by number; by value alone, "... the active funds behind their benchmarks since purchase hold half or more of the money in its
active funds." Where a fund is left out, "that can be compared" is added, and one fund is said as one fund. The counts in the row read "all of them", "both
that can be compared" or "the one that can be compared" where that is the count; beside the large caps, "All 12 active funds", "Both active funds" or "The
one active fund".

## 12. After the review (D484, the Moderator, 30 Dec 2026)

The review of this piece (V-254) found the figures right and six faults: in which rows are seated, and in sentences that said more than their figure
shows. The Moderator ruled on each (D484). No figure and no calculation changed.

1. **Seats.** A row whose finding breaches a stated limit has its seat before every softer row: section 7. The row on the funds of one category has a seat
   of its own where that category holds a fifth of the equity fund money or more.
2. **Headlines that say what is counted.** The row of section 11 counts funds, so it is headed "Active funds behind their benchmark" (one fund: "An active
   fund behind its benchmark"), with the caption "active funds behind": the funds ahead may outweigh the funds behind, and nothing in the row weighs them.
   (Both headlines now end "since purchase": section 13, point 6.)
   The row of section 4 is headed "Active fees, index returns" only where the portfolio is within 1.00% a year of its benchmarks as printed, the row's own
   measure of an index return. More than 1.00% a year behind, it is headed "Active fees, no better than the index", and "Our view" says "its active fees
   have not been earned back".
3. **Debt outside its range is said with its range.** Where debt is a later class outside its range and under 5% is held directly, the first sentence of
   the row on the mix ends, on the second invented book: "Debt (0.16% held directly) is below its range too, and no commodities or REITs/InvITs are held
   directly."
4. **"Held directly."** A class that is missing is said to be not held directly, in every sentence, caption and headline: a hybrid fund may hold some of
   it inside.
5. **Fixed income beside hybrid funds.** Where hybrid funds are held and the debt with what they hold is 5% of the portfolio or more, or is not known (no
   profile is chosen, so there is no row of the profile to take it from), the row is headed "Little fixed income held directly" and not "Fixed income is
   almost absent". "Little stands between the equity and a fall in the market" is said only where the test of the Observations finds no cushion
   (`noCushion`); otherwise the row gives the share with the hybrid funds, or says that any further debt is inside them. That share is the figure of the
   profile's own row and no other.
6. **No figure twice in one row.** The row on the large caps prints their alpha as its figure and says of it only that it is below zero. The row on debt
   outside its range does not repeat its own figure as the debt held directly.

With them: "Our view" is of the first row where the Observations open with the active fees and the return is too far ahead for a row on them; a row gives
way to "A large holding that trails" only where that row is among the six; "Any amount inside a hybrid fund is its manager's choice" is said only where a
hybrid fund is held; and the unit test on the words a client is not to read now reads the slide's own rows as well.

Sections 2, 3, 5, 7 and 11 quote these sentences and headlines as they stand now.

## 13. After the second ruling (D489, the Moderator, 30 Dec 2026)

No figure and no calculation changed.

1. **The active large caps before small holdings (D489).** Their row has its seat right after the funds of one category, before "Small holdings that
   change little" and every other finding that breaches no limit; breaches of limits still come first (section 7). On the second invented book with a
   transactions file the row is now among the six, and small holdings are not. On the first invented book with a transactions file the row that opens the
   slide, four breaches of limits and the funds of one category still fill it, and the large caps have no row there; without a transactions file the row of
   section 11 names them.
2. **A plan that leaves nothing invested (with CR-0064, D475).** Where the adviser's plan sells every holding and invests nothing, no row advises a step on
   money that does not stay invested. On the second invented book each of the six rows is tagged "IN THE PLAN", "Exits every holding"; "Our view" ends "The
   plan exits every holding, ₹9.68 Cr: nothing stays invested."; the next steps read "Carry out the plan in steps, with tax and exit load in view. Nothing
   stays invested; the money is held as cash."; and the paragraph of the Observations on the plan is "... the adviser's plan exits every holding. It moves
   ₹9.68 Cr, 100.00% of the portfolio. Nothing stays invested; the money is held as cash.", with no finding named as open, as not measured or as a next
   stage. The test is the plan's own result: money is taken out, and no asset class has a share of what stays (`nothingStays` in
   `app/src/commentary/observations.ts`). The other paragraphs of the Observations are not changed by it: each still closes with what the plan does with
   its funds, or with its advice.
3. **"Exits" where the plan exits.** In the paragraph on the plan a finding whose holdings the plan sells whole is said to be exited ("exits the large
   position behind its benchmark"), not reduced.
4. **A line of cash is no sector.** An arbitrage fund's shares and cash count as cash in the equity analytics (ruled on 30 Dec 2026 and built in another
   piece of work). No sentence of the Snapshot or of the Observations calls a line of cash the largest sector or the next largest: the row "One sector above
   its limit", the sentence on the largest sector in the card of the market-cap shares, the paragraph on the largest sector and the paragraph on the sector
   tilt leave it out (`CASH_LINE`). The market-cap shares are read by their names (large, mid and small cap), so a line of cash is never one of them.
5. **The checks.** `figureFaultsOf` held the first number of a figure "k of n" to any count its row may print, so "2 of 2" where one of two funds is behind
   was not found. Each number is now held to its own count (the funds behind, of the funds counted), and the words of the large-cap row to the same two
   counts. `tagFaults` and the check of the Observations (`truthFaults`) read the plan that leaves nothing invested both ways. The check of "Our view"
   against the opening of the Observations (`leadFaults`) took any deck for one that opens with the active fees where the slide has no row on them: it
   now asks for the pooled return of the active funds on their own cash flows, without which the Observations cannot open so.
6. **The basis of a comparison (D358; D505, the Moderator, 30 Dec 2026).** A sentence on being ahead or behind names its basis, a headline too (CR-0047;
   the row "The return since purchase trails the benchmark" has it since CR-0058). The headline of section 11 and the words of "Our view" on that row
   did not: the check of every deck (`standingFaults`) refused them wherever the row was printed. They now read "Active funds behind their benchmark
   since purchase" ("An active fund behind its benchmark since purchase") and "... half or more of its active funds trail their benchmarks since
   purchase.", the three other forms of "Our view" likewise. The words are true with and without a transactions file: the row counts each holding's own
   XIRR against its benchmark's XIRR, from the base file or the transactions file. The headline fits one line of the row. No check is loosened; the
   helper also holds "Our view" to its basis where it speaks of active funds behind.
7. **What follows from the seats, seen on the other invented books.** On the large book the funds of one category now have a seat (six Large Cap funds,
   nearly a third of the equity fund money); the first sentence of that row names the six other categories held more than once and fills the row's two
   lines, so its second sentence is left out there, as the row on the two counts of the look-through already was. The row on the funds behind their
   benchmark on two or more periods ("Funds that have not kept up") has no seat on the growth book any more, at any distance from its benchmarks: two
   breaches of limits, the funds of one category, small holdings and the missing fixed income stand before it. And where the fees open the slide beside
   two breaches of limits and the funds of one category, the large caps take the fifth seat and the missing fixed income the sixth: "More funds than
   separate ideas" and "Small holdings that change little" have no row there (the growth book 0.59% a year behind its benchmarks, under the Growth
   profile). On the large book under the Balanced profile (read beside two plans) five breaches of limits stand behind the row that opens the slide
   (fund houses, one company, equity above its range, one issuer of the debt, the cost): the funds of one category have no row there. Beside the row
   on the issuer no card praises the debt; where fewer than four cards are then printed, the value of the portfolio has a card of its own, as before.
8. **Which findings have a seat at all.** The slide reads the findings the engine ranks, as it has since CR-0050. A finding below the engine's rupee and
   share floors is supporting information: it is no item of the Portfolio Observations and no row of the Snapshot, also where it stands a little outside
   a limit. On the family book under the Growth profile the cost of running the portfolio is about 11 bps a year above the profile's ceiling, the
   engine holds that finding as supporting, and the slide has no row "Cost above the ceiling" while softer rows are printed. The check of the seats
   (`ownRowFaults`) asked a row of it; it now leaves supporting findings out, and a test shows it both ways. Nothing in the app changed for this.
9. **"Adds to the debt" only where the plan does (found in review, 30 Dec 2026).** Where the Observations find limited downside protection, the
   paragraph on the plan says that the plan "adds to the debt that protects the portfolio" where the debt after it is a tenth of the equity or more.
   The clause now also needs debt that grows in value and a share after the plan that is above nil to the digits printed. Debt that is a tenth of
   the equity or more without that (the equity was cut; or neither class is held after the plan, as where one hybrid fund is all that stays, and nil
   is a tenth of nil) is neither an addition to the debt nor a point left open: the finding is counted in "Its effect on ... is not measured here".
   The other clauses of the paragraph were read for the same: none is changed.

## 14. After the second reading of the review (D521, the Moderator, 30 Dec 2026)

The second reading (V-254) found every figure right and three faults in what the slide prints. The Moderator accepted the three and ruled two more
points with them. No figure and no calculation changed. The examples are generated books of the tests (`tests/helpers/varied-books.ts`: invented
amounts) and the second invented book.

1. **A finding is judged by itself.** The engine merges the findings on one company into one observation: a company inside the limit for one stock
   with its debt above the limit for one issuer; or direct shares that the funds also hold, with one of those companies above the limit for one stock.
   Its test of a breach reads the observation with everything merged into it. The slide gave such an observation the seat of a breach and wrote the row
   of its softer part, which names no limit; the breach itself had no row.
   - A row has the seat of a breach only where its own finding breaches a stated limit, the merged parts apart (`breachesAlone` in
     `app/src/commentary/snapshot-design.ts`). The breach merged into it is a finding of its own kind, with a row and a seat of its own.
   - Of one kind the row is written from the finding that itself breaches a limit. Of several, it is the one with the largest share (of the equity for a
     stock, of the debt for an issuer), and its sentence on the limit counts the others the engine ranks above the same limit: "ICICI Bank is 13.02% of
     the equity, above the limit of 10% for one stock; one other company is above it as well." (`othersAbove`, `withOthers`). Where the paragraph
     that opens the Observations is on one of them, the row is of that one, though another holds more: the paragraph, "Our view" and the row stay one
     finding, and the others are counted in its row (book 32, Growth profile: three companies above the limit; the Observations open with one
     held as a single line of shares, and the row is of it: "...; two other companies are above it as well.").
   - A company above the limit for one stock opens its row with the limit, and how it is held follows. Before: "Sample: ₹3.00 Cr in shares and ₹1.00 Cr
     through two funds. It is 14.20% of the equity, above the limit of 10% for one stock." Now: "Sample is 14.20% of the equity, above the limit of 10%
     for one stock. It is held as ₹3.00 Cr in shares and ₹1.00 Cr through two funds." Where room is short it is the second sentence that is left out.
   - Where the issuer's row is among the six, the row on the same company that breaches nothing gives way: it said the amount held as the company's debt
     a second time. Where that row was the one that opens the slide, the issuer's row opens it, and "Our view" is of that row. One company is one key
     of the engine's. Where the engine has not joined a bond's issuer to the company's shares, they are two findings: the row on the company then says
     its shares and its funds alone, nothing twice, and stays beside the issuer's row (book 68 of the spread, built without the cost data).
   - The card on the debt asks for the finding, not for the printed row: with an issuer above its limit no card praises the debt, whether the issuer's
     row has a seat or not.

   Book 41 of the spread, Balanced profile: the engine ranks one observation of a company that is 0.96% of the equity, with ₹1.49 Cr of its debt,
   71.85% of the debt against a limit of 15% for one issuer. Before, the slide printed "One company in many places" with the ₹1.49 Cr among the amounts
   of the company, no row on the issuer, and a card "The yield to maturity of the debt ... It is the steady part of the return." Now it prints "71.85% | of the
   debt, one issuer | One issuer above the limit | ... is ₹1.49 Cr of the debt, against a limit of 15% for one issuer.", no row on the company and no
   card on the debt. Book 47, Growth profile: a stock at 22.19% of the equity, merged into "Shares the funds already own", which named no limit; the row
   now opens "... is 22.19% of the equity, above the limit of 10% for one stock." Book 161, Balanced profile: eight findings breach a limit by
   themselves and six rows fit. Each row says one of them; the row of the larger of two companies above the limit for one stock counts the other, the
   issuer above its limit has no row, and nothing softer is printed. The Observations say every one of them.
2. **A row loses one sentence at a time.** A row too high for its place kept its first sentence and lost all the others. It now loses one sentence at a
   time from its end (`app/src/exports/pptx/components/C-07-snapshot.ts`), and its first sentence always stays. A row therefore says what must be read
   before what explains it. On book 7, Growth profile, the row "Equity below its range" keeps "Debt is above the range as well." and leaves out "New money
   alone would not close it."; before, both were left out. Every class outside its range after the row's own is now said, the classes of one side in one
   sentence ("Equity and commodities are above their ranges as well."); before, a third class was not said at all (`alsoOutside`).
3. **The large caps among the funds behind.** Where the second sentence of the row of section 11 names the large caps, the first counts the funds behind
   among the active funds, gives their share and says no more. Before: "13 of the 14 equity funds are active, yet seven of the 12 that can be compared,
   ...". Now: "Seven of the 12 active funds that can be compared, ...". Where the large caps are not named, the sentence is as it was.
4. **The yield to maturity and the modified duration of the debt (D521; the owner, 29 Dec 2026).** Where debt is held and the figures exist they are
   always on the slide: on the card on the debt, or, where no card gives them, both at the head of the strip at the foot, after the asset mix where a
   class is outside its range. They are then among the four measures printed. The labels are "Debt yield to maturity" and "Debt modified duration, years"
   (before: "Debt yield" and "Debt duration, years", last in the order of the strip, so seldom printed). On book 41: "Equity and debt 88.73% / 8.78% |
   Debt yield to maturity 7.27% | Debt modified duration, years 0.54 | Mutual funds 25". Beside a plan the strip prints each measure as a pair, so the
   two are printed there where the look-through after the plan has them as well. Bonds held directly have neither figure (book 7): nothing is printed.
5. **Nothing under "What is working" lies outside its own limit.** By the verdict of the profile's own table (the rows of the Investment Policy
   Statement): where the modified duration is outside the profile's range there is no card on the debt, and the two figures stand at the foot by point 4;
   where the credit held is mostly high grade the card "of the credit held is high grade, so interest rates are the main risk of the debt." stands in its
   place. Where a share of large, mid or small companies is outside its range there is no card of the market-cap shares, and the largest sector, within
   its limit, has a card of its own: "16.52% | of the equity is in Bank, the largest sector: within the limit of 35% for one sector." The second invented
   book under the Balanced profile shows both: its modified duration is 3.46 years against 0 to 3. Without a profile there is no such table, and both
   cards stand as before.
6. **"It is the steady part of the return."** The last sentence of the card on the debt is left out wherever the row on how little debt is held, or on
   what the mix lacks, is written, whether that row has a seat among the six or not.
7. **The checks.** Section 9. The check of the seats took a row for a breach where anything merged into its finding breached a limit, which is how the
   softer row passed; it now judges each finding by itself. The new checks read the printed slide: the words of each breach, the sentences a row
   lost, and the two figures of the debt. The card of the largest sector prints a share of the equity, so the footnote of the slide dates the equity
   holdings and says where the shares are of the part whose holdings are known, as it does beside the market-cap card.
8. **A plan that sells every holding of the book (asked by the Moderator, 30 Dec 2026).** Where nothing is bought, the portfolio after the plan holds
   nothing, and a share of nothing is no number. Before the sentence of section 13, point 2, the paragraph on the plan worked the mix after such a plan
   as nil over nil; the commentary refuses to print what is no number, so neither the deck nor the screen's pages nor the workbook were written. With
   that sentence the paragraph gives no share, and the three are written. `tests/acceptance/deck-plan-sold.test.ts` holds it on two invented books sold
   whole: without a purchase (the plan's paragraph is the same three sentences on the slide and on the screen's page; no text of the deck or of the page
   gives a share of what stays invested or a mix after the plan; each row of the Snapshot says "Exits every holding" and gives no figure after it, and
   its strip prints the value alone) and with one (the whole money into one debt fund of the app's list: "After it, by asset class, equity is 0.00% and
   debt 100.00% of the portfolio.", shares of the fund bought). With the sentence taken out the test fails on "cannot format NaN". No code changed for
   it in this section.
9. **Tests of earlier pieces that follow the slide.** On the large book of the fixtures the company that is held in many places is also the issuer
   above the limit for one issuer, so its row as a company no longer stands there (point 1). Two tests of CR-0059 read that row
   (`tests/acceptance/deck-plan-points.test.ts`). The one on money taken out now finds one row tagged "of what stays invested" on that book, the
   asset class. The one on a share that falls by dilution alone is held on the issuer's row: a tag that says the plan lowers it is refused, because
   the plan sells nothing that holds the company. No built deck of the suite now shows a row on a company left at "NEXT STEP" while its share falls
   by dilution; that rule stays with its unit test. `tests/acceptance/deck-lead.test.ts`: generated book 13, a company held as debt alone and above
   the limit for one issuer, now has the issuer's row and no row on the company. `tests/acceptance/deck-snapshot.test.ts`: on the small book the strip
   opens with the two figures of the debt (point 4).
