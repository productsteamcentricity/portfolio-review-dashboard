# CR-0062: the deck's logo page, the logo on the dividers, and fewer slides

- **Asked (the owner, 29 Dec 2026, his points 1, 2 and 7 on a deck of the new dashboard; the Moderator's rulings D456 and D458):** a first page
  with the logo the analyst chose; the logo with no box of another colour behind it; the proposed funds' returns on one slide, and
  as a rule fewer slides: "fit similar pieces in the same slide, then optimize the slide for space".
- **Status:** in review (W-288, 30 Dec 2026).
- **Scope:** the new dashboard's deck, its logo chooser, and their tests. No calculation changes and no word of a sentence changes: every
  figure and every row is the one printed before. The current dashboard's `index.html` and its insights bundle are unchanged.

## 1. The logo page (C-56), the first page of every deck

| | Before | Now |
| --- | --- | --- |
| Slide 1 | the cover (C-01) | **Logo page**: the chosen logo alone, centred on a white page; the cover is slide 2 |
| On the page | | nothing but the logo: no band, no title, no footnote, no page number |
| A preview build | "Preview build, not for client use" on every slide | on every slide **but the logo page**; the cover behind it carries it |
| The slide picker, group Opening | Cover | Logo page, Cover: both ticked at the start, each can be unticked |

Rules:

- The logo is the one chosen in section 1 (a new session starts on Invictus, as before). A built-in logo stands in its form for a
  white ground, an uploaded logo as given.
- It keeps its shape and is as large as a room 5.8 in wide and 1.6 in high allows, its centre the slide's centre (`C56_LAYOUT`,
  `centredLogo` in `components/C-56-logo-page.ts`).
- The logo is an object of the slide's own layout ("Logo page, white ground"), as on every other slide (CR-0022): View > Slide Master
  replaces it once. The slide itself holds no object.
- A deck built without a logo has no logo page, never an empty one: the slide picker then lists it as "Unavailable: No logo is chosen,
  so there is no logo page" (a build with no built-in logo, and none uploaded; the app always starts on one). A download of one
  section has none (it has no cover either); a deck of several sections opens with it, as the full deck does.
- The two guards of the preview marker (`checkMarkers` in `frame-build.ts`, `scanMarker` in `screen-deck.ts`) except that one slide,
  named by its slide number in the build. Every other slide without the marker refuses a preview deck, and a logo page that holds
  any text refuses it too. A final deck holds the marker nowhere, as before.
- The workbook's Audit Log lists the slide with the others of a downloaded deck.

**Not done:** the photograph behind the logo on the first page of the September client deck is not in the repository, so the page is
white. It can be added as the closing slide's photograph was, once the file is supplied.

## 2. The logo on the section dividers

What was seen: on the five section dividers the logo lay on a black rounded plate at the upper right (a filled text box, CR-0037),
on a white slide: a box of another colour round the logo.

| The divider | Before | Now |
| --- | --- | --- |
| Behind the logo | a black plate, 2.19 x 0.60 in at 11.09, 0.07 in | nothing: the white ground |
| The logo | its light form | its dark form (for a white ground), in the cover's place: a room 2.02 x 0.44 in at 11.21, 0.215 in |
| The thin line at the right | from the top of the slide, under the plate | from 0.76 in, under the logo, down to the foot band, as the cover's bar |

The three built-in logos have a see-through ground in both forms, so they stand with no box on every ground of the deck: the white
logo page, cover, dividers and closing slide (dark form), and the black title band of the content slides (light form).

**Unchanged, by decision:** the content slides. Their logo stands on the black title band, which is the slide layout's own band (the
September client deck has the same band, the logo at the same place and size); there is no shape between the band and the logo.

**An uploaded logo** is placed as it is on every slide: it has one form.

