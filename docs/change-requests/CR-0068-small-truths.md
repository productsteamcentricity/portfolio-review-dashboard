# CR-0068: six small points of the deck, the workbook and the screen

- **Asked (the owner, 30 Dec 2026):** "Open and start coding on all parts simultaneously"; the six points are the Moderator's list of what a reader of one
  output could not square with another. Each was shown on a built deck, workbook or screen before it was changed.
- **Status:** in review (W-295, 30 Dec 2026).
- **Scope:** the new dashboard. No cost, share, limit or return moves. The current dashboard's `index.html` and its insights bundle are unchanged.

Every figure below is of the invented test books.

## 1. Portfolio Cost: a line stands under its own class (D466)

The table grouped its lines by the rule their fee is read by, so a PMS whose fee is not on record stood under "Other" and the class totals were not those of the asset
allocation. A line now stands under the class it was matched in, or else the class its product names. "Other" is shares, bonds, deposits and what names none
of the four. One function (`costClassOf` in `engine/cost.ts`) says it for the screen (section 9) and the slide (C-25); the rule a fee is read by is as it was.

| The large book, Rs Cr | MF | PMS | AIF | Other | Total |
| --- | --- | --- | --- | --- | --- |
| Before | 93.00 | 13.00 | 24.00 | 76.00 | 206.00 |
| Now, and in the asset allocation | 93.00 | 51.00 | 24.00 | 38.00 | 206.00 |

| Place | Before | Now |
| --- | --- | --- |
| Expense ratio of a line without one | NA | Not given |
| Its contribution | NA | NA |
| The total's label, where some value has no fee | "TOTAL WEIGHTED AVG COST" | "TOTAL WEIGHTED AVG COST (COVERS 81.6% OF THE VALUE)"; the screen's label the same way |
| Slide, footnote | "5 schemes have no expense ratio for the plan held: NA, left out of the cost." | "5 instruments have no fee on record: Not given, left out of the cost (contribution NA)." |
| Screen, note | "5 schemes have no expense ratio for the plan held: each is shown as NA and left out of the cost and the coverage." | "5 instruments have no fee on record: their ratio is "Not given", their contribution NA, and they are left out of the cost and the coverage." |
| Screen, the assumed fees | "PMS default = 150 bps, AIF default = 250 bps." | the slide's words: "A PMS in the reference data is taken at 150 bps, an AIF at 250 bps." |

**No cost figure moves.** 49 books, 520 runs (both plans, every distributor, typed ratios) and 3,780 lines were worked out by the code before and after this change: the
weighted cost, the annual cost, the coverage, and the ratio and contribution of every line are the same. A class's subtotal is the sum of the lines now under it. Each class that
appears has its heading and its subtotal: a test book of fifty holdings the reference data does not know, all of them under "Other" before, takes eight rows and one page more.

Cost Efficiency (C-47) and its sheet do not group by class and already say what their cost covers.

## 2. "Not classified" everywhere (D375)

A holding whose Asset Name is blank or is no class the page knows was "Unknown" in the asset allocation and "Not classified" in the holdings table beside it. It is "Not
classified" in both, and wherever a class is printed: the allocation tables and charts by class, client and distributor, Current vs After, the SWOT, the notes, the
workbook's allocation sheets, and the sentences on the asset mix ("the part not classified"). One table of names (`ASSET_LABEL` in `model/review.ts`) holds the words.

What is not classified is no class, so it leads nothing. Where it is the largest part, the sentences rank the classes without it:

| Place | 60% not classified, 25% equity, 15% debt | 45% not classified, 30% equity, 25% debt |
| --- | --- | --- |
| Asset Allocation, the slide (C-08) | "More than half of the portfolio is not classified; equity is the largest class." | "A part of the portfolio is not classified; equity is the largest class and debt the next." |
| Asset Allocation, the screen | "60.00% of the portfolio is not classified; equity is 25.00% and debt 15.00%." | "No asset class holds half of the portfolio: the part not classified is 45.00%, equity 30.00% and debt 25.00%." |
| Weighted Portfolio Analytics (C-54), when its paragraph on the mix is printed | "The largest part of the value, 60.00%, is not classified. Equity is the largest class, with 25.00%." | the same, with 45.00% and 30.00% |
| SWOT, a class of 85% or more | the part not classified is no "concentration in a single asset class" | the same |

