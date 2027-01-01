# CR-0071: the adviser's plan against the review's own limits

- **Asked (the Moderator, 30 Dec 2026, D476):** a plan can take a fund house or a scheme over the review's own limit, or bring two funds closer than any
  pair is today, and no page says so: only the findings that exist before the plan are tested again after it. The analyst must see it before he exports;
  the deck must say it; the screen, the deck and the workbook must read one count.
- **This record covers part A.** First step (W-299): the count. Second step (W-329, 1 Jan 2027): the panel beside the plan, the sentence of the deck and the block of
  the workbook, and the count brought up to what went live since (CR-0076, CR-0059, CR-0064). The Snapshot's strip and parts B, C and D are not done (section 8).
- **Decisions:** D476 (the rule), D556 (how the three readers say it).
- **New dashboard only.** No engine calculation changes: every figure here is one the review already computes, on the portfolio after the plan.

## 1. The rule (D476)

Every limit the review tests on today's portfolio is tested on the portfolio after the plan, by the same function. Where the plan breaks a limit that
holds today, makes a breach worse, or brings the closest pair of funds closer by five points or more, that is stated with both figures and the limit. It
is stated, never advised: the plan is the adviser's. A plan that breaks nothing adds nothing. Where a figure after the plan is not known, nothing is
claimed.

## 2. What is tested, and by which function

`app/src/views/plan-limits.ts`, `planLimits(input, afterPlan)`. The plan is the family's, and so is the count.

| Limit | The function that tests it today, run on both sides |
|---|---|
| The ranges of the classes: Equity, Debt, REITs and InvITs, Commodities | the rows of IPS Profile Compliance, `engine/ips.ts ipsActuals`, judged by `ipsDeviation` against the resolved profile |
| The credit quality: the six rating rows | the same |
| One company, one sector of the equity; one issuer of the debt | the same: each row reads the largest line of the look-through that names something; a company and a sector are shares of the shares held, without the cash of arbitrage funds (CR-0076, `engine/ips-arbitrage.ts ipsActualsOf`) |
| One scheme | every line of the Single Scheme row (`engine/ips.ts ipsSchemeLines`), each against that row's limit; a scheme held in two plans is one line (CR-0064) |
| One fund house | every house of the Fund Houses table (`views/rebalancing-analytics-vm.ts housesSide`), against the limit the review's finding on fund houses reads: the profile's Single AMC row, which is the one cap of the table unless the analyst set his own value |
| The closest pair of funds | the highest common weight among the pairs of the funds compared (`engine/overlap.ts comparedFunds`: no hybrid fund, no arbitrage fund, no PMS or AIF strategy); two plans of one scheme are no pair |

Today's side is the review's own: a test holds each of the thirteen rows read whole to the IPS row of the review's facts, figure and verdict. A scheme
and a fund house are read line by line, not only the largest, because a plan can take a second one over the limit.

One issuer is not in D476's list. It is tested because the review tests it today (the Single Issuer row, on which government paper counts: CR-0040).

**With no risk profile chosen** the review still tests four limits of its own (CR-0037, D302), and so does the count: one fund house against the cap of
the Fund Houses table, one scheme, one sector and one issuer against the limits its findings read (`insights/defaults.ts`: 10%, 35% of the equity and
15% of the debt). The ranges of the classes, the credit quality and one company have no limit then: they are listed once as not judged.

## 3. The verdicts

Each entry has its kind, its subject, the limit as the IPS table prints it, the share today and the share after the plan, and one of four verdicts:

- **breaks:** inside its limit today (or not held, or not computed, today) and outside after the plan.
- **worse:** outside on both sides, and further outside after the plan by a tenth of a percentage point or more (`WORSE_POINTS`).
- **left:** outside on both sides, and no further, or further by less than a tenth of a point. A breach the plan reduces without ending it is here.
- **closer:** the closest pair of funds after the plan has five points or more in common above the closest pair of today (`CLOSER_POINTS`). The entry
  names the two funds, what they have in common after the plan and today (nothing today where one of them is new), and today's closest pair.

`count` gives the number of each. The four counts are the one count of this change request: a reader prints from them and from the entries, and makes
no verdict of its own. A limit the plan mends (outside today, inside after it) is not an entry.

