# CR-0079: a fund with returns but no table is not said to have no data

- **Source:** W-309's list, section 3, "The sentence until then"; ticket W-336.
- **Status:** in review (W-336).
- **Scope:** the new dashboard (`app/src`): words only. No figure moves. `index.html`, `data/` and the insights bundle are untouched.

## Why

Plans on the fund list whose kind none of the tables carries (overseas funds of funds, retirement funds, regular debt index funds) have returns on file. When a rebalancing plan buys one, four places said "No performance data".

## What changes

A proposed fund in no table whose record has at least one return (a mutual fund of no known class) is told from a fund with no record.

| Where | Before | After, with returns on file |
|---|---|---|
| Foot of the slide Performance: Proposed Funds | "No performance data for: (names)." | "In no table of this review: (names)." |
| Note of that section (where the slide has no table) | "No performance data (...): (names, amounts)." | "In no table of this review (they have returns on file, but none of the tables carries their kind): (names, amounts)." |
| Section 6, Rebalancing screen | "Proposed Funds: No Performance Data (N)" | "In no table of this review (N)", "These funds have returns on file, but none of the tables carries their kind." |
| Workbook, sheet Proposed Funds | "No performance data (N)" | as on the screen; each row reads "In no table of this review" |

A fund with no record keeps the old words. With both kinds, both are printed, each with its own names. In the foot the longer list is cut first, and no sentence the footnote would print with the one old sentence is taken away.

## After review V-295

The old sentence "no asset class and no reference match" is now said only of funds with no return on file.

| Where | Words for a fund with returns on file |
|---|---|
| Performance sheet of section 5, on the screen and on a slide without a table | "1 mutual fund has returns on file, but none of the tables carries its kind: (names)." |
| Footnote count on the Performance Sheet slide | "1 mutual fund with returns on file is in no table."; with funds of both kinds "N mutual funds are in no table." |
| Workbook, Performance sheet | "In no performance table: a mutual fund with returns on file, but none of the tables carries its kind." |

On the proposed funds' slide, screen and sheet such a fund is named once, in the list of its own. The current page has no such words, so there is no parity difference to record.

## Not built

The tables and headings that would give these kinds a place (the rest of W-309's list) are not built: the 278 plans still have no table.
