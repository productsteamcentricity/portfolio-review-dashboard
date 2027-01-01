# CR-0076: an arbitrage fund counts as cash and debt in the look-through of both dashboards

- **Asked (the owner, 30 Dec 2026, typed):**
  1. 12:13: "For arbitrage fund, the gross equity + Cash should be counted as cash as part of equity analytics and rest as debt".
  2. 12:33, to the question "Should arbitrage funds also be left out of the overlap slide?": "Leave them out".
  3. 13:40, of arbitrage funds: "In case of arbitrage funds, since all positions by the mandate of SEBI are needed to be hedged, net equity
     becomes 0, debt remains the same and rest is allocated as cash".
  4. 14:09: "One correction - The rule shared earlier, just apply it to arbitrage funds, leave other hybrid funds as it is, no change".
  5. 1 Jan 2027, on whether the current page follows too: "Yes, both pages" (D554).
- He considered the same rule for every hybrid fund and kept it to arbitrage funds.
- **Status:** in review (W-304, 30 Dec 2026; joined to the deck update and the January join by W-321, branch `feat/arbitrage-join`, 31 Dec 2026). Figures on the screen, the deck and the workbook change, so it is merged only with the
  financial review's GO.
  The current page: in review (W-325, branch `feat/arbitrage-page`, 1 Jan 2027).
- **Scope:** both dashboards: the new one since W-304, the current page since W-325 ("On the current page" below). The tax class, the category and asset class, the
  returns, the benchmark and the cost of an arbitrage fund do not change. Neither does anything of any other hybrid fund (equity savings, balanced advantage, multi asset,
  aggressive, conservative), whatever hedges its record lists.

## The rule

An arbitrage fund buys shares and sells the same shares forward: what it earns is close to interest, and a move of the share prices changes it little. The owner wants the equity
analytics to say how much of a portfolio depends on shares and on which, so the hedged shares of such a fund stand there as cash.

Each arbitrage fund is now two parts, which add up to 100% of it:

| Part | What it is | Where it counts |
| --- | --- | --- |
| debt | its debt papers and its units of debt funds | the debt analytics, without the fund's cash |
| cash | the rest: the shares it holds and its cash | the equity analytics, as one line, "Cash & Equivalents", inside the 100% |

The parts are read from the fund's record: the debt part is the debt and cash the source lists, less the rating lines the house rating map files under "Cash & Equivalents"; the cash
part is 100 less that. Where the source lists the short futures, the money that stands against them is in the fund's cash line, so the cash is taken net: shares of 60, short futures of
-60, a cash line of 65 and debt papers of 35 give 65 of cash and 35 of debt, never 125.

The two ways to work it out (the shares, the legs and the cash added up; 100 less the debt papers) agree on all 40 arbitrage records of the committed month, to 0.00. Across them the debt
part runs from 0% to 38% of a fund.

- **Which funds.** An arbitrage fund by its category or its name (his ruling of 4 Dec 2026), under any asset class. A fund of funds is none: the 25 "Income Plus Arbitrage" funds are not
  looked through, as before.
- **No guess.** A record without shares, without a rating split, or whose parts do not add up to 100 is not split. The fund then counts as it did before, and the page names it with the
  reason. No record of the committed month is in this case.
- **One place decides it:** `engine/lookthrough/arbitrage.ts`. The equity block, the debt block and the allocation of a scope read the parts from it; no view, slide or sheet works them
  out again. A holding's own record keeps its shares as held.

## The example

An invented book of 10 Crore, 2 of it in an arbitrage fund (`tests/helpers/arbitrage-world.ts`, worked by hand): 60% shares, short futures of -60%, 65% in the cash line, 20% bank papers,
15% units of a debt fund. So 1.30 Crore of it is cash and 0.70 Crore debt.

