# CR-0054: the debt slide's chart, and one colour for each credit category

- **Asked:** the owner, 28 Dec 2026: the chart of the Debt Analytics slide cannot be read. The legend belongs at one side, with the values,
  as on his example slide; and once a category such as AAA, Sovereign or Cash has a colour, it always has that colour.
- **Status:** in review (W-278, branch `feat/deck-debt-analytics-chart`, cut from `f78edef`).
- **Follows:** CR-0038, CR-0042 and CR-0043, whose rules for this slide's chart and colours it replaces.

## The slide (C-16, and its "(Proposed)" twin, which one function draws)

| | Was | Now |
| --- | --- | --- |
| Ratings chart | a doughnut of the ratings one by one, labels in and around the ring, the legend in rows under it | a doughnut with nothing on its slices; the legend at its right, one line to a category with its share to two decimals |
| Categories | up to thirteen ratings, the small ones gathered in "Other ratings (each under 2%)" | the house rating map's groups, as section 4's "Rating groups" and the CIO debt page show them; none is gathered |
| Order | the largest first | credit quality: SOV, AAA/A1+, AA+, AA & Below, Unrated, Cash & Equivalents, Non-credit items, Other ratings |
| Colours | by a list of the ratings' places | by the category's name, from one map |
| Issuer types | not on the slide | the ten largest, as bars with their shares, from section 4's debt sectors |
| Cards | above both columns' content, on the left | at the top right, above the issuers |
| Top issuers | twenty lines | the same twenty lines |

Both charts are native PowerPoint charts with their workbook inside: a figure can be changed in PowerPoint. The legend's words are the
chart's category names, so a changed share is typed in the name too.

## The colours

One map, by the category's name: `app/src/config/credit-colours.json`, read by `app/src/views/credit-colours.ts`. The slide,
the "Rating split" chart of the additional Debt Portfolio slide (C-48) and, on screen, the bars of section 4's "Rating groups" table and the
CIO reading's rating chart read it. No chart colours a category by its place in a list.

| Category | Colour | Hex | From |
| --- | --- | --- | --- |
| Sovereign (SOV) | navy | `#1F2A38` | the example |
| AAA/A1+ | gold | `#BD9568` | the example |
| AA+ | tan | `#DBC8B2` | the example |
| AA & Below | grey-brown | `#8C7B5C` | the example |
| Unrated | dark brown | `#5C3E17` | the palette (`brown`) |
| Cash & Equivalents | light blue-grey | `#A3B5C4` | new |
| Non-credit items | steel blue | `#4B6D87` | new |
| Other ratings | light green | `#789628` | new |
| Not classified by the source | linen | `#ECE7DF` | new |

Contrast of each pair (WCAG 2 ratio). The slices also have a white line between them, and the legend is in the order of the slices.

| | AAA/A1+ | AA+ | AA & Below | Unrated | Cash | Non-credit | Other | Not classified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SOV | **5.30** | 8.93 | 3.53 | 1.49 | 6.89 | 2.65 | 4.28 | 11.80 |
| AAA/A1+ |  | **1.69** | 1.50 | 3.55 | 1.30 | 2.00 | 1.24 | 2.23 |
| AA+ |  |  | **2.53** | 5.99 | 1.30 | 3.37 | 2.09 | 1.32 |
| AA & Below |  |  |  | **2.37** | 1.95 | 1.33 | 1.21 | 3.34 |
| Unrated |  |  |  |  | **4.62** | 1.78 | 2.87 | 7.91 |
| Cash |  |  |  |  |  | **2.60** | 1.61 | 1.71 |
| Non-credit |  |  |  |  |  |  | **1.61** | 4.45 |
| Other |  |  |  |  |  |  |  | **2.76** |

Neighbours in the order are in bold: each pair is 1.5 or more, so that they are apart in a grey print too. The weakest other pairs are a little
over 1.2; two of them can stand side by side when the categories between them are missing, and then the white line and the legend's order tell them apart.

## The other charts of the deck

| Chart | Coloured by |
| --- | --- |
| C-08 asset classes and liquidity | name, from the same file, before and after |
| C-09, C-10 asset mix by member and by distributor | name (the asset class) |
| C-16 credit ratings | was a list of the ratings' places (each rating had its own colour, unless it was on no list); now name |
| C-48 "Rating split", and the same chart on screen | was one gold for every rating (on screen gold for a rating a sentence names, tan for the others), so each looked like AAA/A1+; now name |
| C-15 market caps and sectors, C-16 issuer types, C-18 fund categories | one colour for every bar, so none stands for a category |
| C-11 fund houses | one colour, and red for a house above the limit |
| C-04 market slides, C-26 two series | fixed, by the slide's design |

So two rating charts were to be put right, C-16's and C-48's, the second with its twin on screen. The colour file of the asset classes still lists one for a class "Cash"; no review has that
class, so nothing draws it, and it stays because that file is part of the current page's bundle. A test holds that no such class exists.

## What does not change

No figure and no sheet. Of the other slides only C-48's rating chart changes, in colour alone; on screen only the colour of the bars in the
"Rating groups" table and in the CIO reading's rating chart. The ratings one by one stay on
the screen and in the workbook. The current page is not touched.

## Decisions of the build, for the owner to overturn

1. The slide shows the rating groups, not each rating: AA, AA- and A lines are together in "AA & Below", as in the example and on the
   CIO debt page. That gives a fixed, short list of categories, each with a colour for good.
2. D382: the legend's lines keep the screen's figures and are never adjusted to reach 100.00%. Where the printed lines add up to 99.99% or 100.01%, the
   footnote says that each is rounded.
3. "Others" and "Miscellaneous" are headings of the source and no issuer type: they stand last in the bars and the footnote names them.
4. A category below zero (a hedge, net current assets) cannot be a slice: the ratings are then drawn as bars, each in its
   category's colour.
5. One basis on the slide, or each heading names its own. The base file gives a bond held directly no issuer type and no rating, so it cannot
   join the bars or the ring; it is in the issuer table (CR-0040). With such bonds the two charts are headed "% of debt, direct bonds left
   out", the table "direct bonds included", and the footnote says that they are in the issuer table only. Without them nothing is added.

## Open: a rating beside each issuer

The example's table has a Rating column. It is left out: the reference data keep a scheme's issuers and its ratings in two separate lists,
and nothing says which rating belongs to which issuer. The vendor's monthly file has both on the same row, so a coming monthly refresh
could keep them together. That needs a change of the extraction and of the reference data's format, for both dashboards: a request of its own.

## Tests

- `tests/unit/views/credit-colours.test.ts`: every group the engine can give has a colour, no two share one, and the contrast of every pair and
  of neighbours.
- `tests/exports/pptx/c16-analytics-debt.test.ts`: three books of different ratings read back from the chart's XML; the legend equal to
  the slices, in the fixed order, equal to the screen's and the workbook's
  figures to the printed digit and within 0.02 of 100; the bars' colours when a category is below zero; the headings with and without direct bonds; seeded faults (two slices changed about keep their colours; colours by place, a
  legend with another share, a lost line and a wrong order are found).
- `tests/acceptance/deck-client-ready.test.ts`: the same on every debt slide of eight whole decks, today's and the proposed.
- `tests/exports/pptx/cio-tables.test.ts`: the rating chart of C-48 and of the CIO reading on screen, by name in two different orders.
- Restated: the budgets of C-16 (two headings, two charts) and the tests of the labels around the ring, which is gone from this slide.
