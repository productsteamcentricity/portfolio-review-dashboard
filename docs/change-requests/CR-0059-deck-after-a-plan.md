# CR-0059: what the deck says after a plan

- **Asked (the Moderator, 29 Dec 2026, D439):** the second follow-ups of [CR-0058](CR-0058-deck-follow-ups.md): seven points on what the deck says of a plan,
  each shown on a built deck before it was changed.
- **Status:** in review (W-286, 29 Dec 2026).
- **Scope:** the new dashboard's deck, workbook and Rebalancing screen, and their tests. No engine calculation changes: every figure already had its function. The
  current dashboard's `index.html` and its insights bundle are unchanged.

## 1. The fund houses and the number of funds after a plan (D442)

The base file is the only source of a fund's house. A fund the plan buys may be held in the file already, by any member: it then takes that holding's product
and house. Else it has the product of the list it comes from and no house; a name known from the look-through tables alone, or typed, has no product either.

One rule (`fundBookKnownOf` in `commentary/net-equity.ts`) says what is known of the holdings after the plan:

| The plan buys | Number of mutual funds after | Shares of the fund houses after |
| --- | --- | --- |
| a fund already held | stated | stated |
| a PMS, an AIF or a SIF of a list: outside the mutual fund book | stated | stated; they rise, for the book is smaller |
| a mutual fund of the list that the file does not hold | stated | not known |
| a name no list gives a product, or a typed one: it may be a mutual fund | not known | not known |

**What is lost, said plainly:** after a plan that buys a mutual fund the family does not hold, the deck, the workbook and the screen no longer state the fund-house shares
after the plan, because the file gives no house for the new fund; before, they printed shares that left that money out.

| Place, where not known | Before | Now |
| --- | --- | --- |
| Review Snapshot, "Fund houses above the cap" | IN THE PLAN, "Both stay above the cap: X% to Y% ..." | NEXT STEP; the point is not counted among those the plan acts on |
| Its strip | "Mutual funds 7 → 6", "Largest fund house X% → Y%" | the measure is left out and the next one takes its place |
| Portfolio Observations, the adviser's plan | "leaves open A and B above the single-AMC cap", "reduces the number of mutual funds from 7 to 6" | counted in "Its effect on ... further findings is not measured here." |
| Rebalancing Analytics slides | the count, and "Fewer funds, ..." | "NA" and, below the table, "NA: whether a fund the plan buys is a mutual fund is not on record." |
| Workbook, table "Fund houses, % of mutual funds" | the rows after the plan | one row: "No share after the plan is given: the fund house of a mutual fund held after it is not on record." |
| Screen, fund houses beside a plan | the columns After and Change | both empty, and the same sentence under the table |

### What the slides say the plan does with a fund house (D450, D451)

Where the fund houses after the plan are not known, no slide says that the plan exits, reduces or keeps a house, because the fund it buys may be of that house; the advice
on the house stands instead. It is still said to add to a house where it puts more money into the funds held of that house than it takes out of them, because the
fund whose house is not known can only add to it.

| The plan (invented books, "Axis" above the cap) | Before | Now |
| --- | --- | --- |
| a bond fund of another house into a new Axis bond fund | "The adviser's plan keeps Axis as it is." | the advice stands |
| a Regular plan of Axis into the Direct plan of the same scheme, whole or half | "exits Axis", "reduces Axis" | the advice stands |
| half into a held Axis fund, half into a new fund | "adds to Axis and keeps the other" | "The adviser's plan adds to Axis." |
| an Axis fund sold, less than its value into another Axis fund, the rest into a new fund | "exits Axis Large Cap, adds to Axis Balanced Advantage and keeps HDFC" | the advice stands |

It holds for the Portfolio Observations, the AMC Allocation slide and the earlier observation cards, through one function (`moveOf` in `commentary/plan.ts`).
The reason in the workbook and on the screen names only what is missing: the fund house, or the kind and the fund house.

## 2. Money taken out as cash (D443)

Where the portfolio is worth less after the plan than before, a share after it is of what stays invested, in the words Rebalancing Analytics already used.

| Place | Before | Now |
| --- | --- | --- |
| Snapshot, one company | "Raises it to X% of the portfolio" | "Raises it to X% of what stays invested" |
| Snapshot, one scheme | "... of what stays invested" only where the plan put nothing into it | wherever money is taken out |
| Snapshot, a class outside its range | "Raises equity to X%" | "Raises equity to X% of what stays invested" |
| Portfolio Observations, the plan | "After it, equity is X% and debt Y% of the portfolio."; "... at Z% of the portfolio" | "... of what stays invested" in both |
| Portfolio Observations, one company | "raises its share of the portfolio to X%" | "raises its share to X% of what stays invested" |
| Rebalance and Why; Rebalancing Analytics, the share of equity | "Equity goes from X% to Y% ... of the portfolio." | "... of what stays invested." |

