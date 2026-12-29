# CR-0058: what the joined deck left open

- **Asked (the Moderator, 29 Dec 2026):** the follow-ups of [CR-0057](CR-0057-deck-owner-points.md): two figures the deck no longer prints go into
  the workbook; four places where two slides say the same thing in two ways, or say more than is true; and two checks that did not see enough.
- **Status:** in review (W-284, 29 Dec 2026).
- **Scope:** the deck and the workbook of the new dashboard, and its tests. No engine calculation changes: every figure already had its function. The
  current dashboard's `index.html` and its insights bundle are unchanged.

## Two figures, in the workbook

Lines c and d of CR-0057's list "now nowhere" are out of date with this record: both facts are in the workbook.

| Figure | Where | How |
| --- | --- | --- |
| The share of each fund house before and after the plan, and how many houses are above the cap | sheet Rebalancing Analytics, table "Fund houses, % of mutual funds", With Rebalancing only | the rows of the Fund Houses slide (`buildAmcVM`) for the review and for the holdings after the plan; the last column says whether a house is above the cap, and the row "Number of houses above the cap of 20% for one house" counts them |
| The ten largest stocks together, as a share of the equity | sheet Equity Analytics, row "The 10 largest companies together" | the engine's own figure (`top10`); with fewer companies the name says how many |

Rebalancing Analytics, because it is the one sheet that has everything before and after the plan and is written only with a plan that moves
money. The sheet Fund Houses is in a Review Only workbook too, which says nothing of a plan (AC-03).

The note of Equity Analytics on what it leaves out: before, "The ten largest companies together and the two largest sectors together (figures of the
observations, not shown on the screen) are not in this sheet."; now "The two largest sectors together (a figure of the observations, not shown on the screen)
are not in this sheet."

## The words of the deck

**One band for the return against the benchmarks.** The Portfolio Observations call a difference of up to 0.25% a year, either way, close to
the benchmarks. The Review Snapshot called any difference ahead or behind. It now reads the same band (`INDEX_OUTCOME`), on the same printed difference:

| Inside the band | Before | Now |
| --- | --- | --- |
| A little behind | a row under "Needs attention", "The return since purchase trails the benchmark" | no row |
| The first card of "What is working" | a little ahead: "Earned since purchase (XIRR), against X% for the same money in the benchmarks."; a little behind or level: the gain on the money invested | "Earned since purchase (XIRR), close to the X% for the same money in the benchmarks." |
| "Our view" | "The portfolio is ahead of its benchmarks since purchase", "it has earned less than its benchmarks since purchase", or "The portfolio trails its benchmarks since purchase" | "The portfolio is close to its benchmarks since purchase" |

A negative return is no success, as before: neither the card nor our view then speaks of the benchmarks.

**One company held one way** (as shares, through one fund, or as debt) that is **not** above its limit. The row prints from 2% of the
portfolio, so its words may not say "large", nor "the whole portfolio":

| Place | Before | Now |
| --- | --- | --- |
| Headline | "A large amount in one company" | "Exposure to one company" |
| "Our view" | "a large amount rests on one company" | "it is exposed to one company" |
| Its reason | "The result of one company can move the whole portfolio." | "The result of one company reaches the portfolio through this exposure." |

Above the limit the words stay, the stronger reason among them.

**One debt issuer above its limit.** The row and our view said one thing twice. The row keeps "Debt is held for safety, and one large name can undo
it."; the reason in our view: before, "One large name can undo the safety of the debt."; now "A default by that issuer would affect more of the debt than
the limit allows."

**What the plan does with the houses above the cap** was printed by the Portfolio Observations and, where the analyst also ticks the earlier
Portfolio Insights, by its "at a glance": both close on the same houses with the same function. Where the Observations of the deck have the
sentence, the glance ends after "... are each above the 20% cap for one house."; without the Observations it still says what the plan does.

## What the acceptance pass found (D424, the Moderator's, 29 Dec 2026)

**1. The equity of a plan, on Portfolio Analytics (Proposed).** The conclusion "so more of the value moves with the equity market" rested on the asset
class alone, and a hybrid fund that is sold already holds shares. It now rests on the share of equity with the shares inside hybrid funds counted and the part
the funds hedge left out (D425), now and after the plan, and is printed only where that share rises as printed and the equity itself grows. Both figures are
CIO-E1's (`app/src/commentary/net-equity.ts`), the test behind "More equity than it seems", run on the portfolio and on the one the plan leaves. Where the hybrid funds add
under 5% of the value that test lists no finding but states its distance from the asset class, which is read.