| | Before | Now |
| --- | --- | --- |
| Equity looked through, Crore | 5.80 | 5.90: shares of 4.60 and cash of 1.30 |
| Large Cap | 4.36 (75.17%) | 3.40 (57.63%) |
| Mid Cap | 1.14 (19.66%) | 0.90 (15.25%) |
| Small Cap | 0.30 (5.17%) | 0.30 (5.08%) |
| Cash & Equivalents, in the market caps | none | 1.30 (22.03%) |
| Sectors: Bank, IT, Auto | 56.90%, 28.62%, 14.48% | 45.76%, 22.03%, 10.17%, and cash 22.03% |
| Stock positions; unique companies | 11; 6 | 8; 5 |
| Debt looked through, Crore | 5.40 | 4.10 |
| Allocation by look-through: Equity, net; Debt and cash | 4.60; 5.40 | the same; of the 5.40, 1.30 is "cash in arbitrage funds" |
| Overlap: the pairs with the arbitrage fund | 46%, 48% and 25% | none; the other three pairs as before |
| Current vs Sample Portfolio: Equity; Debt; expected return | 58.00%; 42.00%; 10.96% | 46.00%; 54.00%; 10.09% |

A fund whose shares are more than its short futures (70 against 35, say) had 35% of net equity in the allocation. It has none now: his words of 13:40.

## Where it shows

