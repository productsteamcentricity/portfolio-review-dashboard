# CR-0016: SIF Direct-plan returns in the Direct view

- **Requested:** 15 Dec 2026 by the owner, with two files: "Updated SIF regular and Direct Files". The Regular file went
  live the same day (PR #259); this request gives the Direct file its place.
- **Branch:** `feat/sif-direct-returns` from `main` `7c4e30c`.
- **Status:** published. Live on 16 Dec 2026 (PR #261, merge `4c0646a`) on the owner's "publish".

## Scope

The Direct view of the Performance tab, built for mutual funds, now covers SIFs too. It shows each SIF's own Direct plan, on the live page and on `/next/`, in the proposed-funds table of the live page, and in the
exports that follow the view.

**Rules**

- A SIF takes the Direct plan of the same scheme ("X-Reg(G)" and "X(G)-Direct Plan"): the live page by the exact name,
  `/next/` by the scheme-name rule it uses for mutual funds. No approximate match.
- A SIF with no Direct plan in the data is an empty row, never its Regular figures.
- The Regular view does not change.
- An uploaded SIF Monitor sets the built-in Direct plans aside, because they may be of another date; the
  uploaded file is then the only SIF source. Resetting the upload brings them back.
- `/next/` still shows no since-inception return for a SIF, in either plan (KI-322).

**Not in scope:** the Direct plan of a SIF in the fee and tax views; a separate upload slot for the Direct SIF file; the
plan a SIF holding is itself held in.

## Changes

- **Data:** new block `SIF_PERF_DIRECT` (41 schemes) and date `sifDirect`, from `SIF 30 Nov Direct.xlsx`.
- **Pipeline:** `build_sif.js --plan direct`, with a stop when the file's names are of the other plan.
- **Live page:** `tools/patches/2026-12-15-sif-direct-returns.js`: `computeReview` (Direct list), the proposed-funds table, the SIF
  upload and its reset. The patch and the data splice rebuild the candidate page byte for byte from the live one.
- **`/next/`:** the block, the performance engine, the table title and the Excel sheet.
- **Tests:** `tools/regression/CR-0016-sif-direct.js`, `tests/unit/returns/performance-sif-direct.test.ts`.