| Case | Before | Now |
| --- | --- | --- |
| Equity rises by asset class only | "The plan raises the share of equity. Equity goes from X% to Y% of the portfolio, so more of the value moves with the equity market." | the risk figures as they are without it, then "By asset class equity goes from X% to Y%, as hybrid falls from A% to B%; with the shares inside hybrid funds counted it stays at Z%." ("goes from Z% to W%" where it falls; ", net of hedges" is added after "counted" where a fund held hedges a part of its shares) |
| One hybrid fund is exchanged for another, so the asset classes stay | nothing | "With the shares inside hybrid funds counted, net of hedges, equity goes from Z% to W% of the portfolio." where that share falls |
| Money is taken out as cash: the share rises and the equity in rupees does not | the same sentence | "The plan raises the share of equity. Equity goes from X% to Y% of what stays invested." |
| It rises with the hybrids counted too | the same sentence | the same sentence; where the two shares differ, "With the shares inside hybrid funds counted, equity goes from Z% to W% of the portfolio, so more of the value moves with the equity market." |
| A fund that is hybrid by its label, its flag or its category (CIO-E1's own test) has no split on file, now or after the plan, so the share is not known (D435) | the same sentence | no such share and no conclusion |

The profile's rows count the shares before hedges, as IPS Profile Compliance does, so a book with a fund that hedges has two figures. Where they
differ each says which it is; where no fund hedges the words are as before. The label follows CIO-E1's figure, whether or not that test lists a finding.

A share that counts the hybrid funds is never printed without the ones it cannot count (D435). The foot of the Review Snapshot and of the Portfolio Observations said nothing
of them before; it now says:
"Shares that count the hybrid funds leave out a hybrid fund (X% of the portfolio) with no split into equity and debt on file."; and for a fund the base file labels Equity,
which the profile's rows take whole: "The equity against its range counts in full a hybrid fund (X% of the portfolio) with no split into equity and debt on file." The two texts on
more equity than the asset table shows count only the hybrid funds that are in the figure ("four hybrid funds", not five). Where both kinds of share are printed and the funds differ, two sentences take the
place of the first, beginning "The equity with hybrid funds counted leaves out" and "The shares against the ranges leave out". IPS Profile Compliance and Current vs Sample already named a fund labelled Hybrid; for one labelled Equity
their words, which the current page shares, are unchanged.

What must be known (D436) is one test, `equityContentKnown` (`app/src/commentary/net-equity.ts`): the line has an asset class the application knows, and it is not hybrid by
CIO-E1's test or its split is on file. A line of negative value fails and one of zero is passed over (D437). A fund bought from a list may have no class ("Not classified"). Unless every line with a value passes, now and after the plan:

| Place | Before | Now |
| --- | --- | --- |
| Portfolio Analytics (Proposed), the last paragraph | "equity goes from Z% to W% of the portfolio", the fund left out | the risk figures alone |
| Review Snapshot, a mix outside its range | IN THE PLAN "Lowers equity to X%", counted among the points the plan acts on; for another class the same | NEXT STEP, as without an answer; not counted |
| Portfolio Observations, the adviser's plan | "After it, equity is X% and debt Y% of the portfolio."; the limited downside protection answered or left open | no such sentence; the findings on the mix and on the protection are among those whose effect "is not measured here" |
| Rebalance and Why, the change of allocation | "Equity goes from X% to Y%" among the classes | the other classes, "Not classified" among them; the lead stays |

The tables of the asset classes print every row as before, "Not classified" among them. Where no hybrid fund is held, now or after the plan, the sentence of Portfolio Analytics
(Proposed) is "Equity goes from X% to Y%", without "With the shares inside hybrid funds counted".

| Place | Before | Now, where the two differ |
| --- | --- | --- |
| Review Snapshot, "More equity than it seems" | "equity, hybrids counted" | "equity, net of hedges" |
| Review Snapshot, "Equity above its range" | "in equity, hybrids counted" | "in equity, before hedges" |
| Portfolio Observations, effective equity | "Including the shares held by four hybrid funds (A), equity is X%.", with a profile the share before hedges | "Including the shares held by four hybrid funds (A), net of hedges, equity is X%.", the share net of hedges in both cases |
| Portfolio Observations, the profile, inside its limits | "at X% against a range of" | "at X% before hedges, against a range of" |
| Portfolio Observations, the profile | "Counting what the hybrid funds hold, equity is X% of the portfolio" | "Counting what the hybrid funds hold, before hedges, equity is X% of the portfolio" |

**2. One company, on the Review Snapshot, With Rebalancing.** "Add no more to this company" stood beside a plan that buys a debt fund which lends to it.
The row now reads the company in everything the plan leaves: the engine's own look-through (`exposures`, which the finding itself reads) of the
holdings after the plan, its shares, the funds' shares of it and its debt.

| The plan | Before | Now |
| --- | --- | --- |
| raises the company's share | NEXT STEP "Add no more to this company", and at the foot "Then add no more to N." | IN THE PLAN "Raises it to X% of the portfolio"; nothing at the foot |
| lowers it | the same, or what it sells of the shares held directly | IN THE PLAN "Lowers it to X% of the portfolio" |
| leaves the figure, and puts money into a line that holds the company, or into one whose holdings nobody lists | the same | NEXT STEP "Track the total held in this company" |
| does none of these | NEXT STEP "Add no more to this company" | the same |

One debt issuer above its limit has the same rule, "of the debt"; its steps are "Place the next bond elsewhere" and "Check the issuer again after the plan"
("Track the total held in this issuer" beside a plan that adds to the name).

The same rule holds on the Portfolio Observations (D425): "We recommend placing the next maturity or purchase elsewhere." stood beside a plan that raises the
issuer's share of the debt. Now "The adviser's plan raises its share of the debt to X%." ("of the portfolio" where no issuer limit is passed). A plan that adds to the
name without raising that share has "The adviser's plan adds to it." for its own shares and bonds, else the item ends at its finding.

**3. What the plan does, beside the point.** IN THE PLAN now also stands where the plan changes the figure of a row without answering it. Our view
counts, and the foot closes, only the points the plan answers ("acts on three of the six points").

| Row | Before | Now |
| --- | --- | --- |
| Fund houses above the cap | IN THE PLAN "Lowers the share of both houses" or "Brings it to X% of the fund money"; where one of them grows, NEXT STEP "Check the house shares after the plan" | IN THE PLAN "Both stay above the cap: A% to B% and C% to D%", "One stays above the cap: ...", "Both come inside the cap: ..."; one house "Stays above the cap: A% to B%" or "Comes inside the cap: ..."; three or more, "Two of the three stay above the cap"; where the plan takes a house above it, the largest rise first with its house: "Raises N from A% to B%; another house goes above the cap" or "Takes N above the cap, A% to B%"; of two houses, where one rises and the other stays, "Raises N from A% to B%; both stay above the cap" |
| One scheme above the limit, where the plan adds to it | NEXT STEP "Check its size again after the plan" | IN THE PLAN "Raises it to X% of the portfolio" |
| The same, where its share rises only because money is taken out | the same | IN THE PLAN "Raises it to X% of what stays invested" |
| Funds or holdings the plan adds to (a fund that has not kept up, a large holding that trails, one manager, five single names) | NEXT STEP "Follow these results after the plan", "Check its result again after the plan" and the like | IN THE PLAN "Adds to this fund", "Adds to two of the four funds" |
| The same, where the plan leaves the shares as they are and another plan of the deck does otherwise than the step | "Check the house shares after the plan" | "Set a date to be inside the cap" |
| One sector above its limit | only where it falls: "Brings it to X% of the equity" | also "Raises it to X% of the equity" |
| A class outside its range | only where it moves towards the range | also where it moves away; equity by its share with the hybrid funds counted, and where that stays the step is "Shift within the portfolio in stages" in place of "Check the mix again after the plan" |

**4. Contributors and Laggards names its basis.** The slide ranks by the return since purchase, the Snapshot and the Observations also speak of fixed
periods, and one fund may be ahead on one and behind on the other.

| Place | Before | Now |
| --- | --- | --- |
| Heading | "(By Weighted Contribution)" | "(By Weighted Contribution Since Purchase)" |
| Heading | "(By Return Against Benchmark)" | "(By Return Since Purchase Against Benchmark)"; with lines ranked by a 3Y or 1Y return, "(By Return Against Benchmark, Since Purchase Unless Marked)" |
| No laggard | "No line is behind its benchmark." or "No ranked line is behind its benchmark." | "No line compared with its benchmark since purchase (XIRR) is behind it." |

The marks (c) and (a) of CR-0056 are returns since purchase as well, computed from the file's own rows: they are not the marks (3Y) and (1Y), and the headings stay as above with them.
| No contributor | "No line contributes positively, so no line is called a contributor." | "No line has contributed positively since purchase (XIRR), so no line is called a contributor." |

The screen and the workbook keep their words.

**5. The Review Only deck of a book that keeps a plan** left 39% of its second page of Observations blank, because a part of the page prefers to start a
new one. A page 28% blank or more is now never the price of that (CR-0049 allows no text page 30%). That deck is the ninth of the acceptance.
The same deck left 35% of its page "Portfolio at a glance" blank: where the widest gaps leave room, the boxes of that page now take it, up to 24 pt each.

**6. A class outside its range is not "working".** With a risk profile the card of the mix said "Equity is above its range." under "What is working".
Now there is no card of the mix where a class is outside its range; the next true card takes its place, and the row "Equity above its range" stays. In a Review
Only deck the figures of the mix, which AC-03 asks of the Snapshot, are then the first measure at the foot, under "Where the portfolio stands": "Equity,
hybrid and debt", as figures only. The measures there then take the width each needs, and the last of the four gives up its place.

**7. One advice on a gap to the range.** The Observations said "We recommend closing the gap with fresh inflows first and with changes that carry little
tax, or agreeing that another profile is more suitable." where the Snapshot said new money alone would not close it. Both now follow the Snapshot's rule
(new money up to 20% of the value): above it "We recommend shifting within the portfolio in stages, starting with the changes that carry little tax, or
agreeing that another profile is more suitable."; up to it "We recommend closing the gap with new money first and with changes that carry little tax, or ...". The words are those of the
Observations everywhere: the deck, the screen and the workbook.

## The checks

- **A name with a number in it** (`tests/parity/both-dashboards.ts`). Two texts with a number in both were compared by the number alone, so "360 ONE
  Liquid" passed as "360 ONE Flexicap". The words are now compared too. Not in a sentence (more than twelve words and a full stop): there
  the figures are compared and the wording is each page's own. What only writes a figure is no word: its unit, the mark of a partial figure,
  "to" for a dash.
- **The Snapshot against the Observations** (`stanceFaults` in `tests/helpers/snapshot-checks.ts`): ahead, close to or behind, wherever the Snapshot says
  it (our view, a card, a row), on every book that prints both, and failing on another word.
- **A return without a benchmark's return.** The check of the Snapshot's return took any figure printed on three other slides. It is now held to the
  portfolio's own return in the transactions; a return that no transactions give is a fault.
- **The equity conclusion of a plan** is worked out again from the holdings and their look-through, on every book with a plan and on one where equity
  really rises; the old sentence put back is a fault.
  `tests/unit/commentary/net-equity.test.ts` holds the categories taken as hybrid to CIO-E1's, and the figure to the splits, to six decimals, where that test lists no finding.
  It is worked out net of hedges, also on a book whose plan raises the share before hedges and lowers it after them.
- **IN THE PLAN** (`tagFaults`): the houses, the sector, the company and the issuer after the plan are worked out again from the holdings the plan leaves
  (`companyIn`), and "add no more" beside a plan that adds is a fault. The Snapshot checks also read a consolidation of the large book.
- **What is working** (`workingFaults`): no card speaks of a breach, nor of a mix with a class outside its range; three books with a profile.
- **No basis named** (`standingFaults`) reads Contributors and Laggards too.

- `deck-picker-memo`: the deck's inputs now carry the page's reference blocks (`refs`, for the companies held after a plan). They are read
  once per page and never replaced (`pageCioRefs` in `ui/store.ts` gives back the object it made first), so the picker's slide plan cannot go
  stale by them: the test names them as an exception with that reason, beside the index proxies.

### What comparing the words uncovered

On ten runs of six parity books no other fund, house or figure was found. The three differences in names and labels:

| Where | Current page | New dashboard | |
| --- | --- | --- | --- |
| Workbook, base-file sheet, fund house | "360 ONE" | "360" | decided: the sheet has the label of the file (BD-19) |
| Workbook, AI Analyst, the note of the cap applied | "20%" | "20% of the mutual-fund book" | the sentences of the AI Analyst (BD-03) |
| Deck, tax classes, ELSS, long term after | "More than 12 months (3-yr lock-in)" | "More than 12 months; 3-year lock-in per instalment" | the wording; no entry names it, so the comparison of the book of real names reports it |

In sentences, which the rule leaves to each page, two more were read by eye:

- AI Analyst: which of two overlapping funds is "the weaker of the two" can be the other one. It rests on the composite score, and without a
  Screener pack the new dashboard has no fund score to put in it (BD-03).
- The drafted rationale of a sale has no closing "Reallocation suggested to ..." (D69 W7, BD-27; BD-30 for the other books).

## Decisions

The Moderator's to confirm, listed for the owner to overturn.

| No. | Decision |
| --- | --- |
| D424 | the seven points of the acceptance pass are part of this change |
| D425 | what moves with the equity market is the equity net of hedges, now and after the plan; the profile's rows keep the share before hedges; beside a plan that makes a point worse, its largest rise comes first |
| D435 | no looked-through share and no conclusion where a fund that is hybrid by CIO-E1's own test has no split on file; no slide leaves such a fund out of a share without saying so |
| D436 | a share of equity after a plan is stated, and an answer to the mix is given, only where what every line holds in shares is known: it has an asset class, and a hybrid fund has a split on file |
| D437 | a line of negative value has no known part in a share of equity: D436 is silent on such a portfolio; a slide speaks of the shares inside hybrid funds only where one is held |
| D427 | the fund houses before and after the plan are in Rebalancing Analytics, not in Fund Houses |
| D428 | inside the band the return is a card under "What is working" and no row: it is no fault to act on |
| D429 | "through this exposure", not "through this holding": the row not above its limit prints for two lines of one company |
| D430 | the sentence on the plan stays on the Portfolio Observations |
| D431 | in the parity check a sentence is compared by its figures only |
| D432 | IN THE PLAN also where the plan only changes a point; our view counts the points it answers |
| D433 | no card of the mix where a class is outside its range; its figures at the foot in a Review Only deck |
| D434 | the headings of Contributors and Laggards name the basis on the slide only |

## Digests

Re-taken in Asia/Kolkata and UTC, the same moves in both. Decks and workbooks moved; no view-model did. The counts are against main; the foot of the Portfolio Observations
(D435) moved some of the same values a second time and none that had not moved before; D436 moved none, for no book of the digests has a plan that buys a fund.

| File | Values moved |
| --- | --- |
| `w153-total-zero-by-rounding` | 199, the 20 family decks of its second table among them |
| `two-plans-no-direct-unchanged`, `w232-stage3-unchanged`, `w240-eight-pages-unticked` | 5 in each |
| `w144b-negative-total-rest` | 4 |
| `cio-batch4-step2-pins.json` | 33 (22 decks, 11 workbooks), and the 5 workbooks that differ in UTC |

- **Decks**, compared slide by slide on 22 of them: the Review Snapshot (a mix outside its range at the foot and no longer a card; the next card takes its place), Contributors and
  Laggards (its basis), the Portfolio Observations (one advice on a gap to the range; at the foot of it and of the Review
  Snapshot, a hybrid fund with no split, which "More equity than it seems" no longer counts among its funds), and Observations (the boxes of the glance are taller; the
  same words).
- **Workbooks:** Equity Analytics (the row of the largest companies and the note), the same advice in Portfolio Observations, and the deck's own
  digest in the Audit Log. The Audit Log of a workbook lists every file made before it in the session, so a workbook also moves where only the deck of an earlier scope did.
- The new table of Rebalancing Analytics is in none of them, for none has a plan that moves money.

## Not checked

- The AI Analyst's draft against what its funds hold of a company: it is held to the shares and bonds held directly, as before.
- The words of a sentence of the two dashboards against each other (D431).
- The Snapshot compares the two returns also where the benchmark's covers part of the flows; the Observations then say nothing of it, and so
  there is nothing to hold the Snapshot's words against. As before this change.
- The Observations' equity decline of 10% is worked on the asset class, before the shares inside hybrid funds. As before this change.
- One company's row and the two houses' say "of the portfolio" or the two pairs of shares also where money is taken out and the plan adds nothing to them.
- A fund bought from a list with no asset class is counted neither among the mutual funds nor in the shares of the fund houses after the plan, on the Review Snapshot and in the
  Rebalancing section. As before this change.
- PowerPoint itself was not opened: the slides were looked at as LibreOffice draws them.