| Its ground | On the white pages (logo page, cover, dividers, closing) | On the black title band |
| --- | --- | --- |
| see-through | no box | no box; a dark logo is hard to read on black |
| solid and white | no box to see | a white box round the logo |
| solid, another colour | a box of that colour | a box of that colour |

The chooser now says so under the previews of an uploaded logo with a solid ground (a JPEG, or a PNG with no alpha channel and no
transparency chunk: `solidGround` in `views/logo.ts`):

> This logo has a solid background: on the black title bars of the slides it shows as a box of that colour. An uploaded logo is placed
> as it is on every slide; a built-in logo has a form for each ground.

**Not done:** the deck does not cut a ground out of an uploaded picture, and it does not refuse one.

After the review (section 7) the line is one of three, by what the ground is, and the ground is read from the picture itself.

## 3. Tables share one slide whenever they fit at the floor (D456)

The floor for a table, from the code: **9 pt type** (`fit.tableDenseMin` in `config/deck-tokens.json`) and **a point above and below a
line** (the last of `FIT.onePagePads` in `exports/pptx/fit.ts`), so a row of one line is 12.8 pt high and the content area holds 33
such lines. The same floor was in use already for C-12, C-19, C-45, C-47 and C-54.

The rule: where tables took more than one slide, they stand on ONE whenever all of them fit on it at a type and a row height not under
the floor; only then a further slide. Each table gets the height it needs and its share of the room left, so the slide is filled.
Margins are tightened in steps (the usual tight rows, then 2.4, 1.8, 1.2 and 1 pt), so the rows are no smaller than they must be.
The new function `leastTableHeight` (`fit.ts`) gives the height a table needs at each step.

| Slide | Before | Now |
| --- | --- | --- |
| C-23 Performance: Proposed Funds | groups of up to three tables, a slide each; a long table over two slides | all its tables on one slide when they fit at the floor (one title for all, so no cap) |
| C-22 Performance Sheet | the same | two slides' tables share one when they fit at the floor and are at most three (the title names them); one bucket of two pages stands on one when it fits |
| C-21 Portfolio Holdings | a client's table of two pages at the tight rows | on one slide when it fits at the floor |
| C-27 Portfolio Actions | the same | the same |

A title has no page count when its tables are on one slide ("PERFORMANCE: PROPOSED FUNDS", not "(1/2)" and "(2/2)").

## 4. Slides before and after, on the decks of the test books

Built in preview with the default logo. Every deck gains the logo page (+1).

| Book and plan | Before | Now | What shares a slide |
| --- | --- | --- | --- |
| small | 28 | 29 | nothing to share |
| family, no plan | 34 | 35 | nothing to share |
| family, funds merged two by two | 42 | 43 | nothing to share |
| family, five funds switched into sixteen listed funds | 45 | 45 | Proposed Funds: 2 slides to 1 (22 and 6 rows, 9 pt) |
| the same and two bond funds more | 45 | 46 | Proposed Funds stay on 2: 35 rows in four tables do not fit at the floor |
| large, no plan | 40 | 39 | Holdings of the second member 2 to 1 (27 rows); Performance Sheet Debt MF with PMS and AIF, 2 to 1 |
| large, funds merged two by two, and three by three | 49 | 48 | the same two |

The pairs of slides of a deck, by what it would take to put them on one:

| Pair | Row height and type only? | Done |
| --- | --- | --- |
| Performance: Proposed Funds (1/2), (2/2) | yes | yes, when they fit at the floor |
| Performance Sheet: one bucket (1/2), (2/2), and two slides of short tables | yes | yes, when they fit at the floor; at most three tables a slide |
| Portfolio Holdings of one client (1/2), (2/2) | yes | yes, when it fits at the floor |
| Portfolio Actions (1/2), (2/2) | yes | yes, when it fits at the floor |
| Portfolio Holdings of two clients on one slide | no: the title names the client, and each table has its own Grand Total and footnote | listed |
| Pre- and Post-Rebalancing Portfolio Analytics (1/2), (2/2) | no: the slide already takes the least rows (CR-0052); one page would need another arrangement of its tables | listed |
| Equity Update, Commodity Update, Recent Market Updates: two slides each | no: the charts and boxes of the month's pages would have to be chosen between or redrawn smaller | listed |
| Portfolio Observations (1/2), (2/2) | no: the text would be cut or set under its least size | listed (the slide is part of another change) |
| The five section dividers | no: leaving them out changes the deck's order of reading; a title on the first slide of a section would replace them | listed |
| Fund by fund, before and after (C-28), with Portfolio Actions | no: two tables of different columns | listed |

