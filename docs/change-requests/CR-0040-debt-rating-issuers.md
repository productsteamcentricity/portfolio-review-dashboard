# CR-0040: the debt look-through's ratings and issuers

- **Asked:** the owner, 26 Dec 2026: "Fix the derivatives grouping and leave gold and silver out and include them as part of others";
  figure corrections apply to both dashboards.
- **Status:** in review (W-264, branch `fix/debt-rating-issuers`, on main `c2a2d66`). It changes the current page.
- **Why:** a rating mix holds credit ratings, an issuer row holds an issuer, and both dashboards read one rule.

## The rules (both dashboards)

| Item | Rule |
| --- | --- |
| 1. Rating groups | A rating label takes the group the house rating map gives it (`data/owner/rating-map.json`). A label that is no credit rating (derivatives, ADR/GDR, rights, fund units, REIT and InvIT units, deposits, gold, silver) stands in the map's group "Others", outside the credit ratings, in the rating tables and slides, the workbook and the IPS rows. Both dashboards print that group as "Non-credit items", so that it is told apart from "Other ratings under 2%", which are credit ratings. On the new dashboard a non-credit part that would print as 0.00% joins the folded line. A label the map does not carry has a line of its own. Shares stay of the whole debt exposure. Closes KI-129. |
| 2. Gold and silver | A gold or silver holding (gold ETF, silver ETF, a fund of such funds) counts toward neither the equity nor the debt sleeve, and no coverage of a sleeve is measured over it. The lists of what is left out keep naming it. Closes KI-542 (ledger CP-04). The asset-allocation classes do not change (the owner's ruling 3 below). |
| 3. High-grade line | The current page's CIO pages state the high-grade share of the credit by the new dashboard's rule: sovereign, AAA/A1+ and cash over the credit exposure (ledger CP-07). Page 1 states it only when the debt is of high quality, no company or bank passes the limit and there is room among the at most five things that are right. **"No issuer passes the limit"** (and any other wording that says so, here and on the debt page) is printed only where the IPS single-issuer row of the same scope is within its limit, government bonds and Treasury Bills counted; elsewhere the sentence ends at "is high grade". A company is called **"the largest issuer"** (or "the one borrower") only where it is the first row of the issuer table, which government paper can lead. One rule for both dashboards. It can differ between the dashboards only for a hybrid scheme with negative cash rows (KI-541). |
| 4. Bonds held directly | A bond held directly has no look-through record. Its name gives its issuer, by the rule both dashboards read an uploaded bond by, with the words for the paper left off. It enters the issuer rows at its market value, on the line of the same issuer where the funds hold one; the issuer shares are then of the debt looked through and those bonds together, and the page says so. The IPS single-issuer row, the CIO issuer table and the CIO test of one issuer read the same rows. Ratings, sectors, yield and duration keep their base: none is on file for such a bond (KI-576). |
| 5. Lines that are no issuer | A line of the source's issuer list that is one of the map's labels in other words is read as that label: cash, repo, TREPS, the clearing corporation, call money and net current assets; gold and silver; derivatives; units of a fund; the source's own "Other Assets". None is in the issuer rows or read against a single-issuer limit. Their share is stated beside the issuers, and the new dashboard lists them one by one. **A word in a company's name is no class:** "gold", "silver", "commodity" and "overnight" count only in the name of the metal or the placement itself ("Gold 995"), or of a fund that says it holds it ("... Gold ETF"); never in a name that ends as a company (Ltd, Limited, Pvt and their spellings), nor in one that says bond, debenture, NCD, CP, CD, equity or share. A sovereign gold bond is gold and in no issuer row or base, by one rule for its name or product: "sovereign gold", "SGB", or a gold bond with only the state's name (RBI, GOI, Government of India), a coupon, a series or a date beside it; a company that clears repo is a placement. The same rule reads the bonds held directly, the equity look-through's cash lines and the overlap. |
| 6. Partly paid shares | A company's ordinary and partly paid shares are one stock: in a fund's list, the top holdings, the counts, the overlap and the concentration tests. The company's market cap is its ordinary share's. A share held directly keeps its own price and returns. |

"Other Assets" is settled by the source's own ratings (November 2026): of the 37 schemes that have the line, 33 rate it as cash and 4 as
fund units, each to the last decimal; the map files neither as an issuer's paper. The parity test works this out again from each month's data and fails when it no longer holds.

## The owner's rulings of 27 Dec 2026

1. **Government debt:** "Count both, as today". Government bonds and Treasury Bills count toward the 15% single-issuer limit: both stay in the
   issuer rows, their base and the IPS single-issuer row. The CIO pages do not read a sovereign against the limit, and say so; they say that no issuer passes it only where that row is within it (item 3). Closes KI-577.
2. **REITs and InvITs:** "Keep counting them". They stay among the issuers. Closes KI-578; the Corporate Debt Market Development Fund and the
   source's own group "Other Securitised Debt" stay there too, as before.
3. **Gold and silver in the asset allocation:** "Keep Commodity and others both". The allocation keeps "Commodity" as its own class, with its IPS
   band, and "Others" as well. His earlier ruling on gold and silver is about the debt rating mix and the issuer table only. This change moves
   nothing in the asset allocation.
4. **The house rating map** (`data/owner/rating-map.json`) stays `approved: null`: he asked to see the table first.

## Not changed

- **Gold inside a multi-asset fund** stays in that fund's debt part. Its rating line is with the non-credit items and it is no issuer. Taking it out
  of the debt exposure would move the Debt row of the IPS table and the allocation.
- Sovereign gold bonds, fixed deposits, market-linked debentures sold under another product, and P2P lending are not in the issuer rows.

## Where

New dashboard: `app/src/engine/lookthrough/issuer-lines.ts` (items 4 and 5), `debt.ts`, `company.ts`, `provider.ts`, `engine/ips.ts`; `engine/classify/line-words.ts` (what a name may say).
Current page: `tools/patches/2026-12-27-w264-1-rating-map.js` to `-5-insights-bundle.js`.

## Tests

`tests/parity/debt-issuers.parity.test.ts` reads every rating label, issuer and company name of the reference data through both
dashboards' rules, and one book through both look-throughs, with answers worked by hand. `tests/unit/lookthrough/cr-0040-debt-rules.test.ts`
holds the new dashboard's known answers, `tests/unit/insights/legacy-adapter.test.ts` the current page's CIO facts, and
`tests/parity/cio-pages.parity.test.ts` the same high-grade share and equity coverage on every scope of three books.

The client-ready checks (`tests/acceptance/deck-client-ready.test.ts`) count the places of C-46 that print a "Reading" label. The expected
count goes from 142 to 143: on the large synthetic book a fund of item 6 gains the reading "Overlapping exposure", so its page has one
labelled line more. No new kind of gap; batch B6 closes the label itself.

## Page

`index.html`: main's `945EACB7536FCBF1A51909F2250E7F64` + `2026-12-27-w264-1` to `-5` → `E8FC6A260232250D44A2FD5207D51FD9` (15,943,424 bytes, SHA-256
`9c7827c373bfccc9e3e8ccd02c2058b85f0841fb244a7b2035de3b9caa22396f`); a second run writes nothing. The insights
bundle is `insights-dfe13a89.js`.
