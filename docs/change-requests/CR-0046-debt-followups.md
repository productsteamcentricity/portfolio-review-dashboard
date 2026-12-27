# CR-0046: follow-ups on debt

- **Asked:** five follow-up items of the reviews of CR-0040 and CR-0044 (V-234, V-236), after the owner's rulings of 27 Dec 2026:
  government bonds and Treasury Bills and the 15% single-issuer limit, "Count both, as today"; REITs and InvITs as issuers, "Keep
  counting them".
- **Status:** in review (W-270, branch `fix/debt-followups`, cut from `ba8a644`, the head of CR-0044).
- **Follows:** CR-0040 (KI-577, KI-578), CR-0023 (the current page's look-through rule), CR-0044.

## The rules

| Item | Rule | Where |
| --- | --- | --- |
| 1. Government paper | The Government of India and Treasury Bills are read against the single-issuer limit like any issuer. The issuer table of the CIO debt page gives them "above" or "within", with or without an IPS profile, and the sentence on them states their share and the limit, as the IPS row does. No verdict of the IPS row moves: it counted them already. | the sentence: both dashboards; the table: new dashboard |
| 2. REITs and InvITs | Issuers in the CIO debt page and its slide too: in the issuer table with the limit's verdict and in "All issuers", no longer in the list of lines that are not issuers. A sentence may call a REIT the largest issuer where it is the first row. | table and slide: new dashboard; the sentences' condition: both |
| 3. A debt fund's record (KI-585) | Where the new dashboard's own match finds no debt look-through record, it takes the one the current page reads, by the page's rule of CR-0023 step by step (`app/src/engine/match/own-scheme.ts`). No threshold changes, and a record the new dashboard found before stays. Funds of other classes and uploaded files are read as before. | new dashboard |
| 4. The methodology note | "government paper counts toward the single-issuer limit; it is read apart from the companies". | new dashboard (the text is also in the current page's bundle, which does not print it) |
| 5. Expected effect (KI-587) | In the AI Analyst's rationale the fund house's share after the action is its share less the plan's amount, over the mutual fund book: for a partial cut what brings the holding to its target weight, for an exit the whole holding. Only the sentence changes: no action, amount or destination reads it. | current page; the new dashboard did so already |

The company finding CIO-F1 keeps naming companies: government paper is no company, and its share is stated apart beside the finding.

## Item 3, measured

- The rule equals the page's on 48,410 spellings of the reference names, on 1,206 official AMFI names and on 5,916 made-up names: no difference.
- On those spellings the new dashboard finds a debt record for 553 more, all of them of the fund's own scheme (16 under another plan's name).
- On 3,224 official debt names of AMFI's list, 144 more names find a record. 139 read their own scheme. Five names (seven rows of the
  list, two schemes) read another scheme's list, as they do on the current page: KI-533, which stays open for both dashboards together.

What a found record also changes on the new dashboard, as for any fund with one: the debt coverage check of the scope, the rating mix and
the IPS rating, cash and single-issuer rows, a sector's debt beside its equity (CIO-B3), and the liquidity page, which places the fund as
open-ended once it is matched to reference data. In the three test books that hold such a fund every IPS row then equals the current page's
but the modified duration (KI-573).

## Tests

- `tests/parity/debt-followups.parity.test.ts`: a REIT and an InvIT on the debt page, and the expected effect worked by hand and held
  equal on both dashboards over seven books.
- `tests/parity/debt-record.parity.test.ts`: the record rule against the page's, and the issuer rows and the IPS row of three books.
- `tests/parity/cio-issuer-limit.parity.test.ts`: over the 13 books and every scope, no text takes government paper out of the limit, and
  every status of the issuer table is the limit's own verdict, the first row's the IPS row's.
- `tests/helpers/generated-debt-books.ts` holds a REIT in some of its books (`cio-issuer-sentences.parity.test.ts`).
- `tools/regression/CR-0046-expected-effect.js` for the current page.
- Restated: `tests/unit/views/profile-none.test.ts`, `tests/unit/insights/stage2-r6-fixes.test.ts`, `tests/unit/commentary/commentary.test.ts`
  (a REIT may be named the largest issuer). Pins moved: `tests/parity/cio-batch4-step2-pins.json` (items 1 and 2).

## The page

Patches `tools/patches/2026-12-28-w270-1-expected-effect.js` and `2026-12-28-w270-2-insights-bundle.js` (`insights-fa62668b.js`).
`index.html`: MD5 `99F5ECB66D52EB37AF73B8196537E4B4` → `8D095AC4E58AE35866E3789213F023A4` (15,949,456 → 15,949,211 bytes).

## Seen, not changed

- KI-588: the same sentence's weight after the action on the current page.
- KI-573 (debt averages of a scheme with "Fund-Ret" in its name) stays open.