## 5. Tests

`tests/exports/pptx/c56-logo-page.test.ts` (the plan, the page read back from the file for each built-in logo and an upload, no logo,
the marker and its two guards), `c22-shared-slide.test.ts` (the floor, one slide when the tables fit, a second only when a table is a
row too long, the cap of three for C-22), `c21-holdings.test.ts` and `deck-rebalancing-views.test.ts` (Holdings and Portfolio Actions on
one slide at the floor, two a row later), `fit.test.ts` (`leastTableHeight`), `tests/unit/views/logo.test.ts` (`solidGround`),
`tests/unit/ui/logo-picker.test.ts` (the line in the chooser), `tests/unit/ui/deck-picker-memo.test.ts` (no logo: the picker and the deck
agree). The tests of the frame, the plan, the logo layouts and the acceptance decks carry the logo page and the dividers without their plate.

## 6. Digests

Re-taken once, at the end, from the head in Asia/Kolkata and in UTC; the values are the same in both zones.

| File | What moves |
| --- | --- |
| `tests/integration/two-plans-no-direct-unchanged.test.ts`, `w232-stage3-unchanged.test.ts`, `w240-eight-pages-unticked.test.ts` | 5 values each |
| `tests/integration/w144b-negative-total-rest.test.ts` | 4 values |
| `tests/integration/w153-total-zero-by-rounding.test.ts` | 194 values and its 20 families |
| `tests/parity/cio-batch4-step2-pins.json` | 33 of 154 pins: the 22 full decks and the 11 workbooks |

The causes: every deck moves by its section dividers; a deck built with a logo by the logo page before the cover; a deck whose tables
now share a slide by those slides and the page numbers after them; a workbook by its Audit Log line on the deck (its size, digest and
slides). No page text and no view-model pin moves.

## 7. After the review (30 Dec 2026)

The review passed the change and listed five points. Each is taken here; none changes a figure or a row.

| Point | Before | Now |
| --- | --- | --- |
| The slide picker's line on a preview build | Every slide carries "Preview build, not for client use". | Every slide but the logo page carries "Preview build, not for client use". (Without a logo the deck has no logo page, and the line is the old one.) |
| An uploaded logo that is a 32-bit PNG with a painted ground | no line: the file could be see-through, and its pixels were not read | the line: the chooser reads the picture's four corner pixels in the browser |
| An uploaded logo whose ground is not white | the line named the black title bars only | the line names the white pages too |
| Performance: Proposed Funds on two slides | both titled "PERFORMANCE: PROPOSED FUNDS" | "PERFORMANCE: PROPOSED FUNDS (1/2)" and "(2/2)" |
| Tables that share a slide | each sized on its own: their first columns did not line up | one width for the first column of all of them |

Rules:

- **The ground of an uploaded logo** is read from its four corner pixels as the browser decodes the picture (`groundOfCorners` in
  `views/logo.ts`; the read is in `ui/components/logo-picker.tsx`). See-through unless every corner is opaque, so a logo drawn up to one
  edge is not taken for a painted ground; then white when every corner is white (red, green and blue at 250 or more of 255), else
  coloured. Where the pixels cannot be read, the file decides as before (a JPEG, or a PNG that cannot be see-through, is solid) and the
  colour is not known.
