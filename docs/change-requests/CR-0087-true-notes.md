# CR-0087: sentences and notes that say what is so

- **Source:** findings of the reviews V-288 (F1), V-289 (follow-up 1) and V-291 (F1 to F3), taken up by the Moderator on 1 Jan 2027.
- **Status:** in review (W-328).
- **Scope:** the new dashboard (`app/src`): words, marks and notes only. No figure moves. `index.html`, `data/` and the insights bundle are untouched.
- **Decision:** D555.

## What changes

| # | Where | Before | After |
|---|---|---|---|
| 1 | Under a client's holdings table, with a cash flow report: screen, Holdings slide, the client's sheet | nothing said that transactions of the client are in no row and in no total | one sentence, in the words and with the amounts of the current page: "Transaction-based XIRR/BMXIRR: 1 instrument not held or not matched to a holding is in no row (₹0.40 Cr invested, ₹0.51 Cr redeemed or closing value)." and, for a fund still held, "the transactions of 2 distributors of a held fund that no row carries are in no row (...)" |
| 2 | Portfolio Observations and Review Snapshot, a large fund behind its benchmark, where its rows show the fund's one figure | "is behind its benchmark by at least 3.81% a year on every purchase" | "is behind its benchmark by 3.81% a year since purchase (XIRR)"; where only some of its rows share, "by at least ... a year since purchase (XIRR)" |
| 3 | The holdings table, rows of one fund whose transactions cannot be told apart | the fund's figure on each row, unmarked | `*` after the name and one note: "* XIRR and BMXIRR of the whole fund on each of its rows, as their transactions cannot be told apart: (the fund)." |
| 4 | SWOT, "The equity sleeve spans Large, Mid and Small caps (...)" | always "spreading market-cap risk rather than concentrating in one segment" | that clause only where no size is above half of the shares held (an arbitrage fund's cash is not in the half); else the sentence ends after the sizes |
| 5 | The CIO tables on the screen (Cost efficiency and the like) | "* Not read, a column that is not shown: ..." with no mark in sight | a reason is a note only where a cell of the table carries its mark; one marked only in "More columns" is printed inside that fold |

## Rules

- **Amounts of point 1.** Invested: the purchases; redeemed or closing value: the sales and the Closing rows, as on the current page. An instrument counts when the
  join gives it to no holding, a distributor when the rule of [CR-0080](CR-0080-irr-join.md) shares the fund out and no holding of it is with that distributor.
- **The slide of point 1.** The footnote keeps its two lines and the table its rows, so no slide is added. Where the sentence has no room beside the notes that the marks
  need, it is said in fewer words: "In no row: ...", then "Transactions in no row: ₹1.00 Cr invested, ₹0.96 Cr redeemed or closing value." with both amounts
  together. Only where even that would take a mark's note away is it left to the screen and the sheet.
- **Point 2.** A purchase that has its own figure keeps "on every purchase". No sentence of the "ahead" kind makes the claim. The CIO pages say "by at least" and nothing
  on purchases; they are in the files of the insights bundle and stay.
- **Point 3.** An instrument that is not a mutual fund reads "instrument" for "fund". In the workbook the Note column says "XIRR of transactions shared with its other rows".
- **Point 4.** Exactly 50% is not above half.
- Points 2 to 5 are of the new dashboard only; the current page keeps its words.

## Evidence

- `tests/unit/views/true-notes.test.ts`: points 1, 3 and 5 on invented books, the amounts worked by hand, on the screen, the slide, the sheet and with the number of slides.
- `tests/parity/own-distributor.parity.test.ts`: the sentence of point 1 is letter for letter the current page's.
- `tests/unit/commentary/every-rule.test.ts`: point 2, both forms. `tests/unit/observations/swot.test.ts`: point 4 at 50%, above it and beside an arbitrage fund.
- The screen, deck and workbook of invented books before and after: only the lines above differ.
- Digests: the decks and workbooks that moved are re-taken once, in both zones. With the words of points 1, 3 and 4 put back in memory alone every digest of before
  stood (46 tests), so nothing else moved; no section 4 (vm) digest moved.