A row on "the largest" (company, sector, issuer) names the largest after the plan, with that subject's own share today; where today's largest is
another one, the entry carries it too.

**Added 1 Jan 2027 (W-332, review V-292 F2).** A range (a lowest and a highest limit) that the plan crosses from one side to the other, for the same class or name, is listed whatever the count's
verdict: the count, which compares the two distances beyond the range, gives it `worse` or `left` and is unchanged. The one list (section 7) calls it `crossed`: "Below its lowest limit today,
above its highest after the plan", or the other way round. The sentence counts such exposures apart ("from one side of its range to the other") and says the same words beside the figures.

## 4. Four rules at the edges

1. **Money waiting in a liquid fund.** With a profile the Single Scheme row counts every scheme, a liquid fund too, so a plan that parks more than the
   limit in one is listed. With no profile the scheme limit is the one of the review's finding on the largest line, which leaves a liquid, overnight or
   money market fund out (`insights/tests/cio-b5.ts`): the count leaves it out as well.
2. **A line that names nothing** (cash, a catch-all sector such as "Others", a line of the issuer list that is no issuer) is passed over, and the largest line that
   names something is judged. Until W-329 such a line on top left the whole row not judged.
3. **No pair today.** Where no pair of funds is compared today there is no pair to be closer than. The closest pair after the plan is then given where
   it has as much in common as the review calls a high overlap (`insights/defaults.ts D030.pairHighPct`, 35%), without a pair of today.
4. **A pair is compared only between funds with a company list.** A fund the plan buys that has none is in no pair; that is listed as not judged, and
   is never read as nothing in common.

## 5. What is not judged

Each of these is listed with its reason (`notJudged`), and nothing is claimed of it:

- no risk profile is chosen: the ranges of the classes, the credit quality and one company;
- the ranges of the classes, where the asset class or the equity content of a holding is not known, today or after the plan (CR-0058, D436);
- the fund houses, where the house of a fund held after the plan is not on record (CR-0059, D442);
- the schemes, where the kind of a holding after the plan is not on record;
- a row the review computes today and cannot compute after the plan (no debt is left, for the rating rows);
- the closest pair, where a fund the plan buys has no company list (section 4, rule 4): an arbitrage fund, a hybrid fund, a PMS or an AIF is in no pair in any case, so
  it is not listed for it, nor is a scheme held today;
- what the look-through tests, where the portfolio after the plan has no look-through.

## 6. Worked figures

The second invented book (`tests/helpers/argument-books.ts fiveMidCapBook`) under the Balanced profile. Today: Equity 97.12% against a range of 40% to
60%, Debt 2.88% against 40% to 60%, the largest issuer 15.89% of the debt against a limit of 15%; no fund house above the cap of 20%, no scheme above
the limit of 10%; the closest pair, a Large Cap fund and a Nifty 50 index fund, has 62.10% in common.

| The plan | breaks | closer | left |
|---|---|---|---|
| Three Mid Cap funds sold whole into the Large Cap fund of Axis | the house: 15.97% to 42.72% of the mutual fund money, cap 20%; the scheme: 8.46% to 35.21% of the portfolio, limit 10% | none | Equity, Debt, the issuer: the same figures on both sides |
| A fifth of one equity fund into another | none | none | the same three |
| One equity fund sold whole into a second Nifty 50 index fund | none | the two index funds: 100.00% in common, against 62.10% for today's closest pair | the same three |
| The three Mid Cap funds sold whole into the liquid fund of Axis | the house: 15.97% to 42.72%; the liquid fund: 0.16% to 26.90% of the portfolio, limit 10% | none | Equity 97.12% to 70.38% and Debt 2.88% to 29.62%, both still outside 40% to 60% |

No plan of the four makes a breach worse. After the fourth plan the largest issuer is inside its limit, so the issuer is no entry. The share of the
house after the first plan is its share today, raised by the value of the three funds over the value of the house's own funds (the mutual fund money is
the same on both sides); the share of the scheme is its value with the value of the three funds, over the portfolio. The test works both out that way.

The same plans with no profile chosen: the first breaks the house (cap 20%) and the scheme (the review's own 10%) and leaves the issuer (the review's
own 15%); the fourth breaks the house only, the liquid fund being left out; the classes, the ratings and one company are not judged.

