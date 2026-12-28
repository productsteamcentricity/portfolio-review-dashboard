# CR-0055: the client-ready deck of the new dashboard, Cost Efficiency on one slide

- **Asked:** the owner, 28 Dec 2026, on reading a generated deck: what does the Cost Efficiency slide (C-47) communicate, and does it need
  three slides? The Moderator proposed one slide with the answer on it and the list of the holdings left to the workbook; the owner agreed.
  It is his decision of 28 Dec 2026.
- **Status:** in review (W-281, branch `feat/deck-cost-one-slide`, on the rebuild of [CR-0048](CR-0048-cio-tables-look.md), 28 Dec 2026).
- **Scope:** one slide of the new dashboard's deck. No calculation changes; the screen, the workbook and the current dashboard stay as they
  are. The slide stays off by default, in the Annexure, offered by the slide picker.

## What changes

| Part of C-47 | Was | Now |
| --- | --- | --- |
| pages | the engine's sentences, a chart of every fee, then a table of every holding over one to four slides | one slide on every book, however many holdings |
| under the title | nothing | one line: what the portfolio costs a year in ₹ and as a share of its value, and whether that is inside or above the ceiling of the client's profile |
| the figures at the top | none | three or four: the cost a year; the ratio beside the ceiling; the part the funds disclose and the part assumed for PMS and AIF; what the Regular plans cost a year over their Direct plans, where the data has both ratios |
| the chart | a bar for every fund | a native bar chart of the five largest fees and one bar for all the others |
| the table | every holding, nine columns of the page's seven shown | the same five fees, the others in one line, the holdings with no fund fee in one line, and the total |
| what it means | the page's sentences on the evidence | one sentence by rule (the largest fees paid on funds behind their benchmark, else how much of the cost the largest fees are), then the lines ticked on the cost page |
| holdings with no disclosed fee | left out of the total without a word | their number, value and names (up to three, then "and n more" with the workbook's sheet) in the footnote, and the first line names the value the ratio is of |
| the wording of the total | "the IPS Portfolio Cost row" | "Total" |
| money | ₹ Lakh in the table, other units in the sentences | ₹ Lakh everywhere, in the headers and on the tiles |

The list of every holding, with value, ratio, fee, the Direct plan's ratio and the same total, is the workbook's Cost Efficiency sheet, which
has it already; the sheet is not changed.

## Decided

- **Rows that add up as printed:** every row prints its own rounded figure, and the hundredth or two that the roundings miss stands on one
  row. Of the fees it is the largest row, never a tiny one. Of the values it is a row that gathers holdings (the other holdings, or those
  with no fund fee), so that no fund's own value moves; only without such a row it is the largest. The bars, and a sentence that names a
  fee, print the row's figure (Moderator's ruling).
- **A row for holdings with no fund fee** (shares, bonds, gold bonds): their value is in the total the ratio is of, so without the row the
  values would not add up.
- **The sentences are the commentary's:** they read the gap to the benchmark the Performance slide prints, on two or more of one, three and
  five years. An index fund, and a fund whose standing the observations call good, is never named; nor is a fee under a
  tenth of the yearly cost. Only the largest fee of all is said to come first. Beside a plan in the same deck that sells
  or adds to the fund, the sentence says what the plan does instead of what to look at.
- **Each line's tick governs its sentence:** the slide prints the rule's sentence, then every line of the cost page that is ticked for the
  deck, in the analyst's words where he edited it. Unticking a line takes it off the slide; unticking all takes the slide out, as before.
  A line of the engine prints its amounts in ₹ Lakh here, as the same rounded amount with no digit added (Rs 0.23 Cr is ₹23 L); the
  unrounded figure is never guessed from another figure of the page. The line on what is disclosed and what is assumed is said in the
  figures of the tiles, and a sentence that names a fee prints it as its row of the table does.
- **Words with no room:** the type shrinks to the deck's least size first. Then the analyst's own words come first, and the
  engine's lines follow in their order while there is room (every one is in the workbook). An own text with no room is never lost: it is
  whole in the slide's speaker notes. The slide says nothing of
  this; the message after the download tells the adviser, and the workbook's Audit Log keeps it (Moderator's ruling).
- **The ceiling** is the one the cost finding reads: the cost ceiling of the profile chosen for the review, with the analyst's changes. The
  slide names the profile. With no profile chosen there is no cost finding against a ceiling, so neither this slide nor the observations name one.
- **No fee, no slide:** a book in which no holding has a known or assumed fee has no such slide; the picker says why.
- **Thirteen objects on the slide**, where a page of the earlier layout had eleven: the six of every page (title band, rule, foot band, logo,
  title, footnote), and the first line, the tiles, the chart's panel with its title, the chart, the table's heading, the table and the
  sentences, one object each. The ceiling in `tests/acceptance/deck-client-ready.test.ts` is set to that count.
  The object ceiling of C-47 is 13 for this design (the Moderator's decision D405 of 28 Dec 2026, under the owner's delegation of screen and
  slide questions; for him to overturn).

## What does not change

The cost of the portfolio and of every holding, the ceiling, the page on the screen, the workbook, `index.html`, the reference data and the
insight engine. The slides C-48 and C-49 keep the layout of CR-0048.

## Tests

- `tests/exports/pptx/c47-cost-efficiency.test.ts`: the slide of a small portfolio by hand; one page on 1 to 140 holdings; every check shown
  failing on a seeded fault.
- `tests/integration/w281-cost-one-slide.test.ts`: the exported decks of the synthetic books, with and without a profile and with a plan:
  the tiles, the bars, the table and the first line agree with each other and with the workbook's sheet.
- Adapted, with the reason beside each: the tests of CR-0048's tables, the stage 2 page tests, and the acceptance test that seeds a wrong
  value on this slide (it named a fund that is not among the five largest fees).
- The digests of whole decks that carry this slide move with it; they are taken again once, on the tree where the pieces of 28 Dec 2026 are
  joined. Compared slide by slide and sheet by sheet with main, no other slide and no sheet of the cost pages moves.
