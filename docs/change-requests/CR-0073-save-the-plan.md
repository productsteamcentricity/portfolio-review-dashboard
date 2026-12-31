# CR-0073: the rebalancing plan saved to a file, and loaded again

- **Asked:** the Moderator, 30 Dec 2026 (its own proposal, told to the product owner, who can refuse it). The page keeps client data in its
  memory only, and that stays so. A reload, or a newer version of the page, therefore loses the base file and the plan with it, and a plan
  of many rows had to be typed again to be exported by the newer page.
- **Status:** in review (W-301, branch `feat/plan-save-load`, on [CR-0070](CR-0070-plan-in-units.md)).
- **Scope:** section 6 of the new dashboard. No calculation, no slide and no sheet changes. The current dashboard is untouched.

## What the analyst sees

At the top of Rebalancing, above the AI Analyst, two buttons with one line under them: "This page forgets the plan when it is closed or
reloaded: save it to a file on this computer and load it again later. The file names clients, so keep it with their files."

| Button | What it does |
| --- | --- |
| **Save plan** (off while the plan is empty) | one download, `Rebalancing-Plan_2026-09-30.json`, named by the portfolio's date and by no client; a browser that asks where to save lets the analyst choose the folder and the name |
| **Load plan** | the browser's own file window; the rows of the file become the plan |

- A plan on the screen, or a risk profile chosen on it that differs from the saved one, is replaced only after a question in the page:
  "Replace the plan on the screen (3 rows) with the saved one (2 of its 3 rows)? Left out:", with a line for each row that does not fit,
  before the answer. "Replace the plan" or "Keep the plan on the screen".
- After it: "The saved plan is loaded: 2 of 3 rows. Left out:", and the same lines, which stay until the next file.

## The rules

1. **What was typed is saved,** an amount in rupees or a percentage, whichever counts (CR-0070), with the row's action, its holdings, its
   proposed funds, "When to sell" and its rationale; besides the rows, the risk profile, the tick on the unallocated balance, the tax
   entries typed for a client in section 7 (slab rate, exemption already used, surcharge rate), the
   portfolio's date, the time and the version of the page. Money and units are worked again on the review the plan is loaded onto.
2. **A row finds its holdings by the app's own keys,** never by its place: client, fund, product and distributor, the four labels that make a
   line of the base file one holding; a fund of the lists by its key, and one typed by hand as when it is typed (a name that the lists hold by
   now is that fund); a client by its name in the base file. Letter case and spaces do not matter unless two differ in nothing else.
3. **What cannot be joined is left out and named, never guessed:** a holding that is gone; a client of another family; a fund no longer in the
   lists (the row is loaded without it, a new addition not at all); a fund of which someone has another holding by now, since the saved row
   says nothing of that one; an amount, a percentage or a "When to sell" that cannot be read; a risk profile that this page does not have.
4. **A figure that no longer fits is loaded as typed,** and its row says so in the table, as if it had been typed there. A plan saved at another
   portfolio date says both dates.
5. **A loaded plan is an ordinary plan.** Its rows go through the same action as the AI Analyst's draft, stay editable, and are in the audit
   log, with a line that a plan was saved or loaded: never a name, an amount or the file's name.
6. **Privacy.** The file is made on the click only and goes to the analyst's own computer; nothing goes to the browser's storage or to a server.
   No folio is written, and a PAN inside a text is taken out. The file names clients and funds: it is a client file.

## Why a .json, and not a sheet

A plan of the file is exact to the paisa, its names are words ("amount in rupees", "when to sell"), any text editor opens it, and no
spreadsheet program changes a figure of it on the way.

**The Portfolio Rebalancing sheet of the workbook cannot be loaded.** It is written for the reader of the plan, and four things are not on it:
whether an amount or a percentage was typed, and that figure (it shows the money the units come to); the distributor, without which two
accounts of one fund are one line; the key of a proposed fund in the app's lists; and the choice behind "All clients". To load it, the sheet
would have to carry a second, hidden copy of the plan. That is no small step, and the file does it better.