The closest pair on overlaps written by hand: today's closest pair has 41.50% in common. A fund bought with 46.50% in common with a fund held is five
points above it and is given; with 46.49% it is not. A hybrid fund is in no pair. With one fund today, a pair of 35.00% is given and one of 34.99% is
not.

## 7. The three readers (W-329, D556)

One function makes the lines and the sentence, `app/src/views/plan-breaks.ts breaksOf`; the store reads it once for a plan (`ui/store.ts planBreaksOfState`) and gives the
same object to the screen, the deck and the workbook.

- **The screen:** "What this plan breaks", in section 6 under the plan, in both modes: a table of what is broken, what is taken further out and the pair brought closer, with
  the figure today, after the plan, the limit and the result. Under it, once, what could not be judged and why. It states and never advises, and it holds no export back.
- **The deck:** one sentence, the last paragraph of Rebalance and Why and of Post-Rebalancing Portfolio Analytics. It names up to three limits, those broken by the plan first, and
  counts the rest. It takes no slide more: on Rebalance and Why the type goes down to 9 pt where it must, on the analytics page an earlier paragraph gives way.
- **The workbook:** the same lines as a block at the foot of the sheet "Portfolio Rebalancing", where the plan, its units and its notes are (the first step had named the sheet
  "Rebalancing Analytics").

**Added 1 Jan 2027 (W-332).** The table and the block hold the crossed ranges too, after what the plan takes outside and before the rest; with one on the panel, the help line adds that such a
range is listed however far out. The result of an exposure taken outside reads "Taken outside by the plan" (review V-292c). Which side of a limit a share is on is judged by `ipsDeviation`, as the count judges it.

A plan that breaks nothing adds nothing to any of the three. A breach the plan leaves as it is, or reduces, is not listed: the review says it already. A missing risk profile
alone is no news; it is said beside a broken limit. The ranges of Equity and Debt count a hybrid fund by its parts, which the allocation tables do not: where one is held
the line and the sentence say so. Where the plan takes money out, a share of the portfolio after it is a share of what stays invested, and is called that.

## 8. What is NOT done

- **The Snapshot's strip:** a broken limit or a closer pair in place of another measure; its files are another piece's. With a plan in the deck, a sentence that is true of
  today only says "today" or gives way: the same.
- **The other rows of the IPS table** (market caps, listed and unlisted equity, international equity, duration, closed-ended funds, real estate, cash,
  cost): D476 does not name them. One line of `ROWS` adds a share row; the cost needs the fee of every fund the plan buys.
- **A second company, sector or issuer above its limit:** the rows on "the largest" read the largest line only, as the IPS table does.
- **A pair that moves closer below the closest pair,** and a level below which a closer pair is no news: with pairs compared today the rule is the five
  points of D476, whatever the level.
- **With no profile, a share or a bond held directly:** the review's finding on the largest line reads every holding; the count reads schemes.
- **A count of the limits a plan mends.**
- Parts B (one count of the funds of the plan), C (true plan words) and D (the strip's measures) of the change request, and the card on the mix.

## 9. Tests

`tests/acceptance/deck-plan-limits.test.ts`: eight tests on four decks of the invented book (today's side against the review's facts; the four plans of
section 6, with the house's and the scheme's shares worked out a second way and the houses listed held to the Fund Houses table's own marks; the same
plans with no profile; no plan; the edges of sections 4 and 5), and four tests of the closest pair on overlaps written by hand.

The edges are tested on the look-through after the second plan with one thing changed by hand: a line of 60.00% put at the top of the sectors (named
cash, then "Others"), of the companies (cash) and of the issuers (the clearing house of tri-party repo) changes nothing in the count, while the same line
with a sector's name is a sector above its limit; a bought fund without a company list is listed for the closest pair; without a look-through after the
plan the rows it gives today, the fund houses and the closest pair are listed with the reason, and nothing of them is judged.

`tests/acceptance/deck-plan-breaks.test.ts` ties the panel, the two slides and the sheet to each other on four plans, line by line and figure by figure, and works out each kind of
limit after the plan by hand from the fund records: a class, a fund house, a scheme, the issuer, two ratings, a company and a sector of the shares held beside arbitrage funds,
and the pair. Three books with a plan that breaks nothing print nothing; the sentence takes no slide more on 8 to 90 funds and on up to 24 more rows of the allocation.