## 3. A scheme that another member of the family buys (D444)

The share of a scheme after the plan counted the holdings of today only, so money put into the same scheme for another member was left out: the tag gave no figure
("Check its size again after the plan") and the Observations gave the share without that money. One function (`shareAfter` in `commentary/plan-outcome.ts`) now adds the
new lines of the same fund, for both. The tag reads "Raises it to X% of the portfolio". The check learns it, and a tag without the figure is a fault.

## 4. A line below zero (a check only)

`stripFaults` counted a mutual fund of negative value in the book; the engine leaves it out and lists it. The slide was right. The check now leaves it out too, and the
check of the Observations reads a value below zero.

## 5. A fall of the market

Item 5 is not in this piece; it waits for the owner's decision (CR-0060). The figure of a 10% decline in equity prices and the card on growth and safety are as before.

## 6. The source of the XIRR on Contributors and Laggards (D446)

Before, "XIRR: as given in the portfolio file." also beside figures marked (c) or (a), which are computed from its rows (CR-0056). Now, where such a mark is printed:
"XIRR: as given in the portfolio file; the figures marked (c) and (a) are computed from its purchase rows." Only the marks on the slide are named. The marks, their
notes and the figures are unchanged.

## 7. What the plan leaves open (D447, D448)

"After it, equity is X%" reads "After it, by asset class, equity is X%" where a hybrid fund is held now or after the plan: the classes in the list below stand on the profile's basis.

**A class outside its range** was left out of the list where the plan moved the mix, and was "the asset mix outside its limits" where it did not. Each such class is now
named with its share after the plan: "equity above its range (80.58% against 60%)". A class brought inside is among what the plan answers; one whose share on the profile's basis
is not known is counted, not named. The Review Snapshot reads the same function (`classAfter` in `commentary/plan.ts`). A holding whose
share after the plan cannot be worked out is counted among the findings not measured; it was read as zero, and so as brought within the limit.

**An answer needs a trade.** A share that fell only because the rest of the portfolio grew counted as a point the plan acts on. It counts only where the plan sells some of
the subject: the company's own shares and bonds where they are half of it or more, else the funds that hold it; for a sector, what holds shares. Otherwise the row stays a next
step. For the fund houses and the scheme the answer already rests on the limit. What makes a point worse is always said, also where nothing is bought.

## The checks

- `tests/acceptance/deck-plan-houses.test.ts`: five plans on one book; the rule, its readers, the slides, the screen and the workbook give one answer.
- `tests/acceptance/deck-plan-points.test.ts`: five decks held to every check of the Snapshot and the Observations; every old sentence put back is a fault.
- A new check reads every sentence on what the plan does with a fund house and works it out again from the holdings; it runs in every deck test that reads advice against the plan.
  Where a house is not known, that check no longer takes the plan to keep it.
- The helpers work out again, apart from the app: what stays invested, a scheme with its new lines, a class after the
  plan on the profile's basis, and whether the plan sells some of the subject.
- The check of a company after a plan did not read a paragraph that opens with a connective; it does now.

## Decisions

The Moderator's to confirm, listed for the owner to overturn.

| No. | Decision |
| --- | --- |
| D442 | the number of funds and the shares of the houses after a plan are stated only where they are known; the number needs less than the shares; the screen follows the deck |
| D450 | where the houses after a plan are not known, nothing is said of what the plan does with a house |
| D451 | except that it adds to one, where the known lines of that house gain more than they lose |
| D443 | a share after a plan that takes money out is of what stays invested, on every slide |
| D444 | a scheme's share after the plan counts every member of the family |
| D446 | the source names the figures computed from the file's rows |
| D447 | the list of what stays open names each class outside its range, with its share |
| D448 | a point is answered by a trade in its subject, not by a dilution |

One commit of this change names D442 as D440: the number was given to another decision after it.

## Digests

None moves. The pinned decks and workbooks (227 and 116) keep the values they had before this piece, in both time zones. No pinned file carries a case of this piece;
the tests above hold the new words.

## Not done

- No rule reads a fund's house from its name. That would be a new rule of the engine, for the owner to decide.
- The size at which one company is worth a row; the PMS total of Cost Analysis; the two rates of Current vs Sample; the sovereign on IPS Compliance; the words of IPS Compliance.
- PowerPoint itself was not opened: the slides were looked at as LibreOffice draws them.
