# CR-0085: the total rows with only the base file loaded: its XIRR and BMXIRR averaged by market value

- **Request (the owner, 31 Dec 2026):** "if no cashflow statement is shared, then do a sumproduct average of Xirr and Bmxirr mentioned in the
  base file and if cashflow statement is shared then calculate using the base file on each product, category, asset class wise, entity wise and
  grand total. This existed earlier".
- **Status:** in review (W-316, 31 Dec 2026).
- **Scope:** the current dashboard (`index.html`): the asset class, product and Grand Total rows of each client's holdings, on the screen, the slide
  and the workbook. The new dashboard follows in a later piece.
- **It replaces**, for these rows only, "never an average, else NA" of CR-0028 and CR-0036, and brings back the page's rule before CR-0028.

## The rule

1. **No cash flow report, or none for that client.** XIRR = sum(XIRR x market value) / sum(market value), over what has an XIRR in the base
   file; the BMXIRR the same way over what has a BMXIRR. A fund that stands on several rows of the file counts row by row, also where the page
   shows one figure calculated for it (c, a), so the total can be checked against the file alone. A row of one holding
   shows that holding's own figure.
2. **With a report.** The XIRR of the pooled transactions, unchanged, at 90% cover or more. Where a row has none (cover under 90%, no rate), it shows
   the average of rule 1: a holding the transactions reach counts with the XIRR they give it, any other with the base file's (D550); a holding whose
   transactions give no rate is left out, as its own row shows none, and the note says so. Each side is
   judged on its own: a pooled XIRR can stand beside an averaged BMXIRR.
3. **An average is marked (w)**, and the note under the table reads "w: weighted by market value, from the base file's XIRR; BMXIRR the same way."
   For a client with transactions it adds why the row is not calculated. Where some holdings have no figure, a dagger and the share of the value
   it stands on. It is shown at any share above zero, and NA only where no holding on the row with a market value above
   zero has a figure (D551).

**Worked example.** Three equity holdings of 3.00, 1.00 and 4.00 Cr at 12%, 20% and 8%, with BMXIRR 10%, none and 11%. XIRR: (36 + 20 + 32) / 8 =
11.00% (w). BMXIRR: (30 + 44) / 7 = 10.57% (w)†, on 87% of the value.

**What an average is not.** It is not a rate of return of the row: it takes no account of when the money went in. Where the base file states an
absolute return for a holding under a year, that figure is averaged as it stands. The mark and the note keep it apart from a calculated XIRR.

## The rows the page has

| The owner's level | Screen, slide and workbook |
| --- | --- |
| Product | a row |
| Asset class | a row |
| Entity (client) | the Grand Total row of that client's own table |
| Grand total | per client, as above; there is no row over all the clients together in the holdings tables (the Fund IRR page has one, from the transactions) |
| Category | no row: none was built |

## Unchanged

Each holding's own row (CR-0056 included), the Fund IRR page, the AI Analyst, and every sentence that ranks asset classes by XIRR (SWOT, observations, the
CIO pages): they still need the transactions.

## Evidence

- `tools/regression/CR-0085-weighted-base-xirr.js`: an invented book of two clients worked by hand: the base file alone, a holding without an XIRR,
  one without a BMXIRR, a report for one client only, a report under 90% cover, the report removed, the slide and the workbook.
- `tests/fixtures/weighted-totals.cjs` works the average from the rows printed under a total, apart from the page; the parity tests and the older
  regressions compare every total row that was NA with it. Every total row that had a figure keeps it.
- **Expected differences between the dashboards** until the new one follows, each named in its test: `sleeve-xirr`, `grand-total`, `holdings-sheet` and
  `figure-rules` (parity): the current one shows the average where the new one shows NA.
- Patches: `tools/patches/2026-12-31-w316-weighted-base-xirr.js`; `tools/patches/2026-12-31-w316-w2-two-notes.js` (two notes corrected after the
  financial review; no figure moves).
