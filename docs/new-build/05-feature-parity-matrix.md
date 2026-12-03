# Feature-parity matrix

Phase 0 deliverable 5. Draft of 21 Oct 2026, revised 22 Oct 2026 (Phase 0 review: rows E-141 to E-146 and the
workflow rows W-1 to W-9 added, sub-feature tests named; then rows E-147 to E-149 for D-023 and the MF Screener data
pack; then, on 22 Oct 2026, the owner's answers D-024 to D-033 in rows E-44, E-45, E-123, E-126, E-141, BR-0.3,
BR-3.1, BR-8.5, BR-9.4 and BR-9.5, with no row added; change log at the end of `open-questions.md`; then, on
23 Oct 2026, D-036: row E-141 amended and rows E-150 to E-156, U-71 and U-72 added for the capital-gains upload of M7,
designed in [capital-gains-upload.md](capital-gains-upload.md); then, on 27 Oct 2026, the review of that design: rows
E-141, E-150 to E-156, U-71, U-72 and BR-3.1 revised, with no row added; and, the same day, its re-reviews: rows E-152
to E-155 and U-72 revised, with no row added; then their approval reviews: rows E-150, E-152, E-154, E-155 and U-72
revised, with no row added). The release
requirement of the brief's §0.4: before the legacy page is
retired, every row below is at **parity** (the new build produces the same essential output, with every difference
classified) or **accounted for** (an owner-approved replacement or drop). Nothing is dropped because it is hard to
migrate.

**Columns.** Id · Legacy capability or requirement · New-build component (module or slide component, see
`03-architecture.md` §7 and `deck-design-system.md` §4) · Parity or acceptance test (files under `tests/`, see
`08-regression-test-plan.md`) · Expected difference (classification the parity ledger will hold) · Status.

**Expected difference** values: **none** (identical after display rounding); **correction** (a known defect fixed; KI or
OD named); **improvement** (a brief requirement changes the output); **new** (no legacy output). Any other difference
found later is a **regression** and fails CI until fixed or reclassified with the owner.

**Status** values, in order: not started · in progress · parity · accounted for. Rows move to "in progress" when a
milestone builds them and a test covers them (M1.4, 27 Oct 2026: the base-file reader, the portfolio overview, slide
C-08 and the overview workbook; its fix round the same day added AC-01 and W-1); every other row is "not started".

**Test naming.** `tests/parity/<area>.parity.test.ts` compares the new engine with the legacy engine through
`tools/engine-host.js` on the synthetic books; calculations that live in the legacy UI script (IPS, cost, CVS, MF
Analysis, rebalancing, AI Analyst state) are compared with golden files captured once from the legacy page in the browser
on the same synthetic books (`tests/parity/golden/`, M1.3). Slide groups are compared by a normalised slide inventory
(`tests/parity/deck-inventory.parity.test.ts`); sheets by `tests/parity/workbook.parity.test.ts`.

---

## A. Legacy engine, parsers and reference data (E-01 to E-48, E-89 to E-113)

