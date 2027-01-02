# CR-0078: a PAN beside a name in a cell is cut when the file is read

- **Source:** the Moderator's ticket W-335 (was W-308), 2 Jan 2027.
- **Status:** in review (W-335).
- **Scope:** the new dashboard (`app/src/ingest`). `index.html`, `data/` and the insights bundle are untouched.

## What changes

| # | Where | Before | After |
|---|---|---|---|
| 1 | Transactions file: the client, account and instrument (scheme) cells, and a skipped row's label | read as written; the note on clients without a holding printed the client cell as it stood | a "[PAN: ...]" tag or PAN-shaped token is removed at read |
| 2 | Base file: the Client Name, second and third holder, guardian and Instrument Name cells | read as written (only Account Name cells and skipped-row labels were cut) | cut by the same rule |
| 3 | Validation results | none | per file: the number of cells cut (`irr-file.pan-removed`, `base-file.name-pan-removed`) and, where clients share a name, how many are numbered (`irr-file.shared-names`, `base-file.shared-names`) |

## Rules (D557; after review V-295)

The label loses the PAN; the identity stays on it (`ingest/name-people.ts`). The PANs are held in memory only, beside the base file's record: no PAN and no
digest of one is in an import record, a plan file, the workbook, the deck, the screen, an issue or a log.

- A name that stands for one PAN: the name alone ("Sample Ab"). Rows of the same file without a PAN under that name are the same client.
- A name that stands for two or more PANs in the base file: "Sample Ab (1)", "Sample Ab (2)", numbered by the PAN, never by the order of rows. None keeps
  the plain name, so that a file which writes the plain name (the capital gains report) gives its rows to neither.
- The transactions file follows the base file's numbers. A PAN the base file does not have takes the next number and joins nothing.
- A transactions row without a PAN joins only where the name stands for one person in both files; else it reads "Sample Ab (not said which)" and is left
  out with the note on clients without a holding.
- A cell that is only a PAN: "Client 1 (no name on file)"; two PANs two clients, the same PAN in both files the same client.
- Joint holder and guardian cells go by the same rule. Two instruments that differ only by a PAN stay two holdings, numbered the same way.
- A number whose label a cell already carries as a name of its own is passed over: two PANs of "Sample Ab" beside a real "Sample Ab (1)" read "(2)" and "(3)".
  A name of the transactions file that is a label the base file made by numbering reads "... (not said which)".
- Rows with a PAN and rows without one read as one client (one file, one PAN under the name): one Warning per file with the count of names
  (`base-file.mixed-names`, `irr-file.mixed-names`).
- A saved plan that joins a row or a tax entry of a numbered client says on loading that the numbers can change with another file.
- A bare token beside a name leaves "[PAN removed]", as before; the two files join only where both write it so. A cell without a PAN is returned exactly as given: such a book gives the same page,
  deck, workbook and returns.

## Not covered

- Rows of one file without a PAN under a name that stands for one PAN there are taken as that person (the file gives nothing that says otherwise); a Warning says so.
- A plan saved on one file and loaded on another that numbers the same names otherwise can join the other person's row: the load says to check, it cannot tell which.
- A name with one PAN in the base file and another one only in the transactions file: the base client keeps the plain name, so a capital gains report's plain
  name still joins it.
- The capital gains report numbers no clients: where the base file numbers a name, its rows under that name are in none of the review's clients.
- A numbered instrument name (no file is known to have one) does not match the fund lists until the analyst names the fund.
- Other text cells (benchmark, product, asset, category, distributor, transaction type, folio) and sheet names of these two files are read as written.

## Tests

`tests/integration/name-cells-pan.test.ts` (invented books; each token assembled at run time).
