# Change requests

One file per request from the product owner, numbered in order: `CR-NNNN-<slug>.md`. Each record holds:

- **Request:** what was asked, and when.
- **Scope:** the acceptance criteria and the non-goals.
- **Decisions:** what was decided, and by whom.
- **Changes:** files, commits and pull requests.
- **Verification:** what was tested and the results.
- **Status:** open, in review, done or superseded, with any follow-ups.

Monthly data refreshes are recorded separately in [`../refresh-log/`](../refresh-log/). Defects are tracked in
[`../KNOWN_ISSUES.md`](../KNOWN_ISSUES.md). Decisions that outlive one request also go to
[`../DECISIONS.md`](../DECISIONS.md).

| CR | Date | Request | Status |
|---|---|---|---|
| [CR-0001](CR-0001-baseline-replication.md) | 14 Oct 2026 | Replicate the existing dashboard, set up the repository, documentation and GitHub | Done |
| [CR-0002](CR-0002-ki001-family-isolation.md) | 15 Oct 2026 | Fix KI-001; write the full-export prompt for the previous owner | Done |
| [CR-0003](CR-0003-organise-and-monthly-process.md) | 15 Oct 2026 | Ingest the previous owner's export; organise OneDrive and GitHub; set up the monthly update process; fix the local link | Done (PR #2) |
| [CR-0004](CR-0004-second-export-request.md) | 15–16 Oct 2026 | Prepare the second export request for the previous owner (everything in one run, delivered over Teams) | Done; delivery awaited |
| [CR-0005](CR-0005-audit-fixes-and-redesign.md) | 16 Oct 2026 | Share the review link; find and fix the dashboard's issues; prepare the full redesign | In progress |
| [CR-0006](CR-0006-new-build.md) | 21 Oct 2026 | Build the next-generation dashboard: a clean new application with feature parity, per the owner's brief | Phase 0 delivered; M1.1 in progress |
| [CR-0007](CR-0007-legacy-batch-2a.md) | 21–22 Oct 2026 | Fix batch 2a: empty Home slide download (KI-124), renamed fund houses (OD-32), "AMC not given" (OD-34, KI-112) | Done (PR #9) |
| [CR-0008](CR-0008-live-tax-rules.md) | 24 Oct 2026 | Live-page tax rules follow the TY 2026-27 Tax Reckoner (KI-160 to KI-182, D-040, D-043) | In progress: parts T1 to T5 built (T4: the re-review of T3; T5: the follow-ups, questions 17, 18 and 24, and an independent review); rebased on fix batch 4; awaiting the pull request's gates |
| [CR-0009](CR-0009-live-base-file-reading.md) | 27 Oct 2026 | Fix batch 4: how the live page reads the base file (KI-140 to KI-146: merged units and dates, total rows, text in number cells, impossible dates, Asset Name variants, IPS actuals) | Accepted (27 Oct 2026) |
| [CR-0010](CR-0010-other-funds-october.md) | 22 Nov 2026 | Other Funds October update: the 40 carried children's and retirement funds to 31 Oct 2026 (A1); three wrong matches (A2) and the SWOT "international" test (A3) fixed | Published 22 to 25 Nov 2026 (PRs #23, #25, #28, #33) |
| [CR-0011](CR-0011-ki032-irr-client-join.md) | 26 Nov 2026 | KI-032: the IRR client join, exact or a unique name variant, never a family member's or an HUF's flows | Published 26 Nov 2026 (PR #47) |
| [CR-0012](CR-0012-lp16b-platform-product-names.md) | 26 Nov 2026 | LP-16b: the platform's Product Name values (Global Exposure, Bonds, P2P Lending, Unlisted-Direct, AIF-Listed); rupee bonds and NCDs | Published 27 Nov 2026 (PR #50) |
| [CR-0013](CR-0013-irr-si-sheets.md) | 26 Nov 2026 | KI-301 (IRR-SI): the IRR cashflow file's since-inception sheets, never its YTD or QTD sheets | Live (PR #53, 27 Nov 2026) |
| [CR-0014](CR-0014-market-update-slides-dec-2026.md) | 10 Dec 2026 | The six Market Update slides replaced by the Dec 2026 pagers, labelled "Dec 2026"; nothing else changed | Live (PR #178, 10 Dec 2026) |
| [CR-0016](CR-0016-sif-direct-returns.md) | 15 Dec 2026 | SIF Direct-plan returns in the Direct view of the Performance tab, on both dashboards | Published 16 Dec 2026 (PR #261) |
| [CR-0017](CR-0017-debt-averages-sif-names-market-update.md) | 16 Dec 2026 | Hybrids in the debt averages, Tata SIF names, editable Market Update slides | Published 17 Dec 2026 (PR #271) |
| [CR-0018](CR-0018-pms-aif-dates.md) | 17 Dec 2026 | The PMS and AIF tables state their own dates; performance refresh of 15 Dec 2026 | Published 17 Dec 2026 (PR #273) |
| [CR-0020](CR-0020-cio-observation-pages.md) | 18 Dec 2026 | CIO observation pages on the new dashboard: what needs attention, what is right and what to confirm, each with its evidence; pages 1 and 2 (slides C-44 and C-45) and the eight pages of stages 2 and 3 (slides C-46 to C-53), each with a workbook sheet | Published: pages 1 and 2 on the new dashboard 21 Dec 2026 (PR #280); the rest 23 Dec 2026 (PRs #281 and #282) |
| [CR-0021](CR-0021-index-number-names.md) | 18 Dec 2026 | A fund name reads the same however its index number and common words are written; a holding's Direct row is a record of its own scheme; on both dashboards | Published 21 Dec 2026 (PR #277) |
| [CR-0022](CR-0022-logos.md) | 18 Dec 2026 | The review's logo, transparent in a light and a dark form, on the slide layouts of every deck of both dashboards; a third built-in logo, Centricity Global Private Client | Published 23 Dec 2026 (PR #281) |
| [CR-0023](CR-0023-own-lookthrough.md) | 21 Dec 2026 | A holding's look-through (equity, debt, hybrid) is taken only from a record of its own scheme; the fund box states the market value looked through; current dashboard | Published 21 Dec 2026 (PR #278) |
| [CR-0024](CR-0024-ips-single-scheme.md) | 21 Dec 2026 | The IPS single-scheme row reads a scheme's total in the scope (its plans, folios and holders added), on both dashboards | Published 21 Dec 2026 (PR #278) |
| [CR-0027](CR-0027-ips-market-value.md) | 21 Dec 2026 | The IPS allocation rows on market value with the hybrid sleeves on both dashboards, and a dash for the unlisted rows with no unlisted holding (OD-13); a hybrid with no split on file on no row, its amount stated, and a hybrid's debt sleeve capped (D268); the cash row on the counted debt and the holdings in no IPS class stated (round 3); arbitrage funds counted as debt, the amount stated (round 4, the owner's rulings of 22 Dec 2026) | Published 23 Dec 2026 (PR #281) |
| [CR-0029](CR-0029-ips-cost-ceiling.md) | 23 Dec 2026 | The IPS cost row against its ceiling, one rule on both dashboards: above the ceiling is a breach, judged on the cost at four decimals of a basis point; the figure prints on its verdict's side (KI-546) | Published 23 Dec 2026 (PR #283) |
| [CR-0033](CR-0033-ips-share-rows.md) | 25 Dec 2026 | The IPS share rows against their bands, one rule on both dashboards, on the IPS tab, the IPS slide and the CIO pages: beyond an edge is outside, on it inside, judged at four decimals of a percentage point; a distance never prints as nil (KI-550) | Merged 25 Dec 2026, PR #288 |
| [CR-0034](CR-0034-share-beside-edge.md) | 25 Dec 2026 | Follow-ups of CR-0033: the CIO sentences print a share on the side of the edge its verdict takes and never a negative amount (KI-545, KI-562), an analyst's own percent band reads at four decimals, and the category allocation table takes the share rows' rule | In review |
| [CR-0035](CR-0035-client-ready-deck.md) | 26 Dec 2026 | The client-ready deck of the new dashboard, batch 1, foundations: tables sized to the slide, native chart and table helpers, one deck formatter, the owner's slide order with analyst toggles, and checks on every exported deck | In review |
| [CR-0036](CR-0036-figure-corrections.md) | 26 Dec 2026 | Figure corrections for decks and screens, both dashboards: one fund-house cap of 20%, the Value peer set, one benchmark map, the risk legend, laggards by return against benchmark, cost at the plan held, the XIRR of several holdings from pooled transactions or NA, Regular plan performance figures, one basis for counts, labelled debt averages (KI-353) | In review |
| [CR-0037](CR-0037-deck-cover-names-profile.md) | 26 Dec 2026 | The client-ready deck of the new dashboard, batch 3: the cover with the name the analyst picks and the date, the risk profile the analyst selects (none assumed), dividers, Market Update slides, disclaimer and closing slide at the client deck's measured places, the logo choice started once afresh | In review |
| [CR-0038](CR-0038-client-ready-deck-analytics.md) | 26 Dec 2026 | The client-ready deck of the new dashboard, batch 4: asset, distributor and AMC allocation, MF equity overview, and one slide each for equity, debt and overlap, with native charts and tables; no figure changes | In review |
| [CR-0039](CR-0039-deck-table-slides.md) | 26 Dec 2026 | The client-ready deck of the new dashboard, batch 5, table slides: one slide and one native table for the funds that do the same job, the contributors and laggards and the mutual fund analysis; the holdings and performance sheets sized to the slide; no slide notes on them | In review |
| [CR-0040](CR-0040-debt-rating-issuers.md) | 27 Dec 2026 | The debt look-through's ratings and issuers, both dashboards: labels that are no credit rating outside the rating mix (KI-129), gold and silver in neither sleeve (KI-542), bonds held directly in the issuer rows (KI-576), cash, repo and the like not issuers, a company's partly paid shares one stock with its ordinary ones | In review |
| [CR-0042](CR-0042-deck-visual-fixes.md) | 27 Dec 2026 | The client-ready deck of the new dashboard: layout faults seen in PowerPoint (doughnut labels, sector bars, overlap colours, shares of thin parts, one footnote); the second title page leaves the picker; no figure changes | In review |
| [CR-0019](CR-0019-own-risk-record-impact-speed-recent-market.md) | 18 Dec 2026 | MF Analysis reads a fund's own risk record; shares in the Rebalancing Impact; commodity-sector equity funds in the look-through; faster deck download and opening; two more editable Market Update slides, on both dashboards | Published 18 Dec 2026 (PR #276) |
| [CR-0026](CR-0026-direct-own-name.md) | 21 Dec 2026 | The new dashboard's Direct row reads the Direct record of the holding's own name, as the current one; "Banking and PSU" read with and without "Debt" | Published 21 Dec 2026 (PR #279) |
| [CR-0025](CR-0025-model-profiles.md) | 21 Dec 2026 | Three IPS model profiles (Conservative, Balanced, Growth) the analyst chooses between and can adjust, with a category allocation table awaiting the owner's model portfolios (new dashboard) | Published 23 Dec 2026 (PR #281) |
| [CR-0028](CR-0028-sleeve-xirr.md) | 22 Dec 2026 | The XIRR of an asset or product row of several holdings is the XIRR of their pooled transactions, shown when the holdings with transactions hold at least 90% of its value (with the share below 100%), otherwise blank with the reason; the Grand Total row stays as it is (the owner, 23 Dec 2026); on both dashboards | In review |
| CR-0015 | 13 Dec 2026 | The live page's join of IRR-file transactions to holdings (prepared for the owner's approval, not published) | In preparation (the change request file comes with its branch) |