| Id | Legacy capability | New-build component | Parity or acceptance test | Expected difference | Status |
|---|---|---|---|---|---|
| E-01 | Base-file parsing | `ingest/base-file.ts` | `parity/base-file.parity.test.ts`; `unit/ingest/base-file.test.ts`; `unit/ingest/entity-case.test.ts`; `integration/upload.test.ts`; `regression/ki-148-total-rows.test.ts`; `regression/ki-148-merged-dates.test.ts`; `regression/ki-151-prototype-labels.test.ts` | correction (KI-005 via OD-3, KI-057 OD-8, KI-074, OD-7) Round 5 L-3 (NB-03, an approved cross-lane edit): a PAN removed from a skipped row's label is counted in the one `base-file.account-pan-removed` result (`unit/ingest/account-name.test.ts`; no cell counted twice, a row being a holding row or a skipped row). | in progress |
| E-02 | Folio merge | `ingest/base-file.ts` | same; `regression/ki-148-merged-dates.test.ts` (merged purchase date and holding days, D-041 point 2) | correction (KI-093, KI-113) | in progress |
| E-03 | Display unit | `engine/review.ts` (`displayUnitFor`), views formatter | `unit/engine/review.test.ts`; `unit/views/format.test.ts`; `integration/overview.test.ts` (a Lakh book); `unit/views/rounding.test.ts`; `acceptance/ac-01-standard-review.test.ts` (family-a, its Lakh and rupee variants) | correction (KI-079, KI-104); improvement (display text rounds as Excel shows a cell, half up on 15 significant digits, D-039 point 13; at half-way values it differs from the legacy, 0.145 shows 0.15 where the legacy shows 0.14) | in progress |
| E-04 | Dates and as-on | `engine/dates.ts` | `unit/engine/dates.test.ts` (both time zones); `integration/as-on-change.test.ts` | correction (KI-075, KI-087) | in progress |
| E-05 | IRR parser | `ingest/irr-file.ts` | `unit/ingest/irr-file.test.ts` (incl. the DISTRIBUTOR column); `parity/irr.parity.test.ts` waits for a real export (TA-03, KI-186) | correction (KI-075, OD-16); improvement (DISTRIBUTOR read, E-142). Known differences (M3a): serial times from noon read as the same day, where the legacy reads the next (KI-211); rows with an unreadable date or an invalid amount skipped and listed with the reason; repeated folios warned (OD-4); the six-sheet cashflow file read on its SI pair (a sheet whose first word is "SI" preferred over the legacy last match, which would take QTD), and fund and benchmark sheets paired by period (SI, YTD, QTD; CR-0013 follow-up) | in progress |
| E-06 | MF Monitor parser | `ingest/vendor/mf-monitor.ts` | `unit/ingest/vendor/mf-monitor.test.ts`; `parity/monitor.parity.test.ts`; upload equals embedded (October 2026 monitors, local check: 2,144 and 1,775 schemes, 108 benchmarks, no difference) | correction (KI-026, KI-058, KI-076, OD-11) | in progress |
| E-07 | SIF Monitor parser | `ingest/vendor/sif-monitor.ts` | `unit/ingest/vendor/sif-monitor.test.ts`; upload equals embedded (October 2026, local check: 30 schemes, no difference) | none | in progress |
| E-08 | PMS/AIF performance parser | `ingest/vendor/pms-performance.ts` (the read step; the monthly merge is M11), `aif-performance.ts` | `unit/ingest/vendor/pms-performance.test.ts` | correction (KI-033) | in progress |
| E-09 | SOA look-through parsers | `ingest/soa-lookthrough.ts` | `unit/ingest/soa-lookthrough.test.ts` (incl. name variants merged only through pins) | correction (KI-077); per Q-80 (a) | not started |
| E-10 | Debt parsers and issuer names | `ingest/vendor/analytics.ts` (debt side, at parity, M2.3 sprint 3a); `bonds.ts` | `unit/ingest/vendor/analytics.test.ts` (issuer table, top-30 cut); `parity/analytics.parity.test.ts`; the corrections KI-023, KI-056 and the top-30 coverage figure (KI-039) are still to come | correction (KI-056, KI-023, KI-039); per Q-80 (c) | in progress |
| E-11 | Equity look-through parser | `ingest/vendor/analytics.ts` (equity side and hybrid, by header name) | `unit/ingest/vendor/analytics.test.ts`; `parity/analytics.parity.test.ts`; `parity/refdata.parity.test.ts` | none | in progress |
| E-12 | Five-year age gate | `engine/returns/quants.ts` | `unit/returns/age-gate.test.ts` | correction (KI-053: applied everywhere) | not started |
| E-13 | Name matcher | `engine/match/` | `parity/income-option-names.test.ts` with `parity/amfi-income-names.json` (KI-321: official income-option names, answers known from AMFI's fund house and category); `parity/matching.parity.test.ts`; `unit/match/normalize.test.ts`, `instrument.test.ts`, `name-lists.test.ts`; `regression/cr0010-a2-pins.test.ts` (M2.1 sprint 1, at parity); corrections, sprint 2a, opt-in (`MatchOptions`): `unit/match/corpus.test.ts` with `parity/matching-corrections-ledger.json` (self, leave-one-out and official AMFI names, every changed answer), `unit/match/owner-aliases.test.ts`, `regression/ki-036-ties.test.ts`, `regression/ki-101-house-words.test.ts` | correction (KI-050, KI-036, KI-101, OD-5) | in progress |
| E-14 | PMS matcher | `engine/match/pms.ts` | `parity/matching.parity.test.ts`; `unit/match/pms.test.ts` | none | in progress |
| E-15 | Product-class routing | `engine/match/product-class.ts` (the live page's LP-16 rule, for matching; M2.1 wiring); the full classifier `engine/classify/product-class.ts` in sprint 2b | `unit/match/product-class.test.ts` (LP-16 known answers), `unit/match/resolve-holdings.test.ts`; `unit/classify/product-class.test.ts` (2b) | correction (KI-051 OD-6, KI-024 OD-7, KI-077). "Other, not classified" explicit in the engine (PRs #105, #111, #116); the wiring of the overview notice is C | in progress |
| E-16 | Direct equity | `engine/classify/direct-equity.ts` | `unit/classify/direct-equity.test.ts` | correction (N-4) | not started |
| E-17 | Commodity | `engine/classify/commodity.ts` | `unit/classify/commodity.test.ts` | none | not started |
| E-18 | Liquidity | `engine/classify/liquidity.ts` | `unit/engine/liquidity.test.ts`; `unit/views/negative-cmv.test.ts` | none | in progress |
| E-19 | Unmatched surfacing | `engine/match/resolve-holdings.ts`, `views/matching.ts`, the import report (M2.1 wiring) | `unit/match/resolve-holdings.test.ts`, `integration/matching.test.ts`, `browser/overview.cdp.mjs` | improvement (matched-to disclosure) | in progress |
| E-20 | AMC key | `engine/match/amc.ts` | `regression/ki-061-amc-canonical-key.test.ts`, `od-32-renamed-amc.test.ts`, `od-34-blank-amc.test.ts`; `unit/match/amc.test.ts`; `parity/matching.parity.test.ts` | correction (N-10, OD-32, OD-34) | in progress |
| E-21 | Totals | `engine/aggregate/totals.ts` | `parity/aggregation.parity.test.ts`; `unit/engine/totals.test.ts`; `integration/overview.test.ts`; `regression/ki-007-blank-invested.test.ts`; `acceptance/ac-01-standard-review.test.ts`; `regression/ki-148-total-rows.test.ts`; `regression/ki-151-prototype-labels.test.ts`; `unit/views/negative-cmv.test.ts` | correction (OD-18, OD-8) | in progress |
| E-22 | Asset allocation | `engine/aggregate/allocation.ts` | `parity/aggregation.parity.test.ts`; `unit/engine/allocation.test.ts`; `integration/overview.test.ts`; `exports/xlsx/dash-labels.test.ts`; `acceptance/ac-01-standard-review.test.ts`; `regression/ki-151-prototype-labels.test.ts`; `unit/views/negative-cmv.test.ts` | correction (OD-7 unknown asset) | in progress |
| E-23 | AMC concentration | `engine/aggregate/amc.ts` (M4 piece 3, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json` (`overlap-compare.ts`: every spelling of a house); `unit/engine/amc.test.ts` (base the mutual-fund book, KI-004, OD-1; OD-33; OD-34; the cap an input); `unit/views/amc-vm.test.ts` | none; a book worth 0 or less has no shares (Q-49). On screen in section 2 (V6, W-37: `amc-table.tsx`; wording W-39); the 20% limit on the family only and a negative fund row left out and listed (the owner's rulings of 3 Dec 2026) | in progress |
| E-24 | Distributor and client allocation | `engine/aggregate/allocation.ts` | `parity/aggregation.parity.test.ts`; `unit/engine/entities.test.ts`; `integration/overview.test.ts`; `unit/ingest/entity-case.test.ts`; `acceptance/ac-01-standard-review.test.ts` | none (client and distributor labels keyed as the legacy spells them, letter case kept, with a Warning for case variants, D-039 point 3) | in progress |
| E-25 | Holding sheets | `engine/aggregate/holdings-sheet.ts` (M3b, test build 1; the IRR hook for NB-03's aggregates wired in the M3b follow-up: `views/holdings.ts` `irrHookFrom`) | `unit/aggregate/holdings-sheet.test.ts` (N3 negative market values; the dagger note under an IRR Grand Total); `unit/views/holdings-vm.test.ts`; `integration/holdings-irr.test.ts`; `parity/holdings-sheet.parity.test.ts` with `holdings-sheet-ledger.json` (HS-05) | correction (KI-071, KI-121, KI-123, OD-26, N3); improvement (sort, brief 7.1) | in progress |
| E-26 | XIRR | `engine/returns/xirr.ts` | `unit/returns/xirr.test.ts` (equal to the shipped solver on 500 seeded flow sets; the Newton acceptance check); `regression/ki-047-xirr-same-day.test.ts` | none (whole days instead of milliseconds; same solver) | in progress |
| E-27 | IRR tree | `engine/returns/irr-tree.ts` | `unit/returns/irr-tree.test.ts`; `parity/irr.parity.test.ts` waits for a real export (TA-03) | correction (KI-049 OD-4, KI-111). Known differences (M3a): clients grouped by id, not by a fuzzy match; the benchmark joined on the normalised instrument name, and instruments grouped on it (one node for two spellings) | in progress |
| E-28 | Transaction XIRR on holdings | `engine/returns/irr-tree.ts`, `engine/returns/scope.ts` (the holdings join through `engine/match`, D9) | `unit/returns/scope-returns.test.ts`; `regression/ki-048-irr-join.test.ts` waits for TA-03 | correction (KI-032, KI-031). Known difference (M3a): the client matched by id, not by two shared words; a holding takes its instrument's family-wide flows | in progress |
| E-29 | Contributors and laggards | `engine/returns/contributions.ts`; shown in section 4 (Q-77) | `unit/returns/contributions.test.ts`; `parity/contributions.parity.test.ts` (against the legacy contribLag, drags and ties included) | correction (the all-negative guard: no contributor when every line is negative); improvement (per scope) | in progress |
| E-30 | Benchmark resolution | `engine/returns/performance.ts` with the one table `config/performance.json` (OD-7; M3b, test build 1) | `unit/returns/performance-benchmarks.test.ts` (every SEBI category); `unit/returns/performance.test.ts`; `parity/performance.parity.test.ts` (PF-05, PF-08 to PF-10) | correction (KI-024, KI-073, OD-7) | in progress |
| E-31 | Performance buckets | `engine/returns/performance.ts`, `config/performance.json`, `data/performance-sources.ts` (M3b, test build 1); `config/price-days.json` with `data/price-days.ts` (KI-302) | `unit/returns/performance.test.ts`; `unit/data/performance-sources.test.ts`; `parity/performance.parity.test.ts` with `performance-ledger.json`; `integration/performance.test.ts`; `unit/returns/since-inception.test.ts` (KI-302: the returns note; a young mutual fund's since-inception return absolute, counted to its block's price day, and marked) | correction (KI-072, KI-083); improvement (brief 7.3 order, no 2Y) | in progress |
| E-32 | Direct-plan list | `engine/returns/performance.ts`; the same-scheme Direct twin in `engine/match/rekey.ts` (`directTwin`, M2.1 sprint 2a) | `unit/returns/performance.test.ts` (the Direct list, Direct-only schemes); `parity/performance.parity.test.ts` (PF-06, PF-09, PF-11); `unit/match/rekey.test.ts`, `regression/ki-052-054-rekey-and-direct.test.ts` (the twin) | correction (KI-054) | in progress |
| E-33 | Debt YTM and duration | `engine/lookthrough/debt.ts` (M4a, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json`; `unit/lookthrough/known-answers.test.ts` | none for the headline; improvement (second figure with hybrid debt sleeves, Q-80 b). On screen (V4, W-32); tests `integration/lookthrough-debt.test.ts` | in progress |
| E-34 | Equity look-through | `engine/lookthrough/equity.ts` (M4a, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json`; `unit/lookthrough/known-answers.test.ts` (KI-055: a hybrid's stock weights are shares of the whole scheme); `unit/lookthrough/rules.test.ts`; `unit/views/lookthrough-vm.test.ts` (W-29), `unit/views/store-lookthrough.test.ts`, `browser/irr-slot.cdp.mjs` | correction (KI-041, KI-343, KI-345, KI-346, KI-347). On screen (V3, W-29); the top three sectors follow the engine's `sectorTop3` rule (W-39; a default awaiting the owner) | in progress |
| E-35 | Unique stocks | `engine/lookthrough/equity.ts` (M4a, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json`; `unit/lookthrough/known-answers.test.ts` | none (ISIN key may merge duplicates: correction KI-041; "Others" is no company: KI-345). On screen (V3, W-29); the label states the per-holding count (W-32) | in progress |
| E-36 | Debt look-through | `engine/lookthrough/debt.ts` (M4a, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json`; `unit/lookthrough/known-answers.test.ts` | correction (N-1). On screen (V4, W-32) | in progress |
| E-37 | Rating grouping | `engine/lookthrough/ratings.ts`, `data/owner/rating-map.json` (M4a, not wired) | `unit/lookthrough/rules.test.ts`; `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json` | improvement (brief 6.4) and correction (N-1, KI-042). On screen (V4, W-32) | in progress |
| E-38 | Hybrid sleeve split | `engine/lookthrough/hybrid.ts` (M4a, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json`; `unit/lookthrough/known-answers.test.ts`; `unit/lookthrough/rules.test.ts` | correction (KI-342: the vendor's negative rows kept as codes, so every one of the 239 hybrid records with both weights adds up to 100; the owner's rulings of 3 Dec 2026); a record with neither weight has no debt sleeve (ledger notes) | in progress |
| E-39 | Contributors and exclusions | `engine/lookthrough/block.ts`, `provider.ts` (M4a, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json` (exclusions by reason class); `unit/lookthrough/known-answers.test.ts`; `unit/views/lookthrough-vm.test.ts` (V1) | improvement (OD-20 footnote); correction (OD-7, KI-343, KI-344, KI-348). On screen (V3, V4): every holding behind "Not looked through" listed | in progress |
| E-40 | Overlap matrix | `engine/overlap.ts` (M4 piece 3, not wired) | `parity/lookthrough.parity.test.ts` with `lookthrough-ledger.json` (`overlap-compare.ts`: over 20,000 pairs); `unit/engine/overlap.test.ts` | correction (KI-041, KI-343, KI-347, KI-348, KI-349, KI-350). On screen in section 4 (V5, W-33); follow-ups W-37 Part 1 (data date, gross-measure note, pairs list capped at 200, one threshold text) | in progress |
| E-41 | Tax classification | `engine/tax/classify.ts` | `parity/tax.parity.test.ts`; `regression/ki-065-debt-mf-tax.test.ts`; `integration/review-tax.test.ts` | correction (KI-037 OD-17, KI-099). M7a round 2 (S4a): a port of the live taxClassify (TA-03) on the I-21 table, the usual buckets from 1 Apr 2026 (PD-16 item 7); parity with the live on 10 synthetic books. M7b: the tax seam `engine/tax/review-tax.ts` (`reviewTax`) classifies every holding, and with no IRR file and no statement shows the classes only, every other figure a labelled missing value (Q-49) | in progress |
| E-42 | FIFO lots | `engine/tax/lots.ts` | `unit/tax/lots.test.ts`; `parity/tax.parity.test.ts` | correction (KI-064 OD-12, KI-069 OD-15, KI-070 OD-16, KI-022 OD-2). M7a round 2 (S4a): a port of the live computeTaxation lots; recorded corrections TX-01 to TX-04 (OD-16 trades, OD-15 apportioned by units) in `tests/parity/tax-ledger.json`. After Gate B of aa67a45 (Q-49, TX-06 to TX-12): a holding whose history holds a transfer in, stock in or demerger in (B3) or a bonus row (B2) is unreconciled (`transferRow`, `bonusRow`), never split; an oversell is named on the record; a sale of 0 is `noPxSell`; a transfer out keeps the FIFO split and is named (`transferOutFifo`, delta review N-2). Round 2c (Q-49; TX-13, TX-14, book `tax-r2c`): a holding with the switch in of a merger candidate (`mergerCandidates`: the day's switch outs emptying one scheme, in one row or several, or leaving it not known after its last trade, into exactly one other scheme on the same day for the same sum, financial review V1, V2; or several emptied schemes into one, Gate B of 4001f8f B1; or a same-day chain followed through schemes switched in and out whole that day, E1; a switch the priced trades prove partial is never one, D1) is unreconciled `mergerCandidate`, never split (MOD-05's merger condition); on a shared instrument the oversell and its reason are the holding's share (F3, OD-15); a sale of 0 within the 1% band is named in the reason (F4). M7b (`integration/review-tax.test.ts`): the lots are step 1 of the tax seam `engine/tax/review-tax.ts`, run on no flow when the IRR file is absent (every holding unreconciled, its class shown). Round 3 (`unit/tax/fifo-lots.test.ts`): a scheme already paired one into one is never a source of a many-into-one subset (P3, tested); over 16 sources the subset search is exact by meet in the middle up to 32, so a day where no subset fits stays split (J1); the mark of a merger candidate's switch in ends once the scheme's units are known to be back to 0, and the rounding left in the unit ledger is then cleared (round 2c L1, L2); as on a date before 23 Jul 2024 a holding whose class's holding period is not proven the same on both sides of that day from table v1 (`classify.ts` I21_PERIODS_UNCHANGED) is unreconciled `periodsNotInTable`, never split by today's period (B-1, the financial review of 7c4d545); round 4 W-1 (Q-49, KI-341, TX-15 to TX-17): a Commodity ETF, International ETF, Commodity MF or Global Fund lot bought from 1 Apr 2023 is short term as on a date before 1 Apr 2025, Specified under s.50AA then (`classify.ts` I21_PERIODS_GATES, each gate with its table v1 line, proven from table v1 for every sale day from 23 Jul 2024), and the record names why | in progress |
| E-43 | Roll-ups and harvesting | `engine/tax/rollup.ts`, `harvest.ts` | `unit/tax/harvest.test.ts` | correction (N-2 per Q-52). M7a round 2 (S4b): the live roll-ups and per-client harvest at parity with equal inputs; the exemption only when the amount used is known (Q-52), no slab default (PD-07); hand-worked H-1 to H-6 (`tests/fixtures/harvest-known-answers.json`). After Gate B of aa67a45: unreconciled holdings stay out of the pools and candidates (tested; TXR-14 to TXR-18), and the labels add before surcharge and cess, terms as on the as-on date, all gains assumed sold in the as-on year, realised gains and carried-forward losses left out. Round 2c: a holding switched into by a merger candidate is unreconciled, so it stays out of the pools too (TXR-19 to TXR-23, book `tax-r2c`, known answers asserted). M7b: the tax seam `engine/tax/review-tax.ts` runs the holdings roll-up and the harvest on the review (`integration/review-tax.test.ts`: H-1 to H-6 and R2-H7 through it from base and IRR files), the exemption already used being the analyst's entry, else the statement's person-year of the as-on year, else not applied (Q-52); no harvest without an IRR file (a labelled missing value). After the financial review of 75561f0 (`unit/tax/{harvest,holdings-rollup}.test.ts`, `integration/review-tax.test.ts`): the statement's figure only where the as-on year's realised figure is known and complete, else "exemption not applied" with a label (F-1); holdings unreconciled with the IRR file make the harvest and the legacy `tax.unrealised` PARTIAL with the count left out, and the legacy figure NOT AVAILABLE when no holding is split, never Rs 0 (F-2, F-3). After the delta review of 9d2b242 (D-1): a client with no holding split has no harvest worked (NOT AVAILABLE with the reason), and the family leaves it out with a count, missing when every client is. Round 3 (`unit/tax/harvest.test.ts`; parity TXR-24): a client with no harvest worked, and the family when none is, carry null plain figures, used and unused losses, harvestable loss and Sec 198 rate, never 0 (M1, Q-49); under the slab dash the used and unused totals stand, being independent of the order of set-off (S-1); as on a date before 23 Jul 2024 every rate-dependent figure is NOT AVAILABLE, labelled, since the I-21 table holds only the rates from that day (M2; `ratesMissing` on the roll-up's classes; the holdings whose holding period may have differed are not split, B-1, so the gains shown are those of the holdings still split); a PARTIAL family figure always carries its coverage (L1); the PARTIAL and not-worked labels name each unreconciled kind by count (L2); round 4 W-1: such a lot's short-term pool is at the slab rate, so it has no tax figure (the existing slab dash, PD-07; TXR-25 to TXR-29); round 4 S-1 (the financial review of 7c6c4e9): whenever a slab-rate pool exists, the tax before, tax after and saving are PARTIAL (coverage: the share of the pools' gains at a rate) with a label naming the pools; when every gain is at the slab rate they are NOT AVAILABLE with the pools named (S-3) Round 5 (Q-49): a client whose split holdings all have an unknown gain has the tax before, tax after and saving NOT AVAILABLE with the reason and the plain figures null, never Rs 0 at coverage 0; the family likewise when no split holding of it has a known gain (S-1b); in a year with no exemption amount `exemption.used` has its own reason (L-1) (`unit/tax/harvest.test.ts`).. Round 6 (PR #98): F-1, F-2 and F-4 closed; F-3 and F-5 closed in round 7a (PR #106) | in progress |
| E-44 | Current-portfolio observations | `observations/` | `parity/observations.parity.test.ts`: rows L-C1 to L-C8 of the rule bank's §8 table (each legacy card trigger fires its mapped rule on the same book, or the ledger holds the listed class) | improvement (E/D/I/A, N-7); threshold changes listed in rule bank §8 (D-030) | not started |
| E-45 | SWOT | `observations/`, C-14 | same test, rows L-S1 to L-T7 (mapped rule fires in the same quadrant, rule bank §6.10) | improvement; correction (N-3); threshold changes listed in rule bank §8 (D-030: the fund pair from above 40% to 35% or more) | not started |
| E-46 | AI Analyst signals | `engine/ai-analyst/` | `parity/ai-analyst.parity.test.ts` (TEST 1, 3 ported) | correction (KI-052, KI-013) | not started |
| E-47 | AI Analyst plan and caps | `engine/ai-analyst/plan.ts` | same (TEST 2, 4, 5); `regression/ki-061`, `ki-062` | correction (KI-004 OD-1, KI-080 OD-19, OD-14, KI-102) | not started |
| E-48 | AI Analyst rationale | `engine/ai-analyst/rationale.ts` | `regression/ki-120-largest-amc-label.test.ts` | correction (KI-103, KI-104, N-7) | not started |
| E-89 | MF_PERF | `data/refdata/MF_PERF.json` | `parity/refdata.parity.test.ts` (extracted equals embedded); `unit/match/crosswalk.test.ts` (crosswalk-keyed, M2.1) | none | in progress |
| E-90 | MF_PERF_DIRECT | `data/refdata/` | `parity/refdata.parity.test.ts`; `unit/match/crosswalk.test.ts` (crosswalk-keyed, M2.1) | none | in progress |
| E-91 | BENCH_RET | `data/refdata/` | same | correction (KI-073 arbitrage index) | not started |
| E-92 | BENCHMARKS | `data/owner/category-benchmarks.json` | `unit/returns/benchmarks.test.ts` | none (merged map) | not started |
| E-93 | MF_BENCHMARKS | computed peer medians | `unit/returns/peers.test.ts` | correction (KI-026; Q-51) | not started |
| E-94 | MF_CAT_BM | dropped | n/a | accounted for (no consumer, KI-097) | not started |
| E-95 | SIF_PERF | `data/refdata/` | `parity/refdata.parity.test.ts` | none | not started |
| E-96 | PMS_PERF | `data/refdata/` | same | correction (KI-083 date) | not started |
| E-97 | AIF_PERF | `data/refdata/` | same | none (STALE status added) | not started |
| E-98 | EQUITY_ANALYTICS | `data/refdata/` | same | none | not started |
| E-99 | HYBRID_ANALYTICS | `data/refdata/` | same | none | not started |
| E-100 | DEBT_ANALYTICS | `data/refdata/` | same | none | not started |
| E-101 | STOCK_INFO | `data/refdata/` | same | none | not started |
| E-102 | STOCK_RET | `data/refdata/` | same | none for the block; its 1Y, 3Y and 5Y returns are replaced in outputs by E-148 (D-023 point 4) | not started |
| E-103 | MF_RISK | `data/refdata/` keyed by AMFI code | `parity/refdata.parity.test.ts`; `unit/match/crosswalk.test.ts` (keying, M2.1); the KI-052 re-key (`engine/match/rekey.ts`; `unit/match/rekey.test.ts`, `regression/ki-052-054-rekey-and-direct.test.ts`, `parity/rekey-ledger.json`; sprint 2a) | correction (KI-052) | in progress |
| E-104 | FUND_RANKS | scheme codes only, in the identifier crosswalk; scores and ranks are not embedded and come from the stored Screener pack (E-126, D-026) | `unit/match/crosswalk.test.ts`; `acceptance/ac-16`; the code join re-keyed (`engine/match/rekey.ts`, `crosswalk.ts` `codeJoin`; `unit/match/rekey.test.ts`, `unit/match/amfi-isin.test.ts`, `parity/rekey-ledger.json`, which also records the FUND_RANKS_CODES vintage; sprint 2a) | accounted for (D-026: Screener scores and ranks never in a public build); correction of the code join (KI-052, OD-23) | in progress |
| E-105 | FUND_MGR | `data/refdata/` | same | none | not started |
| E-106 | TAX_RULES | `data/owner/tax-rules.json` | `unit/tax/rules.test.ts` | improvement (version, effective date). M7a tax engine S1: `data/owner/tax-rules.json` v1 (design §10, approved 27 Oct 2026), dated from 1 Oct 2004; the live I-21 table agrees for mutual-fund sales in tax year 2026-27 (one presentation difference, the ELSS short rate) | in progress |
| E-107 | DATA_DATES | `VINTAGE.json`, source register | `unit/model/vintage.test.ts` | correction (KI-083) | not started |
| E-108 | MF_ER_TABLE | `data/refdata/MF_ER_TABLE.json` | `parity/refdata.parity.test.ts` | none | not started |
| E-109 | IRR session block | `ingest/irr-file.ts` | as E-05 | as E-05 | not started |
| E-110 | DIVIDERS | C-03 | `exports/pptx/c03-divider.test.ts` | improvement (native, editable) | not started |
| E-111 | TOPIC_SLIDES | C-05, C-06 | `exports/pptx/c05-disclaimer.test.ts` | improvement (native) | not started |
| E-112 | MARKET_UPDATE_IMAGES | C-04, monthly folder | `exports/pptx/c04-market-update.test.ts` | improvement (versioned source) | not started |
| E-113 | BRAND_LOGOS | `app/assets/` | `exports/pptx/logo-placement.test.ts` | improvement (placement rules) | not started |

## B. Legacy PowerPoint and Excel outputs (E-49 to E-88)

| Id | Legacy capability | New-build component | Parity or acceptance test | Expected difference | Status |
|---|---|---|---|---|---|
| E-49 | Deck framework, picker, single-tab decks | `exports/pptx/build.ts`, `manifest.ts` | `exports/pptx/manifest.test.ts`; `parity/deck-inventory.parity.test.ts` | correction (KI-078, KI-124 class); improvement (manifest) | not started |
| E-50 | Market divider and images | C-03, C-04 | `exports/pptx/c04-market-update.test.ts` | none (position kept first) | not started |
| E-51 | IPS slide | C-12 | `exports/pptx/c12-ips.test.ts` | correction (KI-066 OD-13, KI-018) | not started |
| E-52 | Asset allocation slide | C-08 | `exports/pptx/c08-asset-allocation.test.ts`; `exports/pptx/c08-wired.test.ts`; `acceptance/ac-01-standard-review.test.ts` | improvement (fixed colours, outlines); correction (KI-078, KI-091) | in progress |
| E-53 | Distributor-level slides | C-10 | `exports/pptx/c10-alloc-advisor.test.ts` | improvement (two slides into one) | not started |
| E-54 | Client-level slides | C-09 | `exports/pptx/c09-alloc-client.test.ts` | improvement (two slides into one) | not started |
| E-55 | AMC slide | C-11 | `exports/pptx/c11-amc.test.ts` | none | not started |
| E-56 | Observations and SWOT | C-13, C-14 | `exports/pptx/c13-observations.test.ts`, `c14-swot.test.ts` | improvement (rule bank, one-slide SWOT) | not started |
| E-57 | Holdings slides | C-21 | `exports/pptx/c21-holdings.test.ts` | improvement (sort, merges, borders); correction (KI-110, KI-122) | not started |
| E-58 | Analytics slides | C-15, C-16 | `exports/pptx/c15-analytics-equity.test.ts`, `c16-analytics-debt.test.ts` | improvement (sub-2%, buckets, top-three); correction (KI-082, KI-085) | not started |
| E-59 | Overlap slide | C-17 | `exports/pptx/c17-overlap.test.ts` | correction (KI-002: native table) | not started |
| E-60 | Cost slide | C-25 | `exports/pptx/c25-cost.test.ts` | correction (KI-059 OD-9, KI-058, KI-060) | not started |
| E-61 | Fund IRR slide | C-24 | `exports/pptx/c24-fund-irr.test.ts` | correction (KI-090) | not started |
| E-62 | Current vs Sample slide | C-26 | `exports/pptx/c26-cvs.test.ts`; `regression/ki-067`, `ki-068` | correction (KI-081, N-5) | not started |
| E-63 | MF Analysis slides | C-18, C-19 | `exports/pptx/c19-mf-analysis.test.ts`; screen equals deck | correction (KI-053) | not started |
| E-64 | Rebalancing slide | C-27 | `exports/pptx/c27-rebal-proposal.test.ts` | improvement (tan Actionables) | not started |
| E-65 | Rebalancing holding sheet | C-28 | `exports/pptx/c28-rebal-holding.test.ts` | correction (RB mode only, Q-58) | not started |
| E-66 | Post-rebalancing analytics | C-15, C-16 post | `acceptance/ac-04` | correction (RB mode only) | not started |
| E-67 | Post-rebalancing overlap | C-17 post | `exports/pptx/c17-overlap.test.ts` | correction (KI-003) | not started |
| E-68 | Rebalancing impact | C-29 | `exports/pptx/c29-rebal-impact.test.ts` | correction (KI-017) | not started |
| E-69 | AI Analyst slides | C-40 | `exports/pptx/c40-ai-analyst.test.ts` | correction (KI-079, KI-080) | not started |
| E-70 | Taxation slides | C-34 to C-38 | `exports/pptx/c34-tax.test.ts` | correction (KI-109, KI-040) | not started |
| E-71 | Performance slides | C-22 | `exports/pptx/c22-performance.test.ts` | improvement (order, centring, no debt 2Y); correction (KI-034) | not started |
| E-72 | Proposed-funds performance | C-23 | `exports/pptx/c23-proposed-perf.test.ts` | correction (no empty download) | not started |
| E-73 | Disclaimer and Thank You | C-05, C-06 | `exports/pptx/c05-disclaimer.test.ts` | improvement (native) | not started |
| E-74 | Section dividers | C-03 | `exports/pptx/c03-divider.test.ts` | improvement (native, logo lower right) | not started |
| E-75 | Workbook framework | `exports/xlsx/` | `exports/xlsx/structure.test.ts`; `parity/workbook.parity.test.ts` | improvement (formulas, styles, panes) | in progress |
| E-76 | Base File sheet | Holdings (as loaded) | `exports/xlsx/holdings-as-loaded.test.ts` | correction (OD-22) | in progress |
| E-77 | Asset Allocation sheet | Portfolio Overview | `exports/xlsx/portfolio-overview.test.ts`; `integration/overview.test.ts`; `exports/xlsx/acceptance-cases.test.ts`; `exports/xlsx/dash-labels.test.ts`; `acceptance/ac-01-standard-review.test.ts` | correction (KI-084); improvement (money in Indian grouping, D-039 point 5) | in progress |
| E-78 | AMC sheet | Portfolio Overview | same | none | not started |
| E-79 | Distributor and Client sheets | Client Allocation, Distributor Allocation (after Portfolio Overview; only when shown, OD-21) | `exports/xlsx/entity-allocation.test.ts`; `integration/overview.test.ts`; `acceptance/ac-01-standard-review.test.ts` | correction (KI-094); improvement (the share row outside the filter and the negative red, D-039 point 5) | in progress |
| E-80 | Per-client sheets | one sheet per client, `exports/xlsx/sheets/client-holdings.ts` (M3b) | `exports/xlsx/client-holdings.test.ts`; `exports/xlsx/m3-sheets-together.test.ts`; `acceptance/ac-01-standard-review.test.ts` (the sheet list) | correction (KI-021, KI-123) | in progress |
| E-81 | Equity Analytics sheet | Equity Analytics | `exports/xlsx/equity-analytics.test.ts` | correction (KI-085) | not started |
| E-82 | Debt Analytics sheet | Debt Analytics | `exports/xlsx/debt-analytics.test.ts` | correction (KI-085, N-1) | not started |
| E-83 | Overlap sheet | Overlap | `exports/xlsx/overlap.test.ts` | none | not started |
| E-84 | Performance sheet | Performance, `exports/xlsx/sheets/performance.ts` (M3b) | `exports/xlsx/performance-sheet.test.ts`; `exports/xlsx/m3-sheets-together.test.ts` | correction (KI-072, KI-034, KI-083, KI-073) | in progress |
| E-85 | Fund IRR sheet | Fund IRR | `exports/xlsx/fund-irr.test.ts`; `integration/returns-cross-output.test.ts` | correction (KI-049). M3a wiring (test build 1): per scope, the headline XIRRs, the tree and contributors as values computed by the app; the Excel XIRR check column (Q-60) waits for formula.ts | in progress |
| E-86 | Observations sheet | Observations | `exports/xlsx/observations.test.ts` | improvement | not started |
| E-87 | Portfolio Rebalancing sheet | Rebalancing | `exports/xlsx/rebalancing.test.ts` | improvement (editable inputs; Q-73) | not started |
| E-88 | AI Analyst sheet | Rebalancing (draft) | same | correction (KI-079) | not started |

## C. Legacy UI and workflows (U-01 to U-56)

| Id | Legacy capability | New-build component | Parity or acceptance test | Expected difference | Status |
|---|---|---|---|---|---|
| U-01 | App shell | `ui/app.tsx` | `browser/sections.cdp.mjs` (render, no console errors) | improvement (nine sections) | not started |
| U-02 | Section nav | `ui/nav.tsx` | `unit/views/nav.test.ts` | improvement | not started |
| U-03 | Status line | section 1 import report | `unit/views/import-report.test.ts`; `unit/ui/upload-slot.test.ts`; `workflows/w-01-load-family.test.ts` | improvement | in progress |
| U-04 | Base-file upload | section 1 | `unit/ui/store.test.ts`; `regression/ki-089-repick-same-file.test.ts`; `integration/upload.test.ts`; `unit/ui/upload-slot.test.ts`; `workflows/w-01-load-family.test.ts`; `browser/overview.cdp.mjs`; `browser/repick.cdp.mjs` later | correction (KI-089) | in progress |
| U-05 | As-on date | section 1 | `unit/ui/store.test.ts`; `regression/ki-087-as-on-no-fallback.test.ts`; `integration/as-on-change.test.ts`; `workflows/w-01-load-family.test.ts` | correction (KI-087, KI-019 OD-24) | in progress |
| U-06 | Template download | section 1 (`exports/xlsx/base-template.ts`, `ui/components/templates-group.tsx`) | `exports/xlsx/base-template.test.ts` (the filled template loads with no result of any severity; the Read Me's product list against PRODUCT_CLASS_RULES); `unit/ingest/account-name.test.ts`; `browser/overview.cdp.mjs` | correction (KI-093). The new build's template is the platform's holding report cut to 17 columns (MOD-04's selection of 26 Nov 2026 under the owner's answer of that day), with a Read Me; it has no Allocation column. "Account Name" is read, kept and shown only (the Moderator's default, not yet ruled on by the owner); "Valuation Date" is not read (KI-320) | in progress |
| U-07 | Logo choice | section 1 | `exports/pptx/logo-placement.test.ts`; `workflows/w-01-load-family.test.ts` | correction (KI-020) | in progress |
| U-08 | MF Monitor upload | section 1 (`ingest/load-monitor.ts`, `ui/components/monitor-slots.tsx`) | `integration/monitor-upload.test.ts`, `unit/ingest/load-monitor.test.ts` | correction (OD-11) | in progress |
| U-09 | Direct Monitor upload | section 1 | same | correction (OD-11, KI-054) | in progress |
| U-10 | SIF Monitor upload | section 1 | same | correction (KI-026) | in progress |
| U-11 | SOA upload | section 1 | `integration/client-uploads.test.ts` | correction (KI-077) | not started |
| U-12 | Bonds upload | section 1 | same | correction (KI-056) | not started |
| U-13 | IRR upload | section 1 | `workflows/w-02-irr.test.ts`; `unit/views/returns.test.ts` | correction (KI-075, KI-032). M3a wiring: after the base file is accepted; its issues do not block the workbook download yet, as the slot says (I-41 later); a blank template of the platform's cashflow layout with a Read Me (client names exactly as in the base file; PLAN-05) | in progress |
| U-14 | Market Update upload | section 8 | `integration/market-update.test.ts` | correction (KI-009); improvement (preview) | not started |
| U-15 | Data dates | source register panel | `unit/views/source-register.test.ts`; `unit/ui/upload-slot.test.ts` | improvement | in progress |
| U-16 | Home | overview landing | `exports/pptx/manifest.test.ts` (no empty download) | correction (KI-124) | in progress |
| U-17 | IPS tab | section 2 | `parity/ips.parity.test.ts` (golden) | correction (KI-066 OD-13, KI-035) | not started |
| U-18 | Asset Allocation tab | section 2 | `integration/cross-output.test.ts`; `unit/ui/pie-config.test.ts`; `browser/overview.cdp.mjs` | none | in progress |
| U-19 | Distributor Allocation tab | section 2 | same | correction (OD-21) | in progress |
| U-20 | Client Allocation tab | section 2 | same | correction (OD-21) | in progress |
| U-21 | AMC tab | section 2 | same | correction (OD-1, OD-34). On screen in section 2 (V6, W-37; wording W-39) | in progress |
| U-22 | Observations and SWOT | section 3 | `unit/observations/*.test.ts` | improvement | not started |
| U-23 | Holdings and chips | section 5, `views/holdings.ts`, `ui/sections/s5-holdings.tsx` (M3b; the IRR file's subtotals with their reasons and the § basis marker in the follow-up) | `unit/views/holdings-vm.test.ts`; `integration/holdings-irr.test.ts`; `browser/overview.cdp.mjs` (section 5) | correction (button kept, per-review choice) | in progress |
| U-24 | Analytics tab | section 4 | `integration/cross-output.test.ts` | improvement (coverage). Section 4: equity look-through (V3), debt look-through (V4; tests `lookthrough-debt.test.ts`); top three sectors by the engine's rule (W-39) | in progress |
| U-25 | Analytics scope | section 4 | `unit/engine/review-returns.test.ts`; `workflows/w-02-irr.test.ts`; `acceptance/ac-02` to come | improvement (advisor scope, exports scoped). M3a wiring: the scope picker of the returns view (family, each client, each adviser when the file has a DISTRIBUTOR column) | in progress |
| U-26 | Overlap tab | section 4 | `exports/pptx/c17-overlap.test.ts` (selection reaches the slide); `unit/views/overlap-controls.test.ts` (fund checkboxes; the "pairs at or above x%" slider; quick-select chips by asset class, product class, category, client and distributor; counts and legend; PNG download equal to the slide; independent post panel); `unit/views/overlap-vm.test.ts` | correction (KI-002, KI-095). The fund overlap is on screen in section 4 (V5, W-33; the cell count is accessible, W-39); the PNG, slide and post panel come with M4c and section 6 | in progress |
| U-27 | Cost tab | section 9 | `parity/cost.parity.test.ts` (golden); `unit/views/cost-controls.test.ts` (distributor filter re-bases weights, KPIs and slide; per-scheme ER override, double-click reset, 350 bps round-trip, per review) | correction (KI-059, KI-060, KI-012, KI-088) | not started |
| U-28 | Fund IRR tab | contributors in section 4, tree in section 5 (Q-77); test build 1: both in section 4 (agreed with NB-02) | `unit/views/returns.test.ts`; `integration/returns-cross-output.test.ts` | improvement (tree; contributors per scope) | in progress |
| U-29 | Current vs Sample tab | section 6 | `parity/cvs.parity.test.ts` (golden); `regression/ki-114` ported as a view test; `unit/views/cvs-controls.test.ts` ("Reset to Actual", "Re-seed from rebalancing plan", edited cells marked and kept across a recompute) | correction (KI-086); per Q-80 (d) | not started |
| U-30 | MF Analysis tab | section 5 | `parity/mfanalysis.parity.test.ts` (golden); `unit/views/mfa-rationale.test.ts` (rationale modal paragraphs and verdict); `unit/engine/rationale-draft.test.ts` (hand-off to the rebalancing rationale drafts, formerly `__MFA_DATA`) | correction (KI-053) | not started |
| U-31 | Taxation tab | section 7 | `parity/tax.parity.test.ts` | correction (KI-064 and others) | not started |
| U-32 | AI Analyst tab | section 6 | `parity/ai-analyst.parity.test.ts` | correction (KI-013) | not started |
| U-33 | Apply plan | section 6 | `regression/ki-063-apply-plan.test.ts` | none | not started |
| U-34 | Action boxes and picker | section 6 | `unit/views/rebal-boxes.test.ts`; `browser/rebal.cdp.mjs` | none | not started |
| U-35 | Rebalancing worksheet | section 6, `engine/scenario.ts` | `unit/engine/scenario.test.ts` (amount and % round-trip, totals, sort identity); `unit/engine/rationale-draft.test.ts` (MF Analysis verdicts in the drafts) | correction (KI-013, KI-096) | not started |
| U-36 | Already-held detection | `engine/scenario.ts` | `unit/engine/held-detection.test.ts` | none | not started |
| U-37 | Rebalancing holding sheet | section 6 | `acceptance/ac-04` | correction (RB only) | not started |
| U-38 | Post-rebalancing analytics | section 6 | same | correction (RB only) | not started |
| U-39 | Rebalancing impact | section 6 | same | correction (KI-017) | not started |
| U-40 | Post-rebalancing overlap | section 6 | same | correction (KI-003, KI-095) | not started |
| U-41 | Performance and toggle | section 5, `views/performance.ts`, `ui/sections/s5-performance.tsx` (M3b) | `unit/views/performance-vm.test.ts`; `integration/performance.test.ts`; `browser/overview.cdp.mjs` (section 5); `unit/returns/since-inception.test.ts` (KI-302: the returns note; a young mutual fund's since-inception return absolute, counted to its block's price day, and marked) | correction (KI-054; one switch, OD-10) | in progress |
| U-42 | Proposed funds | section 6 | `exports/pptx/c23-proposed-perf.test.ts` | correction (empty download) | not started |
| U-43 | Disclaimer | C-05 | `exports/pptx/c05-disclaimer.test.ts` | improvement | not started |
| U-44 | Thank You | C-06 | `exports/pptx/c06-closing.test.ts` | improvement | not started |
| U-45 | Per-section download | manifest | `exports/pptx/manifest.test.ts` | correction (KI-124 class) | in progress |
| U-46 | Slide picker | manifest | same | correction (KI-017, KI-019); per Q-40 | not started |
| U-47 | Full deck | manifest | `acceptance/ac-01`, `ac-20` | improvement and corrections as listed | not started |
| U-48 | Excel export | `exports/xlsx/` | `acceptance/ac-17`; `exports/xlsx/structure.test.ts` | improvement | not started |
| U-49 | Flow and order | `config/slide-manifest.json` | `exports/pptx/manifest.test.ts` | correction (KI-014) | not started |
| U-50 | Per-family reset | review object | `integration/family-isolation.test.ts` (port of `family-isolation.js`) | none | not started |
| U-51 | localStorage | `services/storage.ts` | `unit/services/storage.test.ts` (blocked storage, per family) | correction (OD-10, KI-088) | not started |
| U-52 | Render couplings | derived state | `integration/cross-output.test.ts` | improvement | in progress |
| U-53 | UI calculations via globals | engine | `scripts/check-next.mjs` (no `window.__` reads in exports) | improvement | in progress |
| U-54 | Escaping | Preact plus invariant | `integration/hostile-strings.test.ts` | correction (KI-008) | not started |
| U-55 | Offline | CSP and invariant | `scripts/check-next.mjs` | none | in progress |
| U-56 | Error isolation | error cards | `unit/views/error-card.test.ts` | improvement | not started |

## D. New capabilities (E-114 to E-156, U-57 to U-72)

| Id | Capability | New-build component | Acceptance test | Expected difference | Status |
|---|---|---|---|---|---|
| E-114 | Review Snapshot | `observations/snapshot.ts`, C-07 | `acceptance/ac-03` (eleven mandatory facts and three findings present), `ac-04` (all mandatory RB slots present), `ac-05` | new | not started |
| E-115 | Three rating buckets | `engine/lookthrough/ratings.ts` (M4a, not wired) | `unit/lookthrough/rules.test.ts`; `unit/lookthrough/known-answers.test.ts` | new. On screen (V4, W-32) | in progress |
| E-116 | Debt sub-2% "Others" | `engine/lookthrough/others-rule.ts` (M4a, not wired) | `unit/lookthrough/rules.test.ts` and `unit/lookthrough/known-answers.test.ts` at engine level; `acceptance/ac-07`, `ac-08` with the charts | new. On screen (V4, W-32) | in progress |
| E-117 | Historical analytics | `engine/history.ts`, C-42; fund holdings from the Screener pack's month-end files (Q-27) | `acceptance/ac-06` (with `screener-pack-backfill`) | new | not started |
| E-118 | FoF look-through | `engine/lookthrough/fof.ts` from the pack's `mf_units` rows, else NOT AVAILABLE IN SUPPLIED DATA (Q-28) | `acceptance/ac-09`, `ac-10` | new | not started |
| E-119 | Redemption in units | `engine/tax/redemption.ts`, C-32 | `unit/tax/redemption.test.ts` | new | not started |
| E-120 | Pre/post projection | `engine/projection.ts`, C-31 (pre and post weighted 3Y and 5Y returns per D-023 point 3; analyst expected returns for products without history) | `unit/engine/projection.test.ts` (uses the E-147 known answers; labels "historical" and "illustrative") | new | not started |
| E-121 | Rule bank | `observations/` | `unit/observations/*.test.ts` | new | not started |
| E-122 | Formula workbook and re-upload | `exports/xlsx/`, `ingest/workbook-reupload.ts` | `acceptance/ac-17` | new | not started |
| E-123 | Status vocabulary; the dash "—" as the missing-value marker with a status footnote, never in sentences (D-029) | `model/status.ts`, `config/formats` | `unit/model/value.test.ts`; `unit/views/missing-marker.test.ts`; `acceptance/ac-01-standard-review.test.ts` | new (the legacy dash kept as the marker; the footnote is new) | in progress |
| E-124 | Validation layer | `engine/validate/` | `integration/gate.test.ts` (M1.4 rules); `integration/as-on-change.test.ts`; `acceptance/ac-19` later | new | in progress |
| E-125 | Stable identifiers | `engine/match/crosswalk.ts`; the fund ISIN map `engine/match/amfi-isin.ts` and `scripts/amfi-isin.ts` (sprint 2a) | `unit/match/crosswalk.test.ts`; `unit/match/amfi-isin.test.ts`; `unit/ingest/isin-column.test.ts`; `parity/matching.parity.test.ts` | new | in progress |
| E-126 | MF Screener data pack and Screener metrics; the "MF Screener data pack" upload slot in section 1, the pack kept in the browser's IndexedDB until a newer cycle, its cycle date in the sidebar, absence messages, never embedded or committed (D-026) | `ingest/screener-pack/` (contract `pr-datapack-v1`), `services/screener-store.ts`, `engine/returns/quants.ts` | `acceptance/ac-16`; `unit/ingest/screener-pack.test.ts` (pack validation); `integration/screener-pack-reimport.test.ts` (idempotent re-import); `unit/services/screener-store.test.ts`; `unit/views/screener-absent.test.ts`; `monthly/screener-pack-role.test.ts`; `scripts/check-next.mjs` (no pack content in the build) | new | in progress |
| E-127 | Performance per the brief | `engine/returns/performance.ts`, C-22 | `exports/pptx/c22-performance.test.ts` | new | not started |
| E-128 | Product bank | `product_bank/`, monthly engine | `acceptance/ac-13`, `ac-14` | new | not started |
| E-129 | Monthly update engine | `scripts/monthly-update/` | `acceptance/ac-12`, `ac-15`, `ac-24`; `parity/monthly-pipeline.parity.test.ts` (same blocks as the legacy `buildtools/` on a synthetic month); private local re-derivation of 2026-09 equal to the embedded blocks (`parity-local.ts`); first live month run by both pipelines | none for the vendor blocks (the legacy pipeline was byte-identical on 2026-09); new for the added roles | in progress |
| E-130 | Monthly PRD | `scripts/docs/monthly-prd.ts` | `acceptance/ac-23` | new | not started |
| E-131 | Index overlap, active share | `engine/lookthrough/index-proxy.ts` | `unit/lookthrough/index-proxy.test.ts` | new | not started |
| E-132 | Portfolio Quants | `engine/returns/quants.ts`, C-20 | `unit/returns/quants.test.ts` | new | not started |
| E-133 | Transition plan | `engine/tax/transition.ts`, C-33 | `unit/tax/transition.test.ts` | new | not started |
| E-134 | Net equity line | `engine/lookthrough/equity.ts` `effectiveEquity`, `hybrid.ts` `isHedgedScheme` (M4a, not wired) | `unit/lookthrough/known-answers.test.ts`; `unit/lookthrough/rules.test.ts`; `views/lookthrough.ts` `allocationVM` (net equity used in the scope allocation, V1) | new. The floor at 0 for arbitrage funds and the 28 funds without legs read as debt and cash (the owner's rulings of 3 Dec 2026; KI-351) | in progress |
| E-135 | Audit log | `services/audit-log.ts` | `unit/services/audit-log.test.ts` | new | in progress |
| E-136 | Pre-push scanner | `scripts/validation/prepush-scan.mjs` | `acceptance/ac-21` (text cases from M1.1, binary cases from M11) | new | not started |
| E-137 | Market update and disclaimer from the folder | `ingest/market-update.ts`, C-04, C-05 | `integration/market-update.test.ts` | new | not started |
| E-138 | Cover and title | C-01, C-02 | `exports/pptx/c02-title.test.ts` | new | not started |
| E-139 | Screener-only metrics | `engine/returns/quants.ts` | `acceptance/ac-16` | new | not started |
| E-140 | Exit loads | `ingest/exit-load.ts` | `unit/ingest/exit-load.test.ts` | new | not started |
| E-141 | Capital-gains statement and realised gains: the platform's export as it is, or the blank template with the same headers (D-032 as amended by D-036; columns in `DATA_DICTIONARY.md` §5.17; design in `capital-gains-upload.md`) | `ingest/capital-gains.ts` (one reader for both), `engine/tax/` | `acceptance/ac-18` (statement cases); `unit/ingest/capital-gains.test.ts` (template round trip; a file without the required columns refused, naming them); `integration/realised-gains-reconcile.test.ts` (`cg-statement-mismatch` against `irr-a` raises the High result and shows both; non-taxable transfers left out of the realised side) | new. M7a round 2 (S5): realised gains derived from the IRR file by FIFO, reconciled with the statement per scheme and year (tolerance: the larger of the amount tolerance on the sale value and Rs 1 plus Rs 0.005 per statement row; High beyond it, both figures kept); the statement is the source of record for a year it covers. After Gate B of aa67a45 (Q-49): a transfer out, any sale after a transfer in, stock in or demerger in (delta review N-1), and a sale reaching a bonus lot, is a named gap (`transfer-row`, `bonus-row`), as is a sale of 0 (`sale-without-amount`), until the owner rules how the export writes such rows; a short-held derived loss of a scheme with a bonus row carries the TR-21 Warning `stripping-candidate` (N-3); a statement covering part of a client-year is PARTIAL, counting derived sales only (N-5). Round 2c (Q-49): the reconcile difference is taken from each side's sum in whole paise and compared with a relative epsilon (F1: a difference exactly at the tolerance reconciles); the TR-21 Warning only inside the s.94(8) window, the bonus row's date standing for the record date (F2); a merger candidate's switch out, and every later sale of the scheme switched into, is the gap `merger-candidate` with the Warning `tax.derived-merger-candidates` (MOD-05's merger condition; one row or several, or the scheme's units not known: financial review V1, V2; several emptied schemes into one: Gate B of 4001f8f B1; a same-day chain, every switch of it: E1; never a switch the priced trades prove partial: D1), until the scheme switched into is back to 0 units; where the statement shows the merger in every source scheme of the candidate, and for a successor holds its scheme in the sale's year (V3, V4), the reconciliation reads the candidate as before; the amount tolerance is worked from the sale-value sums in whole paise (V5). M7b: the tax seam `engine/tax/review-tax.ts` derives, reconciles and gives `tax.realisedFY` for each year with a sale in either input up to the as-on year (`integration/review-tax.test.ts`: the reconcile cases through it; without a statement every figure labelled "derived from transactions"). After the financial review of 75561f0: a client-year with a counted gain of unknown term gives long and short as NOT AVAILABLE, the total kept (F-4); the seam's Warning `tax.statement-after-as-on` (counts only) when statement lots are sold after the as-on date (N-2, owner question), the only Warning about them in the seam's issues (delta review N-6). Round 3 (`unit/tax/realised-irr.test.ts`): a paired source never joins a many-into-one subset (P3, tested); the exact search up to 32 sources keeps a day where no subset fits computed (J1: the review's 17 schemes of 12,000 into 1,00,000 and 1,04,000, 34,000); the ledger's rounding is cleared at the successor reset, so no dust lot is computed (round 2c L2). KI-323 (MOD-05's ruling): `scrubText` also removes and counts a PAN written with one to three spaces, non-breaking spaces or hyphens between its groups (S-2), in upper case with a PAN holder-type fourth letter (KI-323 narrow; the residual of that shape is counted and reported), standing apart from other letters and digits (`unit/ingest/capital-gains.test.ts`, with a check over every reference string and fixture line that nothing else is removed) Round 5 N-4: `ingest/load-cg.ts` loads a statement with its file id the SHA-256 of its bytes (a re-exported or reordered statement is a new id; `unit/ingest/load-cg.test.ts`, with the roll-up's stale Warning); not wired. | in progress |
| E-142 | Distributor-level returns | `ingest/irr-file.ts`, `engine/returns/scope.ts`, `engine/scope.ts` per scope | `unit/returns/scope-returns.test.ts`; `unit/engine/scope.test.ts`; `acceptance/ac-02` (returns per distributor) to come | new. A scope takes whole instruments, so fund and benchmark cover the same money; an advisor scope holding an instrument split between distributors is not reconciled until a rule shares it; the unassigned line is family-wide (Gate B of 1bbca77) | in progress |
| E-143 | Ownership: accounts, folios, holders | `model/ownership.ts`, `engine/ownership.ts` | `unit/model/ownership.test.ts` | new | in progress |
| E-144 | Tax-rules maintenance and compliance summary | `data/owner/tax-rules.json`, monthly role, generated summary | `unit/tax/rules.test.ts` (effective dates); `monthly/tax-rules-role.test.ts` | new. M7a S1: the dated table and its effective dates (`unit/tax/rules.test.ts`); the monthly maintenance role and the generated summary are to come | in progress |
| E-145 | Held AI Analyst constraints | `engine/ai-analyst/plan.ts`, `data/owner/ai-analyst.json` | `unit/ai-analyst/constraints.test.ts` (off by default gives today's plan) | none while off | not started |
| E-146 | Catalogue areas never generated | `observations/rules/` AMC-01, TAX-01, REBH-01, THEME-01 | `unit/observations/catalogue.test.ts` | new | not started |
| E-147 | MF portfolio 3Y and 5Y returns and their source order (D-023 point 3) | `engine/returns/portfolio-returns.ts`; shown in section 5 and the Performance sheet through `engine/returns/performance.ts` and `data/performance-sources.ts` `fundReturnSourcesFrom` (M3b follow-up; the Screener pack is not a source in test build 1); C-20, C-07 (F7), C-31 | `unit/returns/portfolio-returns.test.ts` (weighted known answer with 80% coverage gives 11.00%, never 8.80%; source order: uploaded MF Monitor, then the embedded MF Monitor, then the Screener pack; a lower source fills a fund only at the same as-on date); `unit/returns/performance-weighted.test.ts` (the same known answer through the wiring, per client, the footnote per figure, the sheet's Weighted rows); `unit/views/coverage-footnote.test.ts` | new (the legacy has no weighted portfolio return; CVS uses assumed returns) | in progress |
| E-148 | Direct-equity returns from month-end prices (D-023 point 4) | `engine/returns/stock-cagr.ts`, `ingest/price-file.ts`; C-22 (Direct Equity), C-20 | `unit/returns/stock-cagr.test.ts` (1Y, 3Y, 5Y known answers of 10.00%; split-adjusted series; anniversaries and 29 Feb; insufficient history excluded, never 0%; weighted 14.00%, and 10.00% at 60% coverage); `parity/direct-equity.parity.test.ts` (every difference from the `STOCK_RET` vendor returns of the legacy page classified as improvement, reference D-023) | improvement (D-023 point 4) | in progress |
| E-149 | Drawdown comparison on index data (D-023 point 2) | `ingest/index-series.ts`, `engine/drawdown.ts`, C-43 | `unit/engine/drawdown.test.ts` (-30.00% known answer, recovery month, not yet recovered, blend on the blended series; month-end points and one common period, the owner's answers of 25 Nov 2026); `unit/ingest/index-series.test.ts`; `exports/pptx/c43-drawdown.test.ts` | new. Index data format confirmed (two layouts); the class-to-index map and readers built (PRs #99, #109, #121), not wired; the five new sources are class C, "Keep private" | in progress |
| E-150 | Capital-gains export read as produced (D-036): columns by header name in any order with aliases, extra columns listed, the instrument tag parsed into scheme, folio and asset, the Account Name split, lot rows told from the totals row, the excluded lots and the footer text (never kept), row checks | `ingest/capital-gains.ts` | `unit/ingest/capital-gains.test.ts` (`cg-statement`, `cg-statement-reordered` giving equal lots, `cg-statement-duplicate-column` and `cg-template-blank` refused, `cg-statement-bad-cells` with each Warning counted, `cg-statement-footer-mismatch`; the expected validation results by id, without and with each fixture's recorded analyst inputs, and every id of the design's §11 exercised by some fixture) | new | in progress |
| E-151 | PAN removed at read time from every text cell, before any copy is kept; only the count recorded, footer removals apart; the PAN never compared or numbered (D-036) | `ingest/capital-gains.ts` | `unit/ingest/capital-gains.test.ts` (M7: no PAN-shaped string in the import record, the model or the audit entries; tokens assembled at run time); `exports/xlsx/tax-transactions.test.ts` (M7: none in the workbook); `acceptance/ac-20` (gate M9: none in the deck, "no stale client data" extended) | new. The reader half is built and tested (M7a: PAN tags and PAN-shaped tokens removed at read, only counts kept); the workbook and deck checks wait for M7 and M9 | in progress |
| E-152 | Lot classes from the acquisition columns, the rule's cost basis governing: non-taxable transfers (mergers and plan consolidations from 2015-04-01 and 2016-04-01, each event given one of three answers by the analyst), taxable transfers, grandfathered, indexed cost shown, standard, other | `engine/tax/lot-class.ts` | `unit/tax/lots.test.ts` (each class of `cg-known-answers.json`, KA-1 to KA-8 and KA-14 to KA-17; a pre-2015 merger taxed; a merger answered as an investor switch taxed; `successor-reset` only after a non-taxable event; `successor-not-reset` only after a taxable one, with the KA-17 successor as stated and re-based, also in two lots beside an unrelated same-day SIP lot; an analyst's equity-oriented class on a fund of funds refused before 2018-04-01 and giving EQ-FOF-1 in FY 2018-19, and given per year with the 90/90 flag cleared (EQ-LT-3 in FY 2019-20, NE-LT-3 in FY 2021-22); each analyst mark changing the result; the 31 Jan 2018 value used only under its rules) | new. M7a S2: every lot class, the merger date gates and answers, successor-reset and successor-not-reset with the re-base (KA-1 to KA-8, KA-14 to KA-17) | in progress |
| E-153 | Repeated lot rows: found, reported by sale event and year, counted as stated or once on the analyst's answer per sale event, with "apply to all" (INSUFFICIENT EVIDENCE until then); the IRR units shown as a hint; the statement's totals reconciled as read | `ingest/capital-gains.ts`, `engine/tax/rollup.ts` | `unit/ingest/capital-gains.test.ts` (unanswered, as stated, once, apply to all; an event repeated four times; genuine same-day lots not flagged; two genuine identical lots kept by an "as stated" answer); `cg-statement` totals including the repeats reconciled as read | new. Reader: repeats found, reported and answered per sale event; the units evidence beside each question, a suggestion only when the evidence agrees (owner, PD-16 item 5, 26 Nov 2026). Roll-up (M7a S3): years with unanswered repeats INSUFFICIENT EVIDENCE, excluded rows not counted | in progress |
| E-154 | Dated tax rules from 1 Oct 2004: one rate row per valid rule key (tax class, listed flag, sub-type, purchase date, sale date; other combinations refused at input), the ELSS lock-in a check; both Cost Inflation Index series with the base-year floor; cess and surcharge maxima and caps by year; the category map from Category Name to fund type and the tax-class defaults, under OD-17 (table v1 approved by the financial-domain reviewer on 27 Oct 2026) | `data/owner/tax-rules.json`, `engine/tax/rules.ts`, `engine/tax/tax-class.ts` | `unit/tax/rules.test.ts` (every boundary date: the day before, the day, the day after; every valid key and date maps to exactly one rate row, except a key with the listed flag missing whose rule depends on the flag (the dash), and the key (equity-oriented, 90/90, sale before 2018-04-01) is never produced; every SEBI category name of the map maps to exactly one fund type or to no default, an unknown name to nothing; CII lookups) | new. M7a S1 and S2: every boundary date, one rate row per valid key, the listed-flag cases, both CII series, the category map; tax class per scheme and year (§9.1) | in progress |
| E-155 | Indicative tax per person and financial year from the statement: taxable gain per lot, set-off with long-term losses first, the exemption ranked at 0% and the tie rule, the annual exemption (FY 2024-25 in the taxpayer-favourable order, the other in a note), the slab rate, surcharge rate and regime entered per person and year (no defaults; "before surcharge" until entered, and while the regime is not entered for an entry above 25%), cess; NE-LT-1 per lot before set-off, the year's-total figure beside; a person-year with lots not computed, or with the slab rate not set, and a family sum over such a person shown as PARTIAL COVERAGE, never as a complete total; the statement's own split, the alternatives and the rule set shown beside; resident individual assumed | `engine/tax/rollup.ts`; C-34, C-35, C-37; Tax and Transactions sheet | `unit/tax/rollup.test.ts` (`cg-known-answers.json`, KA-9 to KA-13, KA-15 and KA-18 to KA-22; NE-LT-1 per lot with the year's-total figure beside it, both figures in KA-19, KA-20 and KA-22; slab rate unset gives the dash; surcharge not entered; the regime not entered with an entry above 25%; a new-regime entry limited to 25%; the 15% cap; FY 2024-25 order); `exports/xlsx/tax-transactions.test.ts` (the rule set and its date on the sheet) | new. M7a S3: per person (PAN person, PD-16 item 3, else the client) and year: set-off, the exemption (FY 2024-25 order, item 6), tax, surcharge caps, cess, the statement split and the alternatives (anniversary, item 2; NE-LT-1 year total, item 4 open); KA-9 to KA-13, KA-15, KA-18 to KA-22; the slab rate the analyst's (PD-07 open). M7b: the tax seam `engine/tax/review-tax.ts` runs the statement side on the review (`integration/review-tax.test.ts`: KA-9 to KA-13, KA-15, KA-18 and KA-20 to KA-22 through it); no person-year tax without a statement (a labelled missing value). Views, slides and the sheet are to come Round 5 (Q-49): a person-year whose lots all stay out of the tax (not computed, or slab bucket with no slab rate) has tax, surcharge, cess and total NOT AVAILABLE with the reason, never Rs 0 at coverage 0 (S-1); a client-id entry carrying a file id is counted in `tax.person-inputs-stale` (N-5) (`unit/tax/rollup.test.ts`).. Round 6 (PR #98): F-1, F-2, F-4 closed. Round 7a to 7c (PRs #106, #114, #122): NE-LT-1 per lot picked by the dashboard, undefined cases not computed, FY 2016-17 index 1125 (the owner's confirmation); KA-20 is now Rs 1,500.00 PARTIAL | in progress |
| E-156 | The blank capital-gains template (the export's headers and a Read Me, with how to enter a merger), generated by the app | `exports/xlsx/cg-template.ts` | `exports/xlsx/cg-template.test.ts` (the 29 headers in export order, the date, money and unit formats, the frozen header, the Read Me rows, no data rows); `unit/ingest/capital-gains.test.ts` (`cg-template-filled` round trip loads without loss, with its merger row) | new | in progress |
| U-57 | MF Screener link | `ui/nav.tsx`, `config/links.json` | `unit/views/nav.test.ts`; `scripts/check-next.mjs` allow-list | new | not started |
| U-58 | Advisor scope | `engine/scope.ts`, `engine/returns/review-returns.ts`, `engine/lookthrough/review-lookthrough.ts` (not wired) | `unit/engine/review-returns.test.ts`; `unit/lookthrough/review-scopes.test.ts`; `acceptance/ac-02` to come | new. The scope picker of section 4 is on screen (V3) | in progress |
| U-59 | Mode selector and Snapshot section | section 3 | `acceptance/ac-03`, `ac-04`, `ac-05` | new | not started |
| U-60 | Import status and source register | section 1 | `unit/views/import-report.test.ts`; `unit/ui/upload-slot.test.ts`; `integration/upload.test.ts`; `workflows/w-01-load-family.test.ts` | new | in progress |
| U-61 | Observation editor | section 3 | `unit/observations/edit.test.ts` | new | not started |
| U-62 | Market Update preview | section 8 | `integration/market-update.test.ts` | new | not started |
| U-63 | Annexure product selection | section 9 | `exports/pptx/c41-annexure.test.ts` | new | not started |
| U-64 | Workbook re-upload flow | section 1 | `acceptance/ac-17` | new | not started |
| U-65 | Editable labels | section 1 | `integration/labels.test.ts`; `unit/views/labels.test.ts` | new | in progress |
| U-66 | Historical view | section 4 | `acceptance/ac-06` | new | not started |
| U-67 | Validation panel | section 1 | `unit/views/validation-panel.test.ts` (the basic panel); `acceptance/ac-19` in M13 | new | in progress |
| U-68 | Manifest preview | right panel | `exports/pptx/manifest.test.ts` | new | not started |
| U-69 | IRR tree on screen | section 5; test build 1: section 4 (agreed with NB-02; the tree component can move) | `unit/views/returns.test.ts` | new | in progress |
| U-70 | Quants view | section 5 | `unit/views/quants.test.ts` | new | not started |
| U-71 | Capital-gains slot (D-036): Upload, Validate, Preview, Review; the import report (columns used and ignored, PAN removals, footer, reconciliation, lot classes); the repeated-rows questions per sale event, with "apply to all"; merger events given one of three answers; the blank template download | section 1 | `unit/views/cg-import.test.ts` (each part of the report; the repeats answered both ways with audit entries; each merger answer; the download) | new | not started |
| U-72 | Tax view by financial year and person: the year picker (the as-on year and the one before by default; any year selectable), the slab rate, surcharge rate and regime per person and year, the per-scheme tax class, listed flag and 90/90 flag set by the analyst, the analyst's marks (per lot, gift or inheritance and a successor lot's original or re-based date and cost; per scheme, close-ended; per person or lot, minor, HUF, joint holders or non-resident), the rule set and its date, the statement's split beside the app's, the alternatives, PARTIAL figures marked | section 7 | `unit/views/tax-view.test.ts` (the defaults and the picker; the inputs per person and year, with the regime, and a surcharge entry above 25% held while the regime is not entered; overrides and marks as audit entries; INSUFFICIENT EVIDENCE for a year with an unanswered repeat event; a PARTIAL person-year and family sum, KA-21) | new | not started |

## E. Reference deck A slide components

Deck A is the design and structure reference [DA §3, §4]. Parity here means the new build can produce an equivalent
component from data (never the deck's client content).

| Id | Deck A slide(s) | Component in deck A | New-build component | Test | Expected difference | Status |
|---|---|---|---|---|---|---|
| DA-01 | 1 | Cover | C-01 | `exports/pptx/c01-cover.test.ts` | new (no legacy cover) | not started |
| DA-02 | 2 | Title slide (native shapes) | C-02 | `exports/pptx/c02-title.test.ts` | new; logo lower right | not started |
| DA-03 | 3 | Asset allocation | C-08 | `exports/pptx/c08-asset-allocation.test.ts`; `exports/pptx/c08-wired.test.ts` | improvement (fixed colours, gain label per OD-18) | in progress |
| DA-04 | 4 | Review Snapshot, with rebalancing | C-07 (RB) | `exports/pptx/c07-snapshot.test.ts` | new (fixed slots instead of free text boxes) | not started |
| DA-05 | 5 | Portfolio Quants, current | C-20 (current) | `exports/pptx/c20-quants.test.ts` | new (metrics with source and date; 8 pt minimum) | not started |
| DA-06 | 6 | Rebalancing proposal | C-27 | `exports/pptx/c27-rebal-proposal.test.ts` | improvement (Actionables tan) | not started |
| DA-07 | 7 | Portfolio Quants, proposed | C-20 (proposed) | `exports/pptx/c20-quants.test.ts` | new | not started |
| DA-08 | 8 | Pre/post composition | C-30, plus C-31 projection | `exports/pptx/c30-prepost.test.ts`, `c31-projection.test.ts` | new (brief adds CAGR and illustrative values) | not started |
| DA-09 | 9 | Redemption plan (rupees) | C-32 | `exports/pptx/c32-redemption.test.ts` | improvement (units with INR, no "Reinvest into") | not started |
| DA-10 | 10 | Transition plan (buckets) | C-33 | `exports/pptx/c33-transition.test.ts` | new | not started |
| DA-11 | 11 | Unit-based redemption plan | C-32 (merged with DA-09) | same as DA-09 | improvement (one component) | not started |
| DA-12 | 12 | Cost and tax impact | C-39, C-25 | `exports/pptx/c39-tax-plan.test.ts` | new | not started |
| DA-13 | 13 | Narrative observations | C-13 | `exports/pptx/c13-observations.test.ts` | improvement (generated by rules, editable) | not started |
| DA-14 | 14 | Overlap matrix, current (raster) | C-17 | `exports/pptx/c17-overlap.test.ts` | improvement (native table) | not started |
| DA-15 | 15 | Equity analytics, current | C-15 | `exports/pptx/c15-analytics-equity.test.ts` | improvement (top-three sectors) | not started |
| DA-16 | 16 | Debt analytics, current | C-16 | `exports/pptx/c16-analytics-debt.test.ts` | improvement (buckets, sub-2%) | not started |
| DA-17 | 17 | Allocation by distributor and client | C-09, C-10 | `exports/pptx/c09-alloc-client.test.ts`, `c10-alloc-advisor.test.ts` | improvement (two slides, chart and table together) | not started |
| DA-18 | 18 | AMC allocation | C-11 | `exports/pptx/c11-amc.test.ts` | none | not started |
| DA-19 | 19 | Equity MF overview | C-18 | `exports/pptx/c18-mf-overview.test.ts` | none | not started |
| DA-20 | 20, 24, 25, 34 | Section dividers (pictures) | C-03 | `exports/pptx/c03-divider.test.ts` | improvement (native; no two in a row) | not started |
| DA-21 | 21, 22 | Equity and debt analytics, proposed | C-15, C-16 (post) | `acceptance/ac-04` | none | not started |
| DA-22 | 23 | Overlap matrix, proposed | C-17 (post) | `exports/pptx/c17-overlap.test.ts` | improvement (native) | not started |
| DA-23 | 26 to 28 | Holdings sheets | C-21 | `exports/pptx/c21-holdings.test.ts` | improvement (grey borders, sort, merges) | not started |
| DA-24 | 29 to 32 | Performance sheets | C-22 | `exports/pptx/c22-performance.test.ts` | improvement (order, FoF group, risk order, no debt 2Y, centring) | not started |
| DA-25 | 33 | Proposed new funds performance | C-23 | `exports/pptx/c23-proposed-perf.test.ts` | none | not started |
| DA-26 | 35 to 39 | Market update pages | C-04 | `exports/pptx/c04-market-update.test.ts` | improvement (moved to the start) | not started |
| DA-27 | 40 | Disclaimer (native) | C-05 | `exports/pptx/c05-disclaimer.test.ts` | improvement (standard chrome, approved source) | not started |
| DA-28 | 41 | Closing | C-06 | `exports/pptx/c06-closing.test.ts` | improvement (native) | not started |
| DA-29 | all | Chrome (header, rule, title, logo, footer, footnote) | `exports/pptx/chrome.ts` | `exports/pptx/chrome.test.ts` | none | in progress |
| DA-30 | all | Building blocks (KPI tile, label, band, insight, verdict, evidence card, attention row, strip, chart panel) | `exports/pptx/blocks.ts` | `exports/pptx/blocks.test.ts` | none | in progress |
| DA-31 | all | Palette, type scale, table and chart style | `config/tokens.json` | `exports/pptx/tokens.test.ts` | improvement (one border token, fixed colours) | in progress |

## F. Brief requirements

| Id | Requirement (brief) | New-build component | Test or evidence | Status |
|---|---|---|---|---|
| BR-0.1 | Legacy system audit | `01-legacy-system-audit.md` | owner review | not started |
| BR-0.2 | Feature inventory with status classes | `02-capability-inventory.md` | counts by script | not started |
| BR-0.3 | Clean new app, separated, old app retained, tagged baseline | `app/`, `/next/` (CR-0006; D-024); tag `legacy-baseline-782794f` (M1.1) | `scripts/check-next.mjs`; legacy MD5 unchanged; `git ls-remote --tags` shows the tag | not started |
| BR-0.4 | Parity before retirement; differences classified | this matrix; `tests/parity/ledger.json` | M15 sign-off | not started |
| BR-0.5 | Nine Phase 0 deliverables, then implement | `docs/new-build/` (CR-0006) | M1.1 | not started |
| BR-1.1 | Inspect remotes and state; never overwrite remote config; preserve unrelated work | release checklist | `scripts/validation/release-check.mjs` (built in M1.1, run before every push) | not started |
| BR-1.2 | Repository organised; no duplicate sources of truth | `09-repository-and-docs-structure.md` | docs link check; single-map tests | not started |
| BR-1.3 | `monthly_updates/YYYY-MM/` tracked (approved non-client files) | `monthly_updates/`, policy | `acceptance/ac-21` | not started |
| BR-1.4 | Incremental commits with meaningful prefixes | git process | `acceptance/ac-22` | not started |
| BR-1.5 | Push tested milestones; never force-push; report actual outcome | git process | `acceptance/ac-22` | not started |
| BR-1.6 | Pre-push safety checks | `prepush-scan.mjs` (from the first push, M1.1) | `acceptance/ac-21` | not started |
| BR-1.7 | Handover records branch, commit, remote, push state | `docs/HANDOVER.md`, monthly PRD section I | `acceptance/ac-23` | not started |
| BR-2.1 | One shared model for dashboard, Excel, PowerPoint | architecture §6 | `integration/cross-output.test.ts` | in progress |
| BR-2.2 | Representations for clients, accounts, folios, ownership, advisors, products, units, lots, NAV, values, unrealised and realised G/L, categories, benchmarks, periods, look-through, snapshots, assumptions, rules, scenarios, tax, product bank, sources, validation, outputs, audit | `model/` (ownership E-143, realised gains E-141) | `unit/model/*.test.ts`; `DATA_DICTIONARY.md` | not started |
| BR-2.3 | Stable identifiers | E-125 | `unit/match/crosswalk.test.ts`; `unit/match/amfi-isin.test.ts` | in progress |
| BR-2.4 | Separate layers; no duplicated calculation logic | architecture §6.1 | `scripts/check-next.mjs` (exports import no engine internals beyond views) | not started |
| BR-2.5 | Missing-data statuses | E-123 | `unit/model/value.test.ts` | not started |
| BR-2.6 | Never silently zero or outdated values | E-123, E-124 | `acceptance/ac-11`, `ac-18` | not started |
| BR-3.1 | Section 1 Uploads and inputs (holdings, transactions, capital gains, disclaimer, monthly files; status, dates, missing files, errors) | `ui/sections/s1-uploads.tsx` (E-141, the platform export or the blank template, D-032, D-036; E-137; the MF Screener data pack slot, E-126, D-026) | `browser/sections.cdp.mjs`; `workflows/w-01-load-family.test.ts` | in progress |
| BR-3.2 | Section 2 Portfolio overview | `s2-overview.tsx` | same | in progress |
| BR-3.3 | Section 3 Portfolio observations | `s3-observations.tsx` | same | not started |
| BR-3.4 | Section 4 Analytics and overlap | `s4-analytics.tsx` | same | not started |
| BR-3.5 | Section 5 Holdings and performance | `s5-holdings.tsx` | same | not started |
| BR-3.6 | Section 6 Rebalancing | `s6-rebalancing.tsx` | same | not started |
| BR-3.7 | Section 7 Taxation | `s7-taxation.tsx` | same | not started |
| BR-3.8 | Section 8 Market updates | `s8-market.tsx` | same | not started |
| BR-3.9 | Section 9 Annexure | `s9-annexure.tsx` | same | not started |
| BR-3.10 | Consistent navigation; no useful functionality deleted | `ui/nav.tsx`; this matrix | sections C and D at parity | not started |
| BR-4.1 | "MF Screener" item, new tab, state preserved, no import dependency | U-57 (D-027) | `unit/views/nav.test.ts` | not started |
| BR-4.2 | Embed only if authorised, secure, reliable | not built: the Screener refuses to be framed; sign-in required [SC §1] | accounted for (decision record) | not started |
| BR-4.3 | Credentials never hard-coded or published; env vars for automation | architecture §17 item 8 | `prepush-scan.mjs` secret patterns | not started |
| BR-4.4 | Prefer structured exports; fall back to MF Monitor; record source and limitations | E-126 (the monthly data pack, contract `pr-datapack-v1`) | `acceptance/ac-16`; `unit/ingest/screener-pack.test.ts` | not started |
| BR-5.1 | Explicit mode; RO default; RB only with a valid proposal | U-59 | `acceptance/ac-03`, `ac-05` | not started |
| BR-5.2 | RO content, no pre/post or implied rebalance | C-07 RO | `acceptance/ac-03` | not started |
| BR-5.3 | RB content: issues, pre/post, trade-offs, constraints, next steps | C-07 RB, REB rules | `acceptance/ac-04` | not started |
| BR-5.4 | Mode updates Snapshot, summaries, manifest, audit | manifest, audit log | `acceptance/ac-03`, `ac-04` | not started |
| BR-5.5 | Missing proposal data gives no post comparisons | scenario validation | `acceptance/ac-05` | not started |
| BR-5.6 | Switching never changes current data or uses a second engine | architecture §6.1 rule 2 | `integration/mode-switch.test.ts` (L1 to L4 hash unchanged) | not started |
| BR-5.7 | One Snapshot in the deck | manifest | `exports/pptx/manifest.test.ts` | not started |
| BR-6.1 | Four allocation slides into two; fixed colours, grey outlines, horizontal legends, no needless gridlines, consistent sizes, reconciled totals | C-09, C-10, tokens | `exports/pptx/c09`, `c10` tests | not started |
| BR-6.2 | Equity analytics preserved and enhanced; top-three sectors; no sub-2% rule on sectors | C-15 | `exports/pptx/c15-analytics-equity.test.ts` | not started |
| BR-6.3 | Debt sub-2% "Others" with a note, full detail, no double counting, correct denominator | E-116, C-16 | `acceptance/ac-07`, `ac-08` | not started |
| BR-6.4 | Three credit-rating buckets, verified, mutually exclusive, documented; unclassifiable flagged | E-115 | `unit/lookthrough/rules.test.ts` | not started |
| BR-6.5 | Client and advisor selectors for analytics and overlap | U-58 | `acceptance/ac-02` | not started |
| BR-6.6 | Historical analytics from dated data; dates and coverage; never current as historical | E-117 | `acceptance/ac-06` | not started |
| BR-6.7 | Hybrid FoF look-through; wrapper classification kept; partial reported | E-118 | `acceptance/ac-09`, `ac-10` | not started |
| BR-7.1 | Holding sheet sorted by value; distributor labels grouped; grey borders | C-21 | `exports/pptx/c21-holdings.test.ts` | not started |
| BR-7.2 | MF quant metrics from the Screener with fallback; metric, value, period, benchmark, source, date tracked | E-126, E-132, E-147, C-20 | `acceptance/ac-16`; `unit/returns/quants.test.ts`; `unit/returns/portfolio-returns.test.ts` | not started |
| BR-7.3 | Performance: centred columns except the name; equity, hybrid, debt orders; no 2Y; debt indices | E-127, C-22 | `exports/pptx/c22-performance.test.ts` | not started |
| BR-8.1 | Rule bank with inputs, triggers, metrics, data-quality requirements, narrative, audit | E-121 | `unit/observations/*.test.ts` | not started |
| BR-8.2 | Evidence, Diagnosis, Implication, Action | rule templates | `unit/observations/structure.test.ts` | not started |
| BR-8.3 | Client-specific evidence, no generic commentary | placeholder rule, lint | `unit/observations/lint.test.ts` | not started |
| BR-8.4 | Adapts to the Snapshot mode | RO and RB templates | `acceptance/ac-03`, `ac-04` | not started |
| BR-8.5 | No en or em dashes in sentences (the dash only as the missing-value marker, D-029); no unsupported claims; no repetition | lint | `unit/observations/lint.test.ts`; `exports/pptx/text-lint.test.ts` | not started |
| BR-8.6 | Analyst edits text without altering the calculation | U-61 | `unit/observations/edit.test.ts` | not started |
| BR-9.1 | Cambria, 9 pt, fixed legends, grey borders, native editable components, no placeholder images | tokens, components | `acceptance/ac-20` | not started |
| BR-9.2 | Slide 8: pre/post CAGR, illustrative values, rupee difference, alternate-product returns, historical vs illustrative | C-31 (basis D-023 point 3) | `exports/pptx/c31-projection.test.ts` | not started |
| BR-9.3 | Slide 9: units with INR, columns, borders, no "Reinvest into", calculation kept | C-32 | `exports/pptx/c32-redemption.test.ts` | not started |
| BR-9.4 | Slide 6: Actionables tan | C-27 (D-031: tan `#DBC8B2`, black bold action word) | `exports/pptx/c27-rebal-proposal.test.ts` | not started |
| BR-9.5 | Slide 25: lighter grey borders | C-21, border token (D-031: 0.5 pt `#D9D9D9`) | `exports/pptx/c21-holdings.test.ts` | not started |
| BR-9.6 | Holding sheet sorted, distributors grouped | C-21 | same | not started |
| BR-9.7 | Placeholder slides editable, logo lower right | C-02, C-03, C-06 | `exports/pptx/logo-placement.test.ts` | not started |
| BR-9.8 | Market updates at the beginning | manifest | `exports/pptx/manifest.test.ts` | not started |
| BR-9.9 | Conditional Snapshot per mode | C-07 | `acceptance/ac-03`, `ac-04` | not started |
| BR-9.10 | Components, not hard-coded slide numbers | `exports/pptx/xref.ts` | `exports/pptx/text-lint.test.ts` (no "slide n" literals) | not started |
| BR-10.1 | Logical sheets | architecture §14 | `exports/xlsx/structure.test.ts` | in progress |
| BR-10.2 | Inputs, formulas, outputs identifiable; formats, filters, frozen panes; no merges in data | `exports/xlsx/` | `exports/xlsx/structure.test.ts` | in progress |
| BR-10.3 | Re-upload: validate, inputs, recalc, conflicts, refresh, log | E-122, U-64 | `acceptance/ac-17` | not started |
| BR-11.1 | One instruction, no prompt or code edits monthly | `npm run update`, `MONTHLY_UPDATE_GUIDE.md` | `acceptance/ac-15`, `ac-24` | not started |
| BR-11.2 | Folder convention, publicly tracked for approved files | `monthly_updates/` | `acceptance/ac-21` | not started |
| BR-11.3 | Recognise Reckoner, one-pagers, MF and SIF Monitor, Market Update, disclaimer, other approved | classification rules | `monthly/classify.test.ts` | not started |
| BR-11.4 | Locate, classify, validate, extract, normalise, update bank and performance, refresh material, preserve history, recalculate, reconcile, report | `scripts/monthly-update/` | `acceptance/ac-13` to `ac-15` | not started |
| BR-11.5 | Product bank by stable ids; history kept; no duplicates from names; no facts from names | E-128 | `acceptance/ac-13`, `ac-14` | not started |
| BR-11.6 | Idempotent; track file, date, version, fingerprint, counts, issues; competing files reported | fingerprints, manifest | `acceptance/ac-12`, `ac-24` | not started |
| BR-11.7 | Update report; never claim success on failure | `UPDATE_REPORT.md` | `monthly/report.test.ts` | not started |
| BR-12.1 | Living `docs/PRD.md` | `PRD.md` | docs review per milestone | not started |
| BR-12.2 | Monthly PRD with sections A to I, no client data, every cycle | E-130; hand-written from the 2026-10 cycle until M14 (Q-76) | `scripts/validation/monthly-prd-check.mjs` (M1.1); `acceptance/ac-23` (M14) | not started |
| BR-12.3 | `HANDOVER.md`, `MONTHLY_UPDATE_GUIDE.md`, `CHANGELOG.md` maintained | `docs/` | definition of done | not started |
| BR-12.4 | Resume from PRD, monthly PRD, handover, README and git alone | docs set | M15 resume drill | not started |
| BR-13.1 | Reconciliations (values, units, gains, allocations, subtotals, look-through, ratings, periods, pre/post, tax, cross-output) | `engine/validate/reconcile.ts` | `integration/reconcile.test.ts`; `acceptance/ac-01-standard-review.test.ts` | in progress |
| BR-13.2 | Unrounded maths, rounding for display | architecture §6.1 rule 3 | `unit/views/rounding.test.ts` | in progress |
| BR-13.3 | Outlier checks (six sigma where meaningful); keep source; review required | `engine/validate/outliers.ts` | `acceptance/ac-19` | not started |
| BR-13.4 | Missing data, duplicates, conflicting names, incomplete benchmarks, partial look-through, invalid denominators, unexpected categories, incomplete lots, stale data, inconsistent workbooks, overflow handled | validation catalogue | `acceptance/ac-11`, `ac-12`, `ac-18`, `ac-19` | not started |
| BR-13.5 | Severity: Blocking, High, Warning, Information, with publication effect | E-124 | `integration/gate.test.ts`; `integration/as-on-change.test.ts` | in progress |
| BR-14.1 | PowerPoint QA list (incl. no overlaps, no unintended watermarks, no stale client data) | `tests/exports/pptx/`; `deck-design-system.md` §8 | `acceptance/ac-20`; `integration/export-isolation.test.ts` | not started |
| BR-14.2 | Excel QA list (incl. no formula errors) | `tests/exports/xlsx/`; formula builder and evaluator | `acceptance/ac-17`; `exports/xlsx/formulas.test.ts`; local Excel recalculation | not started |
| BR-14.3 | Cross-output agreement or recorded reason | `integration/cross-output.test.ts` | same; `unit/views/rounding.test.ts`; `acceptance/ac-01-standard-review.test.ts` | in progress |
| BR-14.4 | Deployment QA and public-push checks | CI, Pages, `prepush-scan.mjs` | `acceptance/ac-21` | not started |
| BR-15.x | The 24 acceptance cases | `tests/acceptance/ac-01` to `ac-24` | see `08-regression-test-plan.md` §3 | not started |
| BR-16.1 | No advanced rebalancing engine now | scope rule | review | not started |
| BR-16.2 | Preserve current rebalancing and taxation | M7, M8 | sections A to C rows | not started |
| BR-16.3 | Data structures, scenario model, pre/post, unit records, validation, interfaces for Phase 2 | `model/scenario.ts`, `ProposalSource` | `unit/engine/scenario.test.ts` | not started |
| BR-16.4 | Phase 2 requirements documented in PRD and handover | M16 | docs review | not started |

## G. Acceptance cases (brief Phase 15)

| Id | Case | Test file | Status |
|---|---|---|---|
| AC-01 | Standard review generation | `acceptance/ac-01-standard-review.test.ts` | in progress |
| AC-02 | Client- and advisor-level analytics | `acceptance/ac-02-client-advisor-scope.test.ts` | not started |
| AC-03 | Review Only | `acceptance/ac-03-review-only.test.ts` | not started |
| AC-04 | Review with Rebalancing | `acceptance/ac-04-review-with-rebalancing.test.ts` | not started |
| AC-05 | Missing or inconsistent proposals | `acceptance/ac-05-invalid-proposal.test.ts` | not started |
| AC-06 | Current and historical analytics | `acceptance/ac-06-historical.test.ts` | not started |
| AC-07 | Debt with sub-2% components | `acceptance/ac-07-debt-sub2.test.ts` | in progress |
| AC-08 | Debt without them | `acceptance/ac-08-debt-no-sub2.test.ts` | in progress |
| AC-09 | Hybrid FoF full look-through | `acceptance/ac-09-fof-full.test.ts` | not started |
| AC-10 | Hybrid FoF partial look-through | `acceptance/ac-10-fof-partial.test.ts` | not started |
| AC-11 | Missing benchmarks | `acceptance/ac-11-missing-benchmarks.test.ts` | not started |
| AC-12 | Duplicate monthly files | `acceptance/ac-12-duplicate-monthly-files.test.ts` | not started |
| AC-13 | Updated Investment Reckoner | `acceptance/ac-13-reckoner-update.test.ts` | not started |
| AC-14 | Updated PMS/AIF one-pagers | `acceptance/ac-14-onepager-update.test.ts` | not started |
| AC-15 | Updated MF and SIF Monitor | `acceptance/ac-15-monitor-update.test.ts` | not started |
| AC-16 | Failed Screener access | `acceptance/ac-16-screener-unavailable.test.ts` | not started |
| AC-17 | Excel changes and re-upload | `acceptance/ac-17-workbook-reupload.test.ts` | not started |
| AC-18 | Incomplete tax and transaction data | `acceptance/ac-18-incomplete-tax.test.ts` | not started |
| AC-19 | Extreme values | `acceptance/ac-19-extreme-values.test.ts` | not started |
| AC-20 | PowerPoint editability and rendering | `acceptance/ac-20-pptx-editability.test.ts` + Office acceptance | not started |
| AC-21 | Public Git exclusion checks | `acceptance/ac-21-public-git-exclusion.test.ts` | not started |
| AC-22 | Incremental commits and pushes | `tests/validation/history-check.test.mjs` (the real test; the ancestor check `scripts/validation/history-check.mjs` runs in CI on pushes to main; built, enabled on pushes to main) | in progress |
| AC-23 | Monthly PRD and handover generation | `acceptance/ac-23-monthly-prd.test.ts` | not started |
| AC-24 | Repeating a monthly update without duplicates | `acceptance/ac-24-idempotent-update.test.ts` | not started |

## H. Analyst workflows (end to end)

The nine workflows the UI investigator found [IU "Analyst workflows the new build must preserve"]. Each row is at
parity only when its workflow test passes and the M15 browser drill confirms it. Tests: `08-regression-test-plan.md`
§3.1.

| Id | Workflow | Capabilities | Test | Status |
|---|---|---|---|---|
| W-1 | Open the page, upload the base file, set the as-on date and logo, read the load message and unmatched list | U-04, U-05, U-07, U-03, U-60 | `workflows/w-01-load-family.test.ts`; M15 drill | in progress |
| W-2 | Add the IRR sheet for transaction XIRR, Fund IRR and Taxation | U-13, U-28, U-31 | `workflows/w-02-irr.test.ts` (the returns part; Taxation with M7); M15 drill | in progress |
| W-3 | Add PMS/AIF statement look-through and direct bonds | U-11, U-12 | `integration/workflows/w-03-client-lookthrough.test.ts`; M15 drill | not started |
| W-4 | Upload a newer MF, Direct or SIF Monitor | U-08, U-09, U-10 | `integration/workflows/w-04-monitor-upload.test.ts`; M15 drill | not started |
| W-5 | Review the sections: switch, scope, overlap selection and threshold, IPS profile, ER overrides, Current vs Sample edits | U-17 to U-31, U-41 | `integration/workflows/w-05-review-sections.test.ts`; M15 drill | not started |
| W-6 | Build a plan by hand or from the AI draft; check the post views | U-32 to U-42 | `integration/workflows/w-06-rebalancing.test.ts`; M15 drill | not started |
| W-7 | Export the full deck, a picked subset or one section | U-45, U-46, U-47 | `integration/workflows/w-07-deck-exports.test.ts`; M15 drill | not started |
| W-8 | Export the workbook | U-48 | `integration/workflows/w-08-workbook-export.test.ts`; M15 drill | not started |
| W-9 | Load the next family in the same session without leakage | U-50 | `integration/labels.test.ts` (family switch); `unit/ui/store.test.ts`; `integration/workflows/w-09-family-switch.test.ts` and the M15 drill later | in progress |

## I. Row counts

Counted by script on 23 Oct 2026: sections A to D hold 228 capability rows (A 73, B 40, C 56, D 59: E-01 to E-156,
U-01 to U-72); section E 31 deck A rows covering all 41 slides; section F 93 brief requirement rows (BR-15.x expands
into the 24 rows of section G); section G 24 rows; section H 9 workflow rows. Total 385 rows, all "not started" (376
on 22 Oct 2026; D-036 added nine; the review of 27 Oct 2026 added none). On 27 Oct 2026 (M1.4) 47 rows are "in progress" and the rest "not started"; after the M1.4 fix round the same day
(AC-01 and W-1 moved to "in progress", tests added to rows E-01, E-03, E-04, E-21, E-22, E-24, E-52, E-77, E-79,
E-123, E-124, U-03, U-04, U-05, U-07, U-15, U-18, U-60, DA-03, BR-13.1, BR-13.5 and BR-14.3), 49 rows are "in
progress".
