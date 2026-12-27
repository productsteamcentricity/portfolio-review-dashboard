# CR-0044: funds of funds that hold index funds, and no cut on a score alone

- **Asked:** the owner, two rulings of 27 Dec 2026. (A) On funds of funds that hold index funds or ETFs: "Leave them out too". (B) On an
  index fund or ETF in the AI Analyst's plan: "No, never on score alone".
- **Status:** in review (W-268, branch `fix/index-fof-and-score`, cut from `origin/main` `5ffadab`, main `d95c44eb` merged in).
- **Follows:** CR-0036 (the owner's ruling "Leave them out" for index funds and ETFs, KI-569; D312, D313, D316, D317).

## The rules (both dashboards)

**A. A fund of funds that holds index funds or ETFs is treated like an index fund.** It is out of the averages and medians that judge
active funds, is never a laggard, is never counted or named behind a benchmark, is never called up for a review for trailing one, and
reads "Strategic allocation" in the portfolio observations, and
is read against its own index where that index's total return series is on file and the base file files the fund under Equity, else against
none (KI-586).

No vendor file says what a fund of funds holds, so the scheme's own name decides:

| | Rule |
| --- | --- |
| Is one | a fund of funds (by its name or category) whose name says Passive, Index, ETF, Exchange Traded or BeES; or names an index a scheme can only track (Nifty, Sensex, BSE, Nasdaq, Bharat 22, Bharat Bond, G-Sec); or gold or silver (it holds the metal's ETF). Also a "Gold Fund" or "Gold Savings Fund" without the words fund of funds: it holds the gold ETF. |
| Is not | one whose name says Active or Omni (an Omni fund mixes active and index funds as its manager chooses); a feeder of an active overseas fund; on the words gold and silver alone, a mining, world, global or overseas fund. |

In the returns table of 30 Nov 2026: 117 of 203 funds of funds, and 5 gold funds. No fund of funds has a risk record or a look-through
on file, so no category average of the MF Analysis moves; the medians that move are the AI Analyst's three- and five-year return
medians of the sheets that file funds of funds.

**B. An index fund, an ETF or such a fund of funds is never reduced or exited on a score.** In the AI Analyst's plan:

| How a holding can be cut | For such a fund |
| --- | --- |
| Exit: two red signals or more, one of them Fund Score, Performance or Overlap, and a composite under 50 | cannot happen: Fund Score, Performance and Risk-reward give no verdict, and an overlap with a fund nothing judges is amber (D317) |
| Reduce to 6% or 3%: the composite under 70 or under 50 | removed: a score alone |
| Reduce to 10%: the weight above the 10% cap | kept, with fewer than three signals too (D336): the plan then forms no view of the fund, shows no composite, trims it to the cap and says why; under the cap such a fund stays in "Not assessed" |
| The analyst's own instruction in the Rebalancing section | kept |

The Fund Score line states the rank on file, where there is one, and that the score is built for active funds and gives no verdict. A
fund of funds that holds index funds or ETFs is named as that in every sentence that counts what is left out. The released total falls
by the cuts that are no longer made; the destinations of the other cuts follow the same rules as before. A purchase can disappear: where
the money left for a new fund falls under the 2% floor for a new position, it stays unplaced. In the 13 test books read family by family
every fund bought before is still bought; for one client of one book taken alone, a Value fund is no longer bought and the unplaced money
rises, on both dashboards. The plan has no rule for an
index fund that tracks badly, and an overlap alone cuts none.

The MF Analysis calls such a fund of funds "a fund of funds that holds index funds or ETFs" too, not an index fund or ETF.

## Tests

- `tests/parity/funds-of-trackers.parity.test.ts` with the seeded book `tests/fixtures/tracker-book.ts`: the name rule on every scheme
  of the returns table, the sentences, the medians worked again from the table, the verdicts, the cap, the cap without a view of the fund (D336), and three books in which no index
  fund or ETF is cut under the cap; on both dashboards.
- `tests/parity/mfanalysis.parity.test.ts`: an ETF fund of funds in its book, and what each page calls it.
- Restated, each with its reason beside it: `tests/parity/contributions.parity.test.ts` (its books hold a
  gold ETF fund of funds; the rule is fed in as the app feeds it, and the count of index funds not ranked is compared),
  `tests/parity/figure-rules-2.parity.test.ts` (a fund of funds of ETFs is an index fund by
  the rule), `tests/unit/insights/review-fixes-4.test.ts` (a gold ETF fund of funds is no laggard; the expense-ratio rule of D260 stays
  for a fund of funds that names an ETF and is an Omni fund).

- The synthetic sample book holds a gold ETF fund of funds, which is no longer ranked: `tests/exports/pptx/c24-fund-irr.test.ts` (one
  laggard, and the footnote's words) and `tests/unit/views/base-contributions.test.ts`. Re-pinned, each compared with main: one deck of
  the 20 deck-scan families (F14-gold-and-cash, by that footnote alone) and the methodology slide of the CIO pages.
- The deck's commentary (CR-0041) on a book that holds such funds: none is named as behind its benchmark, and every observation passes
  the commentary's own checks; in the parity file above. No sentence of CR-0041's eight test decks moves.

## Changes

- `index.html`: `2026-12-27-w268-1-funds-of-trackers.js`, `-2-no-cut-on-score.js`, `-3-insights-bundle.js`: main's page
  `E8FC6A260232250D44A2FD5207D51FD9` → `99F5ECB66D52EB37AF73B8196537E4B4` (15,943,424 → 15,949,456 bytes, SHA-256
  `4f1229fe7101bd04ee255d92d4c12755a90b0166cc03a602a90eda8c40f76782`); a second run writes nothing. The insights bundle is
  `insights-d9613265.js`.
- New dashboard: `engine/returns/own-index.ts` (`isTrackerFundOfFunds`, asked by `isIndexFund`), `engine/ai-analyst/plan.ts`,
  `insights/tests/cio-d1.ts`, and the sentences that count what is left out.
- Records: KI-575 closed, CHANGELOG, PROJECT_STATE, the parity matrix (E-29, E-47). Two faults left as they are: KI-586, KI-587.