## Two things of the plan's table, in the same piece (from the review of CR-0070)

| Where | Before | Now |
| --- | --- | --- |
| The list of clients in a row (a fund several clients hold, a new addition) | up to 176 px wide, which made the table wider than a screen of 1280 px | 128 px; "All clients (3)" instead of "All clients (combined)" in that list; a longer name of the client chosen stands whole under it, on as many lines as it needs. The rationale's box can be as narrow as 240 px (272 before) |
| Under the amount of a holding worked in rupees (a PMS, an AIF, a deposit) | nothing; the reason stood only in the note under the table | "no units on file: worked in rupees", or "a few large units: worked in rupees"; the same at a proposed fund that its client holds already; "in part, ..." where it is so of one of a row's holdings |

Nothing is said before an amount is there, nor for a fund that is new to its client. The slide and the sheet keep "All clients (combined)".

## At the join (W-319, 31 Dec 2026)

The open points of the unfinished review (V-266), each run, and what was mended:

| Point | Result |
| --- | --- |
| The tax entries were not in the file, so Cost and Tax Impact read at the defaults after a reload | mended: the slab rate, the exemption already used and the surcharge rate typed for a client go with the plan, by the client's name in the base file. Loading puts them over those on the screen; one that would change another is asked first and named; one of a client that is gone, or that is no rate, is named and left out. On a book with a transactions file the deck is the same to the byte, and of the workbook only the Audit Log differs. Not in the file: the tax regime and the rates of other years or people, typed for a capital gains report; where there are any, the line after "Save plan" says so |
| A proposed fund that several held, of which one is gone, was loaded with no word | mended: a line says so |
| A tax entry on the screen that the saved plan does not have stayed, and counted in its tax, with no word (V-285) | mended (W-320, W-322): "Tax entries on the screen that the saved plan does not replace stay, and count in the plan's tax where that investor sells.", in the question and after the loading. It is true too where the file has the entry but it cannot be read (the line of what was left out names it), and for an investor who sells nothing (V-286) |
| A file without a risk profile left the one on the screen with no word | mended: "The saved plan names no risk profile: Growth stays." |
| Without the fund lists every listed fund read as gone | mended: it says that the lists cannot be read. The page always has them, unless reading them fails |
| A file changed by hand | an amount below zero and two funds in one row are now left out and named. A holding named twice and 150% stand as rows that the plan refuses in its own words, as typed ones do. 377 files with one value broken each: none stops the page. 10,000 rows load in about six seconds. Anything unforeseen while a file is read says that it could not be read |
| Escape at the question did nothing | it keeps the plan on the screen, with the focus back at "Load plan" |
| "All clients" with its count is cut off in the list on the worksheet | not so: at 1280 and 1440 px the text of 91 px ("All clients (15)") stands in a box of 126 px, and nothing on the page is wider than it |

## Not done

- The limits typed for a client over a risk profile, the figures typed in Current vs Sample, the ticks of the deck and the sentences edited by
  the analyst are not part of the plan and are not in its file.
- No warning before a page with an unsaved plan is closed.
- The base file is not in the plan's file: it is loaded first, as always.

## Tests

- `tests/unit/views/plan-file.test.ts`: the file by hand; every amount and every percentage back as typed; the joining, what is left out, the words.
- `tests/integration/plan-file-round-trip.test.ts`: saved, a new page, the same base file, loaded: the plan, its totals and its deck are the
  same to the byte, the workbook but for the record of the work.
- `tests/browser/plan-file.cdp.mjs`: the same in the built page with the keyboard only, the page reloaded in between; nothing in the
  browser's storage, no request.
- `tests/unit/views/worksheet-vm.test.ts`: the words under an amount worked in rupees, and the list of clients; `tests/browser/worksheet.cdp.mjs`: the
  table with a new addition is no wider than its place at 1280 and 1440 px.
