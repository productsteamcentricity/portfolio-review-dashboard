# CR-0046: follow-ups on debt

- **Asked:** seven follow-up items of the reviews of CR-0040 and CR-0044 (V-234, V-236), after the owner's rulings of 27 Dec 2026:
  government bonds and Treasury Bills and the 15% single-issuer limit, "Count both, as today"; REITs and InvITs as issuers, "Keep
  counting them".
- **Status:** in review (W-270, branch `fix/debt-followups`, cut from `ba8a644`, the head of CR-0044).
- **Follows:** CR-0040 (KI-577, KI-578), CR-0023 (the current page's look-through rule), CR-0044.

## The rules

| Item | Rule | Where |
| --- | --- | --- |
| 1. Government paper | The Government of India and Treasury Bills are read against the single-issuer limit like any issuer. The issuer table of the CIO debt page gives them "above" or "within", with or without an IPS profile, and the sentence on them states their share and the limit, as the IPS row does. No verdict of the IPS row moves: it counted them already. | the sentence: both dashboards; the table: new dashboard |
| 2. REITs and InvITs | Issuers in the CIO debt page and its slide too: in the issuer table with the limit's verdict and in "All issuers", no longer in the list of lines that are not issuers. A sentence may call a REIT the largest issuer where it is the first row. | table and slide: new dashboard; the sentences' condition: both |
| 3. A debt fund's record (KI-585) | Where the new dashboard's own match finds no debt look-through record, it takes the one the current page reads, by the page's rule of CR-0023 step by step (`app/src/engine/match/own-scheme.ts`). One exception, on the new dashboard only (D347): a segregated portfolio's record is read only where the holding's own name names a segregated portfolio; a bracketed note on how many the scheme has does not. No threshold changes, and a record the new dashboard found before stays. Funds of other classes and uploaded files are read as before. | new dashboard |
| 4. The methodology note | "government paper counts toward the single-issuer limit; it is read apart from the companies". | new dashboard (the text is also in the current page's bundle, which does not print it) |
| 5. Expected effect (KI-587) | In the AI Analyst's rationale the fund house's share after the action is its share less the plan's amount, over the mutual fund book: for a partial cut what brings the holding to its target weight, for an exit the whole holding. Only the sentence changes: no action, amount or destination reads it. | current page; the new dashboard did so already |
| 6. The weight after a cut (KI-588) | In the same sentence the holding's weight after the action is the plan's target (10%, 6% or 3%) after a partial cut and 0% after an exit. Only the sentence changes. | current page; the new dashboard did so already |
| 7. The reason beside a cut (KI-589) | The "Post-rebalance impact" reason names the limit the plan applied to a holding above the 10% cap: "to the 6% target weight set by its composite score" where the composite set the target (50 to 70: 6%; below 50: 3%), "back to the 10% cap" where the cap did (composite of 70 and above, index funds and ETFs), and for an exit "removes a holding of x%, above the 10% cap". The plan notes the rule where it applies it; it does not read the words. | both |

The company finding CIO-F1 keeps naming companies: government paper is no company, and its share is stated apart beside the finding.

## Item 3, measured

- The rule equals the page's on 48,410 spellings of the reference names, on 1,206 official AMFI names and on 5,916 made-up names: no difference.
- On those spellings the new dashboard finds a debt record for 553 more, all of them of the fund's own scheme (16 under another plan's name).
- Without the exception, on the 4,599 scheme and plan names of AMFI's list of 30 Nov 2026 that fall in debt: 166 more names find a
  record, 108 their own, 58 another's (56 of the six schemes below, 2 of Nippon India Gilt Fund). With it:

| Names of the list | Count |
| --- | --- |
| gain a record | 149 |
| of them, their own scheme's | 147 |
| of them, another scheme's: Nippon India Gilt Fund, P F Option, Defined Maturity Date Option (Regular, Direct), which reads Nippon India Nifty G-Sec Jun 2036 Maturity Index Fund, on both dashboards | 2 |
| differ from the current page on purpose | 56 |

| Scheme whose name carries the note | Names | Current page reads | New dashboard reads |
| --- | --- | --- | --- |
| Baroda BNP Paribas Short Term Fund | 23 | its Segregated Portfolio 2 | its own record |
| Nippon India Credit Risk Fund | 8 | its Segregated Portfolio 2 | its own record |
| Nippon India Medium Term Fund | 8 | its Segregated Portfolio 2 | its own record |
| Franklin India Credit Risk Fund | 4 | its Segregated Portfolio 3 | not looked through (no other record on file) |
| Franklin India Dynamic Accrual Fund | 4 | its Segregated Portfolio 3 | not looked through (no other record on file) |
| Franklin India Short-Term Income Plan | 9 | its Segregated Portfolio 3 | not looked through (the note aside, the rule finds Franklin India Short Term Fund, another scheme) |

- The own record is taken only when its name begins with the scheme the segregated record names, to the letter. Three names of the Baroda
  scheme that do name a segregated portfolio (SG 1, SG 2) read that portfolio, on both dashboards.
- An earlier count here (144 names, 139 right) used AMFI's list of 23-24 Nov 2026, which writes these schemes without the bracketed
  note, so the 56 names were not in it. On that list with plan and option (4,809 names) 219 names gain a record and none reads a
  segregated portfolio its name does not state; five names of Franklin India Corporate Debt Fund read its Banking & PSU Debt Fund on
  both dashboards (KI-533). No test book holds any of these schemes.
- Three liquid ETFs' IDCW plans read another plan of the same ETF on the two dashboards, as before this change.

What a found record also changes on the new dashboard, as for any fund with one: the debt coverage check of the scope, the rating mix and
the IPS rating, cash and single-issuer rows, a sector's debt beside its equity (CIO-B3), and the liquidity page, which places the fund as
open-ended once it is matched to reference data. In the three test books that hold such a fund every IPS row then equals the current page's
but the modified duration (KI-573).

## Tests

- `tests/parity/debt-followups.parity.test.ts`: a REIT and an InvIT on the debt page, and the expected effect (the fund house's share and
  the holding's weight) worked by hand and held equal on both dashboards over eight books and an enlarged exit. After an exit the page
  works from the plan's amount as rounded to Rs 0.01 Cr, so its fund-house share can stand 0.01 point from the new dashboard's.
- `tests/parity/debt-record.parity.test.ts`: the record rule against the page's, the 56 names that differ on purpose listed one by one
  and nothing else differing, and the issuer rows and the IPS row of three books.
- `tests/parity/cio-issuer-limit.parity.test.ts`: over the 13 books and every scope, no text takes government paper out of the limit, and
  every status of the issuer table is the limit's own verdict, the first row's the IPS row's.
- `tests/helpers/generated-debt-books.ts` holds a REIT in some of its books (`cio-issuer-sentences.parity.test.ts`).
- `tools/regression/CR-0046-expected-effect.js` and `CR-0046-weight-after.js` and `CR-0046-reason-target.js` for the
  current page. The reason of item 7 is held in `debt-followups.parity.test.ts` too, on both dashboards.
- Restated: `tests/unit/views/profile-none.test.ts`, `tests/unit/insights/stage2-r6-fixes.test.ts`, `tests/unit/commentary/commentary.test.ts`
  (a REIT may be named the largest issuer). Pins moved: `tests/parity/cio-batch4-step2-pins.json` (items 1 and 2).

## The page

Patches `tools/patches/2026-12-28-w270-1-expected-effect.js`, `2026-12-28-w270-2-insights-bundle.js` (`insights-fa62668b.js`),
`2026-12-28-w270-3-weight-after.js` and `2026-12-28-w270-4-reason-target.js`.
`index.html`: MD5 `99F5ECB66D52EB37AF73B8196537E4B4` → `389D4A2554F9D9E2939E98193BB07FB1` (15,949,456 → 15,950,370 bytes).

## Seen, not changed

- KI-573 (debt averages of a scheme with "Fund-Ret" in its name) stays open.
