# October 2026 reference data, frozen for known-answer tests

These files are the committed reference data as on 31 Oct 2026, copied byte for byte from the repository before the
November 2026 refresh (`git show 5ee20b1:data/refdata/<file>`):

- `HYBRID_ANALYTICS.json`: the hybrid look-through block (`data/refdata/HYBRID_ANALYTICS.json`).
- `HYBRID_NEGATIVE_ROWS.json`: the hybrid schemes' negative vendor rows (`data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json`).

Why they are frozen: the owner's rulings of 3 Dec 2026 on the hybrid look-through (negative cash off the debt sleeve,
short futures and sold options netted against equity, the arbitrage floor) were checked by hand against these October
records. The known answers in `tests/unit/lookthrough/hybrid-rows.test.ts` and `tests/unit/lookthrough/rulings.test.ts`
stand for those rulings, so they read these files and never need re-pinning when the monthly refresh moves
`data/refdata/`. The properties that must hold in every month run on the committed data as well.

Never edit, re-save or refresh these files. Public vendor analytics only, the same as `data/refdata/`; no client data.
