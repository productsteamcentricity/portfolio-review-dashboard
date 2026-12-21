# CR-0027: the current dashboard's IPS allocation rows on market value, with the hybrid sleeves

- **Asked:** the owner's decision OD-13 of 19 Oct 2026 (`docs/audits/2026-10-19-decisions.md`; PRD R-IP-1; KI-066): "Measure on
  CMV, including the hybrid sleeves. With no unlisted holdings, show a dash, not a breach." The new dashboard has measured this way
  since its IPS section (`app/src/engine/ips.ts`); this change makes the current dashboard's rows the same. Built 21 Dec 2026 (W-228).
- **Status:** in review; built on `fix/cr0027-ips-market-value` from `feat/live-batch-3` (on CR-0024's single-scheme row). Goes live
  only on the owner's word.
- **Why:** one rule for one table on both dashboards; the CIO observation pages measure allocation on market value too, so the
  IPS slide and those pages read one allocation.

## The rule

| Row | Measure |
| --- | --- |
| Equity | the Equity class's market value plus each Hybrid holding's equity sleeve, over the book |
| Debt | the Debt class's market value plus each Hybrid holding's debt sleeve, over the book |
| REITs/ INVITs, Commodities | the class's market value, plus its share of the hybrid remainder (below), over the book |
| Listed Equity | the listed equity plus the hybrid equity sleeves, over Equity |
| Unlisted Equity | the unlisted equity over Equity; a dash with no unlisted holding |
| Direct Unlisted investment, Unlisted investment through funds | their shares of the unlisted equity; a dash with no unlisted holding |
| International Equity | the international equity over Equity |
| Cash & Cash Equivalent | the look-through's cash shares weighed by Equity and Debt, over the book |

A Hybrid holding's sleeve is the part of its market value the look-through reads as equity (debt): what the holding adds to the
equity (debt) look-through, at its own split (HYBRID_ANALYTICS). A Hybrid holding with no split on file (for example a hybrid SIF:
there is no SIF look-through) adds no sleeve; its market value is the hybrid remainder, which REITs/InvITs and Commodities share in
proportion to their own market values when the book holds more than Equity and Debt. This is the new dashboard's rule, unchanged.
A dash has no status. Every other IPS row reads as before.

## Where

- `tools/patches/2026-12-21-cr0027-ips-market-value.js`:
  - engine, `computeReview`'s analytics pass: `noteFund` also adds each holding's exposure to an array by the holding's position
    (`equityAnalytics.sleeveCr`, `debtAnalytics.sleeveCr`, crore). ENGINE's surface is unchanged.
  - UI script, `window.getIPSData`: the Equity and Debt measure and the hybrid remainder; the three unlisted rows.
- **Readers of these rows:** the IPS tab (`renderIPS`) and the IPS slide (exporters, `SHOW('ips')`), both through
  `getIPSData`'s actuals. No workbook sheet, AI Analyst input or observation sentence reads them (the AI Analyst does not read the
  IPS profile; `getIPSData`'s `classCMV` has no reader). `window.IPS_PROFILES` (a profile table in the UI script) has no reader.
  The IPS tab's and slide's notes name no measure for these rows and are unchanged.
- The new dashboard is not changed.

## Measured both ways

The page before (`feat/live-batch-3`, `CAE808D0`) and after, on every scope (the family and each client) of every parity and
fixture book: the IPS parity books (family-a, family-b and their variants, the synthetic book's variants, the look-through sweep,
the IPS cases), the books of `tests/parity/both-books.ts` (family-b, lakh, real-names) and the sweep families sweep-1 to sweep-30:
69 books, 238 scopes, 6,664 rows, 33,320 row and profile cells.

- 1,381 rows change their figure, all of them among the rows above; no other row changes.
- Status changes over the five profiles: Within to a breach 199, a breach to Within 1,259, a breach to a dash 1,080 (the unlisted
  rows of a book with no unlisted holding), Within to a dash 2,155. 178 scopes change between Within and a breach in at least one
  profile. On the Balanced profile: 122 Within to a breach (Equity 117, the cash row 5), 237 a breach to Within (Listed Equity 173,
  Commodities 39, Equity 18, International Equity 4, Debt 3), over 177 scopes.
- Hand-worked (`tools/regression/CR-0027-ips-market-value.js`): family-a's Equity is (6.4079 + 0.5427 x 29.0029%) / 8.7443 Cr =
  75.08% (the look-through exposure over the book was 49.11%); sweep-1's Commodities are (1.586261 + 1.050222) / 34.986614 Cr =
  7.54%: the Gold and Silver holdings (4.53% of the book) and one hybrid SIF with no split on file, the hybrid remainder, which
  the commodities take as the book holds no REIT (25.93% under the earlier measure).

## Parity of the two dashboards

`tests/parity/ips.parity.test.ts`: IP-01 (the two measures) and IP-02 (the unlisted dashes) have nothing left to classify and are
removed. What still differs on these rows is named by the entries of its cause: IP-05 (books the current page's reader does not
read), IP-06 (labels that are no class name; now with the cash row) and IP-07 (the sweep's look-through: the new look-through reads a
hybrid's debt sleeve from the vendor's rows, negative ones included, LT-23; now with the Debt and cash rows). A new test checks
the allocation rows equal on every other run. `tests/parity/both-dashboards.test.ts`: family-a's IPS rows are equal on both decks;
in its ledger BD-04 now names only the sweep families where the new look-through's hybrid debt sleeve (LT-23) moves Debt, the
hybrid remainder and the cash row by about 0.1 point, and BD-05 only the BBB row.

## Tests

`tools/regression/CR-0027-ips-market-value.js` (a hand-built model for each part of the rule; family-a and sweep-1 by hand);
`tools/regression/KI-146-ips-actuals.js` (its look-through case now states the market-value shares); the IPS parity test.
