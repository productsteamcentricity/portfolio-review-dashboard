# CR-0040: the debt look-through's ratings and issuers

- **Asked:** the owner, 26 Dec 2026: "Fix the derivatives grouping and leave gold and silver out and include them as part of others";
  figure corrections apply to both dashboards.
- **Status:** in review (W-264, branch `fix/debt-rating-issuers`, on main `c2a2d66`). It changes the current page.
- **Why:** a rating mix holds credit ratings, an issuer row holds an issuer, and both dashboards read one rule.

## The rules (both dashboards)

| Item | Rule |
| --- | --- |
| 1. Rating groups | A rating label takes the group the house rating map gives it (`data/owner/rating-map.json`). A label that is no credit rating (derivatives, ADR/GDR, rights, fund units, REIT and InvIT units, deposits, gold, silver) stands in "Others", outside the credit ratings, in the rating tables and slides, the workbook and the IPS rows. A label the map does not carry has a line of its own. Shares stay of the whole debt exposure. Closes KI-129. |
| 2. Gold and silver | A gold or silver holding (gold ETF, silver ETF, a fund of such funds) counts toward neither the equity nor the debt sleeve, and no coverage of a sleeve is measured over it. The lists of what is left out keep naming it. Closes KI-542 (ledger CP-04). The asset-allocation classes do not change (see "Not changed"). |
| 3. High-grade line | The current page's CIO pages state the high-grade share of the credit by the new dashboard's rule: sovereign, AAA/A1+ and cash over the credit exposure (ledger CP-07). Page 1 states it only when the debt is of high quality, no issuer passes the limit and there is room among the at most five things that are right. It can differ between the dashboards only for a hybrid scheme with negative cash rows (KI-541). |
| 4. Bonds held directly | A bond held directly has no look-through record. Its name gives its issuer, by the rule both dashboards read an uploaded bond by, with the words for the paper left off. It enters the issuer rows at its market value, on the line of the same issuer where the funds hold one; the issuer shares are then of the debt looked through and those bonds together, and the page says so. The IPS single-issuer row, the CIO issuer table and the CIO test of one issuer read the same rows. Ratings, sectors, yield and duration keep their base: none is on file for such a bond (KI-576). |
| 5. Lines that are no issuer | A line of the source's issuer list that is one of the map's labels in other words is read as that label: cash, repo, TREPS, the clearing corporation, call money and net current assets; Treasury Bills (sovereign paper); gold and silver; derivatives; units of a fund. None is in the issuer rows or read against a single-issuer limit. Their share is stated beside the issuers, and the new dashboard lists them one by one. |
| 6. Partly paid shares | A company's ordinary and partly paid shares are one stock: in a fund's list, the top holdings, the counts, the overlap and the concentration tests. The company's market cap is its ordinary share's. A share held directly keeps its own price and returns. |

## Not changed, and open for the owner

- **Asset allocation.** Gold and silver holdings keep the class they have today, "Commodity" (the base file's), in every allocation
  table, chart and IPS row of both dashboards. Calling that class "Others" would change those tables: a decision of its own.
- **Gold inside a multi-asset fund** stays in that fund's debt part. Its rating line is in "Others" and it is no issuer. Taking it out
  of the debt exposure would move the Debt row of the IPS table and the allocation.
- **The Government of India** is an issuer and stays in the issuer rows and in the IPS single-issuer row. The CIO pages do not read it
  against the limit, and say so (KI-577).
- **Names that do not tell** (KI-578): a REIT or InvIT (its units and its bonds carry one name), an infrastructure trust, the
  Corporate Debt Market Development Fund and the source's own group "Other Securitised Debt" stay among the issuers.
- Sovereign gold bonds, fixed deposits, market-linked debentures sold under another product, and P2P lending are not in the issuer rows.

## Where

New dashboard: `app/src/engine/lookthrough/issuer-lines.ts` (items 4 and 5), `debt.ts`, `company.ts`, `provider.ts`, `engine/ips.ts`.
Current page: `tools/patches/2026-12-27-w264-1-rating-map.js` to `-5-insights-bundle.js`.

## Tests

`tests/parity/debt-issuers.parity.test.ts` reads every rating label, issuer and company name of the reference data through both
dashboards' rules, and one book through both look-throughs, with answers worked by hand. `tests/unit/lookthrough/cr-0040-debt-rules.test.ts`
holds the new dashboard's known answers, `tests/unit/insights/legacy-adapter.test.ts` the current page's CIO facts, and
`tests/parity/cio-pages.parity.test.ts` the same high-grade share and equity coverage on every scope of three books.

## Page

`index.html`: main's `945EACB7536FCBF1A51909F2250E7F64` + `2026-12-27-w264-1` to `-5` → `08395AAD238DE9E099B3CD8A8D54BBF0` (15,935,019 bytes, SHA-256
`00fdde3d9e51a08f0a7f3920daead10698e34f26e5cf068e0db639e07d8adc00`); a second run writes nothing. The insights
bundle is `insights-3e8ea2fa.js`.
