# CR-0049: the text pages of the client deck use their page

- **Asked:** no text page of the new dashboard's PowerPoint deck is left 30% blank or more under its last line, and two faults of the Market
  Update slides ([CR-0045](CR-0045-deck-acceptance.md) named the pages).
- **Status:** in review (W-274, branch `feat/deck-full-pages`, 28 Dec 2026).
- **Scope:** the layout of the PowerPoint deck of the new dashboard. No calculation, figure, name, order or sentence changes, but for the side note
  below. The screen, the workbook and the current dashboard stay as they are.

## What changes

| Slide | Now |
| --- | --- |
| C-07 Review Snapshot, and (Proposed) | the type stays 14 pt; the free room goes between the facts, up to 2.4 lines of type, and a line stays free above the footnote |
| C-13 Observations, both forms | paged at 9 pt as before; then the text of each page grows to 12 pt at most, its headings 2 pt above it, and the free room goes between the blocks. A data-quality line keeps its 8 pt |
| C-17 Overlap Matrix, C-18 fund overview, C-19 fund analysis, C-20 quants, C-22 and C-23 performance, C-45 funds of the same job | the rows of a short table may grow taller; the type sizes keep their limits |
| C-40 AI Analyst, the first page | one table of three figures across the page in place of three cards of shapes, and the two tables under it end at the same height: 10 objects in place of 21 |
| C-04 Market Update | a side note that repeats, word for word, a sentence printed in a box of the same slide is not printed again; the notes left share the room. A note that differs by one word is printed. The month's file is not changed. In the month's data this is one note of Debt Update. An empty note takes no room |

## Decided

- The Disclaimer (C-05) is exempt by name from the check of the blank foot, and from no other check: its frame is the one measured on the client's
  deck, which ends there (D361).
- The side note (D364): only an exact repeat on the same slide, white space at the ends aside.
- The line of the Gold and Brent charts over its labels: at this head it crosses none. A check now fails when it does.

## Checks

- `tests/exports/pptx/deck-full-pages.test.ts`: the side note with a repeat put in and with near misses; the labels of Gold and Brent, with the
  fault put in. `tests/exports/pptx/fit.test.ts`: `fitBlocks`, which sizes headings and texts one under the other to a page.
- `tests/acceptance/deck-acceptance.test.ts`: ten lines of `EXPECTED_GAPS` are out; the line of Cost Efficiency (C-47) was closed by
  CR-0048, and the list is empty.