The holdings table of section 6 and slide C-28 give a holding whose Asset Name is not a known class to "Not classified" too, as the allocation always did; before, it
stood there under the file's own word. The key of the class in the figures' names stays as it was.

D-039 (point 3) had named the row "Unknown". Only the word changes: such a holding is given no class, its row comes last, and the note lists the names read.

## 3. Government paper above the limit for one issuer (D474)

Government bonds and Treasury Bills count toward the limit for one issuer: the owner's ruling of 27 Dec 2026, "Count both, as today"
([CR-0040](CR-0040-debt-rating-issuers.md), KI-577). The Single Issuer row of IPS Compliance can so be above its limit by the Government of India, and nothing on the deck said how
to read it. The figure and the breach stay. Where the row's issuer is the Government of India or Treasury Bills, and only there, the footnote of C-12 and the notes of the
screen's table add:

> The Single Issuer is government paper, funds' state loans included: a limit to note, not the credit risk of a company.

The source gives the state loans that a fund holds under "Government of India", so the line names the paper and not one issuer (D496). A state loan held directly is an issuer of its
own, by its name, and is not in that share ([KI-592](../KNOWN_ISSUES.md)): hence "funds' state loans". Treasury Bills are a line of their own and hold no state loan: where they are
the breach the line says "government paper" alone.

| The debt (15% for one issuer) | The row | The line |
| --- | --- | --- |
| government 22%, a company 9% | 22.00%, +7.00% | yes |
| a company 22%, government 9% | 22.00%, +7.00% | no |
| government 24%, a company 20% | 24.00%, +9.00% | yes, of the government only |
| a company 20%, government 18% | 20.00%, +5.00% | no: the row's figure is the company's, and the line would seem to excuse it |

The Portfolio Observations and the Review Snapshot name companies only, as before.

## 4. REITs and InvITs on IPS Compliance

The REITs/InvITs row is the value of the holdings of that class over the portfolio (CR-0027, D268); Debt Analytics lists the issuers inside the debt, a REIT whose paper a debt
fund holds among them. Both are right, on two bases: on the plan book 0.00% of the portfolio beside 4.41%, 1.83% and 1.70% of the debt in three such issuers. Where the debt
look-through lists one, C-12's footnote and the notes of the screen's table say: "A REIT or an InvIT held by a fund counts with the fund."

The issuers are known by name ("REIT", "InvIT", "Realty Trust", "Infra Trust", "Infrastructure Trust", "Highways Trust" and the like). A securitisation trust is none. A trust whose
name does not say it is an InvIT is not found; the note is then left out, and no figure depends on it.

## 5. Two shares of one issuer

A bond held directly has an issuer in its name and no rating on file, so the issuer shares are of the debt looked through and those bonds together, and the shares by rating and by type of
the debt looked through alone (CR-0040, item 4). On the large book the sovereign rating is 8.19% of Rs 20.00 Cr, and its issuers, the Government of India and Treasury Bills, are 3.79%
and 0.30% of Rs 40.00 Cr: one amount, Rs 1.64 Cr. One basis for both would leave out the bonds or invent a rating for them, so the words say why:

| Place | Before | Now |
| --- | --- | --- |
| Debt Analytics: slide, screen and sheet | "The issuer shares include 3 bonds held directly (20.00 Crore): each share is of the debt looked through and those bonds together." and, on the slide, "They are in the issuer table only." | "The issuer shares are of a larger total, with 3 bonds held directly (20.00 Crore) that have no rating or issuer type on file." |
| IPS Compliance, where a bond held directly has no rating on file | nothing | "The credit ratings leave out the bonds held directly that have no rating on file." |

