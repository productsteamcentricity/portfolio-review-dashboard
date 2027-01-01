# CR-0078: a PAN beside a name in a cell is cut when the file is read

- **Source:** the Moderator's ticket W-335 (was W-308), 2 Jan 2027.
- **Status:** in review (W-335).
- **Scope:** the new dashboard (`app/src/ingest`). `index.html`, `data/` and the insights bundle are untouched.

## What changes

| # | Where | Before | After |
|---|---|---|---|
| 1 | Transactions file: the client, account and instrument (scheme) cells, and a skipped row's label | read as written; the note on clients without a holding printed the client cell as it stood | a "[PAN: ...]" tag or PAN-shaped token is removed at read |
| 2 | Base file: the Client Name and Instrument Name cells | read as written (only Account Name cells and skipped-row labels were cut) | cut by the same rule |
| 3 | Validation results | none | one Information result per file with the number of cells cut: `irr-file.pan-removed`, `base-file.name-pan-removed` |

## Rules

- One function, `cutPan` (`ingest/capital-gains.ts`), on the capital-gains reader's `scrubText`. A tag is removed whole; a bare token is replaced by "[PAN removed]".
- A cell without a PAN is returned exactly as given: such a book gives the same page, deck, workbook and returns.
- Row 2 goes with row 1: with the transactions file alone cut, a client written with the same PAN in both files would stop joining.
- A client cell that holds only a tag counts as blank. An instrument cell of the base file that holds only a tag reads "[PAN removed]".

## What moves on a book with a PAN

- A tag beside a name in the transactions file only: before, the client was "left out of every figure" and had no XIRR; now the client joins and has one.
- A tag beside a name in both files: the same figures as before, and the name is shown without it. Holding and client ids are made of the cut names.
- A bare token in one file only: that name reads "... [PAN removed]" and still does not join the clean one.
- A plan file saved from such a book already cut the PAN in its texts; a row keyed on the uncut name may be named as not fitting when loaded.

## Not covered

Other text cells (benchmark, product, asset, category, distributor, transaction type, folio) and sheet names of these two files are read as written.

## Tests

`tests/integration/name-cells-pan.test.ts` (invented books; each token assembled at run time).
