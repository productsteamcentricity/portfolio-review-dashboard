# CR-0017: Hybrids in the debt averages, Tata SIF names, editable Market Update slides

- **Requested:** 16 Dec 2026 by the owner: "Hybrid MFs YTMs should be included in the debt analytics", "The Market Update
  slides should be editable in the dashboard, as it is currently appearing as an image", "Update the TATA SIF performance
  from the attached updated SIF monitor"; then "include hybrids in the modified duration too" and "fix those four
  retirement funds too".
- **Branch:** `fix/live-sif-hybrid-market` from `main` `e5904ba`.
- **Status:** published on 17 Dec 2026 on the owner's word (PR #271, merge `4c4b6b8`); both pages read back equal the tested files.

## Rules

- **Average YTM and average modified duration** take pure debt mutual funds at their full value and hybrid mutual funds at
  their debt share, the exposure each has in the same block. A figure the MF Monitor does not give is left out. One note
  says how many funds of each kind are covered, on the screen, the deck, the workbook and the post-rebalancing card.
- **A hybrid the base file tags Debt** is read as a hybrid in the look-through, so that the averages, ratings, issuers and
  exposure cover the same funds; its equity part enters the equity analytics and the overlap. The asset allocation keeps
  the base file's tag.
- **Retirement and children's funds** read their own look-through record whatever the tag, when the plan words of the two
  names agree. Before, four of them could take another fund's ratings and issuers. No threshold of the matcher changes.
- **Tata SIFs:** the vendor lists them by brand only ("Titanium ..."). A SIF holding that names the house is tried with the
  brand, and kept only when both names state the same strategy. The two SIF files received on 16 Dec 2026 hold the same
  figures as the page already had; only the name of the vendor's template differs.
- **Market Update:** a new tab edits the six slides (text, bullets, chart tables), and the deck builds them as text, shapes
  and charts. The content comes from the owner's December deck. Uploaded pictures still win; the × brings back the
  built-in slides (KI-009). Edits last for the session, like the other market uploads.

**New build:** the same rules for the averages, the look-through and the Tata SIFs, on `/next/`. The two dashboards give the same
averages on every test family. Since 17 Dec 2026 a hybrid's debt share in the averages is the same on both (the owner: "same as
live page for arbitrage funds"); the rest of the new build's look-through keeps the vendor's negative rows (KI-342). Its section 8
edits the same six slides, and its deck builds them (C-04).

**Side effect:** the IPS duration check reads the average modified duration, so its result can move with the hybrids.

**Not in scope:** SIFs of other houses written with the house name; keeping edits after a reload.

## Changes

- **Patches:** `tools/patches/2026-12-16-hybrid-ytm-and-tata-sif.js`, `tools/patches/2026-12-16-market-update-editable.js`.
- **New build:** `app/src/engine/lookthrough`, `engine/match/resolve-holdings.ts`, the debt analytics' notes; test
  `tests/unit/lookthrough/cr-0017-debt-averages.test.ts`.
- **Monthly step:** `buildtools/build_market.js` reads the deck; `splice_refresh.js` places it (`docs/MONTHLY_REFRESH.md`, step 3).
- **Tests:** `tools/regression/CR-0017-hybrid-ytm-tata-sif.js`, `tools/regression/CR-0017-market-update.js`.
