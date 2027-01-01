# CR-0086: one symbol for notes, the asterisk; XIRR by category

- **Request (the owner, 31 Dec 2026):** "only use asterisk symbol for notes *. Don't use complicated symbols for note making"; and "if cashflow statement
  is given then compute xirrs for each instrument, entity, category, asset class seperately and if not then use the base file and do a weighted average
  using sumproduct".
- **Status:** in review (W-323, new dashboard; W-324, current dashboard).
- **Scope:** the new dashboard (`app/src`): every screen, slide and sheet; and the current page (`index.html`), section C.
  `data/` is untouched. No figure moves.
- **Decision:** D553.

## A. One symbol

1. The only mark that points to a note is `*`. It stands once, straight after the figure or the name: never `**`, never with a letter or a number.
2. Each note is a plain sentence that opens with `* ` and says in words which rows, funds or columns it is about ("* Total rows: ...", "* From the IRR
   file's transactions for this client: every holding but ..."). Where one table has two kinds of notes on names, the notes name the rows. With a cash flow
   report some total rows can be averages and others pooled, so the note on averages names its rows on both dashboards (review V-288).
3. A figure that had a note keeps `*` and its sentence; one that had none gets none. "NA" and "-" stay.
4. In the workbook the Marker column of a client's sheet is "Note", with the words themselves; a value that is not read says "Not read", with the
   reason in its own row.
5. `app/src/views/note-mark.ts` alone holds the mark. A `marker` of a view-model is the kind of the note and is never printed.

**Gone:** the dagger, the double dagger, the section sign, (w) with (XIRR: w) and (BMXIRR: w), the letters a, c, d, p and s as marks, the letters in square
brackets of the CIO pages ([a], [b] ...), `**` and `***` on the tax pages, and "marked a", "marked p" in sentences.

On the CIO pages a cell that is not read prints "NA*" on the slide, with "* Not read, column Manager: ..." under the table, only for the columns the
slide shows.

**What the notes say more than before**, where the mark had none: on the tax harvesting slide and page, "* Estimated tax and saving: ..." says why these
figures are marked.

## B. XIRR by category

The holdings tables keep their rows (the owner: "Leave as is"). Under each client's table on the screen, and on that client's sheet of the workbook, a
small table "XIRR by category": asset class, category, market value, XIRR, BMXIRR; a line for each category of the base file, by asset class, then by value.
No slide.

The rule is that of the other total rows (CR-0085): with a cash flow report the XIRR of the category's pooled transactions, at 90% cover or more; without one the
base file's figures averaged by market value, marked `*`, with its note; a category of one holding shows that holding's own figure. Holdings with no category in
the file stand under "Category not given".

With it the levels the owner names are all there: instrument (each holding's row), category (this table), asset class (its row), entity (the Grand Total of
the client's table).

## C. The current page (W-324)

`tools/patches/2026-12-31-w324-one-asterisk.js`, anchored edits of `index.html`. MD5 CD6D2978117BA28A6298A5DFC640BF38 -> 33324B7BF4326593BFC7B7B91CFCF910, 16,026,696 -> 16,031,275 bytes.

- The same one mark, once, after the figure or the name, on the screen, the slides and the workbook. Gone: the dagger, the double dagger, the section sign, (w), (a), (c), `**`
  and `***`. Captions that opened with `*` and explained no mark open without it.
- Under a client's holdings table each note is a line of its own. The reasons of an "NA", which has no mark, have none either.
- "XIRR by category" under each client's holdings table on the screen and on that client's sheet, by the rule of section B. No slide.

## Evidence

- `tests/unit/views/holdings-by-category.test.ts`: an invented book worked by hand, with and without transactions, in the figures, the notes and the screen.
- `tests/integration/one-note-mark.test.ts`: reads every text of the decks, the workbooks and the page of the fixture books; fails on any other mark, and on a
  mark with no note beside it.
- The decks, workbooks and views of 14 books and settings against d7161b45, part by part with the marks and notes set aside: no figure is gone or changed,
  no figure is new on a slide; the workbooks' only new figures are those of the category table.
- On the owner's own file the category table was checked against an independent calculation, with and without the cash flow report (kept outside the repository).
- The parity tests compare the marks, the average's notes and the category table (figures, marks and shares) of the two dashboards.
- `tests/integration/one-note-mark.test.ts` reads the current page's deck, workbook and screens too; `tools/regression/CR-0085-weighted-base-xirr.js` has the category table worked by hand.