| Place | Before | Now |
| --- | --- | --- |
| Portfolio Analytics on the screen, equity | the fund's shares among the caps, the sectors, the companies and the counts | "Cash & Equivalents" is the last line of the market caps and of the sectors. Under them, once: "Arbitrage funds: their hedged shares and cash are shown as cash; the rest is in debt." |
| The same, allocation by look-through | "Debt and cash" | the same line and amount; under it, small: "of which cash in arbitrage funds", with its amount and share (D506) |
| The same, debt | the fund's cash among the ratings, the issuer types and the issuers | its debt papers and debt funds alone. The lines from the debt look-through to "Debt and cash" have one more: "Added: cash in arbitrage funds (their hedged shares and their cash)" |
| Equity Analytics, the slide (C-15) and the proposed one | three columns of market caps; the largest sectors | a fourth column and a last bar, "Cash & Equivalents", in dark grey beside the gold (contrast 2.72 to 1, so a grey print tells them apart); "Top 10 Sectors and Cash"; the rule's sentence in the footnote |
| Overlap: the screen, the slide (C-17), the workbook, the overlap after a plan | the fund in the matrix, the pairs and the average | not in it. Once, small, where one is held: "Arbitrage funds are left out: their shares are counted as cash." A scope left with one fund or none says why it has no overlap |
| The workbook's Equity Analytics sheet | - | the exposure rows add up: the gross equity, and "Cash in arbitrage funds (their hedged shares and their cash)" |
| A scope whose only shares are those of arbitrage funds, the page and the workbook | the figures of those shares | no stock position, company, top list or largest sector: not applicable, "the only shares of the scope are those of arbitrage funds, which are counted as cash". The CIO pages give the same reason, never "no look-through is on file", and have no finding on a company or a sector |
| Portfolio Snapshot and Observations | the shares of the same analytics | the cards give the figures of the slides; what is judged is read on the shares held (below); no sentence calls the cash a size, a sector or a company |
| "What the plan changes", the strip of the Snapshot | "Large cap share", of the equity | where an arbitrage fund is held before or after the plan, "Large caps, of the shares held": money that goes from a bond fund into an arbitrage fund leaves it as it is |
| A plan that puts money into an arbitrage fund | read as leaning to the sectors of the fund's shares, so that "We recommend that the next equity investment does not add to ..." could be left out | such a fund leans to no sector |
| The impact of a plan: section 6 and the slide (C-29) | the fund's shares among the sizes, the sectors and the companies | the cash is the last line of the market caps and of the sectors, and it is said once whose it is: "Cash & Equivalents: the shares and cash of arbitrage funds, counted as cash." The rest line of the companies reads "Cash of arbitrage funds, and assets the source does not list by company"; on the slide, for its room, "... and assets not listed by company" |
| Economic look-through, a CIO page (the screen, the slide C-50, the workbook) | the fund's shares among the sectors, with a note on "arbitrage legs hedged" | the sectors and companies of the other funds, as Equity Analytics has them. The cash has a line of its own above the total of the sectors, and the chart names it among what it leaves out |
| Equity with the shares inside hybrid funds counted (the Observations, the plan's sentence on risk) | the arbitrage fund's shares counted before hedges, and little or nothing after them | the net equity of the allocation, one figure. "Net of hedges" is said where another hybrid fund hedges |
| Current vs Sample Portfolio, the tab and the slide (C-26; the workbook has no such sheet) | the shares the fund holds before hedges in the Equity row at 14% a year, the rest in the Debt row at 6.75% | all of it in the Debt row of its product, as on the IPS rows, and the expected return and the values after 3, 5 and 10 years follow (D517). Once, small, where one is in a column: "Arbitrage funds count as debt here: their shares are fully hedged." |
| AI Analyst | the overlap of an arbitrage fund was one of its signals | no verdict for it: "left out", never "no data", with the reason: "Arbitrage funds are left out of the overlap: their shares are counted as cash." The fund's score rests on its other signals |

Every share of the equity analytics is a share of the shares and that cash together. The page and the workbook say so beside each table ("shares of the gross equity looked through and
the cash of arbitrage funds").

## What is judged is the shares held

A table prints each share with the cash inside its 100%, as a line of its own. A sentence that judges a size, a sector or one company is about the shares, and that cash is none of them (D527,
D530): "broadly spread across market caps", the largest sector, one company above its limit. So it reads the share / (100 less the cash of arbitrage funds), the share the same shares have where
no such fund is held, and it names its base: "of the shares held" in place of "of the equity". On the example Bank is 45.76% of the table and 58.70% of the shares held.

- **One block gives those shares** (`sharesOf` in `engine/lookthrough/block.ts`): the Observations, the Snapshot and its strip, the glance, the SWOT, the lines above the tables, the CIO pages and
  the IPS rows read it, for the portfolio now and after a plan. None of them divides for itself.
- **Where only that cash is left,** nothing is said about sizes, sectors or companies, and a limit on them has no figure and no distance.
- No verdict changes because an arbitrage fund stands beside other funds: each is the one the same shares get without it.

## The IPS table

His rulings of 22 Dec 2026 stand: the allocation rows count the whole arbitrage fund as debt ("Count as debt", "Whole fund as debt"), and the cash row is as it was. The largest issuer and the
ratings follow the debt analytics (D494). The five rows on a size, a sector or a stock are measured on the shares alone (D528): a limit is a judgment on the shares, and the first rows of the same
table count the whole fund as debt, so its cash is no part of the equity these rows describe. On the example, against the Conservative profile:

| Row | Before | Now | Verdict |
| --- | --- | --- | --- |
| Equity; Debt; Cash | 46.00%; 54.00%; 8.20% | the same | the same |
| Large Cap | 75.17% | 73.91% | the same, inside the band |
| Mid Cap; Small Cap | 19.66%; 5.17% | 19.57%; 6.52% | the same, inside the band |
| Largest sector | 56.90% | 58.70% | above the limit, by 1.80 points more |
| Largest stock | 37.76% | 34.57% | above the limit, by 3.19 points less |
| Largest issuer | 33.33% | 43.90% | above the limit, by more: the debt no longer holds the fund's cash |
| Sovereign; AAA; AA+ | 7.41%; 70.37%; 16.67% | 9.76%; 60.98%; 21.95% | the same |

Under the table, after "Arbitrage funds counted as debt for these rows", which is true of the allocation rows, the page says: "Market caps, sectors and stocks are measured here on the shares alone,
without the cash of arbitrage funds." So the table and the equity analytics may print two shares for one sector, and the sentence says why. Where nothing but that cash is left the five rows have no
figure and no distance, and the reason stands under the table: "The only shares of the portfolio are those of arbitrage funds, which are counted as cash."

In the first draft of this change the five rows had the cash in their base (D494). That would have made breaches out of the cash alone, "Large Cap 0.00%, 70 points below" for an arbitrage fund beside
debt funds, and hidden real ones, 39.74% for mid caps that are 71.08% of the shares. The review found it before it was merged, and D528 replaced the rule for these rows. `engine/ips.ts`, which the
current dashboard reads too, is not changed: `engine/ips-arbitrage.ts` says what the new dashboard feeds it.

## The rulings it replaces, and those that stay

| The owner's ruling | Now |
| --- | --- |
| 3 Dec 2026, net equity of an arbitrage fund: "0 when it is negative and whatever the number is when it is positive" | replaced for the new dashboard: it has none, also where the number is positive |
| 3 Dec 2026, the arbitrage funds without futures in the vendor's file: "As debt and cash" | stays, and holds of every arbitrage fund. No monthly source for a positive net equity is needed (KI-351) |
| 4 Dec 2026, the floor at 0 of every arbitrage fund | is in use only for a fund that cannot be split |
| 8 and 9 Dec 2026, the one sentence on overlap: "A hybrid or arbitrage fund is measured on the whole fund: ..." | the word "arbitrage" goes, in every book, since it is no longer true (D495): "A hybrid fund is measured on the whole fund: ..." |
| 4 Dec 2026, which funds: "Category or name" | stays |
| 17 Dec 2026, the average yield and duration: "same as live page for arbitrage funds" | stays: an arbitrage fund counts in them with its debt and its cash together, and the page says so |
| 22 Dec 2026, the IPS rows | stay, as above |
| 19 Oct 2026, OD-30 (a) (accepted 21 Oct 2026, D-022), Current vs Sample Portfolio: "Gross equity" for arbitrage, equity savings and balanced advantage funds | replaced on 30 Dec 2026 for arbitrage funds only (D517): his words of 13:40, "net equity becomes 0". It stays for equity savings, balanced advantage and every other hybrid fund |

## No change without an arbitrage fund

A book without an arbitrage fund gives the same deck, workbook and screens as before, but for the one sentence of D495. Checked against the main branch on a book of ten funds, among them Axis
Equity Savings (its short futures are listed), Kotak Equity Savings (none are), a balanced advantage, a multi asset and an aggressive hybrid fund, with and without a plan, and on the same
book with an "Income Plus Arbitrage" fund of funds: every slide ticked, the four decks are equal to the byte; in the workbooks two cells of the Overlap sheet differ, by that sentence; of the
look-through and of every screen no other field differs.

The sample family, at each of its five scopes, gives the same result. The overlap slide prints that sentence too, but only where a scope holds fewer than two equity funds and the slide therefore
shows its hybrid funds: one of the five decks, by the two words that are gone.

## On the current page (W-325, 1 Jan 2027)

The same rule, the same funds, the same figures and the same sentences, in the current page's own places. `index.html` changes only through
`tools/patches/2027-01-01-w325-arbitrage-page.js`. On the example every figure of the tables above is the current page's too, worked by hand in `tools/regression/CR-0076-arbitrage-page.js`.

- **One function** (`ENGINE.arbitrage.split`, the new dashboard's `arbitrageSplit`) gives the two parts. On every arbitrage record of the committed month it gives the same parts, ratings, issuers and sectors.
- **Changed places:** Portfolio Analytics (screen, slides, workbook), the overlap, the AI Analyst's overlap signal, the Observations and the SWOT, the insights of the slides, five IPS rows and the
  sentence under them, the CIO pages, Current vs Sample, the post-rebalancing analytics and the impact of a plan.
- **The insights bundle is rebuilt** (`insights-7009ea07.js` for `insights-64503d1e.js`): its adapter (`app/src/insights/legacy-entry.ts`) read a fund whose record lists no share as one that nobody looked
  through, and no input of the page could say otherwise. The new dashboard does not use that file; its screens, decks and workbooks do not move.
- **The parity tests** hold the two dashboards equal with arbitrage funds: LT-25 and IP-10 are gone from the ledgers, and `cvs.parity.test.ts` compares a book with one in full.

What still differs, and why:

| Difference | Reason |
| --- | --- |
| A record whose shares, debt and cash add up to more than 100% with no short futures listed: the current page splits it, the new dashboard names it as not split | the current page's data does not carry the vendor's negative rows, so it cannot tell such a record from one whose futures are there. No record of the committed month is in this case |
| "Debt and cash" with "of which cash in arbitrage funds", and the lines from the debt look-through to it | the current page has no allocation by look-through |
| The words of the plan's strip and the line that the next equity investment leans to a sector | the current page has neither |
| The sentence of D495 | the current page does not carry it |
| The debt's ratings and issuers of other hybrid funds (LT-23, IP-07) | the vendor's negative rows again; not this rule |

## Decisions

The Moderator's, listed for the owner to overturn.

| No. | Decision |
| --- | --- |
| D490 | the reading of his words of 12:13: the cash is one line inside the 100% of the equity analytics; only the rest goes to the debt analytics |
| D491 | an arbitrage fund is in no overlap; what rests on the category (two arbitrage funds doing the same job) stays |
| D494 | the IPS rows are split by what they quote: allocation and cash as ruled, the make-up of the debt by the new shares. For the make-up of the equity, D528 |
| D495 | the sentence on how a hybrid fund is measured loses the word "arbitrage" in every book |
| D506 | "Debt and cash" stays the line it is; the cash of the arbitrage funds is named small under it |
| D517 | on Current vs Sample Portfolio an arbitrage fund counts wholly as debt, as on the IPS rows of the same deck |
| D527 | the tables keep the cash in their 100%; every judgment on a size is made on the shares alone, and where only that cash is left nothing is said. The strip "What the plan changes" the same |
| D528 | the IPS rows on sizes, the largest sector and the largest stock are measured on the shares alone; without a share, no figure |
| D530 | the findings that judge the same limits (one company, one sector) read the same shares, now and after a plan, and say "of the shares held" |

## Joined to the deck update (W-321, 31 Dec 2026)

The rule was written beside the deck update (CR-0061) and the January join. In the joined code:

- **The lines that waited for it are in:** the card on the three sizes names the cash beside them ("beside 44.83% in cash of arbitrage funds"); the IPS slide (C-12) has the sentence the page has; the debt
  slide (C-16) says what its averages count; a scope whose only shares are an arbitrage fund's has no equity slide, now or after a plan; the slide picker names arbitrage funds where they are why there is
  no overlap; "including the shares held by one hybrid fund" counts no arbitrage fund.
- **The deck update's own sentences follow D530:** the card on the largest sector, its line on the card of the sizes, and the limit beside a sector above it say "of the shares held" where an arbitrage fund
  is held, and give that share.
- **A real book by hand,** from the vendor's rows: 10 Crore, 2 of it in two arbitrage funds, with 1.25 Crore moved from a large cap fund into one of them. Every figure is the slide's.

| | Now | After the plan |
| --- | --- | --- |
| Shares; cash of arbitrage funds; the equity analytics, Crore | 4.7563; 1.3754; 6.1318 | 3.5063; 2.2518; 5.7581 |
| Debt analytics, Crore | 3.8682 | 4.2419 |
| Cash & Equivalents, of the equity analytics | 22.43% | 39.11% |
| Large Cap: of the table; of the shares held (IPS, the strip) | 47.32%; 61.01% | 31.75%; 52.14% |
| Bank: of the table; of the shares held | 20.32%; 26.20% | 14.88%; 24.44% |
| ICICI Bank: of the table; of the shares held | 4.85%; 6.25% | 3.10%; 5.09% |
| AAA; the largest issuer, of the debt | 47.71%; 7.47% | 43.51%; 6.82% |

- **No change without an arbitrage fund, checked again on the join:** 20 books (hybrid funds, a fund of funds, a small and a large family, twelve varied ones), with a plan and without: every deck is equal to
  the byte. In the workbooks and on the screens the sentence of D495 is the only difference.

## Not done here

- **"What a 10% decline in equity prices means"** (Observations): the amount is worked on the products of the asset class Equity. An arbitrage fund the base file files under Equity counts in it with its
  whole value, as before.
- **The averages** of yield and duration count an arbitrage fund with its cash (his ruling of 17 Dec 2026). On the example they are 6.79% and 2.62 years; on the debt part alone they would be 6.81%
  and 2.67 years.
- **Two texts shared with the current dashboard** stay: the rule card on overlapping funds, whose note ("no holding of a fund expected to hold equity is without one") does
  not say that arbitrage funds are left out (the overlap page does), and the line on the CIO page that so many Crore "in lines that hold equity" are looked through, which counts the arbitrage fund.
- **An arbitrage fund with no debt at all that the base file files under Debt** (one of the 40 funds has none): the CIO page's evidence on the debt then says "partial data", since the shared
  engine expects debt in a line of that class. Its figures are right.
- **A monthly source for the short futures** the vendor's file does not list: the rule does not need it.