The analyst's bonds file can give some of the bonds a rating: the ratings then count these, and the sentence speaks of the others. With a rating for every bond it is not there.

## 6. The project state

`docs/PROJECT_STATE.md` is at main `88af98b7` (pull requests #284 to #310).

## The footnote of C-12

It holds two lines; a sentence that does not fit after those before it is left out of the slide and stays on the screen, by the deck's own rule. The order is by what the table cannot do without:

1. the mark of a limit the analyst changed, in shorter words (below);
2. the amounts that are on no row (a hybrid fund with no split on file, holdings of no class) or on another class's (arbitrage funds), without which the rows do not add up to the
   portfolio ([CR-0027](CR-0027-ips-market-value.md), D268);
3. the line on government paper;
4. how hybrid funds are counted, how a range is checked, what "NA" is, the credit ratings, the REITs.

The mark: "A band marked a is the analyst's own: Single Scheme exposure 0-10% to 0-15%." It was "Balanced profile, adjusted by the analyst. A band marked a is the analyst's own.
Changed by the analyst: Single Scheme exposure 0-10% to 0-15%."; the slide's title already says "adjusted by the analyst". It names the bands of the table; a changed category target
is on no row of the slide and is not named beside a changed band. Where category targets are all that was changed, no row carries the mark, so one sentence says what the title's "adjusted by the analyst" is
(review V-278, 31 Dec 2026): "Changed by the analyst: the category target for large cap funds, now 20% (15% to 25%).", or for several "Changed by the analyst: 4 category targets (equity, debt, other classes)."
The longest category name with a range drops "category" and "funds", so that the amounts on no row and the line on government paper keep their room (W-320).
The screen's note and the Audit Log list every change, in the words they had.

With no limit changed, one, two or three, the first three are never left out; with four the line on government paper can be, where all three amounts stand; with five an amount can be
too, less often than on main. Measured with the 256 combinations of these sentences for each number of changed limits, for small and large amounts and for both lines on government
paper (review V-261's measure). How many of the 256 leave out:

| Limits the analyst changed | the mark or an amount (on main) | the line on government paper (before the shorter mark) | how hybrid funds are counted (before the shorter mark) |
| --- | --- | --- | --- |
| none | 0 (0) | 0 (0) | 0 (0) |
| one, of a usual name | 0 (16) | 0 (0) | 8 (8 to 24) |
| one, of the longest name; two; three | 0 (32 to 80) | 0 (0 to 16) | 8 to 32 (40) |
| four | 0 (152 to 160) | 16 (64) | 40 to 56 (88) |
| five | 32 (176 to 184) | 64 (96 to 112) | 88 (120) |

`tests/exports/pptx/c12-government-note.test.ts` holds the first three rows of the table. A book without a changed limit whose only amount is that of its arbitrage funds has room for
every sentence.

## Decisions

The Moderator's, listed for the owner to overturn.

| No. | Decision |
| --- | --- |
| D466 | a holding is under its own class whether its fee is known or not; the fee says "not given"; the total says how much of the value the cost covers |
| D375 | "Not classified" is the word everywhere |
| D474 | the explanation of the government's share stands where the breach is shown; no change in the Observations or the Snapshot |
| D496 | the line says "government paper, funds' state loans included": the source gives the state loans held by funds under one name |

## Not done

- Current vs Sample has two return rates for shares held directly, one for the current and one for the sample portfolio: for the owner to answer.
- Cost Efficiency (C-47) says that a fee is assumed where none is disclosed, while a PMS outside the reference data has none: its words are not touched here.
- The Single Issuer row reads the largest issuer only, as before.
- A state loan held directly gets no line on how to read it, above the limit or beside the government's breach ([KI-592](../KNOWN_ISSUES.md)).
- PowerPoint itself was not opened: the slides were looked at as LibreOffice draws them.