- **The line under the previews**, by the ground:

  | Ground | Line |
  | --- | --- |
  | see-through | none |
  | solid, white | This logo has a solid background: on the black title bars of the slides it shows as a box of that colour. An uploaded logo is placed as it is on every slide; a built-in logo has a form for each ground. |
  | solid, another colour | This logo has a solid background that is not white: it shows as a box of that colour on the black title bars of the slides, and on the white pages too (the logo page, the cover, the section dividers and the closing slide). An uploaded logo is placed as it is on every slide; a built-in logo has a form for each ground. |
  | solid, colour not read | This logo has a solid background: on the black title bars of the slides it shows as a box of that colour, and on the white pages too (the logo page, the cover, the section dividers and the closing slide) unless that colour is white. An uploaded logo is placed as it is on every slide; a built-in logo has a form for each ground. |

- **Performance: Proposed Funds has one title for all its tables,** so its slides are counted together. The Performance Sheet names the
  tables of a slide in its title, so each run of its slides is counted on its own, as before.
- **One width for the first column:** each table of a group is sized on its own, then all are laid again with one width for the
  first column, one of their own widths (`lined` in `components/C-22-performance-sheet.ts`). A table of many columns has no room
  beside the wide first column of a table of few, and a table of few columns in a large type has names too long for the first
  column of a table of many: such a table comes down in type towards the others. Of the widths that serve every table, the one
  that leaves the smallest type of the tables largest is taken, then the one with the larger types overall, then the wider one.
  No table stands on more slides for it, none has one more name on two lines, and none falls more than 1 pt
  (`C22_LAYOUT.lineLoss`) under the smallest type the tables had on their own, never under the floor of 9 pt. Where no width serves
  all so, each table keeps its own widths. Measured on built decks of the test books:

  | Slide | First columns before | Now | Type |
  | --- | --- | --- | --- |
  | Performance Sheet, three tables (large book) | 212.0, 227.2, 241.0 pt | 241.0 pt each | 9 pt each, as before |
  | Performance Sheet, three tables (family book with a plan) | 264.0, 274.9, 215.6 pt | 264.0 pt each | 14, 14 and 14 pt before; 14, 14 and 13 pt now: the table of fifteen columns gives a point |
  | Performance: Proposed Funds, second slide, three tables (the same plan) | 234.2, 244.3, 252.5 pt | 252.5 pt each | 11, 13 and 12.5 pt, as before |
- **The picker's test of a logo chosen later is a run:** the stand-in for the picker's memo read the dependency `state.logo !== null`
  as a path into the state, which names nothing. It now reads a dependency as what it says, and refuses a form it does not know.

**Three tables of proposed funds on one slide (the review's book: 29 rows in three tables): measured, not possible at the floor.** 29
rows and three header rows are 32 lines. At 9 pt with a point above and below a line they take 32 x 12.8 = 409.6 pt at the very
least, with every name and every header on one line. The slide has 423.36 pt less two gaps of 9 pt between three tables: 405.36 pt.
So no sharing of the room brings them onto one slide (the review measured about 460 pt, with the names and headers that take two
lines). Three tables share a slide up to 28 rows in all when every line is one line; the two slides are now numbered.

**Not run in Node:** the read of the corner pixels needs a canvas, so it runs in a browser only; its decision (`groundOfCorners`,
`logoGround`) and the three lines are tested.

Tests: `tests/unit/views/logo.test.ts` (the ground from the corner pixels), `tests/unit/ui/logo-picker.test.ts` (the three lines, drawn
with pixels and without), `tests/exports/pptx/c22-shared-slide.test.ts` (the count over the slides of Proposed Funds, the measure of 29
rows, one first-column width on a slide of three tables, of five, and under a table of two slides),
`tests/unit/ui/deck-picker-memo.test.ts` (a logo chosen later), `tests/workflows/w-189-release-channel.test.ts` (the picker's line).
The digests of the decks whose tables share a slide move again; they are re-taken with the next change to the deck.
