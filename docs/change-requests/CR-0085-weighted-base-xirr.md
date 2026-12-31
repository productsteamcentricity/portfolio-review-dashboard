# CR-0085: the total rows with only the base file loaded: its XIRR and BMXIRR averaged by market value

- **Request (the owner, 31 Dec 2026):** "if no cashflow statement is shared, then do a sumproduct average of Xirr and Bmxirr mentioned in the
  base file and if cashflow statement is shared then calculate using the base file on each product, category, asset class wise, entity wise and
  grand total. This existed earlier".
- **Status:** in review (W-316, current dashboard; W-318, new dashboard; 31 Dec 2026).
- **Scope:** both dashboards (`index.html`, `app/src`): the asset class, product and Grand Total rows of each client's holdings, on the screen, the
  slide and the workbook.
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
   **New dashboard, since CR-0086 (D553):** the mark is `*` alone, once, and the notes say in words what they are about: "* Total rows: XIRR and BMXIRR are averages of the
   base file's figures, weighted by market value." and "* An average counts only what has a figure: Equity BMXIRR on 87% ...". The current page's marks follow in W-324.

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
| Category | no row; the new dashboard has a table "XIRR by category" under each client's table (CR-0086) |

## Unchanged

Each holding's own row (CR-0056 included), the Fund IRR page, the AI Analyst, and every sentence that ranks asset classes by XIRR (SWOT, observations, the
CIO pages): they still need the transactions.

## Evidence

- `tools/regression/CR-0085-weighted-base-xirr.js`: an invented book of two clients worked by hand: the base file alone, a holding without an XIRR,
  one without a BMXIRR, a report for one client only, a report under 90% cover, the report removed, the slide and the workbook.
- `tests/fixtures/weighted-totals.cjs` works the average from the rows printed under a total, apart from the page; the parity tests and the older
  regressions compare every total row that was NA with it. Every total row that had a figure keeps it.
- **The two dashboards are equal** (W-318): `tests/parity/weighted-base-xirr.parity.test.ts` runs the same invented book on both, against the hand answers;
  `sleeve-xirr`, `grand-total`, `holdings-sheet` and `figure-rules` (parity) compare figures, marks and shares again and name no expected difference.
- Patches: `tools/patches/2026-12-31-w316-weighted-base-xirr.js`; `tools/patches/2026-12-31-w316-w2-two-notes.js` (two notes corrected after the
  financial review; no figure moves); `tools/patches/2026-12-31-w318-w2-part-note-side.js` (one note, after the review of the new dashboard's: beside
  an averaged BMXIRR the share of a calculated XIRR is said of the XIRR alone; no figure moves).

## The new dashboard (W-318)

- **The rule** is `totalXirr` (`app/src/engine/returns/sleeve-xirr.ts`), read by `engine/aggregate/holdings-sheet.ts` only. The SWOT, the observations, the CIO
  pages, the AI Analyst and the Fund IRR pages keep `sleeveXirr`.
- **Screen:** "11.00% (w)", with the dagger where the average stands on part of the value; the notes on the averages are the current page's, word for word.
- **Slide:** the same figures and marks. The footnote has two lines: the caption says that (w) is the average weighted by market value, and the dagger has its own
  sentence; the shares row by row are printed where they fit. A dagger is never printed without its sentence, and a figure on part of a row's value, calculated or averaged,
  never without its dagger: where the shares have no room a sentence without them stands,
  then the caption in fewer words, then every note in fewer words (the date an XIRR runs to stays; that the file implies it is on the screen and in the workbook).
- **Workbook:** the client's sheet has the mark in its Marker column ("(w)", "(XIRR: w)", "(BMXIRR: w)", with the dagger) and "Average by market value (w)" as the basis;
  a row of several holdings with no figure has no basis.
- **Two notes say more than the current page's**, and only these two (follow-ups F1, F2 and F5 of the financial review V-277): where both sides are averages for different
  reasons, the BMXIRR's own reason is printed beside the XIRR's; and where a market value is negative, the note reads "w averages only what has a figure and a market
  value above zero" and gives no share. The current page prints the XIRR's reason only, and a share. No figure differs.
- **Where the XIRR column's unit waits for the analyst's answer** (OD-3), a total row is NA with that reason, not "no holding has an XIRR".
