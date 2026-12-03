# Vendor rows (`data/refdata/vendor-rows/`)

Generated data that does not come from `index.html`: never edit it by hand.

`HYBRID_NEGATIVE_ROWS.json` holds, per hybrid scheme (the keys of `HYBRID_ANALYTICS.json`), the vendor rows the monthly
build drops because their holding is below 0. Values are percent of the scheme, below 0.

- `cash`: `[pct, sector, rating, issuer]`, a negative cash line with the labels the debt side gives it. A label is kept
  only when the same mix of `HYBRID_ANALYTICS.json` already uses it ("Others", "Cash & Equivalent", "Net Current Asset",
  ...); otherwise null, and the row is taken off no line of that mix.
- `futures`: `[isin, pct]`, a short futures leg; isin null when the vendor gives no well-formed ISIN.
- `other`: `[kind, pct, isin]`, any other negative derivative. `kind` is one of a fixed list: `option-written-call`,
  `option-written-put`, `option-other` (sold options, netted against equity like short futures), `interest-rate-swap`,
  `other-derivative` (neither nets equity). `isin` is the underlying's ISIN when the vendor gives one, else null.
- `asOn` (the data date) and `file`, a fixed source code: `hybrid` (the month's Hybrid Analytics file) or
  `other-funds` (Other Funds Analytics, `--rows-extra`).

Codes, not names: the repository is public, so the file keeps no company, instrument or counterparty name and no vendor
free text, only ISINs, the fixed kinds, labels the public blocks already hold, numbers and dates.

Every hybrid scheme has an entry, also one without such rows. It is written by `buildtools/build_refresh.js --rows-out`
(docs/MONTHLY_REFRESH.md step 5), never by `scripts/data-extract.ts`, which reads and writes the `.json` files of
`data/refdata/` only, not of its subfolders; the live page does not read it, and the new application's look-through does
(`engine/lookthrough/hybrid.ts`, KI-342; the owner's rulings of 3 Dec 2026). It is not a block of the page. Same format as
the files of `data/refdata/` (keys sorted, one scheme per line); public vendor analytics only, no client data. It is not
in `VINTAGE.json`: its date is in each entry.
