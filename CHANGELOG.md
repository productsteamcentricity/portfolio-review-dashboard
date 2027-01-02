# Changelog

All notable changes. Dates are IST. `index.html` MD5 is recorded for every change to the product.

## [Unreleased]

### Fixed (W-341, CR-0089, new dashboard; in review: figures appear in the view of one distributor where there were none)
- **The view of one distributor has its XIRR and BMXIRR** where the base file writes the name with its ARN and the cash flow report without, and where a fund is held through two distributors
  and the report tells their transactions apart: each view pools its own, at every level. Where it does not tell them apart, the reason stays. Two distributors of one name and two ARNs are never joined.
- A holding whose fund's transactions are all under another distributor no longer counts as covered in that view (the 90% rule), and a note names it.
- After review V-297: no figure, but the reason, where the benchmark rows under a distributor do not match its fund rows, and where a holding of the fund has no distributor in the base file. A fund the client
  still holds elsewhere reads "no current holding with this distributor", not "Redeemed". After a change of distributor a view can lose a figure it had; that figure was over another's money or on part of the value.
- The whole portfolio and the clients: no figure moves. `index.html`, `data/` and the insights bundle are untouched. Record: [CR-0089](docs/change-requests/CR-0089-distributor-view-returns.md), D559; KI-600 closes.

### Changed (W-340, CR-0088, new dashboard; in review: words and names only, no figure moves)
- **One name for one fund:** the evidence of the CIO observations, section 4 and its slide, the cost lines and the slide of the sale in stages name a fund as the sentences do ("X Large Cap", not "X Large Cap Fund Growth").
- Small words made exact: "Today" on two sentences about today's portfolio where there is a plan; the slab-rate line of the plan's tax after losses; one purchase shared by two distributors; the base of the equity slide.
- A saved plan marks a client who was numbered apart from others of his name, so that loading it always says to check whose row is whose. A plan without shared names is the same file.
- `index.html`, `data/` and the insights bundle are untouched. Record: [CR-0088](docs/change-requests/CR-0088-one-fund-name.md).

### Changed (W-331, CR-0074, new dashboard; in review: the split between long and short term, and the tax, change where one purchase of a fund has no price)
- **A switch-in without a price is counted in units (the owner, 30 Dec 2026: the tax is always worked on units).** Where exactly one purchase of a fund has no price in the transactions file,
  its units are the rest of the units on file: the units held, plus the units sold, less the units of the other purchases. Before, the whole holding was worked on value at its average gain.
- **Only where the file looks complete:** the cost agrees with the invested value within 1% and the price is within a quarter of the fund's other prices and agrees with those nearest in date. Two such purchases, a sale without a price,
  a row of unknown type or a company's share: on value as before, and section 7 says why.
- Section 7, three slides and the workbook's "Tax of the plan" say in one sentence where it was done, and that the transactions file is taken as complete. All of them read the same lots.
- Every other book: no figure moves. `index.html`, `data/` and the insights bundle are untouched. Record: [CR-0074](docs/change-requests/CR-0074-units-of-a-purchase-without-a-price.md), D482; KI-601 filed.

### Fixed (W-335, CR-0078, new dashboard; in review: only a book with a PAN beside a name in a cell changes)
- **A PAN beside a client, account or scheme name is removed when the transactions file is read,** and beside a client or instrument name when the base file is read, by the rule of
  the capital gains report; each file's result says how many cells were cut. Names with a "[PAN: ...]" tag in one file only now join.
- **Two people of one name told apart by their PAN stay two clients,** numbered "(1)", "(2)"; their holdings, XIRR and tax are never added together (review V-295, D557).
  A number that the file already uses in a name is passed over. Rows with and without a PAN that are read as one client raise a Warning, and loading a saved plan of a numbered client says to check whose row is whose (V-295b).
- A book without one: nothing moves. `index.html`, `data/` and the insights bundle are untouched. Record: [CR-0078](docs/change-requests/CR-0078-pan-in-name-cells.md).

### Fixed (W-336, CR-0079, new dashboard; in review: words only, no figure moves)
- **A proposed fund that has returns on file, but whose kind no table carries, is no longer said to have no performance data:** the foot of Performance: Proposed Funds, the note of that section,
  the Rebalancing screen and the sheet Proposed Funds say "In no table of this review". A fund with no record keeps the old words. The tables for those kinds are not built.
- `index.html`, `data/` and the insights bundle are untouched. Record: [CR-0079](docs/change-requests/CR-0079-no-table-words.md).

### Fixed (W-328, CR-0087, new dashboard; in review: words, marks and notes, no figure moves)
- **Transactions that no holdings row carries are said once under the client's table,** on the screen, the Holdings slide and the client's sheet, in the current page's words with its
  amounts: a fund wholly sold, or a distributor sold out of a fund still held. No slide is added for it.
- **Rows of one fund whose transactions cannot be told apart are marked `*`,** with one note that names the fund; the sentences on such a fund no longer say "on every purchase".
- **SWOT:** "spreading market-cap risk rather than concentrating in one segment" only where no size is above half of the shares held.
- **CIO tables on the screen:** a note is printed only where a cell carries its mark, and beside the columns that have it.
- `index.html`, `data/` and the insights bundle are untouched. Record: [CR-0087](docs/change-requests/CR-0087-true-notes.md), D555.

### Fixed (W-332, CR-0071, D556, new dashboard; in review)
- **"What this plan breaks": a range the plan crosses whole is listed.** Where a class is below its lowest limit today and above its highest after the plan (or the other way round), the panel, the
  sentence of the deck and the workbook say that. Before, it was missing or called "Already broken, further out".
- The result "Broken by the plan" now reads "Taken outside by the plan". A share within 0.00005 points of its limit is judged inside or outside as the count judges it. No figure changes.

### Added (W-329, CR-0071, D556, new dashboard; in review)
- **"What this plan breaks", beside the plan in section 6, before the export:** each scheme, fund house, class, company, sector or debt issuer that is inside its limit today and that the plan takes outside, each breach the plan takes further out, and the
  closest pair of funds where the plan brings it closer by five points or more, with the figure today, the figure after the plan and the limit. What cannot be judged is said once, with its
  reason. It is stated, never advised, and holds no export back.
- **The deck says it in one sentence,** on Rebalance and Why and on Post-Rebalancing Portfolio Analytics, without a slide more; **the workbook has the same lines** at the foot of the sheet
  "Portfolio Rebalancing". One function makes them for all three.
- **The count is brought up to date:** sizes, sectors and companies of the shares held where an arbitrage fund is in the book (CR-0076), one line for a scheme held in two plans, the fund house of
  bought funds, and a line that names nothing (cash, "Others") passed over instead of leaving its row unjudged.
- Without a plan, and with a plan that breaks nothing, nothing moves. `index.html`, `data/` and the insight bundle are untouched. Record: [CR-0071](docs/change-requests/CR-0071-plan-limits.md).

### Fixed (W-326, CR-0080, new dashboard; in review: figures on screen, deck and workbook change where a client holds one fund through two distributors and a cash flow report is loaded)
- **A fund held through two distributors: each row shows the XIRR and BMXIRR of its own distributor's transactions,** by the rule of the current page. Before, both rows showed
  the fund's. Rows whose transactions cannot be told apart (no distributor in the report, a change of distributor, units that do not add up) keep the fund's figure.
- **The totals by product, category, asset class and entity count each transaction once,** as before; the transactions of a distributor that no row carries are no longer in them, as on
  the current page. The Fund IRR section keeps the fund's figure over all its distributors and names such a distributor in a note.
- Every other book: no figure moves. `index.html`, `data/` and the insight bundle are untouched. Record: [CR-0080](docs/change-requests/CR-0080-irr-join.md); KI-594 closed, KI-600 filed.

### Added (W-312, CR-0082, new dashboard's Rebalancing screen and workbook; in review: figures on the screen and in a file, merged only with the financial review's GO and the owner's yes)
- **"All now, or in stages" under the block "Tax of this plan" of section 6,** where a sale of the plan has a later date: the lines
  the slide Cost and Tax Impact prints (the value sold and the tax of each financial year, the gains by term, the tax with surcharge
  and cess, the difference), for a family each investor's tax if everything is sold now beside his tax of each year in stages, and
  the basis: the dates and how they are set, the value of a unit used for every date, next year's rates as an assumption. Where the
  adviser has set "When to sell" on a sale, the basis names the sale. The analyst sees before the export what the client's slides say.
- **The same on the sheet "Tax of the plan",** a line a figure, and behind it each sale, what it sells on each date, and every
  purchase sold on that date with its units and its term on that date; then the tax that falls to the sale in each financial year,
  in rupees. A figure the slides do not have ("NA", a tax at the slab rate) is a blank cell with the slide's word beside it, never
  a zero.
- **Nothing of it where no sale has a later date:** the block and the sheet are then as they were.
- No figure is worked anew: the lines are the plan in stages' own, printed by one function for the slide, the screen and the sheet
  (`views/plan-two-ways.ts`). Record: `docs/change-requests/CR-0082-two-ways-screen-workbook.md`.

### Changed (W-312, CR-0082, six points from the financial review of the tax join, on the slides Cost and Tax Impact and What to Sell, and When, the block of section 6 and the sheet "Tax of the plan"; in review as above)
- **Units still inside a lock-in are in no value (D539).** "Value redeemed" counts what can be sold, as the second table of the
  slide and What to Sell, and When already did: an investor reads one value in both tables and on both slides, and the sentence
  that such units are in no figure is true of every figure. On the screen and on the sheet a sale is what is sold; the units in a
  lock-in stand on a line of their own, outside every total, and a purchase among them is named "Purchase in lock-in".
- **One mark for nothing on Cost and Tax Impact:** in the second table a tax of exactly nothing reads "Nil" and another amount of
  exactly nothing "-", as in the investors' table above it; 0.00 stays for a figure that only rounds to nothing.
- **The years of the tax in stages add up by the rule of the investors:** the hundredth their roundings miss is taken by the year
  nearest to rounding the other way, not by the largest year (a tax of ₹62,400 and ₹9,490, ₹71,890 in all, reads 0.62 and 0.10
  for 0.72; before 0.63 and 0.09).
- **"Of these, at the slab rate, in no tax figure"** is the name of the line under "Short-term gains", which holds those gains
  already (before: "Gains at the slab rate, in no tax figure").
- **The text of Cost and Tax Impact gives way before the figures:** it is set a type smaller while the investors' table would
  stand under it, down to 10 pt, and above 10 pt it is no larger than that table's figures.
- **A deck without What to Sell, and When** no longer carries that slide's sentence on the value of a unit ("NAV: ..."), the name
  of a column Cost and Tax Impact does not have. The screen and the sheet keep it.

### Changed (W-325, CR-0076, current page; in review: figures on screen, deck and workbook change where an arbitrage fund is held)
- **Arbitrage funds count as cash and debt on the current page too (the owner, 1 Jan 2027: "Yes, both pages").** Their hedged shares and their cash are one line, "Cash & Equivalents", inside the
  100% of the equity analytics; their debt papers alone are in the debt analytics; they are in no overlap; Current vs Sample counts them as debt. What is judged on a size, a sector or a
  company (Observations, SWOT, the IPS rows, the CIO pages) is measured on the shares held, and says so. Same split, figures and sentences as the new dashboard.
- A book without an arbitrage fund: no figure and no slide moves. `data/` is untouched. The insights bundle is rebuilt (`insights-7009ea07.js`); the new dashboard does not use it.
- `index.html` MD5 33324B7BF4326593BFC7B7B91CFCF910 -> 2B239024D4F0EF95BD60DD9F8C8787CF, 16,031,275 -> 16,057,715 bytes. Record: [CR-0076](docs/change-requests/CR-0076-arbitrage-as-cash.md).

### Changed (W-324, CR-0086, current page; in review)
- **One symbol for notes, the asterisk (the owner, 31 Dec 2026), on the current page too:** its screens, slides and sheets lose the daggers, the section sign, (w), (a), (c) and the doubled
  asterisks. A mark is `*`, once, straight after the figure or the name, and its note says in words which rows it is about.
- **XIRR by category** under each client's holdings table, on the screen and in the workbook, on the same rule as the new dashboard. No slide.
- No figure moves; `data/` is untouched. `index.html` MD5 CD6D2978117BA28A6298A5DFC640BF38 -> 33324B7BF4326593BFC7B7B91CFCF910, 16,026,696 -> 16,031,275 bytes.
  Record: [CR-0086](docs/change-requests/CR-0086-one-asterisk-and-category-xirr.md).

### Changed (W-323, CR-0086, new dashboard; in review)
- **One symbol for notes, the asterisk (the owner, 31 Dec 2026).** On every screen, slide and sheet the only mark that points to a note is `*`, once, straight after
  the figure or the name; each note opens with it and says in words which rows, funds or columns it is about. Gone are the daggers, the section sign, (w), the letters
  a, c, d, p and s, the letters in square brackets of the CIO pages and the doubled asterisks of the tax pages. In the workbook a client's Marker column is "Note",
  in words.
- **XIRR by category:** under each client's holdings table, on the screen and in the workbook, a line for each category of the base file with its market value, XIRR and
  BMXIRR, on the rule of the other total rows: the pooled transactions with a cash flow report, else the average weighted by market value. No slide.
- No figure moves. `index.html` and `data/` are untouched. Record: [CR-0086](docs/change-requests/CR-0086-one-asterisk-and-category-xirr.md).

### Changed (W-304, CR-0076, new dashboard; in review: figures on screen, deck and workbook change, merged only with the financial review's GO)
- **An arbitrage fund counts as cash and debt, on the owner's rule of 30 Dec 2026.** Its shares and its cash are one line, "Cash & Equivalents", inside the 100% of the
  equity analytics (market caps and sectors); its debt papers and debt funds alone are in the debt analytics. Its shares are no size of company, no sector, no
  company of the top list and no stock of the counts. It has no net equity in the allocation by look-through, also where its shares are more than its futures.
- **It is in no overlap:** not in the matrix, the pairs, the average, the slide, the workbook or the overlap after a plan. The sentence on how a hybrid fund is measured
  loses the word "arbitrage", in every book.
- **Said where it counts:** under the equity tables and on C-15, "Arbitrage funds: their hedged shares and cash are shown as cash; the rest is in debt."; under "Debt and cash" of
  the allocation, "of which cash in arbitrage funds"; under the impact of a plan, whose cash its line is; C-15 draws the cash as a last column and a last bar, in dark grey.
- **What is judged is the shares held.** A sentence on a size, a sector or one company (the Observations, the Snapshot and its strip, the glance, the SWOT, the CIO pages) reads the shares
  without that cash, now and after a plan, and says "of the shares held". So do the IPS rows on market caps, the largest sector and the largest stock, and a line under the table says it. Where
  only that cash is left, no such figure and nothing is said of it. The largest issuer and the ratings follow the debt analytics; the allocation rows and the cash row stay as ruled on 22 Dec
  2026. The average yield and duration stay as they were.
- **Current vs Sample Portfolio (the tab and C-26) counts all of an arbitrage fund as debt**, as the IPS rows do, and the expected return and the values follow. One line says so where such a fund is
  in a column. For arbitrage funds only this replaces the ruling OD-30 (a) of 19 Oct 2026.
- **The CIO pages and the AI Analyst read the fund the same way:** the economic look-through has the cash on a line of its own above the total of the sectors, "net of hedges" is said only where
  another hybrid fund hedges, and the AI Analyst marks the overlap of such a fund "left out", with the rule as its reason.
- A record that cannot be split counts as before and is named with the reason. Every other hybrid fund, the tax class and the current dashboard with its bundle are unchanged.
- **Joined to the deck update (W-321):** its cards on the sizes and on the largest sector name the cash of arbitrage funds and judge the shares held; C-12, C-16 and the slide picker say it as the pages do.
  Record: [CR-0076](docs/change-requests/CR-0076-arbitrage-as-cash.md).

### Fixed (W-319, KI-599, new dashboard; in review)
- **A product written out is what it says:** "Portfolio Management Services", "Alternative Investment Fund" and "Specialised Investment Fund" (singular or plural, "Specialized" too) are a PMS, an AIF and
  a SIF. They were looked up among the mutual funds, so such a holding stood without its own returns, look-through and tax class. The current dashboard keeps its rule.
- **An AIF written out is close-ended** in the liquidity of the portfolio, as "AIF" is (W-320); it was counted as open-ended where the file gives no liquidity label.
- **Loading a saved plan** says when a tax entry on the screen that the plan does not replace stays, and that it counts in the plan's tax where that investor sells (W-320, W-322, CR-0073).
- **Portfolio Holdings** keeps the date it is as on in its foot before the sentence on units sold earlier (W-320, CR-0072).
- IPS Compliance, where one category target alone was changed: the foot says "the category target for large cap funds", so that no one takes it for the row "Large Cap". The longest name with a range drops the word "category" and "funds", so that no amount and no line on government paper is left out (W-320).

### Added (W-303, CR-0075, new dashboard, section 1 and the Downloads panel; in review)
- **A fund name the app cannot match:** the import report offers the nearest name of the app's own lists beside it, at most three, with the word
  that differs ("The file says "Stategy", the list "Strategy"."), and a button "Use this fund". Nothing is matched without the click, and it can be
  taken back. Near means one slip in one word: never another plan, index, year, series or theme.
- **A name whose slip leaves it with another fund of the house** is listed apart, "Matched, but the spelling points to another fund", with the same
  button; the match stays until the click.
- A confirmed name has the list's spelling everywhere, in the transactions file and the capital gains report too: the review is the one of a file that spells the name right. The
  import report says that the analyst confirmed it.
- **Beside the downloads** a quiet block names each fund still unmatched, whatever its size, its share of the portfolio and what the deck has nothing
  to show of for it; a second one, only when there is such a fund, a fund whose spelling points to another one than the deck has the figures of. They
  hold up no download.
- The owner's matching rule, the deck's slides and the current dashboard are unchanged. Not done: a confirmed name kept for later reviews.
  Record: [CR-0075](docs/change-requests/CR-0075-fund-name-not-matched.md).

### Changed (W-300, CR-0072, new dashboard: slides, workbook and screen; in review)
- **Portfolio Holdings: "Total Gain/Loss" is headed "Unrealised Gain/Loss"** on the slide, the screen and in the workbook's client sheets. The figure is as it was:
  market value less the amount invested in the units still held. The foot says that the file's XIRR also counts units sold earlier, so the two can differ in sign.
- **A fund's folios stand together,** at two distributors or in two plans too: the funds of a product are in the order of their whole value, a fund's holdings
  next to each other, and a page of the slide does not end inside a fund of up to eight rows unless that takes a slide more.
- **Contributors and Laggards: one line for a fund** across its folios and plans. Where they have one XIRR together, the contribution is the allocation times
  that XIRR, as the row prints it, no longer the sum of the folios at their own.
- **Every laggard is ranked on one basis,** named in the title, the last column and the foot: XIRR less benchmark XIRR, both since purchase; over three years
  only where the lines with both hold less than half of the value that can be ranked. A one-year return ranks nothing. Folios with no one XIRR are
  ranked by their own gaps, weighted by market value.
- **A laggard that is a contributor too says why** under its name; a line that adds nothing, or takes away, is no contributor. A long name is measured in the bold
  it prints in, so the table keeps clear of its foot.
- **The download panel says what a transactions file would add** while the review has none: one quiet line; no download waits for it.
- Not done: a total gain that counts units sold. The current dashboard and its bundle are unchanged. Record: [CR-0072](docs/change-requests/CR-0072-holdings-one-basis.md).

### Changed (W-295, CR-0068, new dashboard: the deck, the workbook and the screen; in review)
- **Portfolio Cost** (section 9 and C-25): a line stands under its own class whether its fee is known or not, so a class has the value the asset allocation gives; a
  fee that is not on record is "Not given", and the total's label says how much of the value the cost covers. No cost, coverage, ratio or contribution moves.
- **"Not classified"** is the word for a holding of no known class wherever a class is printed; the asset allocation said "Unknown". Where it is the largest part, the sentences rank
  the classes without it.
- **IPS Compliance** (C-12 and section 2) says how to read government paper above the limit for one issuer (the figure and the breach stay), that a REIT or an InvIT held by a
  fund counts with the fund, and that the credit ratings leave out the bonds held directly that have no rating on file. On the slide the amounts that are on no row stand before them, and the note on
  the bands the analyst changed names these bands alone: the title already says "adjusted by the analyst".
- **Debt Analytics** says why the issuer shares and the shares by rating of one issuer can differ. Record: [CR-0068](docs/change-requests/CR-0068-small-truths.md).

### Fixed (W-305, the join of the deck's pieces, CR-0065, CR-0064 and CR-0077; new dashboard's deck and workbook; in review)
- **A scheme moved to its own Direct plan is the same fund.** Portfolio Analytics after the plan says so beside the weighted
  three-year return, and the workbook's Rebalancing Analytics among its notes: "A scheme moved to its own Direct plan is the same
  fund: its return differs only by the plan's cost." Before, the higher return of such a plan read as if better funds had been
  bought. Where the plan is nothing but switches of plan, the averages are no longer said to move "with the mix as well as with
  the funds". No figure changes. Record: [CR-0077](docs/change-requests/CR-0077-returns-of-a-bought-direct-plan.md), section 7.
- **A fund of funds keeps its name.** A fund written "X Gold ETF Fund of Fund - Growth" was printed "X Gold ETF Fund of" on Portfolio
  Analytics and in the sentences: the word "Fund" at the end of a name is taken off, and here it is the scheme's own. It stays now
  where "of" stands before it. No name of the fund lists is printed otherwise than before, and no scheme key changes (0 of 15,688
  names). The key of that spelling is a known gap: KI-598. Record: [CR-0064](docs/change-requests/CR-0064-scheme-and-house.md), section 9.
- **One name for one fund in the deck's sentences.** A sentence of the Review Snapshot, the Portfolio Observations, the plan or
  Portfolio Analytics names a fund as its line in Portfolio Analytics does, without its plan and option. Before, a Direct plan
  held read "X Fund(G)" in a sentence beside "X" in the table, and a fund of the platform's holdings report "X Fund Growth". No
  figure changes. Record: [CR-0064](docs/change-requests/CR-0064-scheme-and-house.md), section 8.
- **A table's header keeps room at the end of its lines.** A header line that filled its cell could be drawn one line lower by the
  program that opens the deck, and the whole table then stood lower than planned. Every table the deck fits is now fitted a second
  time with 0.75 pt, or 0.6% of the line where that is more, free at the end of every header line, and that fit stands where it
  takes no smaller type, no page more, no row more on two lines and no more height; elsewhere the table is as before. On the decks
  of the test books 60 of 78 such tables are mended (the Consolidated Holding Sheet, the performance sheet, the categories of
  Portfolio Analytics) and no deck has a slide more. No figure changes. The body cells of the other tables: KI-597. Record:
  [CR-0065](docs/change-requests/CR-0065-deck-fewer-slides-part-2.md), section 9.
- **Portfolio Analytics is not printed as a page of dashes.** For a client who holds no mutual fund and of whom no other figure of
  the page is known (portfolio services only, a bond only), the page had one tile, "0 Mutual funds held", over tables of dashes,
  before a plan and in a review without one. It is left out now, and the slide picker says why: "No mutual fund is held and none of
  this slide's figures is known". Where such a client buys a known fund, the page after the plan stands, alone.
- **No heading over nothing.** Where Portfolio Analytics has no paragraph, the gold heading of the paragraphs is not drawn and its
  room goes to the tables.
- **"24 of 32 lines, continued on the next slide".** The line under a fund table that goes on names what it counts: a line is a
  mutual fund or a product of other holdings, so the number could differ from "28 Mutual funds held" beside it. Record: CR-0065,
  section 10.

### Fixed (W-292, CR-0065, new dashboard's deck; in review)
- **A plan into a fund typed in by name no longer stops the deck.** Where nothing of Post-Rebalancing Portfolio Analytics is known
  after such a plan (the number of mutual funds is not on record and no fund held has a weighted figure), the slide is left out and
  the slide picker says why: "None of this slide's figures is known after the plan". Before, no deck was made ("C-54:post: no
  figure to show"). The page is drawn without its strip of tiles where no tile's figure is known, and a strip given no tile draws
  nothing. No figure changes. Record: [CR-0065](docs/change-requests/CR-0065-deck-fewer-slides-part-2.md), section 6.
- **The Rebalancing Holding Sheet no longer covers its footnote.** Its names stand indented in the second column and are now
  measured so. A name that filled its column was planned on one line and took two, and the table then ran over "Amounts in ...";
  seen at 16 and 17 rows, proven at 14 to 20. And no line of the sheet fills its cell: at 14 pt the head "% Allocation after the
  plan" was planned on three lines with nothing to spare and drawn on four, and a long name had 0.75 pt to spare whatever its
  length; every line now keeps 0.75 pt free, or 0.6% of its own width where that is more. Every other table is laid out as
  before. Record: CR-0065, section 7.

### Changed (W-292, CR-0065, new dashboard's deck and slide picker; in review)
- **Pre- and Post-Rebalancing Portfolio Analytics take one slide each** up to about 29 funds (28 with a Screener score; 25 before): the tiles, the
  categories, every fund and the paragraphs on one page, in the arrangement that holds them at the floor for a table (9 pt type). With more funds the
  first slide keeps as many as fit and a further slide has only the rows left. Each of the two takes the slides its own funds need.
- **The market update has six slides for the month's eight:** the two Commodity charts stand one above the other on one slide, and the two Recent
  Market Updates slides share one. Equity Update keeps its two slides.
- **Each section divider has a tick in the slide picker,** on by default: unticked, that divider is left out of the selected slides. All five dividers
  are in a deck as before.
- **A single paragraph under a full table has its room** (Portfolio Analytics, Rebalance and Why): its height was measured as none.
- **After the review, five things the reader sees:** the row of an unticked section divider says "Left out of the selected slides"; a fund
  table of Portfolio Analytics that goes on to a further slide says so under it ("23 of 30 lines, continued on the next slide"); the figures of the
  tiles stand level where the tiles stand over the categories alone; all ten bullets of Recent Market Updates have one size (11 pt this month;
  9.5 and 12 pt before); section 8 says that two slides with the same title share one slide in the deck. Record: CR-0065, section 8.
  No figure, row or sentence of a slide changes; the line under a fund table that goes on is the one new line of words. Record, with the
  measures and what is not done: [CR-0065](docs/change-requests/CR-0065-deck-fewer-slides-part-2.md).

### Changed (W-318, CR-0085, new dashboard; in review)
- **The new dashboard follows the current one:** with only the base file loaded, the asset class, product and Grand Total rows of each client's holdings show the
  file's XIRR and BMXIRR averaged by market value, marked (w), on the screen, the slide and the workbook, where they were NA. With a cash flow report they stay
  calculated from the transactions; the average stands, marked and with the reason, only where these give no figure. The two dashboards agree on every
  figure, mark and share.
- **One note corrected on both dashboards:** where a row's XIRR is calculated on part of its value and its BMXIRR is an average, the note gives that share for
  the XIRR alone ("Grand Total XIRR on 95% of its value"). The workbook of the new dashboard names no basis for a row
  of several holdings with no figure. On the slide the dagger of a figure calculated on part of a row's value always has its sentence, a shorter one where the shares have
  no room (it was left out there, mark and all); a slide with many notes has the caption and the notes in fewer words, so a figure on part of a value
  keeps its mark. No figure moves.
- Unchanged: each holding's row, the Fund IRR pages, the AI Analyst and every sentence that ranks asset classes by XIRR. The page: MD5
  `9E096F5E8906E585D012B844BE1F48D5` -> `CD6D2978117BA28A6298A5DFC640BF38` (the note only); `data/` is untouched. Record: [CR-0085](docs/change-requests/CR-0085-weighted-base-xirr.md).

### Changed (W-316, CR-0085, current dashboard; in review)
- **With only the base file loaded, the asset class, product and Grand Total rows show an XIRR and a BMXIRR again,** the base file's own averaged by
  market value, as before CR-0028, marked (w), with a note in plain words and, where a holding has no figure, the share of the value it stands on. NA
  only where no holding on the row has a figure.
- **With a cash flow report they stay calculated from the transactions.** A row these give no figure (cover under 90%, no rate) shows the average too, marked,
  with the reason. Each holding's row, the Fund IRR page and the sentences that rank asset classes are unchanged.
- The page: MD5 `032A03703F1DD07E1A6DBCC7EE4C998E` -> `9E096F5E8906E585D012B844BE1F48D5`; `data/` is untouched. Record:
  [CR-0085](docs/change-requests/CR-0085-weighted-base-xirr.md).

### Fixed (W-310, CR-0080, current dashboard; in review)
- **With a cash flow report loaded, each holding shows the XIRR of its own transactions.** A holding joins an instrument of the report by its whole name, or by
  the same words with the same stated plan and option; the Growth and the IDCW option of a scheme are two instruments. It is the join of the
  new dashboard. A holding that joins nothing keeps the base file's figure. The totals, the Fund IRR page, the observations, the CIO pages and the AI
  Analyst follow.
- **One fund through two distributors: each row its own XIRR,** where every distributor of the fund is a whole account: its units bought less sold are
  those of its Closing row, and none moved from one distributor to another. A change of distributor is no sale: after one, and wherever units
  cannot be told, the rows share the fund's figure, as before. A line of the Fund IRR page stays the fund's own figure. Transactions of a
  distributor that no row carries are in no row and are counted in the note.
- **The status line names a holding whose XIRR from the report is more than 1 point outside the base file's,** with both figures, five names at most; two files
  more than 31 days apart are not compared, and it says so. On the screen only.
- **A report removed or replaced:** the holdings go back to the base file's figures.
- The insight bundle is built again (a holding's figures off its row). The page: MD5 `6E3F2D2E4B9BB6835962E9817FBC9051` ->
  `A1F3DCA7D20B5CC9C9F7363CFFBF7FB9`; `data/` is untouched. Record: [CR-0080](docs/change-requests/CR-0080-irr-join.md).

### Added (W-293, CR-0066, new dashboard's Rebalancing screen, workbook and Taxation tab; in review: a calculation on the screen and in a file, merged only with the financial review's GO and the owner's yes)
- **"Tax of this plan", a block under the plan's table of section 6:** what the slide Cost and Tax Impact shows, for each investor and
  the family (the same table, cell for cell, and the same sentences on how the estimate is made and what it leaves out), and one click
  away the back calculation in units: every sale with the units sold and the value of a unit, and under it every purchase the units
  are taken from, oldest first (bought on, units, cost and value of a unit, cost, value, gain, term, tax class). Where there is no
  figure, one line says what to load. The tax is worked once for a plan and an entry, not at each draw of the screen.
- **A surcharge rate entered below the one the plan's own gains reach is said so (D519):** under the box, in the block of section 6
  and in section 7: "Below the 10% that the gains of this plan reach on their own: the tax may be higher." Only where it is so; the
  rate is used as entered; the client's slide does not carry the line.
- **A sheet "Tax of the plan" in the With Rebalancing workbook** whose plan sells something: each investor's figures in rupees with
  the slide's own figure beside each, the gains by tax class before and after the set-off, every sale with its parts by term and its
  purchase lots, what is not included with the reason, and how the estimate is made. The rows add up to the slide's figures. With no
  figure the workbook has no such sheet and Read Me and Controls says why.
- **The surcharge rate of an investor can be entered** (in the block, and beside the slab rate in section 7; empty by default): the
  plan's tax then takes that rate in place of the band its own gains reach, never above the cap on capital gains, and the slide, the
  block and the sheet say which was used. Nothing entered: every figure is as before.
- **The table adds up as printed with no wrong figure for an investor:** where the investors' rounded figures miss their total, the
  miss is spread, one hundredth of a lakh a row, over the rows nearest to rounding the other way, and the total keeps its own figure
  (before, the whole miss stood on one row: in a family of eight alike investors one read 0.79 beside seven at 0.83). The slide, the
  block and the sheet print the same figures.
- **The notes are shorter and name each fund once:** a fund several investors sell is named once with their number ("... (8 investors,
  ₹5.60 L)"), not once an investor, and one sentence names the holdings worked on value, each reason with its own. On the test family
  the notes of four and of eight investors are drawn at a larger type, and twelve investors fit on one slide where they took two.
- **True causes, and no contradiction** (the financial review's follow-ups): a holding left out for a folio with no units in the
  portfolio file is said to be left out for that, not for its transactions; a sale whose amount comes to no unit sells nothing, and
  its investor stands under his own name with gains of nothing and a tax of nil (before: under "Client" with "NA", and "not assessed"
  beside "no tax arises"); the slide picker says under Cost and Tax Impact, before the download, where a deck without that slide
  would print no figure of the tax.
- **Whole units and large units, as the plan has them** (D487, with CR-0070): the tax takes the units of each sale from the plan and
  does not work them out again. Where the plan sells what trades on an exchange, the note says "to the nearest 0.001 unit, or whole
  unit for what trades on an exchange". A holding the plan keeps in rupees because 0.001 of its unit is worth more than ₹100 is
  worked on value under that reason, on the slide, in the block and in the sheet: "no units on file" is not said of it, and its split
  between long and short term is not called approximate (its purchases are known in units).
- The result kept for a plan knows the plan by its units too: the same amounts in other units are worked anew.
- **The tax group joined on this branch (with CR-0067 and CR-0070).** Where a sale of the plan has a later date, Cost and Tax Impact
  can carry a second table, "All now, or in stages": the value sold and the tax of each financial year, the gains by term, the tax
  with surcharge and cess and the difference, each figure the plan in stages' own; a figure that is not known reads "NA", never
  "Nil". In a deck that also holds What to Sell, and When it stands only where it adds no slide (D529: a family of 8 or 12 investors
  with the longest notes keeps its one slide, without it), and nothing points to the other slide; in a deck without that slide it
  always stands, with that slide's words on the dates and the tax. The text keeps every paragraph. The block of section 6 and the
  sheet show nothing of the stages yet (a piece of its own).
  A surcharge rate entered once moves the plan's tax and the same sales in stages alike: both slides, the block and the sheet (one
  mapping of the analyst's entries). What to Sell, and When rounds its investors as Cost and Tax Impact does, so an investor reads
  one value on both slides. A purchase in whole units asks nothing of the tax: only sales are taxed, and a test proves it on a plan
  that sells an exchange-traded fund and buys a share. The slide picker follows the plan at once after an edit of it.
- The slide, the sheet and the block read one view-model; a test builds one plan and compares the three. The line the Review Snapshot
  can print of the figure is prepared and not drawn yet. The current dashboard and its bundle are unchanged. Record:
  [CR-0066](docs/change-requests/CR-0066-plan-tax-screen-workbook.md).

### Added (W-294, CR-0067, new dashboard's deck; in review: a calculation on the deck, merged only with the financial review's GO and the owner's yes)
- **What to Sell, and When, one slide straight after Cost and Tax Impact,** in a With Rebalancing deck whose plan has a tax figure: each sale
  in units to three decimals (whole units of what trades on an exchange), with its NAV and value, on the first of at most three dates on which
  the units are long term (the review's date, a few days before 31 March, a day of the next financial year), the oldest units first; its gain,
  its tax by financial year, and the reason. Units at a loss, and units no date makes long term, do not wait. "When to sell" in a sale's row of
  the plan stands above this. Where no sale has a later date the slide is not in the default deck, for its tax is on Cost and Tax Impact: the
  slide picker says so, and the slide can be ticked there (KI-590).
- **Under the table** the tax if everything is sold now stands beside the tax on these dates, also where the dates cost more, with the
  value that waits for it. The next financial year is at this year's rates and without an exemption until its rules are confirmed; the
  slide says so. A surcharge rate entered for an investor holds both ways, so no part of that investor's difference is called uncertain. Where
  this slide alone gives the tax, it gives its basis and Rebalance and Why points to it.
- **What is compared, and what is not certain:** gains at the slab rate have no tax figure and are in neither total; where they are at that rate
  now and long term on a date, their amount and their tax there are named apart, and where every gain is, the two ways are not compared. The
  part of the difference that is surcharge alone is given in rupees, as not certain.
- Not done: a loss booked and bought back, stamp duty, gains already booked, a loss carried into the next
  year. The current dashboard and its bundle are unchanged. Record: [CR-0067](docs/change-requests/CR-0067-plan-in-stages.md).

### Changed (W-298, CR-0070, new dashboard; in review: a calculation, merged only with the financial review's GO and the owner's yes)
- **The rebalancing plan is typed as an amount or a percentage, either one, for every action,** a new addition included. The two boxes stand side
  by side; the other one fills itself at every key; the one typed last counts and is marked; and each percentage box says what it is of: "% of
  this holding", "% of the money released", "% of the portfolio". "25%" is read as 25.
- **Behind it the plan is worked in units:** what is typed for a sale becomes units at once (to 0.001, never more than held; a whole exit is
  every unit on file) and its money is the value of those units. A purchase keeps its amount and has its units. A plan that nets to zero as
  typed nets to zero. A holding without units on file is worked in rupees, as before. The tax of a plan takes the plan's own units.
- **What trades on an exchange is sold and bought in whole units** (shares, ETFs, bonds, REITs and InvITs, by product class): a part sale is the
  nearest whole unit, a purchase the whole units its amount pays for, and both are worth those units; what buys no whole unit is
  said once, past ₹100, as cash as far as the plan leaves any. A sale or a purchase that comes to no unit is refused at its row, with what one unit is worth. A holding of which 0.001 unit is worth more than ₹100, such as a PMS given
  as one unit, is worked in rupees. Where whole units bring another sum than the proposed funds take, the row, the plan's line, the deck
  and the workbook say by how much, and one click at the fund mends it.
- **The units are shown,** small and read only, under each amount of the plan, and in the workbook's Portfolio Rebalancing sheet (held, value per
  unit, sold, bought, left), where every amount and total now has all its digits and each percentage is that of the amount beside it. The deck's
  Portfolio Actions stays in amounts.
- **"When to sell"** on an Exit and a Partial Rebalance: as soon as long term, now, in March once long term, or next financial year. It moves no
  figure; it is kept for the plan in stages.
- **With Rebalancing is not offered while a Partial Rebalance or a proposed fund has no amount yet;** the check names them.
- **The AI Analyst's draft makes no cut and no purchase that comes to no unit:** the holding stays, the draft's figures leave it out, and its
  panel says so once. A cut that it places whole nets to zero in the plan too.
- The current dashboard is unchanged. Record: [CR-0070](docs/change-requests/CR-0070-plan-in-units.md).

### Added (W-301, CR-0073, new dashboard; in review)
- **"Save plan" and "Load plan" in Rebalancing.** The page keeps client data in its memory only, so a reload, or a newer version of the page,
  loses the plan. It can now be saved to a small file on the analyst's own computer, on the click, and loaded onto the same family again: every
  row as it was typed, with "When to sell", the proposed funds and the rationale, the risk profile, the cash tick and the tax entries typed
  for a client (slab rate, exemption already used, surcharge rate). A row finds its holdings by
  client, fund, product and distributor, never by its place; what is no longer there is named, row by row, and left out. A plan on the
  screen is replaced only after a question. The file names clients and holds no folio and no PAN; nothing goes to the browser's storage.
- The plan's table keeps to a screen of 1280 px with a new addition in it: the list of clients in a row is narrower, and a longer name stands
  whole under it. Under the amount of a holding that is worked in rupees, such as a PMS, it now says so: "no units on file: worked in rupees".
- No figure, slide or sheet changes. The current dashboard is unchanged. Record: [CR-0073](docs/change-requests/CR-0073-save-the-plan.md).

### Added (W-289, CR-0063, new dashboard's deck; in review: a calculation on the deck, merged only with the financial review's GO and the owner's yes)
- **Cost and Tax Impact, one slide straight after Portfolio Actions,** in a With Rebalancing deck whose plan sells a holding with purchase lots on
  file: for each investor and the family, in ₹ Lakh, the value redeemed, the long- and short-term gains, the losses set off, the exemption
  applied, the gains at the slab rate (not in the tax), the tax before surcharge and cess, and the tax with them. Under the table: how the
  estimate is made (oldest units first, the date of the values, the rates, the exemption taken as used, the slab rate) and what it leaves out
  (holdings named with their sale value, exit load, gains already booked, marginal relief; every investor a resident individual).
- **Surcharge** is the rate of the band the gains of the plan reach on their own, other income counted as nil, never above the 15% cap on
  capital gains; cess 4%. The bands are in the tax rule file with their source.
- **Portfolio Actions** prints the estimate in its footnote in place of "Tax and exit load: not assessed."; without the transactions file it
  says that the file is not loaded; a plan that sells nothing says that no tax arises. **Rebalance and Why** no longer says that the tax is
  not assessed in a deck that gives it. Exit load stays "not assessed".
- **Worked on the number of units** (the owner's rule of 30 Dec 2026): the plan's amount of each sale is read as units at the value of one unit
  (to 0.001 unit, never more than held; `engine/plan-units.ts`) and the units are taken from the oldest lots first. The slide and Portfolio
  Actions say so. A holding whose lots are kept in rupees is worked on value and named under its reason: no units on file, or a purchase
  without a price in the transactions file (a switch-in, as a rule); with the slide left out the short basis counts such holdings.
- **No paragraph of the slide's text is ever left off:** the text stands under the table while it has room there, at a smaller type
  (down to 9 pt) before a slide is added; where it has none, the table keeps its slide whole and the text follows on a slide of its own.
  "Not included" is said first. A test holds it for families of 1 to 16 investors with the text at its longest.
- **The figure never stands without its basis:** with the slide left out, Portfolio Actions prints the basis in short beside the figure, or
  no figure where it has no room. Everything the estimate leaves out is named in both places. Lots bought before 1 Feb 2018: the slide says
  that the tax on them may be overstated. A valuation date from 1 Apr 2027, whose rules are not confirmed, has no tax of a plan.
- Not done: a staged plan over two tax years, a harvest with a buy-back, gains already realised, the figure on the Review Snapshot, the
  screen and the workbook. The current dashboard and its bundle are unchanged. Record: [CR-0063](docs/change-requests/CR-0063-deck-tax-impact.md).

### Changed (W-311, CR-0081, both dashboards; in review)
- **The "Centricity Global Private Client" logo has the lettering of the company's own slides** on both dashboards and in every deck: the
  tagline in the script of the slides, in its own place over the foot of the word. Colours as before (white or black, the tagline gold);
  the other two logos are the same files. It is a picture made from two masks of the company's artwork, never a font.
- **Size:** the picture is wider for its height, so it is 2.6 in wide on the title bands (the word "Centricity" at 98% of its size), clear of
  every title, as large on the current page's dividers, and 6.94 in wide on the new dashboard's logo page.
- `index.html` MD5 `A1F3DCA7D20B5CC9C9F7363CFFBF7FB9` -> `032A03703F1DD07E1A6DBCC7EE4C998E`, 16,022,792 bytes (+41,748). Record:
  [CR-0081](docs/change-requests/CR-0081-gpc-lettering.md).

### Changed (W-288, CR-0062, new dashboard's deck and logo chooser; in review)
- **Every deck opens with a logo page:** the logo chosen in section 1, alone, centred on a white page, before the cover. It can be unticked in the
  slide picker; a preview build's marker is on every slide but that one; a deck without a logo has no such page.
- **Section dividers: the logo stands on the white ground,** in its dark form at the cover's place, with no black plate behind it; the thin line starts
  under it. The content slides are as they were. An uploaded logo with a solid background is placed as it is, and the chooser says what that shows on
  the black title bars.
- **Fewer slides:** the tables of Performance: Proposed Funds stand on one slide whenever they fit at the floor for a table (9 pt type, a point above
  and below a line); the Performance Sheet, a client's Portfolio Holdings and Portfolio Actions by the same rule. No figure and no row changes.
  Record, with the slide counts before and after and the pairs left as they are: [CR-0062](docs/change-requests/CR-0062-deck-logo-page-and-fewer-slides.md).
- **After its review:** the slide picker says "Every slide but the logo page carries ..."; the line under an uploaded logo is also shown for a 32-bit
  PNG with a painted ground (the picture's corner pixels are read) and names the white pages where the ground is not white; two slides of Performance:
  Proposed Funds carry "(1/2)" and "(2/2)"; tables that share a slide have one width for their first column.

### Added (W-297, CR-0069, new dashboard; in review: a calculation on the screen, on the deck and in the workbook)

- **Section 1 has a place for the capital gains report,** beside the transactions (IRR) file: read, preview, accept, replace, remove, and the blank template. It
  says how many sales it holds, for whom, in which financial years, what was left out and why, and whether the rows add up to the report's own totals. The report stays in the
  browser's memory; a PAN in it is removed as it is read. A PAN in the name of any of the family's files (base file, transactions file, statement, bonds file) is removed too,
  before the page keeps the name.
- **Section 7, "Check of the year's sales":** each sale of the report against the transactions file, units first and then the amount, with one line that answers, the differences
  first, and the reason where a sale is in one file only. A sale that stands in the two files under two dates or, a fund or its house renamed, under two names is pointed out on both rows
  ("perhaps this one"). Without the transactions file: the year's sales of the report with totals per scheme.
- **Section 7, "Gains already realised in the year":** gains and losses by term, the exemption used and left, and the indicative tax for each investor, with the slab
  rate and the surcharge rate asked for in place and never assumed. The harvest table starts from the exemption the report leaves. Without a report one line says where to load it;
  with one, two links at the top of the section lead to its two blocks, the second with the number of sales that do not agree, and a link beside the accepted report leads to the section.
- **The report counts in the tax of every sale still to come this year:** the harvest and its slide, Cost and Tax Impact with its two ways, the block and the sheet of the
  plan's tax, the sentence under Portfolio Actions, and What to Sell, and When. Three things of it, for the same investor and this tax year alone, each said where it counts:
  the exemption already used, a loss left after its own set-off (set off before the exemption), and for the surcharge band the size of the gains already realised. Where the plan
  takes those gains to a higher band, the slide says how much more tax that is on them, outside its own figure; where their tax is not known whole, it says so without an amount. A surcharge
  rate typed for an investor is one entry in section 6, in the harvest table and beside the realised gains.
- **Workbook:** the sheet Tax and Transactions, and the report in the Source Register, the Read Me and the Audit Log. Without a report no figure changes, in the page, the deck or the workbook.
- **Words put right, with and without a report:** section 7 says what each entry of the analyst serves (the slab rate and the exemption the harvest and the tax of the plan, the surcharge rate the
  tax of the plan); What to Sell, and When says that marginal relief is not applied, wherever a surcharge is in its figures, and so do section 7 and the sheet Tax and Transactions; a plan whose own gains at the slab rate take
  those already realised past 2 crore says that their surcharge can rise, without an amount; "Total Gain/Loss" reads "Unrealised Gain/Loss" on the Taxation slide and its tile in section 7; a reason why no exemption is applied is said once, with the names it holds for.
  Record: [CR-0069](docs/change-requests/CR-0069-capital-gains-report.md).

### Fixed (W-282, CR-0056, both dashboards; in review)
- **A fund on several rows of the base file has its XIRR and BMXIRR with no IRR file.** Computed from the rows themselves (purchase dates, invested
  and market values), never averaged, and only where every row's own XIRR is reproduced to 0.05 percentage points; else the rows are listed one
  by one with the file's figures. The date is the file's Valuation Date, else the one its rows imply, else the as-on date, and is
  printed beside the figure. A holding wholly under one year follows the file's own rows of that age: its absolute return, marked (a), or its
  annualised XIRR, marked (c). The family's Fund IRR line of a fund two clients hold: the same. An IRR file still comes first.
- **Current dashboard: a percent-formatted XIRR cell (12.5% typed into Excel) is read as 12.5%,** not 0.125% (KI-005, in part).
- Asset, product and Grand Total rows stay NA without an IRR file. Record: [CR-0056](docs/change-requests/CR-0056-base-file-irr.md).

### Changed (W-274, CR-0049, new dashboard: the deck's text pages; in review)
- **No text page is left 30% blank or more** under its last line: the Review Snapshot, the earlier Observations, and the tables of short decks (overlap,
  fund overview, fund analysis, quants, performance, same job) are laid out over their page. The words and the figures are the same.
- **The AI Analyst's first page (C-40)** has one table of its three figures and two tables that end together: 10 objects in place of 21.
- **Market Update:** a side note that repeats a sentence of a box on the same slide is printed once.

### Fixed (W-306, CR-0077, new dashboard's deck, workbook and Rebalancing screen; in review)

- **A Direct plan that the rebalancing plan buys has its returns after the plan.** It showed "-" on the after-plan analytics and "No performance data" on Performance: Proposed
  Funds, though the Direct list has them. It is read at the Direct plan's figures, and the page says so. A review without a plan, or whose plan buys only Regular plans, has
  the same figures; where a slide of the Performance Sheet holds several tables, each mark has one note, and a full slide keeps the holdings with no row, the benchmarks' date and the word on a shaded row.
  Record: [CR-0077](docs/change-requests/CR-0077-returns-of-a-bought-direct-plan.md).

### Changed (W-290, CR-0064, new dashboard's deck, workbook and Rebalancing screen; in review)

- **A switch of a scheme to its Direct plan is no exit and no new fund.** The number of funds, the scheme's share and the shares of the fund houses stay; the
  Observations say that the plan moves it to the Direct plan, or a part of it where some of it stays. It stays a sale in Portfolio Actions and for tax. The two plans are one
  scheme in the spelling of the holdings report too ("X Fund - Growth"), so a scheme held in both plans is counted once and its share is the sum.
- **The fund house of a mutual fund a plan buys** is taken from a mutual fund row of the loaded file of the same scheme, else read from the scheme's name, else not known. The shares of
  the fund houses after most plans are given again, and the workbook says where a name is their source. The shares before a plan do not move.
- **A plan that sells every holding and keeps the money as cash** no longer makes the deck fail: no share after it is stated.
- **One category of mutual fund is one row** before and after a plan, however the portfolio file and the fund list spell it. Record:
  [CR-0064](docs/change-requests/CR-0064-scheme-and-house.md).

### Added (W-299, CR-0071, new dashboard; in review; first step: the count, read on screen, slides and sheet since W-329)

- **The adviser's plan against the review's own limits, in one count.** Every limit the review tests today is tested on the portfolio after the plan by
  the same function: the ranges of the classes, the credit quality, one company, one sector, one issuer, every scheme and every fund house, and the
  closest pair of funds. The count gives what the plan breaks, what it makes worse by a tenth of a point or more, what it leaves outside its limit and
  the pair it brings closer by five points or more, each with the figure today, the figure after the plan and the limit; a limit whose figure after the
  plan is not known is listed with its reason and not judged. With no risk profile chosen the review's own four limits are read: one fund house, one
  scheme, one sector and one issuer.
- No engine calculation changes. Record: [CR-0071](docs/change-requests/CR-0071-plan-limits.md).

### Changed (W-287, CR-0061, new dashboard's deck; in review)

- **Review Snapshot, what needs attention.** The row on the funds of one category leads with the category that holds the most money and names every other
  repeated one. Three rows are new, each printed only where its figures exist: "Active fees for index-like large caps" (the active Large Cap funds' three-year
  alpha weighted by value, or their return behind the benchmark on the client's own cash flows), what the mix lacks (debt held directly under 5%, and the
  classes not held; said in the row of the class outside its range where there is one), and "Active fees, index returns" (the portfolio's XIRR within 1% a
  year of its benchmarks' on the same cash flows, most funds active; a review with a transactions file only). The two rows on the funds behind are one.
- **Review Snapshot, a review without a transactions file (D468).** Where most equity funds are active and half of the active funds or more, by number or by
  value, are behind their benchmark on the client's own cash flows, a row "Active funds behind their benchmark since purchase" gives the count and the
  share of the equity fund money. Funds are counted and values added: no return is pooled or averaged. It names the active large caps where they are
  among the funds behind. Its headline and the words of "Our view" on it name their basis, "since purchase", as every sentence on being behind does
  (D505).
- **Review Snapshot, which rows fit (D480, D484).** Where more rows qualify than fit, a breach of a limit has its seat before every softer row; then come the
  return or the active fees, and the funds of one category where that category holds a fifth of the equity fund money or more. One large-cap fund behind its
  benchmark is said to be "behind its benchmark", not to "trail" it.
- **Review Snapshot, sentences that say what their figure shows (D484).** "Active fees, index returns" only within 1.00% a year of the benchmarks; more than
  that behind, "Active fees, no better than the index". A class that is missing is "not held directly"; debt outside its range is said with its range; beside
  hybrid funds that carry the debt the row is headed "Little fixed income held directly"; no row says its own figure a second time.
- **Review Snapshot, the active large caps before small holdings (D489).** The row on the active large caps has its seat right after the funds of one
  category, before small holdings and every other finding that breaches no limit. Breaches of limits still come first.
- **A plan that leaves nothing invested (with CR-0064, D475).** No row of the Review Snapshot advises a step on money that does not stay invested: each row
  says "Exits every holding", and "Our view", the next steps and the Observations' paragraph on the plan say that nothing stays invested. In that paragraph
  a finding whose holdings the plan sells whole is "exited", not "reduced".
- **A line of cash is never called a sector** in the Review Snapshot or the Portfolio Observations.
- **Review Snapshot, a breach of a limit is judged by itself (after the review, 30 Dec 2026).** A company above the limit for one stock, or an issuer above
  the limit for one issuer, that the engine merges into another finding on the same company has a row of its own that states the limit, and its seat.
  Of several, the row is of the largest, or of the one the Observations open with, and counts the others. The row on a company that breaches
  nothing gives way to the row of the same company as an issuer above its limit, so one amount is said once; no card praises the debt beside such
  an issuer. The card of the largest sector has the footnote on the equity holdings that the market-cap card has. A row that is too high for its place loses
  one sentence at a time, so a second asset class outside its range stays on the slide; every class outside its range is said. Where the active large
  caps are named among the funds behind, the sentence before them is shorter, and they are named also where a fund was bought in the last year.
- **Review Snapshot, the yield to maturity and the modified duration of the debt (D521).** Where debt is held and the figures exist they are always on
  the slide: on the card on the debt, or, where that card is not printed, at the head of the strip at the foot, as "Debt yield to maturity" and "Debt
  modified duration, years". Nothing under "What is working" lies outside its own limit: where the modified duration is outside the profile's range
  there is no card on the debt, and where a share of large, mid or small companies is outside its range the largest sector, within its limit, has the
  card in the place of the market-cap shares.
- **A plan that sells every holding of the book** (with CR-0064, D475): the deck, the screen's pages and the workbook are written, with and without a
  purchase; a test holds all three. Without a purchase no sentence gives a share of what stays invested.
- **Portfolio Observations, the plan and the debt.** The paragraph on the plan says that the plan "adds to the debt that protects the portfolio" only
  where the debt grows in value and its share after the plan is above nil as printed; where neither equity nor debt is held after the plan, or the
  equity alone was cut, the finding is counted as not measured.
- **Review Snapshot, what is working.** The largest sector with its share, where it is within its limit; the debt's yield to maturity, modified duration and
  credit quality in one card. Beside the row on the active fees the first card gives the gain in money, so the return is said once.
- **Stock positions and different companies** are said in a sentence that names whose they are and why they differ, on the Snapshot and the Observations.
- **Portfolio Observations:** no paragraph ends with "Refer to" and a slide.
- No engine calculation changes. Record: [CR-0061](docs/change-requests/CR-0061-snapshot-points.md).

### Changed (W-286, CR-0059, new dashboard's deck, workbook and Rebalancing screen; in review)

- **Fund houses after a plan** are given only where the house of every fund held after it is on record. After a plan that buys a mutual fund the family does
  not hold, the deck, the workbook and the screen no longer state them, because the file gives no house for the new fund. No slide then says that the plan exits, reduces or keeps
  a house; it says that the plan adds to one only where the funds held of that house gain more than they lose.
- **Money taken out:** every share after the plan is "of what stays invested", on the Snapshot, the Observations and the rebalancing slides.
- **A scheme another member buys** counts in its share after the plan.
- **What the plan leaves open** names each class outside its range with its share after the plan; a share that falls only because the rest grew answers no point.
- Contributors and Laggards says that the figures marked (c) and (a) are computed from the file's purchase rows. No engine calculation changes. Record:
  [CR-0059](docs/change-requests/CR-0059-deck-after-a-plan.md).

### Changed (W-284, CR-0058, new dashboard's deck and workbook; in review)

- **Workbook:** Rebalancing Analytics has the share of each fund house before and after the plan and how many are above the cap; Equity Analytics has
  the ten largest companies together.
- **Review Snapshot:** a return within 0.25% a year of the benchmarks', either way, is "close to its benchmarks", as on the Portfolio Observations. One company not
  above its limit is "Exposure to one company". One debt issuer above its limit has a reason of its own in "Our view".
- **Portfolio Insights** no longer repeats the sentence on the plan that the Portfolio Observations of the same deck print.
- **With a plan** the Review Snapshot says what it does with a point it changes: the houses above the cap with their shares before and after, one company
  and one issuer by all the plan leaves of them, never "add no more" beside a plan that adds. Portfolio Analytics (Proposed) says that more of the value
  moves with the equity market only where equity rises with the shares inside hybrid funds counted, net of hedges; a slide that prints equity before
  and after hedges says which is which.
- A class outside its range is no longer under "What is working"; the Observations and the Snapshot give one advice on it. Contributors and Laggards
  says "since purchase". No page of the Observations is left 30% blank so that a part can start the next one.
- The parity check compares the words of a name with a number in it; the Snapshot's verdict on the benchmarks is held against the Observations'. No engine
  calculation changes. Record: [CR-0058](docs/change-requests/CR-0058-deck-follow-ups.md).

### Changed (W-283, CR-0057, new dashboard's deck only; in review)

- The Review Snapshot opens with the finding that opens the Portfolio Observations, also where the analyst unticks one.
- The weighted figures of the Review Snapshot are those of Portfolio Analytics, under one name each: "3Y Sharpe ratio (weighted)",
  "3Y rolling return (weighted)". One that covers under half of the value of the equity mutual funds, or uneven parts of the value before and
  after the plan, is left out, and the footnote says why.
- One company, or one issuer of the debt, above its limit now leads "Our view" where it leads the Observations. Two rows of the Snapshot that never
  printed do: one debt issuer above its limit, and more funds than separate ideas.
- A Review Only workbook says nothing of a plan kept in the review.
- New checks between the slides of one deck. No engine calculation changes. Record: [CR-0057](docs/change-requests/CR-0057-deck-owner-points.md).

### Changed (W-281, CR-0055, new dashboard's deck only; in review)

- Cost Efficiency (C-47) is one slide on every book with a known or assumed fee, by the owner's decision of 28 Dec 2026: what the portfolio costs a year against the
  ceiling of the profile, the tiles, the five largest fees as a native chart and a short table whose rows add up to the total, and what they
  mean. The list of every holding is in the workbook's Cost Efficiency sheet, as before.
- Holdings with no disclosed fee are named as left out, with their number and value; every amount of the slide is in ₹ Lakh.
- No calculation changes. Record: [CR-0055](docs/change-requests/CR-0055-cost-one-slide.md).

### Changed (W-279, CR-0051, new dashboard: the Portfolio Observations; in review)
- **Portfolio Observations is one argument:** it opens with what the client pays and gets for it, then the cause, the evidence, the performance
  and the direction, under three headings, on one or two full pages. A paragraph that rests on an earlier one says so.
- **Thirteen combined insights** set several findings beside each other: active fees against the result, duplication with weak results, one
  exposure under different labels, one fund house in several findings, debt held inside hybrid funds, and others. Each is a rule with its own
  condition and is left out where a figure is missing.
- **The language is the owner's:** a finding, its evidence, then "We recommend ..."; "Refer to" in place of "See". The screen and the workbook
  carry the same sentences.
- No calculation changes. Record: [CR-0051](docs/change-requests/CR-0051-deck-observations-argument.md).

### Changed (W-280, CR-0052, new dashboard: the deck and the workbook; in review)
- **New slides:** Portfolio Analytics (without a plan); with one, Pre-Rebalancing and Post-Rebalancing Portfolio Analytics and Rebalance and Why. The value-weighted return, score and
  ratios of every category and the share of every fund, before and after the plan, with paragraphs from rules.
- **Portfolio Actions** has one short reason a row in place of the long rationale, which stays in the workbook.
- **New sheet "Rebalancing Analytics"** in a With Rebalancing workbook with a plan.
- **Fund Quality and Risk (C-46)** is withdrawn from the deck and its picker, on the owner's decision.
- No engine calculation changes. Record: [CR-0052](docs/change-requests/CR-0052-rebalancing-analytics.md).

### Changed (W-277, CR-0050, new dashboard: the deck; in review)

- The Review Snapshot is the designed slide in every deck: our view, four cards of what is working, up to six rows of what needs attention, each with the plan's answer or the next step, and at the foot what the plan changes or where the portfolio stands.
- The Review Snapshot (Proposed) of CR-0047 is folded into it and leaves the deck and the picker.
- No calculation changes, and no other slide. Record: [CR-0050](docs/change-requests/CR-0050-review-snapshot-design.md).

### Changed (W-278, CR-0054, new dashboard: the deck's debt slide; in review)
- **Debt Analytics:** the credit ratings are a doughnut with its legend at the right, a line to each category with its share, in the order of
  credit quality; the largest issuer types are bars beside it. The proposed slide is laid out the same.
- **One colour for each credit category,** by its name, on every slide (C-16 and C-48's rating split), in section 4's rating
  groups and in the CIO reading's rating chart. No figure changes.
- With bonds held directly, the slide's headings say which parts count them: the issuers do, the issuer types and ratings do not.

### Changed (W-273, CR-0048, new dashboard's deck only; in review)
- **Fund Quality and Risk, Cost Efficiency, Debt Portfolio, PMS and AIF (C-46 to C-49)** drawn again: native charts an analyst can edit,
  tables and sentences sized to the page, no page half empty. They stay off by default.
- **The risk and return chart** numbers its funds and names them in a table beside it, so no name lies over another.
- **Cost Efficiency** is in ₹ Lakh throughout: values, fees and chart.
- No calculation or sentence changes. Record: [CR-0048](docs/change-requests/CR-0048-cio-tables-look.md).

### Changed (W-276, CR-0053, new dashboard: section 6; in review)
- **Where the money of an exit goes:** an Exit or Partial Rebalance row has a place "Reinvest in" with the money released and "Choose fund"; the
  picker offers the funds the client already holds before the fund list; one click allocates what is left; a separate Top-Up or New Addition of
  the same client can be linked to an exit in one click; the totals stand above the plan table.
- No calculation changes. Record: [CR-0053](docs/change-requests/CR-0053-exit-destination.md).

### Changed (W-271, CR-0047, new dashboard: the deck, and two corrections of the screen; in review)
- **Portfolio Observations beside a plan:** where the plan shown in the deck does otherwise with a fund, line, house or company, the sentence states
  the finding and what the plan does, in place of its advice. The lines under the titles of C-11 and C-17 and the earlier observation
  cards (C-13) follow the same rule. Advice on a sector, an asset class or the mix is left out beside a plan that moves it the other way.
- **A fund's standing names its measure:** its category peers or its benchmark, with the periods; the Review Snapshot's funds furthest behind
  are "on the return since purchase (XIRR)".
- **New slide "Review Snapshot (Proposed)"** in a With Rebalancing deck with a plan: seven to eleven lines, each now and after the plan, the last
  one naming the slide that shows the plan; none for a plan that moves no money.
- **Portfolio Actions (C-27)** tints a holding of which nothing is left after the plan, as the Performance slides do; C-22 says why a heading
  of index funds alone has no benchmark row.
- **The AI Analyst's page of the funds to be rebalanced (C-40)** is sized to the page.
- **Fund Quality and Risk, Cost Efficiency, Debt Portfolio, PMS and AIF (C-46 to C-49)** are off by default; a tick puts one in the deck.
- **Corrected on the screen, in the workbook and in the deck:** "A and B, worth X together, share more than ... of their holdings" names the two
  funds whose value it gives; with two groups of close funds it could name two others.
- **Corrected on the screen (section 6) and on the slide "Overlap Matrix (Proposed)":** the overlap after the plan compares the same funds as the
  matrix of now, and those the plan buys of the same kind; before, it added portfolio services and alternative funds.
- Follow-up (W-275): the proposed Review Snapshot calls a holding without an asset class "Not classified", as Portfolio Actions does.
- No calculation changes. Record: [CR-0047](docs/change-requests/CR-0047-deck-followups.md).

### Changed (W-270, CR-0046, both dashboards; in review)
- **Government paper, REITs and InvITs are read against the single-issuer limit in every table, sentence and note,** as the IPS row counts
  them (the owner's rulings of 27 Dec 2026). No verdict of the IPS row moves.
- **A debt fund's look-through record is found by one rule:** where the new dashboard's own match finds none, it takes the record the
  current page reads (KI-585). One exception, on the new dashboard only: a segregated portfolio's record is read only for a holding whose
  name names one (KI-533).
- **The AI Analyst's "Expected effect" on a fund house takes off the amount the plan cuts,** over the mutual fund book (KI-587),
  **and gives the holding's weight at the plan's own target** (KI-588). Current page; no action or amount moves.
- **The AI Analyst's reason beside a cut names the limit the plan applied,** the target weight of the composite score or the 10% cap
  (KI-589, both dashboards; the plan itself does not move).
- `index.html`: MD5 `99F5ECB66D52EB37AF73B8196537E4B4` (CR-0044) → `389D4A2554F9D9E2939E98193BB07FB1` (15,949,456 → 15,950,370 bytes). Record: [CR-0046](docs/change-requests/CR-0046-debt-followups.md).

### Changed (W-268, CR-0044, both dashboards; in review)
- **A fund of funds that holds index funds or ETFs is treated like an index fund** (the owner's ruling of 27 Dec 2026): out of the
  medians that judge active funds, never a laggard, read against its own index or against none. The scheme's name decides: 117 of 203
  funds of funds, and 5 gold funds. Active, Omni and feeder funds are read as before.
- **The AI Analyst never cuts an index fund, an ETF or such a fund of funds on a score** (his ruling of the same day): only the 10%
  weight cap still trims one, to the cap, and it does so also where the plan has too little data to form a view of the fund. The Fund
  Score gives it no verdict. The MF Analysis names such a fund of funds as one.
- `index.html`: MD5 `E8FC6A260232250D44A2FD5207D51FD9` (main) → `99F5ECB66D52EB37AF73B8196537E4B4` (15,943,424 → 15,949,456 bytes). Record: [CR-0044](docs/change-requests/CR-0044-index-fof-and-score.md).

### Changed (W-267, CR-0043, new dashboard's deck only; in review)
- **The plan's slide is "Portfolio Actions":** one table sized to the slide, the holdings sold whole tinted, tax and exit load stated as not
  assessed. The proposed equity slide has its insight line, and a debt rating keeps its colour on the current and the proposed slide.
- **Layout and words:** the overlap matrix and the equity overview with few funds, the labels of the Market Update charts, KPI cards of the
  Quants and Cost slides, "Share of Equity Funds", a footnote on hybrid funds beside the IPS shares, two decimals on C-48 and C-49.
- **The holding sheet and the impact slides of the plan are sized to the slide:** equity and debt have one impact slide each. A change under
  1% is in basis points; the weighted cost is in whole basis points.
- **Beside the adviser's plan:** the Performance slides tint a fund sold whole, and the AI Analyst's draft says that it is a separate plan.
- **Portfolio Observations:** a breach of the issuer limit in the debt closes on the debt's action; "No single holding can decide the result" is
  left off beside a finding on one company or issuer.
- One unit of money in a deck, on the cost and fund-quality slides too.
- **Performance slides:** Value and ELSS funds have their own headings, Debt MF its 2Y returns on file, on C-22 and C-23.
  The screen's tables and the workbook, its Proposed Funds sheet too, stay as they were.
- The disclaimer says "used in this presentation" (was "used in this post").
- No calculation changes. Record: [CR-0043](docs/change-requests/CR-0043-deck-rebalancing-views.md).

### Changed (W-266, CR-0041, new dashboard only; in review)
- **The commentary reads as an adviser's:** Portfolio Observations is one text box of six to eight observations, each with its figure, what
  we would do and the slide that shows it; the Review Snapshot is one text box of labelled lines. The insight lines of the allocation,
  fund-house, equity and overlap slides are reworded. The screen and the workbook print the same observations.
- **A sentence is printed only from computed figures:** one with a number that is not among them is refused (`app/src/commentary`).
- An item the rules cannot word is not put on the slide by itself; the analyst may tick it on the page.
- **A share is stated once:** the Review Snapshot has the plain shares; the observations and the insight lines say what they mean. New money
  is suggested only for a named fund that nothing else in the deck speaks against. Fund Quality and Risk prints its shares at two decimals
  and its gaps as the Performance slide has them.
- The AI Analyst's plan made without the MF Screener pack says that it is provisional, on the slide, the screen and the workbook.
- One wording for dates, a date said once a footnote; no "Family." or "Reading" label, no differences in points on the commentary slides.
- The cost note says that the weighted cost and the annual cost both cover only the part of the value that has a ratio.
- No figure changes; the current dashboard does not change. Record: [CR-0041](docs/change-requests/CR-0041-deck-commentary.md).

### Changed (W-264, CR-0040, both dashboards; in review)
- **The credit ratings hold credit ratings only:** derivatives, ADR/GDR, rights, fund units, REIT and InvIT units, deposits, gold and silver
  stand in "Non-credit items", by the house rating map, in the rating tables and slides, the workbook and the IPS rating rows (KI-129).
- **Gold and silver holdings count toward neither the equity nor the debt sleeve** in the look-through and its coverage (KI-542). The
  asset-allocation classes do not change.
- **Bonds held directly are in the issuer rows,** by the issuer their name gives, and so in every reading of the limit for one issuer (KI-576).
- **Cash, repo, TREPS, the clearing corporation, gold and silver ETFs, fund units and the source's "Other Assets" are not issuers:** their share is
  stated beside the issuers. A company with "gold", "commodity" or "overnight" in its name is an issuer. Government bonds and Treasury Bills
  count toward the single-issuer limit, and a CIO page says that no issuer passes it only where that IPS row is within it (KI-577).
- **A company's ordinary and partly paid shares are one stock.** The current page's CIO page 1 states the high-grade share of the credit,
  as the new dashboard does.
- `index.html` MD5 `945EACB7536FCBF1A51909F2250E7F64` (main) → `E8FC6A260232250D44A2FD5207D51FD9` (15,910,382 → 15,943,424 bytes, SHA-256
  `9c7827c373bfccc9e3e8ccd02c2058b85f0841fb244a7b2035de3b9caa22396f`): `tools/patches/2026-12-27-w264-1` to `-5`, the fifth the insights bundle (`insights-dfe13a89.js`).
  Record: [CR-0040](docs/change-requests/CR-0040-debt-rating-issuers.md).

### Fixed (W-265, CR-0042, new dashboard's deck only; in review)
- **Layout faults seen in PowerPoint:** the debt doughnut has no leader lines (they ran through its labels), no label cut and no colour twice; the sector bars end before
  their figures; the overlap matrix has a grey diagonal and a darker top band; on C-09 and C-10 the share of a part too thin for its
  label stands in the table, in brackets; the fund-house footnote is in plain words; KPI cards have all their lines.
- **The second title page (C-02) is no longer in the picker or in any deck.**
- No figure, screen or workbook changes. Record: [CR-0042](docs/change-requests/CR-0042-deck-visual-fixes.md).

### Changed (W-263, CR-0039, new dashboard's deck only; in review)
- **The table slides are one native table each, sized to the slide:** "How many funds do the same job", Contributors and Laggards and
  Mutual Fund Analysis take one slide; short performance tables share a slide; the IPS, Quants and Cost toggles have the same style.
- The slides say "NA" where a value is missing, carry two footnote lines at most and no slide notes. The reasons and the further tables
  stay on the screen and in the workbook. No figure or verdict changes. Record:
  [CR-0039](docs/change-requests/CR-0039-deck-table-slides.md).

### Changed (W-262, CR-0038, new dashboard's deck only; in review)
- **The allocation and analytics slides follow the owner's client layout:** C-08, C-09 to C-11, C-15 to C-18, with native charts, one
  KPI row, and labels on every pie slice. Equity analytics, debt analytics and the overlap matrix are one slide each, current and
  proposed. C-45: wording only.
- **The deck's overlap matrix holds equity funds only,** at most 22 (the largest, always with the closest pair); the screen still
  shows hybrid funds. The debt slide no longer prints credit buckets, the in-default line or issuers after the 20th.
- The overlap, the market-cap mix and the shares of the equity and debt slides say what they are of (hybrid funds named).
- No figure, screen or workbook changes. Record: [CR-0038](docs/change-requests/CR-0038-client-ready-deck-analytics.md).

### Changed (W-261, CR-0037, new dashboard only; in review)
- **The risk profile is selected, not assumed:** section 1 asks for it once the base file is read; none is chosen at the start (it was
  Balanced). Without one, section 2 shows no IPS table, slide C-12 is unavailable and no sentence names a profile; a CIO test that needs
  one is not run. The Asset Allocation sentences no longer word a profile from the equity share: they name the one chosen, or none.
- **The deck carries the name the analyst picks:** section 1 lists the names of the base file to tick, or takes a typed one; the cover,
  "Portfolio Holdings: <name>" and the file's title print it. None chosen: none printed, and no default "Family".
- **Cover, dividers, Market Update slides, disclaimer and closing slide** at the client deck's measured places, as editable shapes and
  text; no market footnote; the title slide C-02 is a toggle, off by default.
- **Logo:** the browser's earlier stored choice is dropped once and the Invictus logo stands; a choice made afterwards is kept.
- No figure changes. Record: [CR-0037](docs/change-requests/CR-0037-deck-cover-names-profile.md).

### Changed (W-259, CR-0035, new dashboard's deck only; in review)
- **The deck's order and defaults are the owner's:** Market Update, Portfolio Update, Portfolio Holdings & Analytics, Rebalancing
  Opportunities, Annexure, one divider each. C-09, IPS (C-12), Quants (C-20), Cost (C-25) and the
  slides C-26 and C-28 to C-43 are analyst toggles, off by default; none is deleted. The title slide C-02 stays on until the new
  cover carries the name and the date; the CIO pages C-46 to C-53 follow their own ticks on screen.
- **The holdings and performance tables are sized to the slide:** few rows grow to fill it, many tighten, and a second slide is made
  only when the rows do not fit at the least size, with the rows spread evenly.
- Helpers for the later batches (fit to page, native charts, KPI strip, table style, deck formatter) and checks on every exported
  deck, with the known gaps in a counted list. No figure or sentence changes. Record:
  [CR-0035](docs/change-requests/CR-0035-client-ready-deck.md).

### Changed (W-260, CR-0036, KI-353; in review)
- **One rule for each figure, on both dashboards, on screen and in decks** (the owner's brief of 26 Dec 2026): one fund-house cap of
  20%; a Value fund beside the Value funds; one benchmark map, with NA where an index has no risk figure on file; laggards ranked on
  the return against the benchmark; each fund costed at the plan held, NA when that ratio is not on file; the XIRR of several
  holdings, the Grand Total included, from pooled transactions or NA; Regular plan figures on the performance sheets; one basis for
  stock positions, companies and fund pairs; the debt averages labelled with their basis. Record:
  [CR-0036](docs/change-requests/CR-0036-figure-corrections.md).
- **Round 2:** a risk record or three-year rolling return far outside its category is read as not on file; an index fund or ETF is
  read against its own index, or has no gap; a fund with only a Direct plan is marked on the performance sheets; every XIRR total and
  subtotal follows the 90% cover rule, the Fund IRR sheet and the Analytics screen too; one expense-ratio lookup by the plan held; the
  AI Analyst judges the return gap at its printed decimals and says that its highest overlap counts hybrid funds (KI-570, KI-572).
- **Category averages of active funds** (the owner's ruling of 26 Dec 2026, KI-569): index funds and ETFs are left out of the averages
  and medians a fund is judged against, and one that is held is read against its own index, not coloured.
- **Index funds are not laggards** (D312, D313, the Moderator's decisions, for the owner to overturn): the gap of an index fund or ETF to its
  index is its cost and tracking difference, so it is in no laggards list, count of funds behind or call for a review; the sentences say
  "active funds". The AI Analyst's 3Y and 5Y return medians are of active funds only, without the benchmark rows of the returns table.
- **No released money into a holding that nothing judges** (D316, the Moderator's decision, for the owner to overturn): in the AI Analyst's
  plan a holding with a verdict from none of Fund Score, Performance and Risk-reward is no top-up destination, and its rationale says
  that it is not scored against active peers.
- **Missing evidence does not decide a sale** (D317, the Moderator's decision, for the owner to overturn): in a pair where either fund has
  no such verdict, a very high overlap is red in the AI Analyst only for a fund whose own quality score is under 50, otherwise amber.
- The disclosed cost of the funds in basis points is of the value priced, and the sentence says so.
- New: `app/src/metrics/metrics.ts` (each metric once) and a test that fails when two places state one metric differently
  (`tests/parity/metric-consistency.test.ts`; two registered gaps, KI-565 and KI-566).
- `index.html` MD5 `3B5F960279AA82F1CC3C4CEA03F0070A` (main) → `945EACB7536FCBF1A51909F2250E7F64` (15,881,966 → 15,910,382 bytes, SHA-256
  `adb3733b9d01d921f79e219942a6dc20eb2e44ee655a25b4b609aa6afd4e06cf`): `tools/patches/2026-12-26-w260-1` to `-99` and `-99a`, the seventh the insights bundle (`insights-82ee9dd6.js`).

### Changed (W-258, CR-0034, KI-545, KI-562; in review)
- **A CIO sentence prints a share on the side of the edge its verdict takes:** the asset allocation item and page 1's overall view
  (both dashboards) and the hidden-sector item (new dashboard), at one decimal, or two, or four, the first that shows the share
  beyond its band or limit ("Equity is 60.0003% of the portfolio" against 40% to 60%). A row on an edge by the verdict is said to
  be on it; no amount is negative. New dashboard only: an analyst's own band of three or four decimals, and the category
  allocation table, follow the share rows' rule (CR-0033). Record: [CR-0034](docs/change-requests/CR-0034-share-beside-edge.md).
- Tests: the current page's test run ends only when no timer of the page is waiting (`tests/parity/both-live.ts`).
- `index.html` MD5 `2932E18B0CDD17E7D994669E1BF921AB` (main) → `3B5F960279AA82F1CC3C4CEA03F0070A` (15,881,265 → 15,881,966 bytes,
  SHA-256 `aaf7c48e22d38baff4f49cb47ee8b67d649ff80d2c759f5070126ad86503158b`): the insights bundle rebuilt (`insights-99a905b8.js`)
  and swapped by `tools/patches/2026-12-25-w258-ips-share-followups.js`.

### Changed (W-257, KI-550, CR-0033, both dashboards; in review)
- **The IPS share rows are judged against their bands by one rule,** on the IPS tab, the IPS slide and the CIO pages (the Moderator's
  D274 and D280 under the owner's ruling "Only above is a breach"): the share at four decimals of a percentage point; beyond either
  edge of its band is outside, on an edge is inside, a sum of weights on it included. The figure and the distance print at two
  decimals; for a share outside its band that two decimals would print on the edge or at a nil distance, both at four
  ("60.0040%", "+0.0040%"). The cost row and the years row are unchanged. Every difference lies within 0.005 points beyond an edge.
  Tests: `tests/unit/engine/ips-share-rule.test.ts`, `tests/integration/w257-ips-share-rows.test.ts`. KI-550 closed. Record:
  [CR-0033](docs/change-requests/CR-0033-ips-share-rows.md).
- `index.html` MD5 `75C6A78BC65B0E59346D86ABFBDB8510` (main) → `2932E18B0CDD17E7D994669E1BF921AB` (15,879,867 → 15,881,265 bytes,
  SHA-256 `650a6c7a1eb6aaabab012d685954ce7e415a3d00eb266400937ff92c12f773c9`): `tools/patches/2026-12-25-w257-ips-share-rows.js` (the
  IPS tab's own code, and the insights bundle rebuilt, `insights-e8609fa6.js`).

### Fixed (W-256, KI-555, CR-0029 addendum; in review)
- **The IPS cost row's rule covers every ceiling from 1 to 1000 bps,** the range the new dashboard accepts for an analyst's own
  ceiling: on the ceiling is inside, 0.0001 basis points or more above it is a breach. Against a ceiling above 200 bps the
  allowance of the four-decimal rounding (`app/src/engine/ips.ts` roundBp4, which is handed the ceiling) is held at a fifth of the
  last decimal. Against a ceiling of up to 200 bps, so at every profile's (50 to 110), the verdict, the printed cost and the printed
  distance are unchanged for every cost from 0 to 1000 bps, and the two dashboards print the same. Tests:
  `tests/unit/engine/ips-cost-ceiling-range.test.ts`, `tests/integration/w251-ips-cost-ceiling.test.ts`. KI-561 opened. Record:
  [CR-0029](docs/change-requests/CR-0029-ips-cost-ceiling.md).
- `index.html` MD5 `77FC6BF57297A467856CB34517FF44E0` (main) → `75C6A78BC65B0E59346D86ABFBDB8510` (15,879,773 → 15,879,867 bytes,
  SHA-256 `1c3da7f01d17893758c3bfcc1f937a497ab551b03c5e7a33d4da1baa5f3045b9`): the insights bundle rebuilt (`insights-0faf2632.js`) and
  swapped by `tools/patches/2026-12-25-w256-ips-cost-ceiling-range.js` and `2026-12-25-w256-ips-cost-ceiling-range2.js`.

### Changed (CR-0028, both dashboards; in review)
- **The XIRR and BMXIRR of an asset class or product row of several holdings** (the holdings tables, the client sheets and the
  client holdings slides; the SWOT sleeve sentences) are the XIRR of the pooled transactions of the row's holdings that have
  them, the owner's rulings of 22 Dec 2026. Shown when those holdings hold at least 90% of the row's market value, with the
  share stated below 100%; otherwise blank with the reason. A row of one holding shows that holding's figure. The Fund IRR
  sheet is unchanged. Closes KI-535.
  Round 2 (review V-217): exactly 90.00% is shown (the share in whole paisa); a holding whose own transactions give no rate
  does not count, and a benchmark with no rate leaves the pooled benchmark, each side with its own share.
- **The Grand Total row is unchanged.** Two rulings of the owner of 23 Dec 2026: "Only schemes held today" (the sleeve rows are
  the XIRR of the schemes held today) and then, for the Grand Total row, "Keep the Grand Total as it is today": the client's
  figure over all its transactions, or without a transactions file the holdings' figures weighted by market value, on both
  dashboards. The captions and notes name which figure each kind of row is.
- **The two SWOT sentences that rank the asset sleeves by XIRR** (the standout performer; the largest sleeve, which caps upside)
  are stated only when the sleeves with a figure hold at least 90% of the scope's market value, exactly 90% counted (D277);
  otherwise neither is printed. On both dashboards.
  Open follow-ups, not built: KI-547, KI-548, KI-549.
- `index.html`: main's page `DF9D2CEC6ED46AAC0A7534B31C10438A` + `2026-12-22-cr0028-sleeve-xirr.js` →
  `2026-12-23-cr0028-sleeve-xirr-round2.js` → `2026-12-24-cr0028-sleeve-xirr-round3.js` (with the insights bundle rebuilt from the
  joined source, `insights-e486d489.js`, 895,723 bytes: the holdings captions) → `2026-12-24-cr0028-sleeve-xirr-round4.js` →
  `77FC6BF57297A467856CB34517FF44E0` (15,879,773 bytes, SHA-256
  `8f55749b72412c0897b6f76b2c0b312bcd0620285e5b75b163bd9a1febda12de`). It equals release/batch-5's page
  (`E1F31C84F471B01997191C73D1AF38F3`) with the same scripts and `2026-12-23-w251-ips-cost-ceiling.js` in file-name order, byte
  for byte. Tests: `tests/parity/grand-total.parity.test.ts`, `tests/parity/swot-sleeve-cover.parity.test.ts`.

### Changed (W-254, CI and the Pages trigger; both pages unchanged, byte for byte; in review)
- **The new app's tests run in six parallel CI jobs** (KI-503): the job `tests` runs the whole suite in Asia/Kolkata and in UTC, each
  zone in three parts that the test runner deals out itself (`--test-shard`), so every test file runs in exactly one part of each
  zone and a new file needs no entry. Every other step stays in `next`; the release check, with its clean-tree rule, runs last in
  `next` and in each part. Time limits: `next` 15 minutes, each part 45. Test: `tests/validation/ci-workflow.test.mjs`.
- **The Pages workflow also runs when a data file the new app's build reads changes** (KI-557): its push trigger names the 28 files of
  `data/refdata/` and `data/owner/`, and `tests/next/pages-workflow.test.mjs` holds the list equal to what the build reads. What is
  published, and where, is unchanged.

### Tests (W-256; both pages and the workflow files unchanged; in review)
- **The CI workflow's triggers carry no path filter:** `tests/validation/ci-workflow.test.mjs` fails if the `pull_request` or the `push`
  trigger of `.github/workflows/ci.yml` holds `paths` or `paths-ignore`, in block or inline form, so no change can skip the tests.

### Documentation (W-253, 23 Dec 2026)
- **Records brought up to PR #283:** PROJECT_STATE, the change requests, the decision log, KNOWN_ISSUES (KI-539, KI-540, KI-544,
  KI-546 closed with their pull requests; KI-554 and KI-555 opened) and the parity matrix (section J). The both-dashboards ledger
  entry BD-32 is closed with the owner's ruling of 18 Dec 2026, "Only Rebalancing". `index.html` and the app are unchanged.

### Fixed (W-251, CR-0029, both dashboards; published 23 Dec 2026, PR #283, main `0d8bef7`)
- **The IPS cost row against its ceiling, one rule** (KI-546, the owner's ruling of 23 Dec 2026, "Above 75 is a breach", and
  D273): on both dashboards the Portfolio Cost row is judged on the cost at four decimals of a basis point against the profile's
  ceiling: above it is a breach, on it is inside (at Max 75 bps: 75.2 and 75.0001 are above, 75 and 75.00004 inside;
  the four-decimal rule puts the cut between 0.00003 and 0.00005 basis points above a ceiling of up to 200 bps, nearer the ceiling the higher the ceiling is).
  Its Portfolio Actual prints in whole basis points, or at the first of one to four decimals that prints it above the ceiling when
  the cost is above it ("75.2 bps"); its distance above prints at two decimals, or the first of three or four that is not nil
  ("+0.0001 bps"); on the IPS tab and the IPS slide of both dashboards. The CIO pages read the row's verdict and figure, and the
  cost page's line on the disclosed part prints the total on the same side. The share and years rows keep their rules.
  `app/src/engine/ips.ts`, `app/src/views/ips-vm.ts`, `app/src/insights/tests/cio-h2c.ts`, `app/src/insights/pages-stage2.ts`,
  `app/src/insights/legacy-adapter.ts`; `tools/patches/2026-12-23-w251-ips-cost-ceiling.js` (the IPS tab and slide, and the
  insights bundle rebuilt, `insights-e5ee69b0.js`). Test: `tests/integration/w251-ips-cost-ceiling.test.ts`. KI-550 opened (the
  share rows on the current dashboard). Record: [CR-0029](docs/change-requests/CR-0029-ips-cost-ceiling.md).
- `index.html` MD5 `E1F31C84F471B01997191C73D1AF38F3` (main) → `DF9D2CEC6ED46AAC0A7534B31C10438A` (15,870,478 → 15,872,275 bytes,
  SHA-256 `45bb1a2ec702e55603b76eef6c06432f0871fd75d1b3a2b43bebe9924cc34a29`; the one script not on main).

### One release, `release/batch-5` (the W-247 CIO follow-ups and the W-248 deck package fix, joined; published 23 Dec 2026, PR #282, main `ca3efe9`)
- No new behaviour: the two entries below, released together on release/batch-4's page. Their MD5 lines were taken on their own
  branches; this chain is the joined page's.
- `index.html`: main's page `CAE808D0191324B7988F5A180114E5A4` + every script not on main in file-name order (release/batch-4's
  seven, as listed in its entry, with the insights bundle `insights-5b7d0cc8.js`) → `2026-12-22-deck-package-health.js` →
  `2026-12-22-w247-cio-scheme-line.js` → `E1F31C84F471B01997191C73D1AF38F3` (15,870,478 bytes, SHA-256
  `ca930c5b33c2e17601909e52d88bd7c3420bf3f8f195fb73f782497139bda115`). It equals release/batch-4's page
  (`F4B66A0563DCA6E83C375FE050C5431F`) with the two scripts and the rebuilt bundle (its text, file name and SHA-256), byte for
  byte, and the two scripts give the same bytes in either order.

### Fixed (W-248, both dashboards; no figure changes)
- **The deck file is a strictly well-formed PowerPoint package on both dashboards.** The current dashboard's deck now lists in
  `[Content_Types].xml` only the parts the file holds (PptxGenJS 3.12 lists one slide master per slide; the deck has one), and a
  table whose shape id is already used on its slide gets the slide's next free id (PptxGenJS numbers tables apart from the other
  shapes). Every other part is written as before, byte for byte, with the compression PptxGenJS itself chooses; every slide looks as before. The new dashboard's decks already
  met both rules (`app/src/exports/pptx/postprocess.ts`). A strict package validator (`tests/helpers/deck-health.ts`: zip entries,
  part names, content types, relationships, well-formed XML and namespaces, slide, master and layout ids and links, shape ids,
  empty required elements) runs on decks of both dashboards in `tests/exports/pptx/deck-health.test.ts`.
  `tools/patches/2026-12-22-deck-package-health.js`; KI-150 updated.
- `index.html` MD5 `F4B66A0563DCA6E83C375FE050C5431F` → `9FB875B96F64F6B73FAC57C6AF80116D` (15,865,107 → 15,867,251 bytes, SHA-256 `ca30ac3051ca4003d5b25e29d38015b0d83cdd093529c694334e2edf9597e79e`; applied after `2026-12-22-cr0027-ips-round4-arbitrage.js`, the last script of release/batch-4).

### One combined release, `release/batch-4` (CR-0020, CR-0022, CR-0025, CR-0027; published 23 Dec 2026, PR #281, main `6234b7c`)
- The eight further CIO pages (CR-0020 stages 2 and 3, new dashboard), CIO pages 1 and 2 on the current dashboard (CR-0020 part
  B), the logos (CR-0022), the three IPS model profiles (CR-0025, new dashboard) and the IPS allocation rows on market value with
  the owner's arbitrage rulings (CR-0027 rounds 1 to 4), released together. The CI job of the new app may run 90 minutes.
- `index.html`: main's page `CAE808D0191324B7988F5A180114E5A4` (14,841,303 bytes) + the branch's scripts in file-name order:
  `2026-12-18-logos-masters.js` → `E2B7652783687863F65DC8EC3ED71317` (14,944,443) → `2026-12-21-cr0020-cio-engine.js` (the
  insights bundle `insights-b8c897e0.js`) → `26E4C46BD2D879C181EE39E2442A9E14` (15,838,999) → `2026-12-21-cr0020-cio-pages.js` →
  `741D52C743DB75D7D5E89F6F7C582BD6` (15,858,673) → `2026-12-21-cr0027-ips-market-value.js` → `883416444859C86C09003CCC5B44BAC8`
  (15,859,742) → `2026-12-21-cr0027-ips-unsplit-hybrid.js` → `18C5F2F756A13BCDA0AA67D6C853F08B` (15,860,589) →
  `2026-12-22-cr0027-ips-cash-unclassed.js` → `BF75B819B3AAF387E348630C9CA2240E` (15,862,847) →
  `2026-12-22-cr0027-ips-round4-arbitrage.js` → `F4B66A0563DCA6E83C375FE050C5431F` (15,865,107 bytes, SHA-256
  `545b7ea51d22fa4709775961b4bce54aa71e95bb2e30033240721452783ba012`). The MD5 lines of the entries below were taken on their own
  branches; this chain is the release's.

### Changed (CR-0020 follow-ups, W-247; published 23 Dec 2026, PR #282)
- **CIO pages, amounts beside a limit** (KI-539, both dashboards' pages): a cost in basis points beside the profile's ceiling prints
  on the side its verdict takes (up to four decimals, the first that prints it on that side, when the whole figure would sit on the ceiling), and an amount across a limit never
  prints as nil (basis points above the ceiling, rupees a year above it, rupees beyond a cap, a limit or a band edge: whole rupees in a
  sentence, up to seven decimals in a Crore column); a PMS or AIF line under its minimum ticket prints under it. No verdict changes.
- **The fund-house check with no IPS profile chosen** judges the 20% cap by the one two-decimal rule of the five limits.
- **The Single Scheme row's name** (KI-544, both dashboards): the CIO pages name the line the row reads, the largest scheme in scope
  with its plans, options, folios and holders added; the sentence for a summed line says what the row reads. When that line is a liquid
  fund, the note that the liquid fund is larger still and held as cash still prints (review V-219 F1).
- **Data and methodology page:** where the IPS section shows a row outside its limit that the CIO pages leave out for its size, the
  sentence on the inputs not on file also gives that count (review V-215 F2). Record: [CR-0020](docs/change-requests/CR-0020-cio-observation-pages.md).
- The current page's insights bundle rebuilt on the release (`tools/patches/assets/insights-5b7d0cc8.js`, 894,946 bytes), and
  `tools/patches/2026-12-22-w247-cio-scheme-line.js` hands the IPS tab's Single Scheme line to the adapter: `index.html` = the
  release's page (`F4B66A0563DCA6E83C375FE050C5431F`) with that script and the rebuilt bundle, MD5
  `9F82258BD9A39AED32214E7A0635EED1` (15,868,334 bytes, SHA-256 `f153873503b13cc2d364a7474882e3370449d8bc456ac1638072654af8e3a1f6`):
  main's page and every script not on main in file-name order. On the parity books' pinned scopes no text, slide or sheet moves.

### Changed (CR-0027, both dashboards; published 23 Dec 2026, PR #281)
- **Round 4, arbitrage funds (the owner's rulings of 22 Dec 2026, KI-540 closed):** for the IPS allocation rows an arbitrage fund
  (its category names arbitrage, no fund of funds) counts on the Debt row but for the unhedged equity its portfolio data states
  (the new dashboard reads the vendor's short futures legs and sold options; the current dashboard holds none, so every arbitrage
  fund counts whole there, KI-541); with no hedge stated the whole fund counts on Debt; other hybrid funds are not changed. The
  amount is stated after the other two sentences: "Arbitrage funds counted as debt for these rows: Rs X Cr (Y% of the
  portfolio)." The cash row is not changed. Hard book 2's Equity reads 42.63% on both dashboards (round 3: 60.55%).
  `tools/patches/2026-12-22-cr0027-ips-round4-arbitrage.js`; `app/src/engine/ips.ts` (shared with the CIO pages' adapter),
  `views/ips-vm.ts`, the IPS group and C-12.
- **IPS Profile Compliance, the allocation rows** are measured on market value with the hybrid schemes' sleeves (the owner's
  decision OD-13, KI-066), on both dashboards: Equity (Debt) is the class's market value plus each Hybrid holding's equity
  (debt) sleeve; Listed, Unlisted and International Equity divide by that Equity, and the cash row weighs its shares by Equity and
  Debt. With no unlisted holding the three unlisted rows show a dash. Round 2 (the Moderator's ruling D268): REITs/InvITs and
  Commodities are their classes' market values; a Hybrid holding with no equity and debt split on file is on no allocation row, and
  its amount is stated under the IPS table and on the IPS slide ("Hybrid funds with no equity and debt split on file: Rs X Cr (Y% of
  the portfolio), on no row."); a Hybrid holding's debt sleeve is at most 100 less its equity weight. Whether an arbitrage fund's
  hedged equity counts as Equity is the owner's open question (KI-540). Round 3: the cash row weighs each holding's debt cash share
  by the debt the Debt row counts for it (a Hybrid holding: its capped sleeve), and a holding in no asset class the IPS rows read is
  on no row and stated after the first sentence ("Holdings with no asset class for the IPS rows: Rs X Cr (Y% of the portfolio), on
  no row."). `tools/patches/2026-12-21-cr0027-ips-market-value.js`, `tools/patches/2026-12-21-cr0027-ips-unsplit-hybrid.js`, then
  `tools/patches/2026-12-22-cr0027-ips-cash-unclassed.js`; the new dashboard's `app/src/engine/ips.ts`, `engine/lookthrough/debt.ts`
  (each holding's debt cash), `views/ips-vm.ts`, the IPS group and C-12.
- `index.html` MD5 `CAE808D0191324B7988F5A180114E5A4` → `9A63E8810C6E59670426720076B18FDF` (round 1) → `C1F05F3CDF79344549BA01A449757521` (round 2)
  → `8BA7FF3C13F12C924E2DC5D574124B99` (round 3) (14,841,303 → 14,842,372 → 14,843,219 → 14,845,477 bytes; applied after CR-0024). Record: [CR-0027](docs/change-requests/CR-0027-ips-market-value.md).

### Added (CR-0020, current dashboard; published 23 Dec 2026, PR #281)
- **CIO observation pages 1 and 2 on the current dashboard:** "Portfolio Observations" opens the Portfolio Update section and
  "Funds doing the same job" follows the Overlap tab, written by the new dashboard's engine (`ENGINE.insights`), so both
  dashboards print the same items, figures and order (one recorded difference, KI-542). The allocation rows are the IPS rule
  of CR-0027, imported from the shared code; a fund is read against a benchmark only where the new dashboard's table names
  one. Each item has its evidence, an edit and a deck tick; page 1 is the first slide of Portfolio Update, page 2 follows the
  Overlap Matrix, and the workbook ends with the two sheets. The earlier observation cards are collapsed and their slides off
  by default while page 1 is in the deck. Shared code for both dashboards, with the same results: `engine/ips.ts` (the
  allocation rule exported), `engine/returns/performance.ts` (`namesBenchmarkFor`), the language lint, the workbook's text
  rule, the PAN-shaped token and the number formatter without a lookbehind or the BigInt power operator, and one printed-text
  rule for a stale edit in the deck and the sheet. `tools/patches/2026-12-21-cr0020-cio-engine.js`, then
  `tools/patches/2026-12-21-cr0020-cio-pages.js`.
- W-239: rows of one client, instrument, product and distributor (two or three folios of one scheme) are one holding in the
  adapter, by the new reader's own merge arithmetic (`app/src/ingest/merge-folios.ts`, moved unchanged out of
  `ingest/base-file.ts`); the parity runs every scope the current page offers.
- `index.html` MD5 `8BA7FF3C13F12C924E2DC5D574124B99` → `DE08AA95AB124AA63F39961CDF6CE0DA` (engine) →
  `06A054E61F19704ADDC8C3D6F926704C` (pages) (14,845,477 → 15,492,827 → 15,512,501 bytes; applied after CR-0027). Record:
  [CR-0020](docs/change-requests/CR-0020-cio-observation-pages.md).
### Changed (CR-0022, on both dashboards; published 23 Dec 2026, PR #281)
- **The review's logo** is transparent, in a light form for a dark ground and a dark form for a light ground, and is an object of
  the slide layouts of every deck (View > Slide Master): the title band, its gold rule and the foot band move to the layout with it,
  and a full-slide picture (a divider, the Disclaimer) is the slide's background. No other object of a slide changes. A third
  built-in logo, Centricity Global Private Client, with its tagline in the house gold. The new dashboard has no "No logo" choice
  and starts on Invictus; both dashboards show the chosen logo in both forms. `tools/patches/2026-12-18-logos-masters.js`.
- `index.html` MD5 `CAE808D0191324B7988F5A180114E5A4` → `E2B7652783687863F65DC8EC3ED71317` (14,841,303 → 14,944,443 bytes).
  Record: [CR-0022](docs/change-requests/CR-0022-logos.md).
### Changed (CR-0025, new dashboard only; `index.html` is unchanged; published 23 Dec 2026, PR #281)
- **IPS profiles:** three model profiles, Conservative, Balanced and Growth (the former Aggressive bands), in one data file,
  `data/owner/model-portfolios.json`; the analyst can adjust any band and any category target for a family, marked as his own,
  and slide C-12 and the Audit Log then say "adjusted by the analyst" and list the changes; a category allocation table against
  the model, not loaded until the owner's model portfolios are entered. Record: [CR-0025](docs/change-requests/CR-0025-model-profiles.md).
- **IPS limits (review follow-ups):** a duration is at most 50 years and a cost ceiling from 1 to 1000 bps, in the file and as
  the analyst's own; a change of profile resets the analyst's values and says which (on screen and in the Audit Log); on slide
  C-12 a band the analyst changed carries a superscript "a" that the footnote explains.
- **CIO observation pages and the IPS profile:** pages 1 and 2 read their IPS limits and bands from the chosen profile with the
  analyst's own values, as the IPS section and slide C-12 do; once a value is changed they name the profile "<name> (adjusted by
  the analyst)". With the default profile and nothing changed they print what they printed before.

### Added (CR-0020, new dashboard; pages 1 and 2 published 21 Dec 2026, PR #280; stages 2 and 3 published 23 Dec 2026, PR #281)
- **CIO pages, stages 2 and 3** (release branch `release/cio-screens-r1`): fund quality and risk (section 5, slide C-46), cost
  efficiency (section 9, C-47), debt portfolio (section 4, C-48), PMS and AIF (section 5, C-49), economic look-through (section 4,
  C-50), liquidity and cash flow (section 5, C-51), discussion points (section 3, C-52) and data and methodology (section 9, C-53),
  each with a workbook sheet; every item can be edited and ticked in or out of the deck, and with the eight pages unticked the
  decks are byte for byte those of pages 1 and 2 alone. With them, on pages 1 and 2: a share beside a limit it crosses by less than the rounding prints the
  decimals that show it, two at most; the stock, sector, fund-house, scheme and issuer limits are breached only above the limit,
  a figure exactly at it (at two decimals) being inside it (D270). The data and methodology page states the cost's coverage on
  the cost pages' own figures. `index.html` unchanged. Record: [CR-0020](docs/change-requests/CR-0020-cio-observation-pages.md).
- **CIO observation pages 1 and 2:** "Portfolio observations" in section 3 (slide C-44) and "Funds doing the same job" in
  section 4 (slide C-45), each with a workbook sheet. An item states what needs attention, what is right or what must be confirmed
  first, with its figures, base and coverage; it can be edited, opened to its evidence and ticked in or out of the deck. The earlier
  observation slides stay available and are off by default with these pages. `index.html` unchanged. Record:
  [CR-0020](docs/change-requests/CR-0020-cio-observation-pages.md).

### Changed (CR-0026, new dashboard; live on 21 Dec 2026, PR #279)
- **Direct rows** of mutual funds with no Regular record, or with no Direct twin, read the Direct record of the holding's own
  name, as on the current dashboard; "Banking and PSU" reads the same with and without the word "Debt". `index.html` unchanged.

### Changed (CR-0024, on both dashboards; live on 21 Dec 2026, PR #278)
- **IPS Profile Compliance, Single Scheme exposure** reads the largest scheme in the scope with its holdings added: a mutual fund
  or SIF whatever the plan, option, folio or holder; a PMS strategy or an AIF by its record; a fund not matched by the line its name
  normalises to, never a guess. Shares, bonds, deposits, REITs and InvITs are not on this row (the single-stock and single-issuer
  rows read them). The row names the scheme and the holdings added are listed (the new dashboard's notes, the current page's tab);
  the IPS slide names it on both, on one line. `tools/patches/2026-12-21-cr0024-ips-single-scheme.js`.
- `index.html` MD5 `81ABA6611D13E468C4382B57FD30A1CC` → `CAE808D0191324B7988F5A180114E5A4` (14,836,381 → 14,841,303 bytes; applied after CR-0023;
  on main's page alone `C622D597` → `5973DB06`, 14,816,484 bytes). Record:
  [CR-0024](docs/change-requests/CR-0024-ips-single-scheme.md).

### Changed (CR-0023, current dashboard; live on 21 Dec 2026, PR #278)
- **Look-through:** a mutual fund's equity, debt or hybrid look-through is a holdings list of its own scheme (a pinned name, its
  own name, or a list of its performance record's scheme, any plan or option), as on the new dashboard. A fund without a list of
  its own is listed as not looked through, and the sleeve's figures count only the funds that are. A retirement, pension or
  children's fund takes only a list of the same kind and plan; a house's own words ("CASE") are not part of a scheme's name.
- **Fund box:** each sleeve's list of holdings states the market value looked through beside the count ("1 of 2 holdings
  included in the Equity analysis (CMV 10.00 of 20.00 Cr)").
- **Open follow-ups:** [KI-533](docs/KNOWN_ISSUES.md) (a scheme name with no record of its own follows its performance match, as on
  main) and [KI-536](docs/KNOWN_ISSUES.md) (retirement, pension and children's plans with no name match and no performance record).
- `index.html` MD5 `915A9B7A94DC684942D9D2D8BF1FDA9A` → `81ABA6611D13E468C4382B57FD30A1CC` (14,826,281 → 14,836,381 bytes). Record:
  [CR-0023](docs/change-requests/CR-0023-own-lookthrough.md).

### Changed (CR-0021, on both dashboards; live on 21 Dec 2026, PR #277)
- **Fund names** read the same whether an index number is written apart ("Nifty 100") or joined ("Nifty100"), and whether "ETF",
  "FoF", "Equal Weight" and "Large Midcap" are written short or long.
- **Name matching:** a holding whose name carries index numbers or names an index family takes only a record with the same
  numbers and families; otherwise the row shows dashes.
- **Direct rows** show the holding's own scheme: its Direct record, or, for an ETF or another single-plan scheme, its own record.
- **An ETF's record** is refused to a holding whose name shows it is not that ETF (a fund of funds, or a plan or an option the
  ETF's name does not carry); a fund beside the same house's ETF reads the fund's own record, and a bare name may read the ETF.
- **Retirement, pension and children's funds** read only a record of the same kind and plan, and a PF sub-plan only a PF
  record; on the current dashboard a Direct row is looked up by the holding's own name where its Regular record was not read by
  its exact name or a pin.
- **The renamed-scheme list** is read by the current dashboard in every section, as by the new one.
- `index.html` MD5 `C622D5973E3AD2152FD555CEEBF28CD8` → `915A9B7A94DC684942D9D2D8BF1FDA9A` (14,811,562 → 14,826,281 bytes). Record:
  [CR-0021](docs/change-requests/CR-0021-index-number-names.md).

### Changed (CR-0019, on both dashboards; live on 18 Dec 2026, PR #276)
- **MF Analysis** reads a fund's own risk record on the tab, the slide, the verdict and the drafted rebalancing rationale, as the new
  dashboard does; a renamed scheme reads the record of its present name or, where the risk data files it so, of its former name; the
  rationale applies the tab's five-year gate. One more line in the renamed-scheme list (ICICI Pru Healthcare Fund).
- **Rebalancing Impact** shows each line's share of the whole look-through on both sides of the plan.
- **Equity look-through and overlap** include equity funds of commodity-sector companies; funds that hold a commodity stay out.
- **Speed, same output:** a deck is written about seven times faster (sample book 10 s to 1.3 s; 300 holdings 37 s to 7 s) and the page
  opens a little sooner; the engine's result, the screens and every part of the downloads are equal before and after.
- **Market Update slides 7 and 8:** the two "Recent Market Updates" slides as an editable table and editable text, on the tab and in the
  deck; in the new dashboard's section 8 and deck too. `buildtools/build_market.js --recent`.
- `index.html` MD5 `224D405EADD27A31904E124E0DBF5352` → `C622D5973E3AD2152FD555CEEBF28CD8` (14,777,088 → 14,811,562 bytes). Record:
  [CR-0019](docs/change-requests/CR-0019-own-risk-record-impact-speed-recent-market.md).

### Changed (new build: the same figures, slides and inputs as the live page; `index.html` is unchanged; merged 18 Dec 2026, PR #275)
- **A holding's XIRR** comes from the transactions file where one is loaded, on the slides, the sheets, the contributors and the rationale.
- **Slides:** SWOT and "Portfolio at a glance"; every client's holdings in the family deck; the Direct Equity table; the insight lines;
  inception, AUM and market-cap columns on the Performance slides; dividers, disclaimer and closing as on the live page.
- **Workbook:** a Proposed Funds sheet With Rebalancing.
- **Inputs:** the bond file serves bonds held directly, matched by the bond's whole name; a PMS/AIF performance workbook, a vendor holdings
  sheet and a vendor debt sheet can be loaded; the Market Update slides can be replaced by pictures.
- **Screen:** uploads side by side; the Downloads panel opens with the full deck and the review type; long notes folded; the overlap as a
  picture; the rebalancing plan can be sorted and filtered; the as-on date is filled when a file is accepted;
  a fund's name keeps its room on a laptop screen, as the headings of the figures wrap.
- **Speed:** a full deck is written in about 1.5 seconds instead of 20 or more (`app/src/services/quick-pauses.ts`): the zip library's
  thousands of 0 ms pauses no longer wait 4 ms each. The deck's contents are the same.
- **MF Analysis** reads a fund's risk ratios only from the fund's own record, whatever its option or spelling; a fund without one shows
  dashes.
- **Performance:** a portfolio scheme or alternative fund that holds only debt shows the composite bond index, as the live page.
- **Holdings slides:** a group that runs over two slides prints its subtotal where the group starts; a dash inside a fund's name is a
  hyphen in the tables of the slides.
- **A release build** (`node scripts/build.mjs --channel release`), not used by any workflow yet.
- **Tests:** both dashboards are compared on the same invented books and on families of real fund names with invented money
  (`tests/parity/both-*.ts`, `--books sweep-1`); every difference has its reason in
  `both-dashboards-ledger.json`.

### Added (new build: the remaining tabs, carried over from the live page; `index.html` is unchanged; released 17 Dec 2026, PR #274)
- **IPS Profile Compliance** (section 2, C-12) and **MF Analysis** (section 5, C-18 and C-19).
- **Rebalancing** (section 6): the holding sheet, the impact, look-through and overlap after the plan, and the With Rebalancing slides
  (C-23, C-27 to C-29 and the after-plan forms of C-15 to C-17); **Current vs Sample** (C-26); **AI Analyst** (C-40).
- **Taxation** (section 7, C-34 to C-38) and **Portfolio Cost** (section 9, C-25).
- **Choices that differ from the live page:** the AI Analyst reads each holding's XIRR from the base file, as section 5 does, and uses no
  risk ratio of a fund under five years old; the 20% house limit is held again after every change to its draft; MF Analysis takes every
  spelling of a mutual fund.

### Changed (performance refresh of 15 Dec 2026 and CR-0018, on both dashboards; published 17 Dec 2026, PR #273)
- **Mutual funds and SIFs**, Regular and Direct, as on 15 Dec 2026. **PMS and AIF** as on 30 Nov 2026, from the Products Team's workbook and
  the Investment Reckoner's one-pagers; 13 new entries. A PMS or AIF in neither source keeps its returns and says their date.
- **The PMS and AIF tables state their own date** and take their benchmark rows at that date (new block `PA_BENCH`); a row of another date
  or with a condition on its figures says so; a debt PMS or AIF is grouped as debt.
- New `buildtools/build_pms_aif.js` with `pms-aif-map.json`; `build_sif.js` reads an issue of a day inside a month (`--as-on`).
- `index.html` MD5 `CFD056801A2A256035CCF381C74F0A50` → `224D405EADD27A31904E124E0DBF5352` (14,735,014 → 14,777,088 bytes). Record:
  [refresh log](docs/refresh-log/2026-12.md), [CR-0018](docs/change-requests/CR-0018-pms-aif-dates.md).

### Added (new build: Market updates section, Portfolio quants slide; `index.html` is unchanged)
- **Section 8, Market updates:** the month's six slides, edited on screen and built in the deck as text and charts (C-04), each with its
  month; a slide can be left out. The content comes from the page's own data block (`data/refdata/MARKET_UPDATE.json`).
- **Portfolio quants slide (C-20):** the figures of section 5's block for the family, a client or an adviser; no scores or risk ratios.
- **Debt averages:** a hybrid fund's weight is the live page's debt share, arbitrage funds included (the owner, 17 Dec 2026).

### Changed (CR-0017: hybrids in the debt averages, Tata SIF names, editable Market Update slides; live on 17 Dec 2026, PR #271)
- **Average YTM and modified duration** take hybrid mutual funds at their debt share; a hybrid tagged Debt, and retirement and
  children's funds, read their own look-through record. **Tata SIFs** are found by the house name. The same rules on `/next/`.
- **Market Update tab:** the six slides are edited on screen and built in the deck as text and charts; the pictures leave the page (KI-009).
- `index.html` MD5 `AEBF54D39DB4C43CF293559EEE676BB7` → `CFD056801A2A256035CCF381C74F0A50` (16,591,426 → 14,735,014 bytes). Record:
  [CR-0017](docs/change-requests/CR-0017-debt-averages-sif-names-market-update.md).

### Docs and tools (monthly runbook follow-ups of November 2026; no product change)
- **`docs/MONTHLY_REFRESH.md`**: the owner sends only the new benchmark days, which are added to the benchmark master and handed to the risk chain with `-SrcTsv`; how November handled the 40 carried look-throughs; the two expense-ratio layouts, the base ratio for both plans and `build_er.js --prev`; the SIF Regular and Direct pair; the test pins that move with new data.
- **New `buildtools/collate_benchmarks.js`** (collates the vendor benchmark exports into one master series; stops without writing on any doubt) and its test `tools/regression/BM-collate-benchmarks.js`, on invented workbooks. `index.html` is unchanged.

### Added (CR-0016: SIF Direct-plan returns in the Direct view, on both dashboards; live on 16 Dec 2026, PR #261)
- **`SIF_PERF_DIRECT`**, 41 schemes as on 30 Nov 2026, and the Direct view of the Performance tab for SIFs. `index.html` MD5
  `60D7130F7075F16A8F4EA72473633C7C` → `AEBF54D39DB4C43CF293559EEE676BB7` (16,578,116 → 16,591,426 bytes). Record:
  [CR-0016](docs/change-requests/CR-0016-sif-direct-returns.md); log: [docs/refresh-log/2026-11.md](docs/refresh-log/2026-11.md), section 12.
- **check-invariants** stops when the two SIF blocks are of different months.
- **Live on 16 Dec 2026 by PR #261 (merge `4c0646a`):** both pages read back after the merge equal the tested files; `/next/` is 12,790,561 bytes,
  SHA-256 `7fa7f2a331f913bb6db22ae416769af548e4f7426c7faab008e05dd23ecf723f`.

### Data (SIF performance from the updated regular file, 30 Nov 2026; live on 15 Dec 2026, PR #259)
- **`SIF_PERF` 30 → 41 schemes**; the returns of the 30 are unchanged, their AUM is updated. `index.html` MD5
  `ED9F09362BFF45CD33F81FD05F82EE0F` → `60D7130F7075F16A8F4EA72473633C7C` (16,574,463 → 16,578,116 bytes); no other block changes.
  Log: [docs/refresh-log/2026-11.md](docs/refresh-log/2026-11.md), section 11.
- **`buildSIF`** reads the vendor's new template; new `buildtools/build_sif.js` and test `tools/regression/SIF-reader-template.js`.

### Data (expense ratios on base terms for both plans, November 2026; live on 15 Dec 2026, PR #258)
- **`MF_ER_TABLE` rebuilt from the vendor's fuller November issue** (owner's instruction of 15 Dec 2026: the base expense ratio for the
  regular and the direct plan): 2,196 schemes, 14,749 keys. `index.html` MD5 `2CA01D28F8DFAE56862202269E3AADA2` →
  `ED9F09362BFF45CD33F81FD05F82EE0F` (16,568,865 → 16,574,463 bytes); no other block changes. Log:
  [docs/refresh-log/2026-11.md](docs/refresh-log/2026-11.md), section 10.
- **`buildER`** reads the two further columns and stops on a ratio column it does not recognise; **`build_er.js --prev`** starts from an
  earlier table; new test `tools/regression/ER-reader-layouts.js`.

### Data (November 2026 refresh: performance, SIF, look-through, risk ratios and expense ratios as on 30 Nov 2026; live on 15 Dec 2026, PR #257)
- **Fund performance (Regular and Direct), SIF performance, benchmark returns, the equity, hybrid and debt look-through, the stock master,
  the risk ratios and the expense ratios move to November 2026.** `index.html` MD5 `4EC2AD593398926D30EF18EF73F03AFC` →
  `2CA01D28F8DFAE56862202269E3AADA2` (16,545,749 → 16,568,865 bytes); `data/refdata` regenerated; `/next/` built from the same data,
  12,759,354 bytes, SHA-256 `fa6f39406cdbaa1a06c83299d751059e9b7a80b6812d0a98472a52861bf4902b`. Log:
  [docs/refresh-log/2026-11.md](docs/refresh-log/2026-11.md).
- **Risk ratios as on 30 Nov 2026** from the in-house workbook (1,088 funds; the control run as on 31 Oct 2026 reproduces October's
  metrics with 0 differing rows), built from a collated benchmark master that is kept outside the repository.
- **The 40 children's and retirement funds carried at the 31 Oct 2026 vintage are refreshed** from the vendor's November Other Funds
  file; one matured target-maturity debt fund stays at that vintage.
- **Expense ratios from the November file** (owner's ruling of 15 Dec 2026: its base column is the regular plan's ratio, its
  direct-plan column the direct plan's); 136 direct figures above their regular figure are cleared by the reader's existing test.
- **`buildtools/build_other_funds.js`** takes its months from `--vintage` and adds a fund's negative rows back in its 100% check;
  **`buildER`** reads the vendor's query layout.
- **`buildtools/build_refresh.js` reads the November issue as the vendor sent it:** equity analytics in numbered parts, the short file names, three rows
  above the header, the month cell checked against `--date`, the Direct monitor named without "Daily"; a carried record's rows keep their vintage date.
- **Tests pinned to October's data are re-pinned (tests and `tools/regression` only):** month facts re-derived, subjects chosen by property, the hybrid
  rulings' known answers on October's records frozen in `tests/fixtures/refdata-2026-10/`; parity ledger LT-23 gains three labels and LT-01 an edge book.

### Data (Market Update slides for Dec 2026, CR-0014; slides only; live on 10 Dec 2026, PR #178)
- **The Market Update slides are the six pages of the owner's "Monthly Outlook Pagers- Dec 2026" PDF (November data),
  labelled "Dec 2026" (6).** Rendered from the PDF with no Office. Nothing else changes: no REFDATA block, `DATA_DATES`,
  `data/refdata` or `/next/`. `index.html` MD5 `04079A77756282B284016FBFB02212C0` → `4EC2AD593398926D30EF18EF73F03AFC`
  (129,412 bytes larger). Log: [docs/refresh-log/2026-10.md](docs/refresh-log/2026-10.md), section 4c. **Live on 10 Dec 2026 by PR #178 (merge
  `5367b65`):** the page as served after the merge is 16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc` (read back by fetching it);
  `/next/` is unchanged at 12,458,696 bytes, SHA-256 `3cb8a03bb20563022f128e30f5fb09fd696687e91c22f0e9a3777141c488588e`. The owner's
  words: "Update the monthly outlook pager attached in the current live review dashboard, do it quickly and replace the old ones
  without changing anything else."; on the slides' gold-price and US-dollar figures, shown as the research team wrote them: "Yes, as
  they are (Recommended)".

### Changed (records, registers-27, 16 Dec 2026: docs only; no change to `index.html`, `app/` or data)
- **Scope:** PRs #265, #266 and #261; the Moderator's decisions D192 to D194; CR-0016 live; KI-516 updated; `docs/PROJECT_STATE.md`.

### Changed (16 Dec 2026: PR #266; plainer words on the client slides of the new build; the live page is unchanged by it)
- **#266 Deck (changes `/next/`: 12,777,655 bytes, SHA-256 `c087ee458a93b3c55a579bdbb9459ee61ed2ef551317b406272ca4954a70d6ab`):** "portfolio file", "transactions file", "benchmark XIRR" and "portfolio" for the engine's words; the overlap sentences name how many funds were compared; no "largest fund house" sentence where its share is missing; the scan of the client slides catches the retired words. Slides only: the screen, the workbook and every figure keep their words and values (D189, D191 to D194).

### Changed (records, registers-26, 15 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` and the live page byte-identical to their base)
- **Scope:** one entry for #262, #263 and #264 (15 Dec 2026), copied from the pull request texts; the Moderator's decisions D178 to D191 under the delegation (each one the owner can overturn; D183 overturns parts of D179 and D181, D185 replaces D178 and D182 (2)); the owner's row on the updated SIF files (the Direct file has its place in CR-0016, in review as PR #261); `docs/KNOWN_ISSUES.md`: KI-487 and KI-507 closed, notes on KI-500, KI-512 (lowered to P3) and KI-516, KI-517 to KI-520 added; `docs/PROJECT_STATE.md`.

### Added and changed (15 Dec 2026: PRs #262, #263 and #264; the contribution clause, three sentences that name their cause or their count, no percent of a market value at or below zero in the last places; the live page is unchanged by these pull requests)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge; the SHA-256 after #264 is `0b5af8b63897711af6ffa6c000740cb667480ce2137d7e7348d4283c4e364519`.
- **#262 Returns: the contribution clause prints only where a contribution exists (changes `/next/`: 12,763,461 bytes):** the notes "no flow in the transactions file" and "similar IRR name" (section 4, the Fund IRR sheet, slide C-24) name the base file's XIRR only for a holding that has a contribution: all named holdings have one, unchanged; some have one, "so any contribution they have uses the base file's XIRR"; none has one, no clause. On slide C-24 the rule that names the largest holdings and counts the rest can name one holding fewer in a few books. No figure, role, table or page count changes (D178, D182 to D185).
- **#263 Deck and returns: three sentences that name their cause or their count (changes `/next/`: 12,765,781 bytes):** the Review Snapshot says, with both dates, that no fund could be compared with its benchmark only because the Direct plans' data is of another date; "could not be assessed on the data supplied" carries its count when another test of the same row is counted after it; the weighted fund return (screen and sheet) names a Direct-plan fund whose scheme is not in the Direct data as that; the scan for engine text on client slides covers four more forms (tests only). No figure, date or page count changes (D179, D181, D183).
- **#264 Totals: no percent of a market value at or below zero in the last places (changes `/next/`: 12,766,710 bytes):** invested coverage is not applicable on a line whose market value is below zero and wherever the share falls outside 0 to 100 (screen note, slide footnote, Read Me, Portfolio Overview sheet), the note then counting the holdings; the worksheet's percents of a portfolio or a fund below zero show a dash or an empty field, as at zero; on the client and distributor allocation slides the count takes the place of a long list of names that would push the reason for a dash into the slide notes. No amount, return or page count changes (D186 to D188; KI-507 closed).

### Changed (records, registers-25, 15 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` and the live page byte-identical to their base)
- **Scope:** one entry for #237 to #256 (13 Dec 2026), copied from the pull request texts; the Moderator's decisions D133 to D177 under the delegation (each one the owner can overturn; D165 is recorded privately; the row of D175 records the owner's own instruction); the owner's instructions of 14 and 15 Dec 2026 for the November refresh as ten owner rows, in the words of the refresh log; `docs/KNOWN_ISSUES.md`: KI-448 closed by PR #253, KI-504, KI-505 and KI-506 closed, notes on KI-374, KI-458, KI-487, KI-495, KI-499, KI-500, KI-507 and KI-512, KI-513 to KI-516 added; the decision log's "Built" column for D121 to D128 and D131; `docs/PROJECT_STATE.md` (PRs #258 and #259 are live); the heading of the SIF data entry (PR #259 is live).

### Added and changed (13 Dec 2026: PRs #237 to #256; the worksheet's second screen, one mutual fund book, one date for the return data, the guarded join, the Direct-plan reading, no percent of a total at or below zero, the client deck without engine text, working marks or pointers to the screen, and the Portfolio Quants block on the screen; the live page is unchanged by these pull requests)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge; the SHA-256 after #256 is `b73c64baa93c89bfd6f9035b1c047dfc0c1060219beb5d42c792d56abab5fef9`. "The Moderator's decision" means a decision under the owner's delegation of 10 Dec 2026 (decision log section 2.6; he can overturn it). Full-suite counts are those the pull request texts give.
- **#237 Records round 24, second part (documents only; `/next/` unchanged: 12,658,880 bytes):** the entry "records, registers-24" below.
- **#238 Worksheet: the screen, part 2 (changes `/next/`: 12,685,493 bytes):** where redeemed money goes (each Exit or Partial row names its proposed funds, by share or by amount, with the row's "Unallocated" under it); the New Addition row (a fund the client does not hold, with its client and amount); the fund picker (the app's own list plus a typed name; a result says when the fund is already held, held by another client, or held but excluded from this review). Wordings (the Moderator's decisions D125): "Row n: choose the client.", "Choose the client", "Remove the proposed funds first to change this row to Retain or Top-Up." Nothing outside the worksheet changes. Departures told to the owner: "Unallocated" is shown under each row where the live dashboard shows it once under the totals; a New Addition picked with no amount yet dashes the totals strip. Full suite 5,566 of 5,566 in Asia/Kolkata (5,565 in UTC: a 1 ms limit in an earlier test, see #239); browser tests by keyboard only 48 of 48; two reviews, both GO.
- **#239 Tests: the fund-list memoisation test no longer depends on a 1 ms limit (tests only; `/next/` unchanged: 12,685,493 bytes):** the second assertion's limit is 50 ms; the identity assertion is unchanged; the file 15 of 15 in both zones.
- **#240 Returns: one mutual fund book for the fund-house figures and the return coverage (changes `/next/`: 12,686,130 bytes):** the fund-house book's product test is exported (`inMfBook`) and used by the fund-house figures, the fund-quality reader and the weighted returns, holding by holding; "Mutual Fund SIF", "Mutual Fund (GIFT City)" and "ETF Shares" join as funds with no returns; government securities, pension and insurance products are no longer counted as funds; a mutual fund row of negative value follows the fund-house book and its fund-quality watch line no longer prints; no new wording. Full suite 5,518 of 5,518 in both zones; two reviews GO WITH FOLLOW-UPS (code: 35 synthetic families, 124 scopes, the two books differed in 61 before and in none after, 500 random families 0 differences; financial: nine families, every figure equal to a hand calculation). The Moderator's decisions D128 (1) and D138. KI-505 closed; KI-513.
- **#241 Client deck: the SWOT slide no longer prints the engine's own text (changes `/next/`: 12,688,185 bytes):** plain counts per quadrant and a sentence saying where a quadrant's findings can be read, printed only when true for all of them ("They are on the Observations slide.", "They are on the Review Snapshot slide.", "Their texts are not in this deck."; none in a mixed case; worked out from the ids the deck's own slides print, never by matching words); the status note is no longer printed on the slide; the engine-text scan asserts the SWOT slide and its notes page; the screen and the workbook keep every technical line. Full suite 5,586 of 5,586 in both zones; two reviews (code: 41 synthetic families, every other deck part identical, 1,094 of 1,094; financial: every count and sentence checked, one sentence that was untrue in a picked deck without the Observations slide found and fixed). The Moderator's decision D140. KI-487.
- **#242 Returns: one date for the return data on every screen, slide and sheet (changes `/next/`: 12,687,518 bytes):** one function (`returnDataDay`) gives the date wherever it is printed or compared: the month end when that month end falls on or before the file's stated day and within 7 days of it, otherwise the stated day; two return tables are compared when their dates by that function are equal; no figure changes, only dates, serials and the fingerprints that hold a date. Full suite 5,589 of 5,589 in both zones; two reviews (the rule against an independent rule over 1,828 days in both zones: no difference; 48 synthetic families against main). The Moderator's decisions D136, D137 and D142. KI-514.
- **#243 Returns: two different funds never share one set of transactions (changes `/next/`: 12,692,777 bytes):** a guard in front of the unchanged name matcher: plan, option, payout form and every number in the name must agree; each name the guard accepts is tried on its own and a holding joins only if exactly one remains, whatever the order of the names; an ISIN in the Indian layout, a folio number of five or more digits and "-P" or "-R" after IDCW or Div are read through; a refused holding shows the base file's XIRR with its "b" mark; no wording changes. Full suite 5,652 of 5,652 in both zones; two reviews and three re-checks (no wrong join in 581 cases, 539 right and 42 refused; 10,000 and 24,000 shuffles: no difference). The Moderator's decisions D127, D133, D141 and D143. KI-504 closed; KI-512.
- **#244 Allocation: no percent of a total below zero (changes `/next/`: 12,693,889 bytes):** a share of a total below zero is a dash with the scope sentence or the client sentence, on the screen, the slides and the workbook; the export gate treats such a total as it treats zero; every rupee figure, XIRR and count is unchanged. Full suite 5,582 of 5,582 in both zones; two reviews (code: 32 synthetic families, 152 scopes, 97 cells showed a percent before and none after). The Moderator's decisions D124 (3), D128 (4), D139 and D144. KI-507.
- **#245 Client deck: no working mark, owner or decision reference on a slide or its notes (changes `/next/`: 12,698,553 bytes):** each sentence that carried a mark prints in a deck form without it, chosen by an exported constant or an id, never by matching words; in a picked deck without the Observations slide the Review Snapshot footnote ends "it is not among the slides of this deck."; the scan asserts the mark and decision-id patterns on every slide and notes page. Full suite 5,606 of 5,606 in both zones; two reviews GO WITH FOLLOW-UPS (code: 36 synthetic families, 88 deck paragraphs changed and 288 moved page only). The Moderator's decision D145. KI-487.
- **#246 Returns: a Direct-plan holding is read at its own plan's figures (changes `/next/`: 12,701,413 bytes):** one plan decision (`mfPlanRead`) shared with the weighted-return table; a Direct-plan holding is its own fund at its Direct record and gets no figure where none exists; return dates are compared through `returnDataDay`. Full suite 5,715 of 5,715 in both zones; two reviews GO WITH FOLLOW-UPS (code: 68 synthetic families, 328 of 328 funds at their own plan's figures against 72 not before; financial: 16 hand-worked families). The Moderator's decisions D134 to D136 and D146. KI-506.
- **#247 Returns: an exactly equal name always joins (changes `/next/`: 12,701,330 bytes):** "equal" means the same name after the matcher's own label folding; unequal names are decided as before. Full suite 5,687 of 5,687 in both zones; two reviews GO and GO WITH FOLLOW-UPS (no different fund joins in 603 and 2,500 random books). The Moderator's decision D143.
- **#248 Returns: no share, contribution or role of a total at or below zero (changes `/next/`: 12,702,760 bytes):** the Contributors screen, slide and Fund IRR sheet print no allocation, contribution in points or role for such a scope, one list with the scope's sentence; the adviser-scope Portfolio Overview sheet reads "NOT APPLICABLE" with the sentence and the client-scope sheet gains the client sentence. Two tests pin the known gap of a total that is zero only through rounding. Full suite 5,755 of 5,755 in both zones; two reviews (financial: 18 books by hand). The Moderator's decisions D144, D147 and D149. KI-507.
- **#249 Performance: a Direct-plan holding on its own row at its own plan's figures (changes `/next/`: 12,705,139 bytes):** in the Regular-plans table, the Performance slide and the Performance sheet; marked "d" with a note; with no Direct record a blank row and the existing sentence; the weighted table, the fund-quality findings and the Direct-plans list are unchanged. Full suite 5,765 of 5,765 in Asia/Kolkata; in UTC 5,764 of 5,765, the one failure being the overlap slide's wall-clock test (KI-448, closed by #253). Two reviews (61 and 23 books). The Moderator's decisions D136, D137, D156 and D157. KI-506.
- **#250 Deck: no pointer to the review screen on a client slide (changes `/next/`: 12,709,693 bytes):** wording that stands on the slide alone; the "further" lines say "finding" and say where the rest is; the overlap slide is titled "Overlap of the selected funds" and its legend reads "Fills of this slide:"; a mutual fund of negative market value is named once in the deck with a sentence that says only what that deck's scope shows. The screen and the workbook are unchanged apart from the Audit Log line that records the deck. Full suite 5,800 of 5,800 in both zones; pointers to the screen on slides and notes pages 43 to 0 in 68 families; two reviews and a fix round, both GO. The Moderator's decisions D150, D151 and D155. KI-487.
- **#251 Fund quality: two plans of one scheme are never a pair (changes `/next/`: 12,710,500 bytes):** the fund record carries the scheme and the plan its figures are read at; when the only possible pair is the other plan of the same scheme the finding is silent; a Regular fund beside another scheme's Direct plan is still a pair. Full suite 5,816 of 5,816 in Asia/Kolkata; in UTC 5,815 of 5,816, the one failure being the same wall-clock test. Two reviews, both GO (53 families, 138 scope blocks). The Moderator's decisions D153, D154 and D159. KI-506.
- **#252 Returns: a true note for a holding whose flows are under a similar name (changes `/next/`: 12,718,229 bytes):** a refused holding has its own note ("... not matched to the flows the IRR file holds under a similar name, so its contribution uses the base file's XIRR: ..."), never saying the two are the same fund; the similar name reads "not matched to a holding", not "Redeemed"; the screen, the Fund IRR sheet, the client sheet and the Contributors slide tell one story, and the slide keeps its page count. Full suite 5,823 of 5,823 in UTC; in Asia/Kolkata 5,822 of 5,823, the one failure being the overlap slide's timing test under load. Two reviews and a fix round, both GO (60 and 14 books). The Moderator's decisions D147, D149, D158 and D161. A known gap is pinned (KI-516).
- **#253 Tests: the overlap slide's timing test no longer depends on machine load (tests only; `/next/` unchanged: 12,718,229 bytes):** 150 and 300 funds are measured in one process and 300 must cost less than 6.5 times 150 (ratio 3.3 to 3.6 in seven runs under load; the fault the test was written against costs 8 times and more), with an absolute bound of 20 seconds. The Moderator's decision D161. KI-448 closed.
- **#254 Deck: one voice on the client slides (changes `/next/`: 12,719,844 bytes):** a test "found nothing" (not "did not fire"); a "finding" (not a "fired observation"); a test "looks at" a quadrant; "not yet part of this review"; counts come from the composition's own results, never from matching words; the scan keeps each pattern's flags and so catches the program's words in any letter case. Full suite 5,865 of 5,866 in both zones (the one failure was a unit test pinning old words, re-pinned in the last commit); two reviews (74 and 24 decks). The Moderator's decisions D148, D151 and D163. KI-487, KI-516.
- **#255 Screen: the Portfolio Quants block in section 5 (changes `/next/`: 12,730,471 bytes):** tiles for the number of funds and the weighted 3Y and 5Y returns of current holdings; a table with one row per category (funds, share of the mutual fund book, 1Y, 3Y and 5Y returns) and the Total; the sentences that keep each figure true; one reason when the block cannot be drawn; no score, rank, risk ratio, rolling return or index-overlap figure; no slide and no sheet: every deck paragraph and workbook cell is unchanged. Full suite 5,873 of 5,873 in both zones; two reviews (33 and 7 books). The Moderator's decisions D131, D134, D135 and D164. KI-374, KI-513.
- **#256 Totals: a total whose parts cancel exactly is zero (changes `/next/`: 12,733,055 bytes):** a compensated sum of the parts; when it cannot be told from zero the total is exactly 0, and a real remainder, a fraction of a paisa included, keeps its value bit for bit; the export check uses the same rule and is not loosened; a client or an adviser whose total is exactly zero reads "NOT APPLICABLE" with the existing zero sentence. The first version rounded every total to the paisa and was refused by the financial review. Full suite 5,878 of 5,878 in both zones; two reviews and their re-check after two fix rounds (210 and 216 books). The Moderator's decisions D149, D152, D153, D160, D162 and D166. KI-507, KI-515.

### Changed (records, registers-24, 13 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` and the live page byte-identical to their base)
- **Scope:** one entry for #233 to #236 (12 and 13 Dec 2026), copied from the pull request texts; the owner's rulings 33 and 34 as owner rows; the Moderator's decisions D122 to D132 under the delegation (each one the owner can overturn); `docs/KNOWN_ISSUES.md`: KI-504 updated, KI-505 to KI-512 added, notes on KI-487, KI-495, KI-499, KI-500, KI-374 and KI-386; TA-28, its active-change entry and the CR-0015 index row (a change to the live page's join of IRR-file transactions to holdings: prepared, not published); `docs/coordination/PENDING_USER_INPUT.md`: no new question, none answered; the matrix rows and the regression plan row AC-02 checked against the code and the test header; `docs/PRD.md` section 13; `docs/PROJECT_STATE.md`.

### Added and changed (12 and 13 Dec 2026: PRs #233 to #236; the client deck's Review Snapshot and Observations slides without engine text, records round 23, the proof that client and adviser scopes add up and plain sentences on the Performance, Overlap and Contributors slides; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge. "The Moderator's decision" means a decision under the owner's delegation of 10 Dec 2026 (decision log section 2.6; he can overturn it).
- **#233 Client deck: no engine text on the Review Snapshot and Observations slides (changes `/next/`: 12,657,800 bytes, SHA-256 `0847e9cae150c49556553ea10640c79ca022029bb6dfd15e55d8132b704f01ac`):** a new file of plain reasons, matched by exact engine path, status and reason, never by words; one whole-family sentence when a rule has no plain reason; the Review Snapshot rows say "could not be assessed" with the plain reason, hidden and left-out findings are counted without ids, a data-quality line prints only when something is wrong; the Observations slide uses the same forms; a permanent scan over 20 synthetic families fails if an engine key, a status in capitals or a composer reason reaches these slides or their notes (working marks are reported only); the screen and the workbook keep the technical lines (the workbook differs only in the Audit Log's deck-export line). Rule ids on the Review Snapshot 166 to 0, statuses in capitals 57 to 0, engine keys 52 to 0 in 20 families; 4,805 other slide texts identical; full suite 5,500 of 5,500 in both zones; two reviews GO WITH FOLLOW-UPS (code: 31 families; financial: every plain reason true where it prints). The Moderator's decisions D102, D103, D106, D109, D112, D119 and D123. KI-487 first piece.
- **#234 Records round 23 (documents only; `/next/` unchanged: 12,657,800 bytes):** the entry "records, registers-23" below.
- **#235 Tests: client and adviser scopes add up to the family; titles and file names carry the scope (tests only; `/next/` unchanged: 12,657,800 bytes):** one new file `tests/acceptance/ac-02-scopes-add-up.test.ts`, 19 tests, three invented families; client and adviser scopes each add up to the family to the paisa (market value, invested value, gain, by asset class and by fund house); figures that do not add (XIRR, percentages) re-derived by hand per scope; titles and file names carry the scope and never another client's name; three EXPECTED GAPS pinned (KI-511); full suite 5,523 of 5,523 in both zones (the new file 19 of 19).
- **#236 Client deck: plain sentences on the Performance, Overlap and Contributors slides (changes `/next/`: 12,658,880 bytes, SHA-256 `24e5038463530033a03f298307faa8c2776ab06efbc920a85cb09883589c8a30`):** unmatched holdings: one wording on the screen and the slide ("1 holding is not matched to the return data, so its returns are not shown: X." and its plural); a missing benchmark: "Benchmark returns not in the data, so not shown: <index> (<group>)." on the screen, the slide and the workbook's note row; categories with no benchmark (deck): "No benchmark is shown for the category <name>." (the screen keeps its fuller reason); the Overlap slide: "A pair from 99.50% up prints 100.00%: the two are taken as the same portfolio." and "Overlap with an index is not shown."; not printed on a deck: the reconcile note and the line for zero flows without a distributor. Each form is chosen by note id or by an exported constant compared exactly, never by matching words. No figure changes. A new test file fails when an old sentence is put back; full suite 5,512 of 5,512 in both zones; two reviews GO WITH FOLLOW-UPS (code: 40 synthetic families, 686 slides, the 96 that differ are only these three slide kinds; financial: every new sentence is true where it prints). The Moderator's decisions D122, D126 and D130. Follow-ups: KI-509, KI-510; a sentence on the Contributors slide still points to a line a slide does not have (the one-wording piece).

### Changed (records, registers-23, 12 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #214 to #232 (11 and 12 Dec 2026), copied from the pull request texts and the reviews' follow-ups; the owner's rulings 29 to 32 and his two instructions of 12 Dec 2026 as owner rows; the Moderator's decisions D60 to D121 under the delegation (each one the owner can overturn); `docs/KNOWN_ISSUES.md`: KI-480 closed, notes on the rows named in `docs/PROJECT_STATE.md`, KI-487 to KI-504 added (KI-487 and KI-504 are open release blockers); `docs/coordination/PENDING_USER_INPUT.md`: question 88 added, 85, 86 and 87 updated, none answered; the matrix and regression plan rows checked against the code and the test headers; `docs/PRD.md` section 13; `docs/PROJECT_STATE.md`.

### Added and changed (11 and 12 Dec 2026: PRs #214 to #232; the Review Snapshot, title, allocation, performance and Contributors slide corrections, the first screen of the manual worksheet and its calculation and store; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge. "The Moderator's decision" means a decision under the owner's delegation of 10 Dec 2026 (decision log section 2.6; he can overturn it).
- **#214 Review Snapshot: a shortened fund list no longer costs another finding its sentences (changes `/next/`: 12,550,520 bytes):** the other rows keep the form they had
  before the shortening and the list takes the room that is left; only if not even one name fits do the other rows give way, just far enough for one name, and the list then
  prints as many names as fit in that room; if nothing fits the title row stays. The approved sentence and "and N other funds" print whole or not at all; the names are the
  first of the existing order. Of 864 test decks 858 are identical part by part; the other 6 differ on this slide only. The Moderator's decisions D52, D57 and D60. Two
  reviews (code: 940 generated cases, no throw; figures and what a client reads: 14 cases). Merged before records round 22 (round 22 still called it in build). KI-474 narrowed. Full suite: 5,067 of 5,067 in UTC; in Asia/Kolkata 5,066 pass, the one failure being the known wall-clock timing test on a loaded local machine.
- **#215 deck: the title slide and the file's title say the scope (changes `/next/`: 12,553,784 bytes):** at a client or adviser scope the scope's label, in the words the other
  slides already print for it, is the first line of the existing date box (no new box); the file's title property reads "<family> Portfolio review, Client 1" or "..., Adviser 2",
  never a name; with no family label typed the title slide draws no label box and the date moves up; the family label is normalised (runs of spaces no longer make the deck
  fail); a deck is never refused (a family label that cannot fit beside the scope line is left out; a scope label too long to fit prints the position word). A family deck
  with a typed label is byte-identical. The Moderator's decisions D44, D54, D55 and D58. Two reviews (code: 608 generated cases, no throw, no name in the file properties;
  what a client reads: five scopes). KI-455 narrowed. Full suite in Asia/Kolkata and in UTC: 5,080 tests, 5,079 pass in each (the one failure is the known wall-clock timing test on a loaded local machine; before the last merge of main: 5,068 of 5,068 in both).
- **#216 CI: the test job gets 30 minutes instead of 15 (`/next/` unchanged):** the suite runs twice in the `next` job (Asia/Kolkata and UTC) and took 13 to 15 minutes on a hosted
  runner; at the limit of 15 minutes a slower runner was cancelled during the second run with no test failing (it happened on a documents-only pull request and on one run on
  main on 11 Dec 2026). One line of the workflow and its comment. The owner's "Yes, raise it" (12 Dec 2026). A later piece may run the two time zones as parallel jobs. No test or application code changes.
- **#217 tests: privacy scan of decks made for one client or one adviser (tests only; `/next/` unchanged):** a synthetic family (three clients, one split between two advisers,
  a holding with no client, one with no adviser, an excluded one, a negative one) goes through the real store and deck builder at every client and adviser scope; every slide
  text, speaker note, alt text, chart cache, chart workbook cell and document property of 37 decks is searched for any out-of-scope client label, adviser label, holding name
  or amount: none found; negative controls prove the scan finds a planted leak in each of the five kinds of part. Six tests for a deck built before the overlap fund or threshold
  changed. One expected gap pinned: when two clients carry the same label the title slide prints the picker's working ending "(in the base file: ...)". KI-501. Full suite: 5,110 of 5,110 in Asia/Kolkata and in UTC; the new files 30 of 30 in both.
- **#218 allocation slides: no refused deck, a count when names cannot fit (changes `/next/`: 12,555,181 bytes):** a long list of clients or distributors left out of the chart no
  longer stops the deck from building; the box that replaces a chart reads "Chart not drawn." followed by the sentence saying who is left out and why; when names cannot fit,
  "N clients with a market value of 0 or less, or with a negative part, are left out of the chart; their names are in the notes under this slide." (only named clients or
  distributors are counted; the full sentence is in the speaker notes); "Further reasons for a dash are in the notes under this slide." prints only when the slide shows a dash;
  the Distributor Allocation slide is under AC-20. The Moderator's decisions D53, D61 and D65. 320 generated families: no throw, every count right. Two reviews (financial: 36
  cases per slide; code: 360 generated families). KI-475 narrowed; KI-500. Full suite: 5,108 of 5,108 in Asia/Kolkata and in UTC; AC-20 19 of 19.
- **#219 performance: a group with no fund to show still footnotes its benchmark reasons (changes `/next/`, same size: 12,555,181 bytes):** the screen and the performance slide now say
  in the notes why a group's benchmark cannot be shown (series missing, benchmark not named, not recognised, equity-only), as the workbook did; no new wording; the sentences about
  the funds come before the benchmark reasons, one order everywhere. The Moderator's decisions D63, D66, D80 and D83. The financial review refused the first version on the
  order of the notes; after the fix both reviews GO. KI-480 closed. Full suite: 5,146 of 5,146 in Asia/Kolkata and in UTC; the AC-11 and performance files 61 of 61 in both.
- **#220 worksheet: the plan model and the pure engine that applies it (`/next/` unchanged: nothing imports the engine yet):** the first piece of the manual worksheet: the
  analyst's rows (Exit, Retain, Partial Rebalance, New Addition, Top-Up; an amount or a percent; where each redeemed rupee goes), money held in whole paise and percents in whole
  basis points, one bad row refuses the whole plan with every refused row listed in words, three totals (Amount Being Rebalanced, Proposed for Redeployment, Unallocated), the
  holdings after the plan; no rule, no suggestion, no tax or exit-load figure. The Moderator's decisions D68 to D75 and D82. 4,024 generated plans: no throw, money exact to the
  paisa; 11 hand-worked plans equal to the paisa. Both reviews refused the first version on small points (a negative-value holding stopped the calculation; a rounding slip on
  negative percentages); after the fix both GO WITH FOLLOW-UPS. KI-493. Full suite: 5,210 of 5,210 in Asia/Kolkata; 5,209 of 5,210 in UTC (the one failure is the known wall-clock test "300 funds under 5 s of CPU" on a loaded machine); the piece's tests 72 of 72 in both.
- **#221 Review Snapshot: overlap share and neutral lines for silent families (changes `/next/`: 12,558,411 bytes):** the overlap tile's note ends with how many pairs of the
  funds ticked share 35.00% or more; when the overlap, concentration or fund-quality rule was evaluated and its trigger was not met the row prints the rule's own neutral line, only
  where it can be known (the reason is exactly "trigger not met"; for concentration only when funds with no fund house given cannot put a house above the cap, else section 2's
  existing sentence; for fund quality only when at least 50.00% of the mutual fund book could be compared); a row with no neutral line keeps its "Not built: ..." tail. The
  Moderator's decisions D4 and D5 (revised), D67, D76 to D79. 26 of 34 compared decks byte-identical; 8 differ on this slide only. The financial review refused the first version
  on the two guards; after the fix both reviews GO WITH FOLLOW-UPS. KI-496. Full suite on the final head: 5,182 of 5,182 in Asia/Kolkata and in UTC; the piece's files 277 of 277 in both.
- **#222 worksheet: the plan in the store (changes `/next/`: 12,564,650 bytes; no screen, no file content):** add, change and remove a row and the "keep the Unallocated Balance as cash"
  tick; the plan resets only on a new base file, an unreadable or refused file, or Remove, and survives an as-on change, a label edit, a monitor upload and a failed recalculation
  (a row whose holding has gone is kept and refused in words); the plan is outside a Review Only file's identity (bytes identical with and without a plan); audit entries hold
  positions and counts only. The Moderator's decisions D68, D72 and D90. 1,200 random sequences of 30,000 events kept or reset the plan exactly as decided. Both reviews GO WITH
  FOLLOW-UPS. KI-493. Full suite: 5,290 of 5,290 in Asia/Kolkata and in UTC.
- **#223 performance: no lone benchmark row, no empty table (changes `/next/`: 12,564,842 bytes):** a group in which no fund could be shown is no longer drawn (its notes still name or
  count the funds and say why); "Benchmarks as on" prints only beside a benchmark row; a bucket with no row prints its title and notes and draws no table and leaves out the note on how
  returns are stated; the workbook's Performance sheet and the Review Snapshot are unchanged; the deck acceptance test still checks a drawn performance table through a one-fund deck.
  The Moderator's decisions D81 and D84 to D86. 39 fixture families before and after. Both reviews GO (financial with follow-ups). Release blocker closed: KI-488. Full suite: 5,264 of 5,264 in Asia/Kolkata and in UTC.
- **#224 Contributors slide: the base-file XIRR note no longer takes the table's room (changes `/next/`: 12,566,589 bytes):** the note keeps the true count of holdings whose XIRR is taken
  from the base file, names the first few that fit (at most five, never fewer than one) then "and K more", the same note on every page; each such row stays marked on the table; the
  screen and the workbook name every holding; where all names fit the slide is byte-identical. The worst measured case goes from 12 pages to 1. The Moderator's decisions D87 to D89.
  Both reviews GO (financial with follow-ups). Release blocker closed in part: KI-489. Full suite: 5,261 of 5,261 in Asia/Kolkata and in UTC.
- **#225 worksheet: the list of funds that can be added (`/next/` unchanged: nothing imports it yet):** 4,706 entries from the embedded performance tables, the look-through names and
  files uploaded in the review; a typed name is kept exactly as typed and marked as having no data; a benchmark row is never offered; no asset class is guessed (taken from the
  monitor's sheet only where that sheet holds one asset class; 1,481 entries read "Not classified" with a reason); held funds are marked per client; a Direct plan and its Regular
  twin are two entries. The Moderator's decisions D73, D91 and D92. One review (code and domain) refused the first head because a sheet that mixes asset classes was read as Debt;
  after the fix GO WITH FOLLOW-UPS. KI-494. Full suite: 5,315 of 5,315 in Asia/Kolkata and in UTC; the page's bytes equal the base's.
- **#226 deck acceptance: recognised funds join the AC-20 family (tests only; `/next/` unchanged):** AC-20 was built from a family whose funds the reference data does not recognise;
  three recognised funds join it, with new assertions (the performance tables by bucket; one fund's row equals the one-fund deck's row; the Observations slide's text-box count);
  one EXPECTED GAP pinned (the app's text-box budget for the Observations slide is below what the slide draws with a matched fund). The Moderator's decision D87 (1). KI-502. AC-20: 20 of 20 and the full suite 5,333 of 5,333 in Asia/Kolkata and in UTC.
- **#227 Contributors slide: the caveat stays on the slide; largest holdings named first (changes `/next/`: 12,568,755 bytes):** "(an approximation, not an attribution)" is protected on
  the face of every page that shows contributions (before, 58 of 135 measured scopes had a page without it); the note names the largest holdings by current market value first
  (a missing value last; ties in the file's order) and ends "and K other holdings"; decision and requirement ids leave the slide's face and its notes page; the screen and the
  workbook keep the file's order and their ids. The Moderator's decisions D97, D102, D108 and D111. Both reviews GO WITH FOLLOW-UPS. Release blocker closed: KI-490. Full suite: 5,338 of 5,338 in Asia/Kolkata and in UTC.
- **#228 worksheet: corrections to the calculation and the store (changes `/next/`: 12,603,736 bytes; nothing on screen):** a fund is "already held" only through an included holding
  of the same instrument and plan; the below-zero refusal only when every included holding is below zero; a malformed row is refused with an existing sentence and never throws;
  the audit detail carries the row's own number; the fund list is read through one memoised store method and one function reads the plan against it. The Moderator's decisions D94,
  D98 and D101. Every reported fault reproduces at the base and is gone at the head; 2,000 random plans: no throw. Both reviews GO WITH FOLLOW-UPS. KI-493. Full suite: 5,364 of 5,364 in Asia/Kolkata and in UTC.
- **#229 Review Snapshot: the share of the 10 largest companies (changes `/next/`: 12,604,914 bytes):** one note line, "The 10 largest companies are 48.20% of the gross equity looked
  through." (fewer than ten: the number ranked; one company: the share is not shown; missing: not available), the same figure and count as the concentration card; a reason for a missing
  figure prints only from a short allow-list of plain reasons, compared exactly; no note when the scope has no equity view. A fully covered note costs the shortened list no names;
  under partial coverage it can cost up to six names in the largest cases (the dropped names stay counted in "and N other funds"). The Moderator's decisions D105, D112, D113 and
  D118. 39 families: 24 identical, 15 differ on this slide only. Both reviews refused the first version (a working mark could reach the slide; "holdings" meant two things); after
  the fix both GO WITH FOLLOW-UPS. KI-497. Full suite: 5,356 of 5,356 in Asia/Kolkata and in UTC.
- **#230 Contributors slide: the note gives the count when a name does not fit (changes `/next/`: 12,605,100 bytes):** when even one holding's name does not fit beside the caveat the
  note names no holding and gives the count ("3 holdings of this scope have no flow in the transactions file, so their contributions use the base file's XIRR."); each such row stays
  marked; a note that fits is unchanged (335 measured scopes byte-identical); with the largest holding's name at 100 to 400 characters no page has one row. The Moderator's decision
  D114. Both reviews GO. Release blocker closed: KI-491. Full suite: 5,339 of 5,339 in Asia/Kolkata and in UTC; decks and workbooks for 48 synthetic families byte-identical.
- **#231 worksheet: the screen, part 1 (changes `/next/`: 12,646,766 bytes; section 6 of the app):** five action boxes (Exit, Retain, Partial Rebalance, New Addition, Top-Up) and a plan table
  that starts empty; rows for funds a client holds, with linked amount and percent, an action select and a rationale; the totals strip (Total Portfolio CMV, Amount Being Rebalanced, %
  of Portfolio Rebalanced, Proposed for Redeployment, Unallocated Balance, the cash tick); every refusal beside its row ("Row n: reason."); a typed amount never silently becomes another
  amount; an excluded holding is not offered and a holding below zero has its own label. Not in it: where redeemed money goes, the fund picker, the holdings after the plan, the With
  Rebalancing files. The Moderator's decisions D95, D98 to D101, D115 to D117. Browser tests 246 of 246, keyboard only. The financial review refused the first version on one wording
  fault (an excluded holding's entry could be mistaken for the client's real holding; every figure right to the paisa); after the fix both GO WITH FOLLOW-UPS. KI-495. Full suite: 5,450 of 5,450 in Asia/Kolkata and in UTC.
- **#232 Performance slide: a page with no table says why in its body (changes `/next/`: 12,648,643 bytes, SHA-256 `935f8c20...`):** a bucket with nothing to tabulate prints its notes in one
  body text box ("C-22 notes", 9 pt) in the same words and order; notes that do not fit go to the footnote, then to the slide notes behind "More notes in the slide notes."; a slide with a
  table is byte-identical (0 of 52 changed; 135 of 135 table-less slides changed as intended). The Moderator's decisions D107 and D110. Both reviews GO WITH FOLLOW-UPS. Release blocker
  closed: KI-492. Full suite: 5,471 of 5,471 in Asia/Kolkata and in UTC.

### Changed (records, registers-22, 11 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #205 to #212 (11 Dec 2026), copied from the pull request texts, the workers' record lines and
  the reviewers' notes, and the Moderator's decisions D50 to D59 under the owner's delegation of 10 Dec 2026. No new owner ruling was made on 11 Dec
  2026 about what a screen, slide or sheet shows. `docs/project-control/DECISION_LOG.md`: the ruling-23 row says PR #207 built it; section 2.6 gains
  D50 to D59 (each one the owner can overturn) and its "Built" column names the PR for D7, D11, D12, D20 to D22, D36 and D47 to D49.
  `docs/KNOWN_ISSUES.md`: KI-423, KI-440, KI-467 and KI-468 closed; notes on KI-384, KI-386, KI-449, KI-457, KI-458 and KI-471; KI-474 to KI-486 added.
  `docs/coordination/PENDING_USER_INPUT.md`: question 87 added; 77, 83 and 85 updated; none answered. `docs/new-build/05-feature-parity-matrix.md`
  (14 rows to "in progress", each checked against the code and its test header; none at parity; the navigation rows' components corrected) and
  `08-regression-test-plan.md` (AC-03, AC-11, AC-15, AC-16); `docs/PRD.md` §13 status; `docs/PROJECT_STATE.md`.

### Added and changed (11 Dec 2026: PRs #205 to #212; the two allocation slides, the shortened fund list, the scoped workbook, the deck's mode property and two proof pieces; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge. "The Moderator's decision" means a
decision under the owner's delegation of 10 Dec 2026 (decision log section 2.6; he can overturn it).
- **#205 records round 21:** the entry "records, registers-21" below. Docs only; `/next/` unchanged (12,520,232 bytes).
- **#206 deck: the Client Allocation slide, C-09 (changes `/next/`: 12,537,839 bytes):** under "Asset mix of each client (% of that client's market
  value)" a native, editable 100% stacked bar chart, one bar per client, and below it the screen's Client Allocation table as a native table, cell for
  cell (no second calculation; each bar on that client's own Grand Total, unrounded; one-decimal labels, none under 2%). A client with a market value of
  0 or less, or a negative part, stays in the table, is left out of the chart and is named in the footnote. Clients in blocks of 10, the table running
  on with "(n/N)". Family scope only (the owner's ruling of 7 Dec 2026): not offered for one client or one adviser, with the reason in words. Decks
  without the slide are byte-identical. The title, heading, chart form and footnote are the Moderator's decisions (D20 to D22, D36, D49). Not
  checked: how PowerPoint renders the chart (question 85). Full suite 4,958 tests, all pass (Asia/Kolkata and UTC). Two reviews (code; financial).
- **#207 Review Snapshot: a long lagging-funds list prints as many names as fit, then the count of the others (changes `/next/`: 12,542,525 bytes):** the
  owner's ruling 23, "Shorten the list (Recommended)": whole names in the finding's own order, then "and N other funds" and the approved sentence's
  own ending; never "1 other fund"; the pointer is the true one. Not shortened: the one-reading sentence, an analyst's edited row, other findings. 792
  of 805 test decks identical; the 13 that differ are those whose bare title row became the list. The Moderator's decisions D11 and D12 (revised).
  The code review found that the shortened list can cost another finding on the slide its sentences; merged as is, the correction is a piece in
  build (D52, D57; KI-474). Full suite 4,975 tests, all pass. Two reviews (code; what a client reads). KI-440 closed.
- **#208 deck: the Distributor Allocation slide, C-10 (changes `/next/`: 12,544,843 bytes):** right after C-09, with the same code, under "Asset mix
  of each distributor (% of that distributor's market value)"; a client split between two distributors appears under both by its parts, and both
  Grand Totals equal the family total; holdings naming no distributor appear as "Distributor not given". Family scope only. On both slides the
  left-out sentence now follows the pie slide's pattern and a note that explains a chart segment prints on the slide with the chart (D49). The code
  review found an extreme input (nine or more left-out names of 120 characters) that makes the deck refuse instead of falling back: queued
  (KI-475). Full suite 4,984 tests, all pass. Two reviews (code; financial).
- **#209 workbook: scope wordings made true, and a Portfolio Overview for a client's or adviser's workbook (changes `/next/`: 12,548,933 bytes):** a
  scoped Portfolio Overview of plain values from the screen's own figures for that scope (D48); the note on five family sheets and the Read Me's
  Observations line reworded (D47); the Read Me's Purpose row at a scope; the Fund IRR reason at an adviser scope chosen by case (D50); an adviser's
  scope said once in words (D51). The financial review found one sentence untrue in one case and one total unexplained; both were fixed before merge
  and re-checked. A family workbook changes in six cells only. Full suite 4,971 tests: all pass in UTC; in Asia/Kolkata all but the known wall-clock
  test (KI-448). Two reviews and a re-check. KI-467 and KI-468 closed; KI-477.
- **#210 proof: the page's sections and navigation (tests only; `/next/` unchanged, 12,548,933 bytes):** 17 navigation tests in CI (the nine tabs, each
  link worked out by hand; the MF Screener link opens in a new tab with "noopener noreferrer" and the build refuses an unsafe link); two browser
  scripts run locally (222 and 18 checks). No expected gap. Full suite 4,992 tests, all pass. KI-479.
- **#211 proof: missing benchmarks, the monitor upload and the Screener data pack (tests only; `/next/` unchanged, 12,548,933 bytes):** AC-11 (10 tests),
  the upload half of AC-15 (11 tests), AC-16 with E-139 (19 tests); synthetic data only. Seven gaps pinned as `EXPECTED GAP` (KI-480 to KI-486). Full
  suite 5,015 tests, all pass.
- **#212 deck: the file's properties name the review mode (changes `/next/`: 12,550,031 bytes, SHA-256 `15ccfecf...`):** the existing mode label as the
  Category property of the deck file, imported from its one definition, for every kind of deck; nothing visible changes (decks compared part by
  part: only `docProps/core.xml` differs, by that one element). AC-03's pinned line is now a real assertion. The Moderator's decision D7. Full suite
  4,998 tests, all pass (before a tests-only merge of main). One review. KI-423 closed; KI-478.

### Changed (records, registers-21, 11 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #188 to #204 (10 and 11 Dec 2026), copied from the pull request texts, the workers' record lines
  and the reviewers' notes; the owner's rulings 22 to 28 of 10 Dec 2026 and his delegation of the same evening; and the Moderator's decisions D1 to D49
  under that delegation. `docs/project-control/DECISION_LOG.md` section 2.4 gains 8 owner rows (rulings 22 to 28 in his option labels exactly, the text
  shown with an option marked as the option's text; the delegation in his own words, with the Moderator's reading labelled) and the ruling-19 row now says
  PR #189 built it; a new section 2.6 lists the Moderator's decisions under the delegation, D29 first (a rule threshold), each one the owner can overturn,
  D15 and D23 withdrawn. `docs/KNOWN_ISSUES.md`: KI-421, KI-422, KI-424 to KI-430, KI-436, KI-437, KI-441 and KI-447 closed; KI-423, KI-440 and KI-442
  narrowed; notes on KI-386, KI-404 and KI-448; KI-449 to KI-473 added. `docs/coordination/PENDING_USER_INPUT.md`: 8 "Answered" rows (rulings 22 to 28,
  the delegation); questions 77 and 78 answered, 17, 79 and 80 reduced or updated; questions 82 to 86 added; none closed without a ruling.
  `docs/new-build/05-feature-parity-matrix.md` and `08-regression-test-plan.md` (rows these pull requests moved; none at parity);
  `docs/new-build/observation-rule-bank.md` (a dated note under PERF-07); `docs/PROJECT_STATE.md`; `docs/project-control/TASK_REGISTER.md` (TB-37
  verified as merged). `CLAUDE.md`: the data-refresh rule names the coverage check and the built `/next/` page, the line the refresh piece (PR #190)
  proposed, applied as proposed; the proposed line for `.claude/agents/refresh-operator.md` is not applied (it leaves the existing "Deliver" sentence's
  fate open and lists a built `/next/` page with no case for the owner's ruling 27, "Publish live anyway (Recommended)").

### Added and changed (10 and 11 Dec 2026: PRs #188 to #204; two advice-like sentences out of Review Only, the refresh covers the new dashboard, two proof pieces, the workbook's mode, Fund Houses sheet and scope, the Review Snapshot cut by whole parts, PERF-07's evidence, the Observations slide continuing, the title slide and a native bar chart; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge; SHA-256 values are given by their first
eight characters. "The Moderator's decision" means a decision under the owner's delegation of 10 Dec 2026 (decision log section 2.6; he can overturn it).
- **#188 records round 20:** the entry "records, registers-20" below. Docs only; `/next/` unchanged (12,476,466 bytes).
- **#189 Review Only drops DIV-03's consolidating sentence and PERF-07's smaller-cheques clause (changes `/next/`: 12,476,410 bytes, SHA-256 `c162208c...`):**
  the owner's rulings 19 ("Keep 2 and 3, drop 1 and 4") and 22 ("Drop "comfortably" too (Recommended)"). In Review Only a pair of active funds prints
  its figures, diagnosis and implication with no "Consolidating the pair ..." sentence and no "wording awaiting the owner" line; a pair with a passive
  or unknown-flag fund still withholds its diagnosis. PERF-07 reads "Alpha Fund lag the same benchmark that Beta Fund beat." Both full sentences stay
  in the rebalancing set; CON-02 and PERF-06 untouched. Tests: one new file through the real composer, view-model, sheet row and both slides in both
  modes. Full suite 4,738 tests, 4,737 pass, 1 skipped (Asia/Kolkata and UTC). Two reviews (code; financial). KI-447 closed.
- **#190 the monthly refresh covers the new dashboard (no page, data or app file changes; `/next/` byte-identical, 12,476,410 bytes):** the owner's
  ruling of 8 and 9 Dec 2026, "Same refresh, same day (Recommended)". `scripts/validation/refresh-coverage.mjs` (read-only, offline, prints names,
  dates and hashes, never a figure) checks (a) the reference data equals what the live page yields, (b) the hybrid rows carry the live month's date,
  (c) the price-days table has the data month, and with `--built` (d) each data block of the built page equals its file and (e) a sample of funds
  agrees; checks (a) to (c) run in CI. `docs/MONTHLY_REFRESH.md` and the refresh-log and monthly-PRD templates build, check and record the new
  dashboard; the owner's rulings 27 ("Publish live anyway (Recommended)") and 28 ("Live only (Recommended)") are written in. 24 synthetic tests;
  one review, three findings fixed (a missing input or an empty flag value is a plain FAIL; an empty rows file fails). KI-437 closed.
- **#191 comments, test titles and tests after the week's reviews (changes `/next/` by one style-sheet comment and its style hash: 12,476,459 bytes,
  SHA-256 `2980354e...`):** no figure, sentence, rule or cut changes. Comments now cite the owner's ruling 21 for ahead and level readings and the
  merged hybrid sentence; five boundary-date tests of the Valuation Date reader; the browser check of the performance slot fails when a lagging line is
  skipped. Records that the owner's ruling 26 ("Leave as is") means no nudge for the statement date. Full suite 4,731 tests, 4,730 pass, 1 skipped.
- **#192 proof: acceptance case AC-21, nothing private reaches the public repository (tests only; `/next/` unchanged, 12,476,459 bytes):** twelve
  tests drive the pre-push scan on throwaway repositories with a synthetic deny-list (planted paths, a name, four kinds of secret, a base-file-like
  workbook, an oversized deck, a Screener pack, approved files that must pass); the report never prints a planted value. Four gaps pinned as
  `EXPECTED GAP` (KI-459 to KI-462). Full suite 4,738 tests, 4,737 pass, 1 skipped.
- **#193 the workbook names its review mode, dates its equity rows and prints no "null" (changes `/next/`: 12,477,344 bytes, SHA-256 `c77f1e93...`):**
  the Read Me's Mode row prints "Portfolio Review Only" (blank and marked not available with no mode); the manifest and every export's audit entry carry
  the mode; Equity Analytics prints the "As On" date of the Market cap and Sector rows when every contributor has the same date, else blank; the Audit
  Log leaves out keys without a value. No separate mode row in the Audit Log (the Moderator's decision D6). Nothing on screen or in a deck changes.
  Full suite 4,776 tests, 4,775 pass, 1 skipped. Two reviews (code; financial). KI-421, KI-422, KI-425 and KI-436 closed; KI-423 narrowed.
- **#194 proof: hand-worked known answers for six engine rows (tests only; `/next/` unchanged, 12,477,344 bytes):** category benchmarks (E-92,
  11 cases), data dates (E-107, 5 cases), direct-equity returns fed back from legacy figures at 1Y, 3Y and 5Y (E-148; the comparison with real prices
  is left out, the price pack is private), the MF portfolio 3Y and 5Y returns re-pointed (E-147); the five-year age gate (E-12) and peer medians
  (E-93) are not built and not counted as passed; one `EXPECTED GAP` for E-12 (KI-463). Full suite 4,801 tests, 4,800 pass, 1 skipped.
- **#195 Review Snapshot slide: a row never ends inside a sentence (changes `/next/`: 12,481,295 bytes, SHA-256 `fea63066...`):** a long attention row
  prints whole, or its first whole parts with the note, or, as a last resort, the family's own title with the note ("Fund quality (continued on the
  Observations slide)"); a part that does not end a sentence stays with the part that completes it; an analyst's edited text is split only at a real
  sentence end (not after an abbreviation, an initial or a decimal point). DIV-03 prints its figures first (the owner's ruling 25); the note reads
  "(continued on the Observations slide)" (ruling 24, this slide's own text). The last-resort row and the sentence-end rule are the Moderator's
  decisions D30 to D32. Not in it: the shortened fund list (ruling 23). Tests for 8, 28 and 60 funds and random sweeps. Full suite 4,760 tests, 4,759
  pass, 1 skipped. Two reviews; the code review refused the piece twice on edited rows (a split after "Rs." or "Ltd.", then after "U.S."), passed after
  two fix rounds. KI-441 closed; KI-440 and KI-442 narrowed; KI-449.
- **#196 workbook: a Fund Houses sheet (changes `/next/`: 12,488,066 bytes, SHA-256 `15aa0527...`):** after Overlap when the look-through is present:
  each fund house's holdings, value, share of the mutual-fund book and whether it is above the cap, with the screen's cap and book sentences, fed by
  the screen's view-model (D8, a values sheet). Equity Analytics takes its "As On" date only from the contributors its note names, and its note says
  "As On" is the date of the look-through data, printed only when every date comes from that data (D38). Workbooks without the look-through are
  byte-identical. Full suite 4,854 tests, 4,853 pass, 1 skipped. Two reviews (code; financial). KI-424 closed; KI-470.
- **#197 deck format: declared text sizes and text-box budgets, no visual change (changes `/next/`: 12,490,995 bytes, SHA-256 `36ef801c...`):** the deck's
  properties list only the font it uses; the cover, contents and divider sizes become tokens; the two dense slides declare the sizes they draw (D9);
  budgets pinned where none was declared (D10) and the holdings slide's corrected from 4 to 5 (D39); the fund-house slide declares its cap line over
  the bars; the AC-20 checks are real assertions with negative controls. Every slide part of 78 test decks byte-identical. Full suite 4,839 tests,
  4,838 pass, 1 skipped. One review. KI-426 to KI-430 closed; KI-471.
- **#198 PERF-07 shows its evidence and uses PERF-06's "in line" band (changes `/next/`: 12,492,398 bytes, SHA-256 `4334101d...`):** one line per named
  fund (its 3Y return against the named benchmark's, and the gap) on the card, both slides and the sheet (D18, D28); a fund within 0.10 percentage
  points of the benchmark is named on neither side, and the sentence is withheld only when a side is empty (D29, a rule threshold decided by the
  Moderator; question 82). The owner's sentence is unchanged. Full suite 4,883 tests, 4,882 pass, 1 skipped. Two reviews. KI-464, KI-465.
- **#199 Observations slide: a long finding continues on the next slides (changes `/next/`: 12,497,566 bytes, SHA-256 `77cd5c16...`):** a long generated
  finding breaks only between funds, later slides carry "(continued)" and "(n/N)" (15 funds take 2 slides, 28 take 2, 60 take 4); a single sentence
  longer than a slide (from about 133 long-named funds) is left out with a reason and the deck still builds (D26, D33, D34). Decks whose findings fit
  are byte-identical. Full suite 4,876 tests, 4,875 pass, 1 skipped. Two reviews. KI-450, KI-451.
- **#200 workbook: a scope or overlap change makes a built workbook stale (changes `/next/`: 12,497,873 bytes, SHA-256 `98cfbd94...`):** the workbook's
  identity holds the scope key and the overlap choice, compared as the deck's; a change during a save stops with the existing sentence. No sheet
  changes (D19). Eight store tests; full suite 4,906 tests, 4,905 pass, 1 skipped. One review.
- **#201 deck: the title slide after the cover (changes `/next/`: 12,501,913 bytes, SHA-256 `f86cb278...`):** "Portfolio Review", the family label as the
  review bar prints it and "Portfolio as on" with the review's as-on date; a missing label or date draws no box; the mode is not printed (D35, D42).
  Other slides identical after renumbering. Full suite 4,909 tests, 4,908 pass, 1 skipped. Two reviews. KI-455, KI-456.
- **#202 deck: a native 100% stacked bar chart, no slide uses it yet (changes `/next/`: 12,506,465 bytes, SHA-256 `5175cdb2...`):** one bar per entity,
  one segment per asset class, an embedded workbook as the pies have; labels are the app's one-decimal text, none on 0 or under 2% (D22); the chart part
  in the order the format demands; three library faults corrected for bar charts only. Not verified: PowerPoint opening it (KI-457, question 85). No
  existing deck changes a byte. Sixteen tests; full suite 4,933 tests, 4,932 pass, 1 skipped. One review.
- **#203 workbook: sheets, Read Me and file name follow the scope on screen (changes `/next/`: 12,514,587 bytes, SHA-256 `c357c6f3...`):** at a client or
  adviser scope the Equity, Debt, Overlap, Fund Houses and Observations sheets show the scope; a sheet drawn for the whole family is left out with a
  Read Me row "drawn for the whole family; make the workbook at family scope for it"; the Overlap sheet follows the overlap choice; the file name
  carries the scope's position. At family scope the default workbook is byte-identical (D24, D36, D45, D46). The first code review refused it: a
  family-wide Fund IRR note named other clients in a client's workbook; fixed (only that client, or not printed) with a scan including an IRR file; an
  untrue Overlap heading found by the financial review now reads "Both ticked, at or above the threshold". Full suite 4,944 tests: all pass in UTC; in
  Asia/Kolkata all but the known wall-clock test (KI-448). KI-467 to KI-469.
- **#204 Observations slide: edited long text continues; a left-out finding is pointed to truthfully (changes `/next/`: 12,520,232 bytes, SHA-256
  `d5a0292b...`):** an analyst's long edit continues over slides, cut at a sentence end by the Review Snapshot's splitter, else at a whole word; a finding
  left off the slide gets the note "(the full text is in section 3 of the review, not in this deck)" on the Review Snapshot and is dropped from the
  pointers slide; PERF-07 breaks between funds; later pieces carry a phrase of the finding's own sentence and "(continued)" (D31, D33, D34, D43). The
  financial review refused the first head: the PERF-07 label began "Lag" in front of funds that beat the benchmark; fixed to "The same benchmark
  (continued):". 765 decks compared with the base: 762 identical, 3 multi-slide Observations decks differ by the label. Full suite 4,943 tests, 4,942
  pass, 1 skipped. Two reviews. KI-450 to KI-454.
- **The owner's rulings 22 to 28 of 10 Dec 2026 and his delegation** are recorded in `docs/project-control/DECISION_LOG.md` section 2.4; the
  Moderator's decisions under the delegation in section 2.6.

### Changed (records, registers-20, 10 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #179 to #187 (10 Dec 2026), copied from the pull request texts, the workers' record lines and the
  reviewers' notes, and one entry for the owner's rulings 13 to 17 and 19 to 21 of 10 Dec 2026. `docs/project-control/DECISION_LOG.md` section 2.4 gains 8
  rows (his option labels exactly; a sentence shown with an option is marked as the option's text, a reading or default as the Moderator's) and the
  rows of 7 to 9 Dec 2026 for items 1 and 13, PERF-06, the refused line, the statement date, CON-01 and the hybrid sentence now say which pull request
  built them; `docs/KNOWN_ISSUES.md`: KI-394, KI-432 to KI-435 and KI-438 closed, notes on KI-383, KI-387, KI-390, KI-402, KI-406, KI-410, KI-412 and KI-414,
  and KI-439 to KI-448 added (the defaults awaiting the owner and the follow-ups of the pull requests; ruling 19, not built, as KI-447);
  `docs/coordination/PENDING_USER_INPUT.md` (8 "Answered" rows, questions 69, 71, 73 and 74 reduced, questions 75 to 81 added; none closed);
  `docs/new-build/05-feature-parity-matrix.md` and `08-regression-test-plan.md` (rows these pull requests moved; none at parity);
  `docs/new-build/observation-rule-bank.md` (dated notes under CON-01 and PERF-06, the bank's own words kept); `docs/PROJECT_STATE.md` (the line that said
  the base file's "Valuation Date" is not read is corrected); `docs/project-control/TASK_REGISTER.md` (TB-30 to TB-33, TB-35 and TB-36 verified as merged,
  TB-37 added).

### Added and changed (10 Dec 2026: PRs #179 to #187; the Downloads panel in the top bar, one hybrid-fund sentence, the refused line naming the schemes and saying "rows", PERF-06 twice, CON-01 in Review Only, and the date of an undated client statement; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge; SHA-256 values are given by their first eight characters.
- **#179 records round 19:** the entry "records, registers-19" below. Docs only; `/next/` unchanged (12,458,696 bytes).
- **#180 the downloads and the deck picker move to a Downloads panel in the top bar (changes `/next/`: 12,465,408 bytes, SHA-256 `1bc0de9b...7a66`):** the owner's
  ruling of 7 Dec 2026, item 13 ("Top bar, always visible"). The slide downloads, the workbook download and the deck picker leave section 2; a **Downloads**
  button at the end of the review bar opens a panel under the bar on every section, drawn by the same components with the same ids; above 52rem the bar
  and panel are pinned under the header. Enter or Space opens and closes it, opening moves focus into it, Escape closes it and returns focus to the
  button, nothing closes it while a file is being prepared; with no accepted review the buttons are disabled and the panel says why; refusal reasons are
  unchanged; a panel error card ("The Downloads panel could not be shown") mirrors the section error card. The exported decks and workbook, the store's
  review state and the engine are untouched. Tests: a new Node test file (8 tests) and a browser script (30 checks, not run by CI); the existing overview,
  error-card, not-classified and tab-order checks retargeted. Full suite in Asia/Kolkata and UTC: 4,649 tests, 4,648 pass, 1 skipped, 0 fail. Two independent reviews
  (code; the reader's side), both GO with notes only. Defaults and follow-ups: KI-439 (KI-394 closed).
- **#181 one sentence on how a hybrid fund is measured for overlap (changes `/next/`: 12,465,263 bytes, SHA-256 `fe7eaad6...`):** the owner's ruling of 8 and 9 Dec 2026
  ("Merge into one (Recommended)"). On the overlap screen, slide C-17 and the workbook's Overlap sheet the gross-futures sentence and the whole-fund sentence
  become one, `A hybrid or arbitrage fund is measured on the whole fund: its shares as held, before short futures are netted off (gross); its debt and cash count as "no overlap".`,
  followed by the list of funds ("This applies to: ..."). Wording only: no figure, band, threshold or layout rule changes; the slide's note box never grows (it
  shrinks by one line when a hybrid fund is named). A new workflow test pins the sentence at all three places and fails if the two old sentences print again; the
  pinned strings of five existing test files updated. One independent review: GO, notes only. Defaults and follow-ups: KI-438 (closed), KI-448.
- **#182 the refused-statement line in section 4 names the schemes (changes `/next/`: 12,465,599 bytes, SHA-256 `547954a1...`):** the owner's ruling of 8 and 9 Dec 2026
  ("Name the schemes (Recommended)"). Each refused scheme is named as the statement spells it, in the statement's order, five names and then "and K more", on the
  screen only (the workbook and the decks are byte-identical for the same input; a test searches every part of both). The names pass through the page's existing
  cleaning (controls, zero-width and direction marks removed, cut at 120 characters) and print as text, never as markup; the count always equals the names listed
  plus K; the whole-file refusal line is unchanged. Tests: the line asserted word for word for 0, 1, 2, 3, 5, 6 and 7 refused schemes, markup, long names, duplicates
  and quotes (19 tests). Two independent reviews, both GO, notes only. Defaults and follow-ups: KI-446 (KI-434 closed with PR #185).
- **#183 PERF-06 by the owner's rule of 8 Dec 2026 (changes `/next/`: 12,467,902 bytes, SHA-256 `57af52ce...`):** behind on readings next to each other (1Y and 3Y, 3Y and 5Y, or
  all three) was an attention finding with the approved sentence, in the singular for one fund; behind on one reading, or on 1Y and 5Y only, a watch finding "... so
  it warrants continued monitoring."; behind by less than 0.10 percentage points is in line, printed as an evidence line beside a fund that lags on another reading,
  and a fund in line on every reading gets no card (his answer of 10 Dec 2026, "No card (Recommended)"); the 0.10 test is made on the figures as printed, in whole hundredths.
  The readings that count as next to each other, the plural form and the two monitoring sentences were the Moderator's defaults. The 1Y and 5Y reading was **replaced by
  PR #187** after the owner's ruling 16. A new test file of 22 tests and seven test files updated. Full suite in UTC: 4,662 tests, 4,661 pass, 1 skipped. Two independent
  reviews (code; financial), both GO, notes only. Rows: KI-433, KI-410, KI-443.
- **#184 Review Only no longer prints CON-01's action sentence (changes `/next/`: 12,468,158 bytes, SHA-256 `ef19b75f...`):** the owner's ruling of 8 and 9 Dec 2026 ("Drop it in
  Review Only (Recommended)"). For a fund house over the per-house cap the screen card, the Review Snapshot (C-07), the observations slide (C-13) and the workbook's
  Observations sheet print the diagnosis and the implication and not "Trimming toward the cap would cut house-level risk ..."; one rule file changed, no export code; the
  sentence stays word for word in a set for the rebalancing review, and any other mode uses the Review Only set. The acceptance test AC-03 turned its EXPECTED GAP into an
  assertion that no "trim" wording appears anywhere. Tests: a new file of 8 tests; three updated. Full suite in Asia/Kolkata: 4,649 tests, 4,647 pass, 2 skipped. Two independent
  reviews (code; financial), both GO, notes only. Follow-ups: KI-444 (KI-432 closed).
- **#185 the refused-statement line says "rows" (changes `/next/`: 12,468,179 bytes, SHA-256 `5ccd0182...`):** the owner's ruling of 10 Dec 2026 ("Say rows (Recommended)"): the line ends
  "None of its rows in the statement is used" for one scheme and "None of their rows in the statement is used" for several (the plural is the Moderator's default), in place of
  "Nothing of it is used", because the dashboard can still look that holding through from its own built-in data. Wording only; the count, the names, the cap of five, "and K more", the
  pointer to the slot and the whole-file line are unchanged. Full suite in Asia/Kolkata and UTC: 4,663 tests, 4,662 pass, 1 skipped. One independent review: GO. Rows: KI-434, KI-446.
- **#186 an undated client statement takes the base file's latest Valuation Date (changes `/next/`: 12,475,914 bytes, SHA-256 `33216a69...`):** the owner's rulings of 8 Dec 2026 (typed) and
  10 Dec 2026 ("Latest Valuation Date (Recommended)"; "Whole base file" for which rows count). With the date box empty, the day used is the date typed, else the latest readable Valuation Date
  of the base file, marked "(valuation date in the base file)", else the review's as-on date, marked "(review as-on date)", else "date not stated". The base file's `Valuation Date` column is
  read with the strictness of the Purchase Date reader and only for this purpose (no value, date or figure of the review is taken as of it; the template's column note and Read Me line say so);
  the same mark prints on the screen, in the workbook and on the deck slides; a base file with Valuation Dates and no uploaded statement gives the same screens, sheets and slides as one without.
  Tests: a new workflow file of 14 tests and the pinned marks and sentences updated in ten files. Full suite in Asia/Kolkata and UTC: 4,677 tests, 4,676 pass, 1 skipped. Two independent reviews
  (code; financial), both GO, notes only. Rows: KI-435 (closed), KI-406, KI-383, KI-445; KI-320 stays open.
- **#187 PERF-06: behind on any two readings is a switch review; cards show ahead readings; the snapshot slide prints the sentence first (changes `/next/`: 12,476,466 bytes, SHA-256 `fd6bb25d...27ac`):**
  the owner's rulings of 10 Dec 2026 (15 "Name all three (Recommended)"; 16 "Switch review", which overturns the Moderator's reading that 1Y and 5Y are "far apart"; 21 "Accept both (Recommended)").
  Behind on any two readings or on all three is an attention finding ("... lags on both the 1Y and 5Y readings, so it warrants a switch review rather than continued monitoring."; "... lags on all three
  readings, 1Y, 3Y and 5Y, so it warrants a switch review rather than continued monitoring."); exactly one reading is a watch finding; under 0.10 points is in line; in line everywhere gives no card.
  A card shows every reading of its fund, also where the fund is ahead of or level with its benchmark ("..., 1.00 pp ahead"; "..., level"). On the Review Snapshot slide (C-07) every finding prints its
  sentence parts first and its Evidence figures after; when a long row is shortened the figures at its end go first. The no-advice guard keeps one exception, keyed on this rule, this part and the one
  sentence template with its four reading phrases. Tests: new files for the reading sets (all 64 states of three readings), the ahead and level lines, and the slide order with 8 and 10 funds on one card.
  Full suite in Asia/Kolkata and UTC: 4,712 tests, 4,711 pass, 1 skipped. Independent code and financial reviews at three heads; the financial review refused the piece twice (ahead readings hidden; the
  sentence cut off the snapshot slide), both fixed in the branch; the final pair: code GO, financial GO with follow-ups. **Known limits, to fix before the live page:** from about 28 funds with
  55-character names beside another family's row the sentence is cut inside the fund list or its closing clause (KI-440); the DIV-03 placeholder runs into its figures without a full stop and "The second fund"
  comes before the fund names (KI-441); fixed strings print "default awaiting the owner" inside a deck row and code comments still call the two accepted choices a default (KI-442). Rows: KI-433 (closed), KI-443.

### Changed (records, registers-19, 10 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #174 to #178 (7 to 10 Dec 2026) and one entry for the owner's rulings of 8, 9
  and 10 Dec 2026, copied from the pull request texts and the Moderator's record of his answers. `docs/project-control/DECISION_LOG.md`
  section 2.4 gains 13 rows in his exact words (the 7 Dec row that said he had not seen the first-release set now says he confirmed it);
  `docs/KNOWN_ISSUES.md`: KI-415 to KI-425 (the eleven gaps of the AC-03 proof piece), KI-426 to KI-430 (the five gaps of AC-20), KI-436
  (AC-19), KI-431 (the Observations sheet) and KI-432 to KI-435, KI-437 and KI-438 (rulings not built yet), with notes on KI-383,
  KI-394, KI-402, KI-404, KI-406, KI-410, KI-411, KI-412 and KI-414; `docs/coordination/PENDING_USER_INPUT.md` (question 70 closed,
  questions 69, 71, 73 and 74 reduced, 14 "Answered" rows); `docs/new-build/05-feature-parity-matrix.md` (AC-03, AC-19, AC-20 and E-86
  to "in progress"; no row at parity); `docs/new-build/08-regression-test-plan.md`; `docs/project-control/TASK_REGISTER.md` (TA-27 and TB-29 to
  TB-36); the change request CR-0014 and its README row, the refresh log (4c) and `docs/PROJECT_STATE.md` (the live page is live).

### Added and changed (7 to 10 Dec 2026: PRs #174 to #178; three proof pieces, the workbook's Observations sheet, and the Market Update slides of the live page)
Each entry names whether the preview page (`/next/`) or the live page changed.
- **#174 acceptance case AC-19, extreme values, and hostile text in names (tests only; `/next/` unchanged: 12,451,259 bytes):** one invented
  family with a holding of value 0, a negative gain, Rs 1 beside Rs 500 crore, an XIRR of 1,000% and of -99.9%, a return of 0.00 and a
  missing return, a one-line statement scheme, a weight that rounds to 0.00%, a family of one holding and of 150 holdings; on every
  screen figure, slide text and workbook cell asserted there is no "NaN", "Infinity", "undefined", "-0.00" or empty percent, each total
  equals the hand-worked sum of the valid rows, an invalid row is listed with its reason and is in no total, and a missing value shows the
  missing mark, never 0. `tests/integration/hostile-strings.test.ts`: names starting with =, +, - or @, markup, quotes, 300 characters,
  spaces only, a right-to-left mark, an emoji, a newline and a tab: no workbook cell is a formula, the deck and workbook XML stay
  well-formed, file names are safe. One gap pinned as EXPECTED GAP: the Audit Log prints "reference=null" (KI-436). Not testable yet: a
  huge AUM change, an expense ratio of 30%, outliers flagged. Full suite 4,559 tests (4,558 pass, 1 skipped). Review tier: CI and the
  Moderator's own read.
- **#175 acceptance case AC-03, Review Only (tests only; `/next/` unchanged: 12,451,259 bytes):** `tests/acceptance/ac-03-review-only.test.ts`
  (29 tests, three invented families) checks every fact the acceptance row lists as a value with its as-on date or a status with a
  footnote, never dropped, with totals worked by hand, no rebalancing wording on any slide, note or cell, and exactly one Review Snapshot.
  Present and correct: current value, invested value, gain or loss, asset allocation, market-cap and sector exposure, fund-house
  concentration and overlap. Eleven gaps pinned as EXPECTED GAP: performance against the benchmark, risk-adjusted metrics and fund quality
  are dashes on the Snapshot; the top-10 stock share and the share of high-overlap pairs are not shown; the neutral line when the overlap
  rule is silent is not built; the review mode is in no audit entry, the Read Me names a build stage where the mode should be and no
  manifest names the mode; the workbook has no fund-house share; the Equity Analytics "As On" column is blank on two kinds of row
  (KI-415 to KI-425). Not built, not counted as passed: the verdict line, the Portfolio Quants slide, the fund-quality score, the trailing
  portfolio return against a weighted benchmark, the neutral fact lines and seven observation rules. One open question, since ruled:
  CON-01's "Trimming toward the cap ..." sentence (KI-432). Full suite 4,603 tests (4,602 pass, 1 skipped).
- **#176 the workbook gains an Observations sheet (changes `/next/`: 12,458,696 bytes, SHA-256 `3cb8a03b...588e`):** parity row E-86. A sheet
  after Distributor Allocation and one Read Me row list the observations of the review for the family, with the text the observations
  slide prints, the analyst's edit where there is one, and notes; each row's text comes from the same functions as the slide and the
  screen card, so they cannot disagree; a stale edit is set aside, a withheld part shows the same mark, a rule not evaluated prints the
  screen's own line, every text cell is text, never a formula; the deck is unchanged. The workbook is not saved if an observation is
  edited or reverted between the click and the save. Two independent reviews (code and financial), both GO WITH FOLLOW-UPS. Defaults and
  follow-ups: KI-431; the owner has since ruled the columns and the set-aside edit as built.
- **#177 acceptance case AC-20, deck editability (tests only; `/next/` unchanged: 12,458,696 bytes):** `tests/acceptance/ac-20-pptx-editability.test.ts`
  reads every part of 13 Review Only decks and every embedded chart workbook against 16 named package checks (15 with a negative
  control); no fault of the kind that makes PowerPoint offer a repair was found. Met: native charts with an embedded workbook equal to the
  cached values, native tables, the supplied logo the only picture, every run Cambria, shapes in the content area, the preview mark on
  every slide, no PAN-shaped string. `tests/integration/export-isolation.test.ts`: the files of a second family after a first equal those of
  a fresh session. Five gaps pinned as EXPECTED GAP (KI-426 to KI-430): the deck properties list Arial and Calibri; eight text sizes do not
  match their role; two sizes have no token; the cap line overlaps the bars on the fund-house slide; nine components declare no text-box
  budget. Not testable yet: the rebalancing deck, a deck with a capital-gains statement, the preview-mark-only-on-preview rule; opening in
  PowerPoint stays the owner's manual check. Full suite 4,640 tests (4,639 pass, 1 skipped).
- **#178 the Market Update slides for Dec 2026 on the LIVE page (CR-0014; `/next/` unchanged: 12,458,696 bytes; the live page changes):** the
  six Market Update slides are replaced by the six pages of the owner's Dec 2026 pagers (November data), caption "Dec 2026"; nothing else
  changes (no REFDATA block, `DATA_DATES`, `data/refdata` or `/next/`). `index.html` 16,416,337 to 16,545,749 bytes, MD5
  `04079a77756282b284016fbfb02212c0` to `4ec2ad593398926d30ef18ef73f03afc`; a byte comparison outside the image array finds only the two
  caption labels. Live on 10 Dec 2026; the page as served after the merge is 16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc`.

### Changed (records, registers-18, 7 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #167 to #172 (7 Dec 2026), copied from the pull request texts and the
  workers' record lines. There is no new ruling of the owner in this range, so `docs/DECISIONS.md` gains no row and
  `docs/project-control/DECISION_LOG.md` gains no owner row: in section 2.4 only the last column of the rows for items 23, 36, 40 and 41 now
  says "Built by PR #n" (the owner's words are unchanged), and the change log of that file has one line. `docs/KNOWN_ISSUES.md`: KI-397,
  KI-399 and KI-401 closed (PRs #168, #169, #172), KI-402 built as the Moderator's reading, notes on KI-352, KI-379, KI-380, KI-382 to
  KI-384, KI-386 and KI-408, KI-410 to KI-414 added (the defaults awaiting the owner and the queued follow-ups of each pull request);
  `docs/coordination/PENDING_USER_INPUT.md` (questions 71 to 74 added; the status of questions 8, 46, 59 and 70 and of the
  "Answered" row for the items ruled for a change brought up to date; no question closed);
  `docs/new-build/05-feature-parity-matrix.md` (rows E-40, E-59, E-83, U-26, E-121, E-131 and U-11 noted; U-50 and BR-14.1 moved to
  "in progress" because the W-9 tests are on main and their headers name them; W-9's test path corrected to `tests/workflows/`; no row is
  marked at parity); `docs/new-build/08-regression-test-plan.md` (the W-9 entry); `docs/PROJECT_STATE.md`.

### Added and changed (new build, 7 Dec 2026: PRs #167 to #172; the PERF-06 sentence, the scaled index list, the refused-upload line, a workflow test for the family switch, and one set of overlap colour bands with a hybrid-fund note; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge.
- **#167 records round 17:** the entry "records, registers-17" below. Docs only; `/next/` unchanged (12,446,527 bytes).
- **#168 PERF-06 prints the rule bank's sentence (changes `/next/`: 12,447,562 bytes):** the owner's ruling of 7 Dec 2026, item 23,
  "Approve the bank's words". The no-advice check has one named exception, matched exactly on the rule (PERF-06), the part (diagnosis) and
  the rule bank's template text; the list of advice words is unchanged and every other rule, part and template is still stopped. When a
  fund is behind its benchmark on two readings, the diagnosis is the bank's sentence in one piece ("... lag on both the 1Y and 3Y
  readings, so they warrant a switch review rather than continued monitoring.") followed by the figures; the card and the observation
  slides carry no "wording awaiting the owner" mark for it. A fund behind on one reading only is still a watch card with its figures and
  no sentence. The rule keeps its version, evidence and fingerprint, so a stored edit stays current. Two follow-ups of the review of
  #164 are done (the evidence-printing test checks DIV-03's weights; a comment corrected). Full suite 4,492 tests (4,491 pass, 1
  skipped). Two independent reviews (code and financial), both GO WITH FOLLOW-UPS. Defaults awaiting the owner and follow-ups: KI-410.
- **#169 an index list adding to slightly over 100 is scaled to 100 (changes `/next/`: 12,448,080 bytes):** the owner's ruling of 7 Dec
  2026, item 36, "Scale the list to 100". A proxy list adding to more than 100 and up to 101 has every weight scaled by 100 over its
  total, unrounded, before the comparison (it was capped at 100); overlap and active share cannot pass 100 or fall below 0. The method
  note says so with the list's own total, but it is printed on no screen, slide or sheet yet (question 70). Only the active-share and
  index-overlap figures of DIV-08 and DIV-09 against such a list move, by 0.01 to 0.04 points in a probe over the built-in data (29 of
  32 printed figures rose by 0.01 or 0.02 points); an analyst's stored edit on such a card is set aside once. Full suite 4,493 tests (4,492
  pass, 1 skipped). Two independent reviews: code GO, financial GO WITH FOLLOW-UPS. Defaults awaiting the owner: KI-411.
- **#170 section 4 says when the uploaded client statement was refused (changes `/next/`: 12,448,998 bytes):** one line after the scope
  picker, built only from the upload slot's own counts ("1 of 3 schemes found in the uploaded statement was refused: nothing of it is
  used ..."; for a whole file, "The uploaded statement was refused ..."); no line when there is no statement or nothing was refused;
  every other state of section 4 renders as before. The line names no holding, and the workbook and the decks do not carry it. Full
  suite 4,508 tests (4,507 pass, 1 skipped). Two independent reviews: code GO, financial GO WITH FOLLOW-UPS. Defaults awaiting the owner
  and follow-ups: KI-412.
- **#171 workflow test W-9, switching families (tests only; `/next/` unchanged: 12,448,998 bytes):** `tests/workflows/w-09-family-switch.test.ts`
  (18 tests, one store) completes family 1, loads family 2 and finds no family 1 marker in the state, the browser storage, any slide text
  or note, any chart workbook, any workbook cell or the download names; `tests/integration/family-isolation.test.ts` (3 tests) ports seven of
  the eleven checks of the legacy page's family-isolation script; `tests/helpers/two-families.ts` holds two invented families. No gap was
  found. Not covered: images inside the decks, a run in a real browser. Full suite 4,519 tests (4,518 pass, 1 skipped). Review tier: tests
  only. KI-413.
- **#172 one set of overlap colour bands, and a note on hybrid funds (changes `/next/`: 12,451,259 bytes, SHA-256 `fc078d6c...051c`):**
  two rulings of 7 Dec 2026. Item 40, "15 / 35 / 50 everywhere (Recommended)": the screen, slide C-17 and the Overlap sheet read one
  function that judges the figure as printed (two decimals); a band begins at its cut-off; the screen's legend and the sheet's Band
  column read "Under 15%, 15% to under 35%, 35% to under 50%, 50% or more"; on screen a pair at 10.00% to 14.99% moves to the lowest band
  and a pair at 25.00% to 34.99% to the middle band; no figure changes. Item 41 (the owner's typed words): the measure stays as built and,
  when two or more funds are shown and one is a hybrid or arbitrage fund, the screen, slide and sheet print 'Overlap with another fund is
  measured on the whole fund, so its debt and cash count as "no overlap". This applies to: ...'. **The note is the Moderator's reading of
  the owner's typed words, not his wording.** No stored state or fingerprint changes. Full suite 4,513 tests (4,512 pass, 1 skipped). Two
  independent reviews: code GO, financial GO WITH FOLLOW-UPS. Defaults awaiting the owner: KI-414.

### Changed (records, registers-17, 7 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #162 to #166 (7 Dec 2026) and one entry for the owner's rulings of 7 Dec
  2026, copied from the pull request texts, the workers' record lines and the Moderator's record of the owner's answers.
  `docs/project-control/DECISION_LOG.md` section 2.4 (the rulings with his option labels and typed words, the Moderator's own
  choice under the release delegation kept apart, and two tables of the items confirmed as built; the 4 Dec row on IT's check and
  the D-024 index row carry an "amended by" note) and `docs/DECISIONS.md` (D-024 "amended by" note); `docs/KNOWN_ISSUES.md`
  (KI-393 to KI-409 added, notes at the end of KI-352, KI-361, KI-367, KI-369, KI-373, KI-375 to KI-392);
  `docs/coordination/PENDING_USER_INPUT.md` (20 open questions answered and 19 reduced, questions 68 to 70 added, ten rows in
  "Answered"); `docs/new-build/05-feature-parity-matrix.md` (rows W-8 and U-48 moved to "in progress" because the W-8 test is on
  main and its header names them; E-09, E-39, E-121, U-11 and W-3 noted; no row is marked at parity);
  `docs/new-build/08-regression-test-plan.md` (the W-3 and W-8 entries); `docs/PROJECT_STATE.md`.

### Added and changed (new build, 7 Dec 2026: PRs #162 to #166; a workflow test for the workbook, a stale-edit fix for DIV-03, the Screener pack lines in the workbook and the analyst-typed statement date; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge.
- **#162 records round 16:** the entry "records, registers-16" below. Docs only; `/next/` unchanged (12,436,868 bytes).
- **#163 workflow test W-8, the workbook export, end to end (tests only; `/next/` unchanged: 12,436,868 bytes):** one new file,
  `tests/workflows/w-08-workbook-export.test.ts` (15 tests, synthetic data), through the real store and wiring, reading the workbook
  as zip and XML: the combined gate and the audit entry; sheet names and order equal the app's list; every formula evaluates to its
  cached result; overview, allocation, look-through and overlap figures equal the screen's view-models at the screen's rounding;
  the Fund IRR headlines equal section 5's; the upload mark sits in the Note column of the holding's row only; the gate (checks not
  run, a blocking result, a change between the click and the build); both time zones give the same cells; the next family leaves
  nothing of the first. Today's behaviour recorded as assertions: the workbook does not take the scope picked on screen; the Audit
  Log sheet lists earlier exports, so two builds in one session differ by that sheet only; with a pack loaded the Read Me still said
  the pack was not loaded (fixed by #165). Full suite 4,467 tests (4,466 pass, 1 skipped). Review tier: tests only. Not run in a browser or Excel.
- **#164 DIV-03: an edit goes out of date when a fund's weight or passive flag changes (changes `/next/`: 12,437,835 bytes,
  SHA-256 `d17b92d5...e921`):** the evidence fingerprint of the high-overlap pair rule now includes the two weights and the two
  passive flags (an unknown flag is "not known", never false), so an analyst's edit made before a change of either is shown as out
  of date. No sentence on any screen, slide or sheet changes. One independent review: GO WITH FOLLOW-UPS (KI-408).
- **#165 the workbook says what the Screener pack filled (changes `/next/`: 12,438,057 bytes, SHA-256 `928ce546...a6ee`):** the
  Read Me, "MF Screener", gives the screen's first pack note when a pack is in use, otherwise "Not loaded."; the Performance sheet
  gives one Note row per pack note after the weighted rows, when there are weighted rows. Every line is produced by the screen's own
  function, so sheet and screen cannot disagree; no new sentence; no score, rank or cycle status in any cell. The W-8 test's gap
  assertions now assert the pack lines. A fix commit restored LF line endings of three files. Two independent reviews (code and
  financial), both GO WITH FOLLOW-UPS. Defaults awaiting the owner and follow-ups: KI-409.
- **#166 the analyst types the date of the uploaded client statement (changes `/next/`: 12,446,527 bytes, SHA-256
  `5ccd0c6a...5bea`):** the owner's ruling "Analyst types the date" (item 1). The upload slot has a date box; the typed date is
  kept with the statement and printed beside the figures read from it on section 4, in the workbook (the Equity and Debt Analytics
  notes and the Overlap sheet), in the decks (C-07, C-13 to C-17) and in the overlap screen's as-on sentence, which now names the
  uploaded fund with its date. A later date than the review's as-on date is used and printed without comment (the owner's ruling
  "Accept silently"). A text the box cannot read, or a date before 1 Jan 1900, is refused with a hint and no date is kept. With no
  date typed every screen, sheet and slide is as before. New workflow test w-81 (12 tests); full suite 4,480 tests (4,479 pass, 1
  skipped). Two review rounds, each GO WITH FOLLOW-UPS (code and financial), with a fix round between them. Defaults awaiting the
  owner and follow-ups: KI-406.

### Decided (the owner's rulings of 7 Dec 2026; docs only; recorded in `docs/project-control/DECISION_LOG.md` section 2.4)
- **Release:** A1 (typed): the current dashboard stays in use until the whole platform is built, tested for a couple of months and the
  analysts are comfortable; capabilities go live on the new build as they are built; which parts and when is left to the Moderator
  (the Moderator's choice, the Review Only set first, is recorded as the Moderator's and not as a ruling); A2 "Released parts lose it
  (Recommended)"; A3 "The plan's bar (Recommended)"; A4 "Only before full switch-over"; the go-live aim "In stages, Review Only
  first (Recommended)". They amend D-024 and the 4 Dec ruling on IT's check by notes on those rows. The weekly usage ceiling is 95%
  ("Start now, up to 95% (Recommended)", then "Adopt it").
- **Exports and slides:** B1 "Same as the live deck"; B2 (typed): the exports follow the screen's scope and overlap selection and a
  download of the overlap image for the chosen cut; B5 "No verdict for now (Recommended)".
- **Ruled for a change, not yet built (KI-394 to KI-405) unless a pull request above says so:** item 1 "Analyst types the date" and
  "Accept silently" (built by #166); item 13 "Top bar, always visible"; item 18 "Full text and refusals"; item 21 "Build it on screen
  now"; item 23 "Approve the bank's words" and item 36 "Scale the list to 100" (being built by other workers); item 27 "Each
  holding's own plan"; item 40 "15 / 35 / 50 everywhere (Recommended)"; item 41 (typed; a note for hybrid funds is the Moderator's
  reading); item 47 "Cover Direct plans" (typed); A2.
- **Confirmed as built:** items 2, 3, 9, 22, 31, 34, 55 and 62 on cards of their own, and the other items of the list of 75 by "Accept
  these as built" (KI-393).

### Changed (records, registers-16, 7 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #153 to #161 (7 Dec 2026), copied from the pull request texts and the
  workers' record lines. There is no new ruling of the owner in this range, so `docs/DECISIONS.md` and the decision log gain no
  row. `docs/KNOWN_ISSUES.md`: KI-370, KI-371 and KI-373 closed and KI-372 partly fixed (citing PRs #161, #157,
  #159 and #156), KI-353, KI-377, KI-380, KI-383, KI-384 and KI-386 noted, KI-387 to KI-392 added (one row per piece, with the defaults awaiting
  the owner and the follow-ups of PRs #154 to #161); `docs/coordination/PENDING_USER_INPUT.md` (questions 61 to 67 added);
  `docs/new-build/05-feature-parity-matrix.md` (rows E-56, E-114 and DA-13 noted with the built tests and left "not started" because no test header names them; E-147, E-58, E-59 and W-3 noted; no row is marked at parity);
  `docs/new-build/08-regression-test-plan.md` (the W-3 note about the upload mark); `docs/PROJECT_STATE.md`.

### Added and changed (new build, 7 Dec 2026: PRs #153 to #161; three more slides, the pack on the performance section, three store and reader fixes, DIV-03 fed, true section 3 sentences and the upload marks in the exports; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge.
- **#153 records round 15:** the entry "records, registers-15" below. Docs only; `/next/` unchanged.
- **#154 A35 slides C-07 (Review Only), C-13 and C-14 in the screen's deck (changes `/next/`: 12,381,833 bytes, SHA-256
  `a98827a6...0fd3`):** the observations narrative (C-13: the fired observations of the deck's scope under section 3's two
  headings, at most eight to a slide, continued "(1/2)", "(2/2)"; each bullet is the screen's own card text with its
  data-quality status and notes; an analyst's edit is printed exactly, and an edit whose evidence changed is set aside, the
  generated text printed, and the slide counts and names each one); the Review Snapshot (C-07, Review Only variant: the facts
  strip from the screen's own figures, up to four "What is working" cards and up to six "What needs attention" rows that always
  cover concentration, overlap and fund quality; a rule not evaluated is said first with its reason; there is no verdict rule
  yet and the banner says so; exactly one per deck, unavailable with its reason in Review plus Rebalancing mode); and SWOT
  (C-14: four quadrants, at most four pointers each; "None identified on the data supplied" only when no fired observation
  feeds the quadrant, otherwise the count of rules that fired and where they are printed). The deck picker lists the three with
  their state. Not built: the Portfolio Quants slide C-20 (no quants result on main then). The earlier overview deck, the
  workbook and every earlier slide are byte-identical to before for the test books. Defaults awaiting the owner: a stale edit
  prints the generated text with a note (alternative: block the deck); an edit that fails the text lint is set aside on a
  slide though the screen prints it; the narrative keeps paging past eight; SWOT is not offered when every quadrant is empty;
  the wording of the banner, the family rows, the quadrant titles and the status sentences; the Snapshot for every scope
  (KI-387). Three review passes (financial and code): the first NO-GO from both, the second NO-GO from the financial review on
  three sentences the fix round added, the third GO WITH FOLLOW-UPS from both. Open when merged: the overlap rule was not fed
  (fixed by #158); the deck's identity did not cover observation edits (fixed by #157); a single over-long SWOT pointer is
  refused rather than paged.
- **#155 the Screener data pack as the last source of fund returns on the performance section (changes `/next/`: 12,398,124
  bytes, SHA-256 `8f44ef29...ceb4`):** an accepted pack's Regular-plan fund returns are added as the last source of the weighted
  fund returns. Every fund that has a return keeps its figure, source and date; the pack gives a fund a return only when the
  pack's date is the date of the first source's table and no earlier table of that date lists the fund (the engine's rule, now
  stated on the screen). Under the weighted table the screen states the pack and its date, the funds it fills, and counted
  lists of at most five names with "and K more": funds with no code match, funds with no return and the engine's reason, funds
  whose pack return is not used because an earlier table of the same date lists them without one, and refusals. The name-to-code
  join uses only clean names: the embedded code list's names of Direct-only schemes are left out and listed with the reason; a
  code that appears twice in the pack is said so. Accepting, replacing or removing a pack recomputes the section and removing it
  restores the earlier figures exactly. No Screener score or rank is read, shown or stored (D-026). With no pack accepted the
  performance figures, the decks and the workbook are byte-identical to before. Defaults awaiting the owner: the pack never
  overrides a fund that an earlier table of the same date lists, even when that table has no return for a tenor; Direct plans
  are not filled from the pack; the Direct-only names are left out; the wording of the pack lines. Not built: stock prices from
  the pack; the pack lines in the workbook (KI-388). Two reviews: financial NO-GO on one untrue sentence in the first pass
  (fixed), both GO WITH FOLLOW-UPS in the second.
- **#156 the sheet limit checked before a workbook is parsed (changes `/next/` in code only: 12,405,554 bytes, SHA-256
  `adbba38f...2f4c`; no screen, text or figure changes):** the base file, capital-gains, IRR, monitor and client workbook readers
  refuse a workbook over the sheet limit before any sheet is parsed, with the same reason code and words as before; for Excel
  workbooks the sheets are counted from the workbook's own small parts, taken from the zip's directory. Anything unexpected (not
  an Excel workbook, an unusual or damaged zip, .ods, Numbers, old .xls, text) takes the earlier single parse unchanged, and the
  checks after parsing stay the authority. A workbook with 10,000 compressed sheets is refused in tens of milliseconds (37
  seconds before). Not fixed: a workbook with millions of cells still freezes the page for about 30 seconds before it is
  refused; the remedy is a Web Worker, a ticket of its own (KI-372). Four review passes (three NO-GO on hostile or unusual
  zips, then GO WITH FOLLOW-UPS); 358 hostile and variant files and 164 ordinary inputs showed no difference from the base. Timings were
  measured in Node only, not in a browser.
- **#157 a deck, slide or workbook is saved only if its inputs are unchanged since the click (changes `/next/`, store code
  only: 12,409,351 bytes, SHA-256 `1a4e8f1b...af33`):** the deck's identity at the click covered the base file, the as-on date,
  the scope and the client uploads but not the Screener pack, the monitors, an analyst's observation edit, the logo or the picks,
  and the slide and the workbook had no check. One function now reads what a file is made from at the click and again at the
  save and compares it input by input, by content (review, figures on screen, look-through, scope and review mode, overlap
  selection, observation edits, logo, picks of a picked deck, and the uploads in use by their SHA-256); the comparison is
  declared over every key of the deck's input type, so a new input does not typecheck until its comparison is declared. A
  stopped save writes no file and no audit entry, clears the busy state, and says what was not saved ("The deck was not saved:
  something it is made from changed while it was being prepared. Make the deck again."; the slide and the workbook name their
  own file). An action that changes nothing the file prints does not stop the save. Default awaiting the owner: the wording of
  the stop sentence. One review: GO WITH FOLLOW-UPS (KI-371, KI-389). 20 new tests; not run in a browser.
- **#158 the high-overlap pair rule DIV-03 evaluated on section 3 and the snapshot slide (changes `/next/`: 12,416,022 bytes,
  SHA-256 `bde2753c...aef8`):** the Review Snapshot printed a highest overlap pair beside "Overlap: not evaluated" because no
  engine gave each fund's weight. The overlap engine now gives each fund its weight (its market value as a percentage of the
  scope's total market value, the page's own allocation base, two decimals; a missing value gives a missing weight with a reason
  naming the fund, never 0); the observations adapter copies the funds and the count of holdings outside the comparison. DIV-03
  fires for each pair at or above 35.00% ("attention" at or above 50.00%), judged and printed at two decimals, the figure of
  section 4 and of the slide. The card and section 3's line say how many funds were compared and how many holdings of funds
  without a company list are outside the comparison; with pairs below the bar both say the rule was evaluated and did not fire;
  with no look-through both say "not evaluated" and the slide prints no overlap figure. Withheld, "wording awaiting the owner",
  never in the editable text or any export: the rule bank's action sentence (it advises consolidating) and the diagnosis "Two
  active fees are being paid" when a fund of the pair is an index fund or ETF or the app cannot tell. The passive word test
  also reads "ETFs" and "Exchange Traded"; a fund of funds is "cannot tell". Defaults awaiting the owner: the weight's base
  (alternative: the equity funds looked through); a pair with a passive fund still fires; the wording of the card notes. Not
  built: DIV-04 and its suppression of DIV-03 (KI-390). Two reviews, both GO WITH FOLLOW-UPS in each of two passes (a fix round
  between them for two untrue sentences).
- **#159 a client statement with an impossible total is refused; the slot says "In use" only for a scheme a holding uses
  (changes `/next/`: 12,420,499 bytes, SHA-256 `9ba958db...e2f2`):** the reader refuses one scheme (the others are read as
  before) when a Holding(%) cell is not a finite number, the total is not finite (an overflow on the sum included) or the total is
  above 1,000%, judged at two decimals, with a plain reason that prints no figure. The slot: a scheme is "used" only when a
  holding of the review takes an equity or debt weight above 0 from it; the line reads "N schemes found on the sheet: U used by
  a holding of this review, X read but not used, R refused. K rows read into the schemes not refused." and the counts add up.
  Rows left out for a negative Holding(%) are counted and said; a scheme whose small values would bring the total to about 100
  if read as fractions gets one note asking the analyst to check the column; long scheme and file names are cut at 120
  characters with their length stated. Defaults awaiting the owner: the cap of 1,000% (alternative: 200%); the rule and wording
  of the small-value note. Not built: a Web Worker; section 4's reason for a holding whose upload was refused (KI-373, KI-383).
  Two reviews: financial NO-GO on one sentence in the first pass (fixed), both GO WITH FOLLOW-UPS in the second. No real
  statement was used.
- **#160 section 3 sentences agree with their printed figures and with the fund-house table (changes `/next/`: 12,422,737
  bytes, SHA-256 `9634a6fa...0d57`):** a percentage that rounds to zero prints "0.00%", never "-0.00%"; PERF-07 judges "lag"
  and "beat" on the printed figures and withholds the sentence when they are equal; CON-01 and CON-02 take the engine's own
  verdict, the one the fund-house table and slide C-11 show, and print the share with the table's decimals (a house at 20.004%
  against a 20% cap reads the same in all three places); CON-02's "more than a third" prints only when the two printed shares add
  to more than 33.33, otherwise the wording is withheld ("wording awaiting the owner") and the evidence shown; "No observation
  is shown for this scope." adds how many rules could not be evaluated; counts read "1 fund", "1 rule", "1 sleeve" through one
  helper; CON-04 with a single company ranked withholds "The top 1 holdings are ...". Defaults awaiting the owner: the withheld
  wording in CON-02's band (alternative: fire only above 33.33); the added no-observation sentence; CON-04 with one company;
  PERF-07's trigger gap stays unrounded. Not in this change: the wrap of a long reason in the not-fired list; the near-cap clause
  when CON-02's wording is withheld (KI-391). Three review passes (financial NO-GO twice, the second caused by the Moderator's
  fix instruction), then both GO WITH FOLLOW-UPS.
- **#161 the workbook and the decks mark figures read from an uploaded statement (changes `/next/`: 12,436,868 bytes, SHA-256
  `b93f6e12...21d4`):** on Equity Analytics and Debt Analytics the Note of each "Holding included" row read from an uploaded
  statement carries section 4's mark, and one note row names those holdings and gives the dates sentence; on Overlap the fund's
  row and each pair it is in carry the mark, with one note row under the scope. Slides C-15, C-16, C-17 and C-07 carry one
  protected line on every page saying that holdings in its figures are read from an uploaded statement with no stated date: it
  names up to five (each name cut at 120 characters) and otherwise gives the count and says all are named in the notes under
  the slide; the line is required content whose room is reserved first and is never in the speaker notes only; C-17 also lists
  the matrix numbers of the marked funds. Slides C-13 and C-14 carry the same line when a printed observation or pointer comes
  from a rule that reads the look-through. The words are section 4's own constants. A statement no holding uses, or one that
  was removed, gives no mark; with no statement in use every workbook and deck is unchanged, entry by entry. Defaults awaiting
  the owner: the wording of the line; the workbook mark in the Note column; the overlap sheet's prefixes; an uploaded bonds file
  carries no mark (it is read and not used); the line on the observation slides and the rule that decides it. Known limit: a
  name so long that a slide's own content is already at its limit makes that slide refuse the deck by its existing rule. Not
  built: the Source Register does not list the uploaded statement; Screener pack lines in the workbook (KI-392). Three review
  passes (financial NO-GO in the second, from a fall-back the Moderator's fix instruction had caused), then both GO WITH
  FOLLOW-UPS. No slide was checked by eye in PowerPoint.

### Changed (records, registers-15, 7 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #131 to #152 (4 to 7 Dec 2026), copied from the pull request texts and
  the workers' record lines; the owner's eight rulings of 4 Dec 2026 (17:44 and 17:47 IST) as rows of
  `docs/project-control/DECISION_LOG.md` section 2.4, with the owner's option labels as recorded (a choice the Moderator made
  without a ruling stays marked "default awaiting the owner"); `docs/KNOWN_ISSUES.md` KI-351, KI-354, KI-360, KI-366, KI-367 and
  KI-368 reworded to what is still open, KI-039, KI-076 and KI-359 noted, KI-370 to KI-386 added (five gaps that cut across
  pieces, then one row per piece); `docs/coordination/PENDING_USER_INPUT.md` (the questions the rulings answered moved to
  "Answered", questions 37 to 60 added); the coding map, interface contracts, critical path, parity matrix (workflow rows
  W-3, W-4, W-5 and W-7 and the rows the record lines name; no row is marked at parity) and `docs/PROJECT_STATE.md`;
  `docs/new-build/08-regression-test-plan.md` W-3 (the file name corrected; two notes on what is built today).

### Added and changed (new build, 4 to 7 Dec 2026: PRs #131 to #152; monitor and Screener slots, section 3 and the observation rules, error cards, client uploads, the deck picker and four more slides, three engines and four workflow tests; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge.
- **#131 records round 14:** the entry "records, registers-14" below. Docs only; `/next/` unchanged.
- **#132 M2.3 monitor upload slots (changes `/next/`: 11,815,045 bytes, SHA-256 `5ca4aaf2...25ba`):** a file in the wrong
  monitor slot (Direct in Regular, Regular in Direct, a MF Monitor in the SIF slot and the reverse) is refused with a sentence
  naming both kinds, the built-in data stays in use and nothing of the refused file is kept (KI-076 fixed); the kinds are told
  apart by the build's own test (a SIF issue by its "1 Day" or "1 Week" return header, Direct against Regular by the plan
  most scheme names end in; a tie or no mark is not refused). When the file's data date is not later than the built-in data's,
  the file stays in use and the slot shows a warning with both dates; a date that cannot be read is quoted as written. The
  same date warns: a default awaiting the owner. No figure changes. Workflow test W-4
  (`tests/workflows/w-04-monitor-upload.test.ts`) and three browser checks. One review: GO WITH FOLLOW-UPS (KI-375).
- **#133 M10 Screener data pack slot (changes `/next/`: 11,893,259 bytes, SHA-256 `dedefa41...dc84`):** the slot in section 1
  (four stages, the result, a refusal with its reason and the file at fault, Remove), the status line in the review bar and the
  "pack not loaded" sentences in sections 1 and 5, in the words of the architecture document's section 6.9. The pack is not
  family data: it survives a new base file, Remove and a failed review, and nothing goes to `localStorage`. No pack score,
  rank or other pack figure is shown or kept outside the reviewed browser store (D-026); `check-next` refuses a page that
  carries a pack data block or a value or fund name of the synthetic pack. Not built: the STALE DATA mark, a refused pack as a
  Warning in the review's results, the comparison with the published manifest (KI-376). First review NO-GO (a stale notice after
  a second pick), fix round, second pass GO WITH FOLLOW-UPS.
- **#134 M7a tax round 8b (engine only, not wired; `/next/` unchanged):** three rulings of the owner of 4 Dec 2026 built in
  `decideMergerOrSwitch`: the many-fund kinds ("Add solution-oriented too": sector and thematic, index, ETF, fund of funds,
  gold, silver, international or global and solution-oriented funds; documentation only, the caller still states the fact);
  a plan or option that changes together with the scheme is a switch ("Treat it as a switch (Recommended)"); an analyst's
  answer the opposite way to the rule is applied, the decision records that it overrode the rule, and a Warning names the
  candidate ("The analyst's answer wins"). Contract names changed: `answerOverruled` to `answerOverrode`,
  `switchAnswersOverruled` to `switchAnswersOverrodeRule`, `tax.switch-answer-overruled` to `tax.switch-answer-overrode-rule`.
  Hand-worked known answers: 2,000 as a merger and 7,000 as a switch. Still a default awaiting the owner: an analyst's answer
  on a candidate the facts cannot classify; a category written differently beyond case and spaces (KI-366). One review: GO WITH
  FOLLOW-UPS; 478 tax tests in both time zones.
- **#135 M2.3 client readers 1b (engine only, not wired; `/next/` unchanged):** the owner's ruling "Read as fractions near
  100% (Recommended)" in `ingest/soa-lookthrough.ts`: plain weights all at or below 1 are read as fractions when the scheme's
  rows add to about 1 and the scheme is named in `readAsFractions`, otherwise refused and named. "About 1" has no number from
  the owner: the existing half-point tolerance is used, marked as a default awaiting the owner (KI-367). First review NO-GO (a
  scheme mixing percent-formatted and plain cells), fix round, second pass GO WITH FOLLOW-UPS; 37 reader tests.
- **#136 M5 section 3 (changes `/next/`: 11,972,025 bytes, SHA-256 `40616619...d0b4`):** the review mode selector (Review Only
  is on; With Rebalancing is disabled and names the checks not met), the observations of the scope picked (family, a client or
  an adviser) with the composed text unchanged, grouped, and the "Not shown" lists (a suppressed rule with its reason, a rule
  that did not fire, a rule not evaluated with each missing input named, a rule "not tested on this scope"), and the
  observation editor (an edit is kept with the evidence fingerprint and flagged "evidence changed, please re-check"; audit
  entries hold the rule id, hashes and lengths only; edits are in memory and cleared with the review). `RuleDefinition` gains an
  optional `scopes` field (additive, inert). A monitor file in the wrong slot now says what was seen in the file. Not built:
  the SWOT, the snapshot strip, the slides and the sheet (KI-377). First reviews NO-GO from both, fix round, second pass GO WITH
  FOLLOW-UPS from both.
- **#137 M4b look-through wording after two rulings (changes `/next/`, strings only: 11,972,342 bytes, SHA-256
  `e10e8dcf...ddf1`):** "Category or name (Recommended)" for which schemes count as arbitrage funds, and "Yes, never rank
  those either (Recommended)" for the line "Sector not given by the source" and lines of zero or negative value; the default
  marks on those sentences are removed from the screens and the engine's own texts. Still marked: a company line that names no
  company, left out of the top 10 (KI-354). No figure, order or row changes. First pass GO WITH FOLLOW-UPS (code) and NO-GO
  (financial: one dash note still said "default"), fix round, second pass GO and GO WITH FOLLOW-UPS.
- **#138 M2.3 client readers 2 (engine, not wired; changes `/next/` in bytes only: 11,974,281 bytes, SHA-256
  `0a195577...c52a`):** `withClientUploads` puts a client's uploaded PMS/AIF look-through into the look-through sources (the
  upload first for a holding of that class, an embedded record of the same name kept and not used for it, a mutual fund
  holding never gets an upload, two uploaded schemes with equal names: neither is used and both are named, `unusedUploads`);
  `DebtLookthrough.issuerCoverage` (KI-039): per debt scheme the share of its debt that the top-30 issuer list covers, value
  weighted per scope with its own coverage, "not available" above the scheme's total or with no total, never capped. Every
  look-through view-model is byte-identical to the base. Not built: directly held bonds (the provider's route stops them
  before the debt data). Defaults awaiting the owner: an uploaded statement's as-on date is a missing value with its reason;
  an upload named like an embedded scheme is used first; the scheme total for the coverage is the record's rating-mix sum
  (KI-383). One review: GO WITH FOLLOW-UPS; 15 new tests.
- **#140 M5b fund-quality rules and Portfolio Quants (changes `/next/`: 12,011,137 bytes, SHA-256 `19994cad...578b`):**
  PERF-06 (a fund behind its own benchmark on a tenor where both figures are present; one tenor a watch, two attention),
  PERF-07 (inside one category a heavier fund trails a lighter one on 3Y) and PERF-10 (direct equity trails the mutual fund
  book on 3Y; registered, not evaluated on screen because the page loads no stock price series), evaluated for the family,
  each client and each adviser from that scope's own holdings; the Portfolio Quants engine (`engine/returns/quants.ts`, E-132:
  per category and in total, value-weighted returns and risk ratios over the funds that have the figure, with coverage; no
  pack score, rank or rolling figure, D-026). PERF-06's implication is withheld ("wording awaiting the owner", card only):
  the rule bank's text speaks of a switch review, which fails the no-advice guard. Defaults awaiting the owner in KI-379. Three
  fix rounds (one NO-GO that dropped the minus sign of negative returns); final pass GO WITH FOLLOW-UPS (financial) and GO (code).
- **#139 M4c workbook sheets Equity Analytics, Debt Analytics, Overlap (export lane; changes `/next/` in bytes only: 12,032,380
  bytes, SHA-256 `4979843d...dc4c`):** three sheets (architecture section 14, sheets 7 to 9) written only when a look-through is
  passed, which the page did not do yet: every number is the engine's own figure, a missing figure an empty cell with its status
  and reason, text beginning with =, +, - or @ cannot run as a formula; the debt sheet prints the engine's issuer coverage or
  "not computed". With no look-through the workbook is byte-identical on all eight acceptance fixtures. Defaults awaiting the
  owner: family scope only, the sheet's Band at 35 and 50 against the screen's 10, 25 and 50, the top 10 companies and top 2
  sectors not in the sheets (KI-380). Two reviews, both GO WITH FOLLOW-UPS (the first merge attempt stopped at CI and was fixed).
- **#141 M13 error cards and the validation catalogue on screen (changes `/next/`: 12,071,478 bytes, SHA-256
  `28e8e6e0...948f`):** each section in its own boundary with a card (section number, title, the error as text, "Try again");
  the deck and workbook downloads are blocked while a section is in error. After an accepted review catalogue part 1 runs and
  shows in section 1's Validation group by severity (a check with a missing input reads "not run" with its reason, never
  "passed"). The export gate: the earlier gate, no section in error and the catalogue. The owner's two rulings of 4 Dec 2026
  built exactly: a blocking result clears only when its cause is gone ("Only the dashboard (Recommended)"), and the review
  cannot be exported until the analyst ticks that two checks did not run ("Analyst acknowledges (Recommended)"). Defaults and
  follow-ups: KI-378. Two reviews, both GO WITH FOLLOW-UPS after a fix round.
- **#142 the Screener data pack as a source of fund returns and stock prices (engine only, not wired; `/next/` unchanged):**
  `engine/returns/pack-sources.ts` (E-147, E-148): Regular-plan fund returns joined by exact scheme code, one date per table (a
  fund dated differently gets no return), a missing figure never zero; adjusted month-end closes only, a point without one is
  left out and reported; the pack comes after the monitors and before the analyst's price file. No score or rank (D-026).
  Defaults awaiting the owner, each marked at its line: KI-381. First review NO-GO (a table mixing dates), fix round, second
  pass GO WITH FOLLOW-UPS; 20 new tests.
- **#143 index overlap and active share through index-fund proxies (engine and observation adapter; changes `/next/` in bytes
  only: 12,075,088 bytes, SHA-256 `8e3b7d86...d0ce`):** `engine/lookthrough/index-proxy.ts` (E-131) and
  `config/index-proxies.json` (index names and the rule's version only): for Nifty 50, 100, 500, Midcap 150, Smallcap 250 and
  LargeMidcap 250 the index fund or ETF in the embedded data whose name holds the index as whole words, with the largest AUM
  (no candidate or a tie: "not available"); overlap as the sum of the smaller weights, active share as 100 minus overlap, per
  fund and per category sleeve, with coverage saying what was compared. Adapter paths `index.overlap`, `index.activeShare`,
  `index.proxy`. Defaults awaiting the owner: KI-382. Two reviews of the engine, GO WITH FOLLOW-UPS; 50 new tests.
- **#144 workflow test W-5 (tests only; `/next/` unchanged):** `tests/workflows/w-05-review-sections.test.ts`, 23 tests (22
  pass, 1 skipped): the Regular/Direct switch, client scope, overlap fund selection and threshold change the views they should
  and no others, and set, change and set back returns the first state. The IPS profile, expense-ratio overrides, Current vs
  Sample edits and the one switch driving Cost and IPS are not built. The skipped test records that the scope and the overlap
  selection do not reach the exports yet (KI-386).
- **#145 M9a the deck picker and PowerPoint downloads on section 2 (changes `/next/`: 12,169,737 bytes, SHA-256
  `b7dedbbb...16a0`):** a "Presentation" group lists every slide with its state ("Can be picked", "Always in a deck", "Follows
  the picks", "Unavailable" with the reason) and offers the full deck, the selected slides and one deck per section; C-21, C-22
  and C-24 are wired beside the allocation slide; every download goes through the combined gate; every slide carries the
  preview marker; a deck is saved only if the base file, the as-on date and the scope are those of the click. A holdings table
  over several pages prints a group's subtotal once and the grand total once, a repeated group row reads "(continued)" without a
  figure; notes explaining a marker or a dash stay on the slide. The workbook download now passes the look-through, so the
  three analytics sheets are written. The allocation slide keeps its dash reasons (a deliberate change; the earlier overview
  deck is byte-identical for reviews without an overflow). Workflow test W-7 (37 tests). Defaults awaiting the owner: KI-384.
  Three review passes (two NO-GO, the cause of one fix-round instruction), final GO WITH FOLLOW-UPS. No deck was opened in
  PowerPoint (read as zip and XML).
- **#146 M2.2 the "could not be classified" notice on section 2 (changes `/next/`: 12,195,799 bytes, SHA-256
  `cacbf546...891b`):** above the Presentation group: how many holdings and what share of the portfolio the classifier could not
  classify, each holding with its name, market value, share and the classifier's reason, and the line that their figures stay
  in the allocation under the base file's own product label; no value is counted as 0%; a net share says it is net; above 200
  rows the rest is folded. Family scope; not in any deck or workbook. Defaults awaiting the owner and the follow-ups: KI-385.
  Two reviews, both GO WITH FOLLOW-UPS; 19 new tests.
- **#147 M5b active-share observations DIV-08 and DIV-09 on section 3 (changes `/next/`: 12,234,306 bytes, SHA-256
  `fcc6b3b9...db1d`):** as the rule bank states them, thresholds from the threshold table, per scope; a card names the fund,
  its figure at two decimals, the index and the proxy fund with the date of its holdings; only unhedged equity schemes with a
  documented category index are judged, the others are listed as outside the rule with the reason; the rule says "tested on N
  of M active equity funds" and names each fund it could not compare; the clause needing a fund's 3Y alpha is said to be not
  tested. The proxy and the category index are marked as defaults on the card only, never in the text an analyst edits or
  exports. Defaults awaiting the owner: KI-382. Three review passes (two financial NO-GO), final GO WITH FOLLOW-UPS.
- **#148 M4c the analytics slides C-11, C-15, C-16 and C-17 (changes `/next/`: 12,270,908 bytes, SHA-256 `d487d104...0e39`):**
  AMC allocation (a row per fund house, the family's cap line and "Above the cap"), equity analytics, debt analytics (a missing
  yield or duration a dash with its reason, never 0; lines under 2% stated as a count and a total) and the overlap matrix (the
  funds ticked on section 4 at the chosen threshold, with a legend and the basis); all in the screen's deck and the picker; what
  a slide says about a figure stays on that slide, and a deck is refused rather than overlapped if the layout is impossible.
  Not built: the C-16 debt doughnut, the C-15 top-three highlight. Defaults awaiting the owner: KI-384. Three review passes (two
  NO-GO), final GO WITH FOLLOW-UPS.
- **#149 observations follow-up (changes `/next/`: 12,277,267 bytes, SHA-256 `3f9b1346...d546`):** the "not compared" note of
  DIV-08 and DIV-09 is grouped by reason (a count, at most five names, "and K more", at most six reasons; 9,616 characters on a
  contrived 276-row book fell to under 800); "not applicable" is said when the data is there and the rule cannot apply, "not
  available" only for a missing input; true reasons for a documented benchmark with no proxy and for a category with two
  benchmarks; order independent of the input order; a test pins that no export reads an observation's internal fields. No figure
  changes. Two reviews, both GO WITH FOLLOW-UPS after a fix round (KI-382).
- **#150 M2.3 client uploads on section 1 (changes `/next/`: 12,330,409 bytes, SHA-256 `63b38b5c...759c`):** two slots,
  "Client look-through uploads", for a PMS/AIF statement and a direct-bonds file (each says it is not the PMS/AIF performance
  file; they open after an accepted review). An accepted statement is used by the look-through on section 4 for the holding of
  the same class whose name matches, and the slot lists what was read; a statement whose rows do not add to 100 is said scheme
  by scheme with a worked figure (rows adding to 90.00%: a row typed 60.00 reads 66.67); the chip reads "Read, not used by any
  holding", "In use" or "In use, see the notes"; section 4 marks the source "uploaded statement, date not stated". Bonds are
  read and checked and shown as "Read, not used". Both slots clear with the review; an upload changes the deck's identity.
  Defaults awaiting the owner and the follow-ups (a high one: an absurd total is accepted; a medium one: the workbook and decks do
  not mark uploaded holdings): KI-383, KI-373, KI-370. Three review passes (the first financial NO-GO), final GO WITH FOLLOW-UPS.
- **#151 narrowed export pin (tests only; `/next/` unchanged):** the check that no export file imports an observations module
  is removed (slides that print observations import their view-model); the check that no file under `app/src/exports/` reads
  `.fills`, `card_notes` or `CARD_NOTES_FILL` or passes an observation, card, composition or view-model to `JSON.stringify` is
  kept and made stricter, with a self-test that each pattern matches a sample read. A source scan is a tripwire (KI-386).
- **#152 workflow test W-3 (tests only; `/next/` unchanged):** `tests/workflows/w-03-client-uploads.test.ts`, 12 tests through
  the real store and wiring: the slot's report and chip, section 4's figures for the PMS holding from the statement (worked
  by hand), the upload mark on that holding only, a statement adding to 90, a refused file keeps nothing, the bonds slot read
  and not used, exports after an upload through the combined gate, Remove, a new base file and a failed review each restore
  section 4. It pins the gap that the workbook and decks do not mark uploaded holdings (KI-370). It differs from the test plan,
  which is corrected in `docs/new-build/08-regression-test-plan.md`: the statement's date is "not stated" and bonds are read,
  not used.

### Changed (records, registers-14, 4 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #127 to #130 (4 Dec 2026), copied from the workers' record lines;
  the owner's rulings of 4 Dec 2026 as rows of `docs/project-control/DECISION_LOG.md` section 2.4 (the choices the Moderator
  made without a ruling stay marked "default awaiting the owner" and are in `docs/KNOWN_ISSUES.md` and
  `docs/coordination/PENDING_USER_INPUT.md`); `docs/KNOWN_ISSUES.md` KI-351 and KI-354 reworded to what is still a default,
  KI-366 to KI-369 added, KI-369 a release blocker (IT confirms the Excel library file before the new dashboard replaces
  the live one); the coding map, interface contracts, parity matrix, critical path and `docs/PROJECT_STATE.md`.

### Added and changed (new build, 4 Dec 2026: PRs #126 to #130; one engine rule, two readers, two screen rulings and three slide renderers; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge.
- **#126 records round 13:** the entry "records, registers-13" below. Docs only; `/next/` unchanged.
- **#127 M7a tax round 8a (engine only, not wired; `/next/` unchanged):** the owner's merger-or-switch rule of 4 Dec 2026.
  When the capital-gains data shows one fund moved wholly into another on one day, `decideMergerOrSwitch`
  (`engine/tax/realised-irr.ts`) decides merger or switch from scheme facts the caller hands in
  (`DeriveOptions.schemeFactsOf`: fund house, category, scheme identity, plan, option, and `manyFund`); the engine reads no
  reference data, and without the input every result is what it was. The cases in order: a, the same scheme, plan and
  option under two names: merger; b, the same scheme with another plan or option: switch; c, the same house, another
  scheme, exactly the same category, the same plan and option, neither of a many-fund kind: merger; d, the same house
  with a many-fund kind or another category: switch; e, two houses: merger only when the analyst marked a takeover (the
  existing switch answer "merger"), else switch; f, anything the facts cannot classify: not computed, with the reason
  naming what is missing. A merger the rule decides is carried only where round 7b's conditions allow, otherwise the lots
  say why. New result field `SwitchQuestion.rule`, counts `mergersByRule`, `switchesByRule`, `switchAnswersOverruled`,
  `mergersByRuleNotCarried` and three issues. Hand-worked known answers (FY 2023-24): a merger 2,000; a switch 7,000; not
  computed 2,000 PARTIAL; many into one as a switch 9,500. Defaults awaiting the owner: which kinds the caller flags as
  many-fund; a plan or option changing together with the scheme (not computed); a category written differently beyond
  case and spaces (another category); an analyst's answer the rule decides the other way (the rule applies, with a
  Warning); an analyst's answer where the facts are missing (applied as in round 7b). Reviews: first pass NO-GO, fix
  round, second pass GO. Statement merger events (`lot-class.ts`) are not covered. `/next/` unchanged.
- **#128 M2.3 client readers, part 1 (engine only, not wired; `/next/` unchanged):** `ingest/soa-lookthrough.ts` (the PMS
  and AIF statement look-through, E-09) and `ingest/bonds.ts` (direct bonds, E-10) with the shared `client-workbook.ts`.
  Headings by name; the class by the base file's PMS or AIF text rule, a scheme whose class cannot be read named and not
  returned; near-names reported, never joined; a performance-layout file refused. Weights are never guessed: a
  percent-formatted cell is a fraction, a plain value above 1 or plain values adding to more than 1 mean percent as typed,
  anything else is ambiguous and the scheme is named and not returned; rows above 100 are returned as typed and listed.
  Bonds: a vendor Debt Analytics file read as that layout; a label that is not rating-like refuses the file (audit NEW-10),
  labels kept as written; the weight is the typed sum, not normalised. Defaults awaiting the owner are marked in the code
  (listed in KI-367). 41 tests in the three reader files; the corrections of NEW-10, NEW-31, KI-077 and KI-023 are in
  these readers only. `/next/` unchanged.
- **#129 M4b screen rulings (changes `/next/`; no figure on any screen changes):** two defaults became the owner's rulings
  of 4 Dec 2026: the arbitrage floor covers every arbitrage fund and the floored amount comes off that fund's own debt
  and cash ("Yes, all arbitrage funds (Recommended)"); the vendor's catch-all sector lines "Others" and "Miscellaneous" are
  never ranked ("Never rank it (Recommended)"); their default marks are removed from the screens and the engine's
  comments. Still marked as defaults on screen: which schemes count as arbitrage (by category or by name), "Sector not
  given by the source" and lines of 0 or below not ranked, company lines that name no company left out of the top 10.
  Review follow-ups built: the "Top three sectors together" label names its sectors; the largest-companies sentence says
  what the screen shows; a company list holding only the catch-all line says why it has no company list; the rule for
  unranked rows lives in the engine only (`EquityTopShare.notRanked`, additive, contract I-33; the `not-given` kind keeps
  its own default mark); the section 4 view-model cache key includes the holding labels; "hedged by their category" now
  reads "by the arbitrage flag (by category or by name)"; a render test prints markup in fund, sector and company names as
  text. Two reviews (code, financial): both GO on the second pass. The preview is 11,811,296 bytes, SHA-256
  `c023a6fa...8bdb`.
- **#130 M3b A34 slide renderers C-21, C-22, C-24 (export lane, not wired; changes `/next/` bytes only):** C-21 holdings
  sheet per client (rows in the view-model's order, the header and the grand total on every page, "(n/N)" titles, group
  rows repeated on a continuation page with their subtotals); C-22 performance sheet per bucket, the page label naming its
  plan and data date, a missing benchmark a dash with a status footnote; C-24 contributors, laggards and drags of a scope,
  a slide only when IRR data is present. Additive paging helpers (`paginateTable`), a `data` inclusion rule, and the
  overview deck kept to C-08, so the deck the preview already offers is byte-identical. No renderer computes: every slide
  figure is the view-model's string (cross-output tests). Not built: the C-22 Direct Equity variant with 1, 3 and 5 year
  growth and price dates (the view-model has no such figures), the C-24 tree page (not offered), the weighted-returns
  table, a sentence saying what ranks the C-24 lists. Defaults awaiting the owner are marked in the code (listed in
  KI-368). Two reviews (financial, code), both GO WITH FOLLOW-UPS on the second pass. The preview is 11,812,393 bytes,
  SHA-256 `91d31971...78a7`.

### Changed (records, registers-13, 4 Dec 2026: docs only; no change to `index.html`, `app/` or data; `/next/` byte-identical to its base)
- **Scope:** one entry for each pull request merged from #92 to #125 (3 and 4 Dec 2026), copied from the workers' record
  lines; the owner's rulings of 3 Dec 2026 as rows of `docs/project-control/DECISION_LOG.md` section 2.4 (the choices the
  Moderator made without a ruling are marked "default awaiting the owner" and are in `docs/KNOWN_ISSUES.md` and
  `docs/coordination/PENDING_USER_INPUT.md`); the coding map, interface contracts, parity matrix, critical path and
  `docs/PROJECT_STATE.md`; the tax design, data dictionary and regression plan corrected to what PR #122 built (the old
  NE-LT-1 rule, the known answer KA-20, the dash for the FY 2016-17 index).

### Added and changed (new build, 3 and 4 Dec 2026: PRs #92 to #125; engines, view-models and four screens; the live page is unchanged throughout)
Each entry names whether the preview page (`/next/`) changed. Bytes are those of the preview read after the merge.
- **#92 records round 12:** the entry "records, registers-12" above. Docs only.
- **#93 M4 piece 3:** the overlap engine (`engine/overlap.ts`), fund-house concentration (`engine/aggregate/amc.ts`) and the
  look-through per scope (`engine/lookthrough/review-lookthrough.ts`); KI-349 and KI-350 filed. Not wired; `/next/`
  unchanged.
- **#94 M4 owner rulings:** the owner's rulings of 3 Dec 2026 in the look-through and fund-house engines and in contract
  I-33 (entry above). Not wired; `/next/` unchanged.
- **#95 M4 hybrid funds and the vendor's negative rows:** kept as codes for the new app only (entry above). `/next/`
  unchanged.
- **#96 M4b V2:** the view-models of the overlap screen and of the fund-house table (`views/overlap.ts`, `views/amc.ts`;
  tests `unit/views/overlap-vm.test.ts`, `unit/views/amc-vm.test.ts`). On no screen; `/next/` unchanged.
- **#97 M5a, piece A22:** the observation framework (rule shape, registry, runner, evidence fingerprint) and threshold
  table v1 (D-030, 92 threshold keys from the rule bank); contract I-34 types in `model/observation.ts`. Engine only, no
  screen; `/next/` unchanged.
- **#98 M7a tax round 6:** the older issues F-1, F-2 and F-4 of the round 5 Gate B closed (a figure is PARTIAL or NOT
  AVAILABLE, never 0); comment-only delta to I-37. Engine unwired; `/next/` unchanged.
- **#99 M12a drawdown map:** the class-to-index map for the drawdown comparison (the owner's rulings of 3 Dec 2026),
  readers for the two index file layouts and the slide notes as data. Not wired; `/next/` unchanged.
- **#100 M4b V1:** the view-models of the equity and debt look-through and of the scope allocation, with net equity and
  the gross figure beside it; contract I-33 gains `ScopeLookthrough.allocation` (`LookthroughAllocation`,
  `SleeveExcessTreatment`). A scope that holds a record counted above 100 has its allocation shares withheld, with the
  flagged rendering ready (KI-342). Not on a screen; `/next/` unchanged.
- **#101 AC-22 history check (tooling):** `scripts/validation/history-check.mjs` and a CI job `history` that runs on
  pushes to `main` only (it shows SKIPPED on a pull request by design); its test is
  `tests/validation/history-check.test.mjs`. Backlog item 11 done. `/next/` unchanged.
- **#102 M9a deck frame, part 1:** the deck plan per mode, the picker data, the cover (C-01) and the dividers (C-03).
  Not wired; `/next/` unchanged.
- **#103 M13 validation catalogue, part 1:** five documented checks in `engine/validate/catalogue-1.ts` (unmatched above
  5% of market value, IRR not reconciled, partial look-through, young holding with an XIRR, weighted-return coverage).
  Engine only; `/next/` unchanged.
- **#104 M5a, second half:** composition, the observation text lint (D-029, section 5), the Review Only snapshot slots
  and the framework fixes of the first review. Not wired; `/next/` unchanged.
- **#105 M2.2 classifier for holdings that are not mutual funds:** the classifier files and the benchmark map built from
  documented pairings (the Multi Cap conflict stays open, KI-303); "Other, not classified" is explicit in the engine
  (KI-051, E-15; the notice on the overview waits for the wiring); N-4 fixed in `engine/classify/direct-equity.ts`
  (the engine only, not the live page). Not wired; `/next/` unchanged.
- **#106 M7a tax round 7a:** the statement split in a year with an undecided repeated-rows question (F-3), tax NOT
  AVAILABLE when no taxable gain is in the tax (F-5), the harvest's plain figures null before 23 Jul 2024 as well (S-1),
  the exempt line PARTIAL for lots of unknown rule in an exempt window (S-2), and N-1 and N-2 of the round 6 review.
  Engine only; `/next/` unchanged.
- **#107 M4b look-through rulings and view fixes:** arbitrage net equity floored at 0, a hedged arbitrage scheme without
  futures legs read as debt and cash, and the negative lines of the debt mixes netted into the cash line (none changes on
  the October 2026 data, where every negative line is the vendor's own cash line); overlap and fund-house view fixes.
  Contract I-33 additions: `EffectiveEquity.netUnfloored`, `LookthroughAllocation.netEquityUnfloored` and `arbitrageFloor`,
  `OverlapFund.label`, `AmcConcentration.pctTotal`. Not on a screen; `/next/` unchanged. Which funds the floor covers is a
  default awaiting the owner (KNOWN_ISSUES).
- **#108 New app: SheetJS CE 0.20.2 vendored (changes `/next/`):** the full minified build from the vendor's
  `xlsx-0.20.2.tgz` (tgz SHA-256 `14e0f4cf...`, file SHA-256 `0dcbc967...`) in `app/vendor`, replacing 0.18.5 in the new
  app; `index.html` keeps 0.18.5 (the D-038 exception: the library is not copied from the page). Q-12 done; the upload
  buttons' wait on the upgrade is lifted. The preview is 5,238,061 bytes, SHA-256 `658060ee...ff8a` (it was 5,174,210).
- **#109 M12a drawdown map, part 2:** review fixes S1 to S5; Nifty 500 for an equity portfolio with no market-cap split;
  the Composite Bond index for index funds and target-maturity debt funds; the index series set and its data-pack part (a
  private route; the pack contract change is pending). Not wired; `/next/` unchanged.
- **#110 M13 validation catalogue, part 2:** the severity gate with acknowledgement records and robust-z outlier checks;
  the part 1 review fixes. Engine only; `/next/` unchanged.
- **#111 M2.2 classifier, part 2:** the agreement check, defaults marked with source `default`, the benchmark parity
  ledger; KI-132: a product "SIP" is no longer direct equity in `engine/classify` (the live page is unchanged). Not wired;
  `/next/` unchanged.
- **#112 M9a deck frame, part 2:** the disclaimer slide (C-05, with the Q-07 guard), the closing slide (C-06) and the
  per-section decks; the builder requires a mode, `final` or `preview`; a final deck refuses a placeholder-like or
  invisible disclaimer text; a plan that drifts from the manifest refuses the build instead of throwing at import. Not
  wired; `/next/` unchanged.
- **#113 M5b observation rules, batch 1:** DIV-03, CON-01, CON-02, CON-04 and CON-06; the composition follow-ups of the
  second review. Engine only; `/next/` unchanged.
- **#114 M7a tax round 7b:** FU-1 and FU-3; N-2 (statement sales after the as-on date left out and listed, under the
  owner's ruling); Q-T5 (a one-into-one merger pattern computed with cost and dates carried, only on the analyst's
  answer: `switchAnswers`); B1d (a same-day chain computed in the cautious order, with a Warning); repeat questions after
  the as-on date no longer mark the year; four new Warnings. The holdings side of Q-T5 is not built. Engine only;
  `/next/` unchanged.
- **#115 M5b observations, metric adapter and batch 2:** `observations/adapter.ts`, the rules CON-03, CON-05, CON-07,
  CON-08 and CON-09 built and unregistered, and the V-21 fixes R1, R3 and R4. Not wired; `/next/` unchanged.
- **#116 M2.2 classifier, part 3:** the conflict rule narrowed (PMS, AIF and SIF, and settled shares), FD and REIT kinds,
  the commodity flag taken as the asset class; PL-9 corrected (P2P on the live page is Debt always) and PL-10 added. Not
  wired; `/next/` unchanged.
- **#117 M4b V3, the first screen (changes `/next/`):** section 4 opens with the base file; one scope picker for the
  look-through and the returns; the equity look-through (effective equity gross, hedged and net; the market value split;
  coverage; market cap, sectors and companies; holdings included and left out); every holding behind "Not looked through"
  listed; coverage and basis beside the mix tables; reasons for dashes. The page now carries the look-through data
  (about 6.5 MB). The preview is 11,731,497 bytes, SHA-256 `609f93b5...8995`.
- **#118 M4b V4, the debt look-through (changes `/next/`):** yield and duration with their basis and the MF Monitor date,
  buckets, ratings, sectors, issuers with folded detail, and the debt figures reconciled with the allocation; the
  first-screen follow-ups (positions label, share base, top sectors wording, picker numbering in a view-model, memo-key
  tests). The preview is 11,749,832 bytes, SHA-256 `c5238b30...fd2de4`.
- **#119 M4b V5, the fund overlap (changes `/next/`):** the native heat table with its threshold, chips, checkboxes,
  counts and legend, and the funds that are not covered named; the debt screen's follow-ups (yield base and partial
  mark, the yield sentence, a rounding note, the gold bond outside the coverage base, the in-default bucket named). The
  heat bands and the 99.5% line are marked on screen as defaults awaiting the owner. The preview is 11,781,274 bytes,
  SHA-256 `a1d83e36...d5f8`.
- **#120 M13 validation catalogue, part 3:** the unmatched check by matcher route, the sums in the acknowledgement
  fingerprint, the IRR check stating the D13 note, orphan acknowledgement records, wording and guards; the caller must
  pass `matchRoutes`. F2 and F5 stay owner questions. Engine only; `/next/` unchanged.
- **#121 M12a drawdown map, part 3:** a wider gilt index fund rule and a blend that holds only the bullion index series,
  both marked and noted; the as-on date bounded by the cycle date; date and name fixes. Not wired; `/next/` unchanged.
- **#122 M7a tax round 7c (changes `/next/` bytes only; no figure on any screen):** the round 7b follow-ups (a misspelt
  switch answer is counted, the after-as-on caution field, the `switchAnswers` key defined); the FY 2016-17 cost
  inflation index 1125, the owner's confirmation, with its source kept in the table (NE-LT-2); NE-LT-1 chosen per lot by
  the owner's ruling, the cases where the lower is not defined (a loss on one figure, a loss on both, equal taxes) not
  computed with Warning `capital-gains.old-law-lower-undefined`; `RealisedGain.legs.chosen` may be null. Known answer
  KA-20 changes from Rs 685.71 to Rs 1,500.00 PARTIAL. The rule table is bundled into the page: the preview is
  11,782,105 bytes, SHA-256 `90133669...3530`.
- **#123 M4b V6, fund houses on section 2 (changes `/next/`):** the share of the mutual-fund book per house, the 20% limit
  tested on the family only, "AMC not given", the amount outside the book; the overlap screen's follow-ups (data date,
  note that the measure is gross, mark for named companies, wording for 0.00%, the pairs list capped at 200 rows, one
  threshold text). The cap on the pairs list and the exact-share test of the limit are defaults awaiting the owner. The
  preview is 11,799,595 bytes, SHA-256 `a337eea8...3656`.
- **#124 M5b engine figures for the observation rules (changes `/next/` bytes only):** the fund houses' top two, the equity
  top 10 and the top two and top three sectors as engine figures (`TopShare`, with its count and coverage mark); CON-02,
  CON-04 and CON-06 now evaluate on real output; catch-all sector lines and short lines stay in the base and are never
  ranked as largest (defaults awaiting the owner); the figures name their gross-equity base. The fund weights the
  overlap rule needs and the "tail under 1%" figure are not built. No screen figure changes. The preview is 11,803,608
  bytes, SHA-256 `77f16bcd...04cd`.
- **#125 M4b screen follow-ups (changes `/next/`):** the fund-house "outside the book" note and the exact-share sentence
  true on every book; the overlap names funds with no date and gives cell counts to screen readers; the equity "Top three
  sectors together" ranks by the engine's rule, so the catch-all lines and lines of 0 or below are never ranked (a
  default awaiting the owner; the one on-screen figure that changed); a browser check found no sideways scroll on
  section 2. The preview is 11,806,776 bytes, SHA-256 `c20ea0b2...da97`.

### Changed (new build, M4: hybrid funds, the vendor's negative rows; data and engine, on no screen, `/next/` unchanged)
- **Data:** the monthly build keeps, for the new app only, the vendor rows it drops because their holding is below 0
  (negative cash lines, short futures legs, other derivatives) as codes, not names (ISINs, fixed kinds, the debt mixes'
  own labels, numbers): `data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json`
  (`buildtools/build_refresh.js --rows-out`; October 2026 generated with `--rows-only` from the archived Hybrid and Other
  Funds analytics files). Every `data/refdata/*.json` file and `index.html` are byte-identical; the file is not embedded.
- **Engine (KI-342, the owner's ruling of 3 Dec 2026; `engine/lookthrough/hybrid.ts`, `provider.ts`):** a negative cash
  line reduces the debt and cash sleeve (equity as held); short futures legs and sold options ("Net them like futures")
  give the hedged share of the equity sleeve (gross = shares held, net = gross less both; the two totals kept apart),
  with the arbitrage flag (E-134) as the fallback for a scheme without legs; interest-rate swaps and other derivatives
  are a line of their own. All 239 hybrid records with both weights now add up to 100 (162
  before). The scale-to-100 and cash-from-equity rules below are removed. Parity ledger LT-23.

### Changed (new build, M4: the owner's rulings of 3 Dec 2026 in the look-through, overlap and fund-house engines; not wired, `/next/` unchanged)
- **Hybrid records above 100 (KI-342; `engine/lookthrough/hybrid.ts`):** a negative cash position is taken from the equity
  weight; without a cash line both weights are scaled to 100; the stated weights and the rule applied are kept on the
  holding (`sleeveSum`). Cases the ruling does not cover stay as stored and say so; on the October 2026 data all 87 records
  above 100 are such a case (positive cash), so no figure of today's data changes.
- **Gold bond:** a sovereign gold bond is a commodity, excluded by design, never data not found (KI-343).
- **Fund houses (`engine/aggregate/amc.ts`):** the 20% cap is tested on the family only; a client's or an advisor's book
  has the shares without a breach (null in the type). A mutual-fund row of negative value is left out of the shares and
  listed (`excluded`; KI-348, ledger LT-22).
- **Contract I-33 (`model/lookthrough.ts`):** `OverlapResult.notCovered`, the fields above, two wording fixes. Five tests
  the M4 piece 3 Gate B asked for (threshold and cap of exactly 100, the provider in the fund key, an excluded holding and
  a house name, the no-house share beside a negative row).

### Changed (records, registers-12, 3 Dec 2026: docs only; no change to `index.html`, `app/` or data)
- **`docs/PROJECT_STATE.md`**, **`docs/coordination/{CODING_MAP,CRITICAL_PATH,INTERFACE_CONTRACTS}.md`**,
  **`docs/project-control/INTERFACE_CONTRACTS.md`**: PRs #82 to #91; contract I-37's round 5 delta (PR #87); I-33 on
  main (PR #91).
- **`docs/KNOWN_ISSUES.md`**: KI-302, KI-321 and KI-325 name their merged pull requests; KI-325's residual list;
  KI-324's priority (P2, agreed by the Moderator).
- **`docs/project-control/DECISION_LOG.md`**: PD-69 and PD-70; the owner's "Start all four" and "Hold at 80%" of 3 Dec
  2026; the Moderator's decisions of 2 Dec 2026 (defaults pending the owner).
- **`docs/project-control/CHAT_REGISTRY.md`**, **`docs/coordination/CHAT_SUCCESSION_REGISTER.md`**: CHAT-018 to
  CHAT-026; CLAUDE.md rule 10's Guardian is ARC-05 (CHAT-021) from the merge of this record.
- **`docs/MONTHLY_REFRESH.md`**: step 8 gains the month's entry in `app/src/config/price-days.json`.
- **`docs/coordination/`**, new: `20_HOUR_EXECUTION_TRACKER.md`, `PENDING_USER_INPUT.md`,
  `RESOURCE_EFFICIENCY_LOG.md`, `20_HOUR_EXECUTION_REPORT.md`, `CHAT_BRANCH_DIAGNOSTIC.md`.

### Fixed (new build, M7a tax round 5: conditions before wiring; the tax engine not wired into the page yet; `/next/` changes through L-3)
PLAN-10 (MOD-05, 29 Nov 2026), from CHAT-012's Gate B of contracts-4 (f24aa59) and of tax round 4 (14d4283). The tax
engine and the new statement loader are imported by no page module. One change reaches the page: L-3 in the base-file
reader.
- **S-1 (`engine/tax/rollup.ts`; Q-49):** a person-year whose lots all stay out of the tax (every lot not computed, or in
  a slab bucket while the slab rate is not set) gave tax, cess and total as a present Rs 0 at coverage 0. They are now
  NOT AVAILABLE with a counted reason ("no lot of this person-year has a computed tax (...)"), and the family sum of such
  persons follows. Coverage strictly between 0 and 1 stays PARTIAL; a fully covered person-year is unchanged. Known
  answer: one Specified debt lot (gain Rs 16,000) with no slab rate, before Rs 0, now NOT AVAILABLE; at slab 30%
  4,800.00, cess 192.00, total 4,992.00 as before.
- **S-1b (`engine/tax/harvest.ts`; Q-49):** a client whose split holdings all have an unknown gain got the tax before,
  tax after and saving as Rs 0 at coverage 0 (D-1's "no harvest worked" covers only no holding split). They are now
  NOT AVAILABLE with the reason, the plain figures null with them, and the family is NOT AVAILABLE when no split
  holding of the family has a known gain. A known holding beside keeps the family at Rs 0, PARTIAL at 0.5, as before.
- **S-2 (`model/tax.ts`, `engine/tax/rollup.ts`; Q-49; a contract delta agreed by CHAT-012; model file written by NB-03
  on the Moderator's delegation):** in a year with an unanswered repeated-rows question each bucket's gain, and the exempt
  and non-taxable lines, still showed the as-stated reading beside a missing realised total. `Bucket.gain`,
  `PersonYearTax.exempt` and `PersonYearTax.nonTaxable` are now `Value<number>`: missing (INSUFFICIENT EVIDENCE) only in
  such a year, otherwise present; the family sum's exempt and non-taxable lines follow. The engine's plain figures beside
  them (a bucket's loss, exemption share, tax and surcharge; the slab taxable left out; the exempt loss ignored) are null
  in such a year. Known answer: one row of gain Rs 140 repeated, before Rs 280 as stated, now missing; answered "as
  stated" 280, "once" 140. No figure of any other year changes.
- **N-4 (`ingest/load-cg.ts`, new; the wiring pin):** the capital-gains statement loader, as `load-irr.ts`: the file id
  is the SHA-256 of the bytes, so a re-exported or reordered statement is a new id and a saved person-year entry bound
  to the old id is applied to no person and counted in `tax.person-inputs-stale`. Not wired into the page.
- **N-5 (`engine/tax/realised.ts`):** a client-id (or "no-person") entry that carries a statement file id, even the
  current one, matched no person and was ignored silently; it is now counted in `tax.person-inputs-stale`.
- **L-1 (`engine/tax/harvest.ts`):** in a year with no exemption amount, `exemption.used` no longer borrows the limit's
  reason: NOT APPLICABLE in a year whose whole long-term gain is exempt (s.10(38)), NOT AVAILABLE "not applied" while
  the year's exemption is to be confirmed.
- **Round 4 lows (`engine/tax/classify.ts`, `data/owner/tax-rules.json`):** the W-1 gate dates are read from table v1
  (each class's fund type window, checked against NE-50AA-1 and NE-50AA-2), no longer typed; the NE-50AA-2 section text
  reads "w.e.f. AY 2026-27 (sales from 2025-04-01)", as its `saleFrom` says. No figure changes.
- **L-3 (`ingest/base-file.ts`; an approved cross-lane edit, MOD-05):** a PAN removed from a skipped row's label is now
  counted in the one `base-file.account-pan-removed` result (no second count). A row is a holding row or a skipped row,
  never both, so no cell is counted twice. The R-1 case's count goes from 3 to 4.
### Fixed (new build, E-147: an uploaded monitor's stated date is not a price day; nothing on screen changes)
- **`app/src/engine/returns/portfolio-returns.ts` `monitorAsOn`:** an uploaded MF Monitor's stated date was recorded
  as the true day of its prices. That date may be the data month's label (the October 2026 Direct file states 31 Oct
  and is priced to 30 Oct), so the price day is now missing (NOT AVAILABLE, with the reason) and no note is made from
  it: a dash, never a guess (the Moderator's ruling of 28 Nov 2026; the section 5 tables already say the same since
  the returns note, `priceDay: 'uploaded'`). The month-end label (`asOn`) is unchanged and is the same under either
  reading of the stated date, so no weighted return, weight, coverage, as-on label or footnote changes; the note that
  carried the price day was shown nowhere. A table that does know its price day still gives its note. One reason text
  changes with it: a stated date with no month end within 7 days has a missing label whose reason now reads "the
  stated date ..." where it read "the price day ..." (shown nowhere). `/next/` changes by this code text only. Tests: `tests/unit/returns/portfolio-returns.test.ts`.
### Added (tooling, 2 Dec 2026: no MF Screener pack in any tracked file, D-026; no change to `index.html`, `app/` or data)
- **`scripts/validation/pack-content-scan.mjs`** (new) and the pre-push scan: a tracked file is refused when its
  content matches a pack-content pattern of `check-next.mjs` other than the fixture marker (the contract header, a
  score, a rank, parameter scores, the summary file's header line), or its path carries a pack's own file name or a
  copy of one (any case; `manifest.json` exactly), or it is a zip, gzip or tar (recognised by its bytes, whatever its
  name or folder) with such an entry, unless the path is in **`scripts/validation/pack-content-allowlist.json`**
  (four files, one reason each; a container needs its SHA-256 too; a new entry is reviewed by the Guardian; an entry
  no file needs fails the scan). A container the guard cannot read (another archive format, encrypted, ZIP64, broken,
  nested deeper than 4, over 256 MB or 10,000 entries unpacked) is refused, not passed. Until now the patterns ran
  only on the built page, so a pack file committed under `tests/` or `docs/` would not have been caught (the
  reviewer's finding R2 at the Gate B of M10). It runs in `prepush-scan.mjs` on every file version a push adds, at
  every path the push gives it, with the allow-list of the pushed commit (a push that changes the list, or a file on
  it, prints a WARN line), and in CI's `next` job on every tracked file; it blocks from the start. Measured with the
  four entries: `main` `001bfeb`, 809 tracked files, 0 refused, no container among them. Files are read as bytes with
  NUL bytes removed (`index.html`, a UTF-16 copy). What it does not catch (other layouts, encodings, unrecognised
  compression, commit messages, listed files) is listed in `docs/new-build/safety-tooling.md`, which documents it.
  Tests: `tests/validation/pack-content-scan.test.mjs`.
### Fixed (new build: an old scheme name written "Multi - Cap" reaches its owner's alias line, KI-325; 2 Dec 2026; no change to `index.html` or data; `/next/` changes)
- **The fault**: the owner's alias list was asked by a name's legacy key only, and the legacy normaliser does not join a
  compound written with spaces round its hyphen. "Kotak Standard Multi - Cap Fund" (the owner's line 12, Kotak Flexi
  Cap) and "Motilal Oswal Multi - Cap 35 Fund" (line 13, Motilal Oswal Flexi Cap) missed their lines and were matched
  by the name rules to another fund (Kotak Multi Cap, Motilal Oswal Multi Cap); the Navi name of line 21 written
  "Small - Cap" gave a blank. No official AMFI name is written so, and no client file with the spelling has been seen.
- **The rule** (`app/src/engine/match/owner-aliases.ts`, `instrument.ts`): the list is asked by the legacy key first,
  exactly as before; only when that key has no line, by the second normaliser's key of the name, against the same key
  of each line's old name. A name that reaches a line today is decided by that line alone. The choice of plan applies
  to both keys; so does the phrase guard (line 17), which for a line found by the second key reads the name without its
  "(Formerly ...)" bracket, taken whole (the financial review's F-1 and D-1: a Savings Fund name whose bracket names
  the Regular Savings Fund is not line 17, also where that bracket holds a bracket of its own). `parseOwnerAliases` refuses two lines that share one second key. The rule is
  the Moderator's ruling of 29 Nov 2026 on a measured plan; the owner approved the lines, not this rule. It also lets
  an old name with a "(Formerly ...)" bracket reach its line (all 21 missed before), and one written with two spaces
  inside its fund-house compound (lines 13 and 22). The
  legacy lists (pins, blocks, exact-only), the legacy normaliser and the live page are unchanged; without options, as
  the tax engine calls the matcher, the owner's list is not asked at all.
- **Where it declines** (the financial delta review's N-2 and N-3, Gate B's N1 and N2): the second key is not asked
  for a name whose brackets, every kind counted as one (round, square, curly, angle and their full-width and other
  forms), are nested, unbalanced or closed by another kind, nor when it is empty, and the parser refuses a line whose
  second key is empty. The second key drops a "(Formerly ...)" bracket only to its first closing bracket, so in
  "Aditya Birla SL (Formerly Known as ABSL (India) Frontline) Equity Fund" it read "frontline" from the former name
  and gave line 8's fund (Aditya Birla SL Large Cap), another fund; the name now gets the legacy key's answer alone,
  as on main (unmatched). With flat brackets the second key drops the bracket exactly, so a single "(Formerly ...)"
  bracket still reaches its line; an unclosed one no longer does. A test pins the order of the two keys.
- **Measured both ways** (CLAUDE.md rule 4): the three names take their owner's line, in each plan; each of the 21
  lines reaches its own line as written and in the other spellings the test writes (a compound with spaces round a
  hyphen, slash or ampersand, two spaces, letters glued to digits, a closed "(Formerly ...)" bracket), never
  another line; no fund-table name (3,919) and no
  official AMFI name gains or changes an alias match (all 8,812 names of AMFI's file of 23 Nov 2026 in the measure;
  the 1,705 names of the two committed corpora in the test, so a later line that would capture a current fund fails
  CI); the matching-corrections ledger, full sweep, is byte for byte unchanged.
- **Tests**: `tests/unit/match/owner-aliases.test.ts` (the block "KI-325").

### Changed (records, registers-11, 28 Nov 2026: docs only; no change to `index.html`, `app/` or data)
- **`docs/PROJECT_STATE.md`**, **`docs/coordination/{CODING_MAP,CRITICAL_PATH}.md`**: PRs #77 to #81; the tax engine's
  conditions before wiring met in PR #78 except the contract fields (contracts-4) and the owner questions, and the tax
  finding W-1 added; "next on the new build" refreshed.
- **`docs/project-control/DECISION_LOG.md`**: section 2.5 (27 and 28 Nov 2026): eight decisions of the Moderator of
  28 Nov 2026 with a financial meaning, defaults pending the owner where marked; section 2.4: the alias lines on main.
- **`docs/coordination/FILE_OWNERSHIP_MAP.md`**: the base-file template's files on main (PR #81); the base-file reader's
  import of `scrubText`; the M10 intake service; the model files changed for Account Name; `model/tax.ts` by NB-03 (contracts-4).
- **Compactions** recounted: CHAT-011 (NB-04) at its third, successor pending the owner; CHAT-014 and CHAT-017 at 2,
  CHAT-016 at 1 (`CONTEXT_COMPACTION_TRACKER.md`, `CHAT_SUCCESSION_REGISTER.md`, `CHAT_REGISTRY.md`).

### Fixed (new build, M7a tax round 4; not wired into the page yet)
PLAN-09 (MOD-05, 28 Nov 2026). The tax engine is imported by no page module. One change reaches the page: since PR #81
the base-file reader calls `scrubText` for the Account Name cell and its label, so KI-323 below changes `/next/`.
- **W-1 (`classify.ts`, `lots.ts`; Q-49; KI-341; CHAT-012's Gate B of round 3 d7e1818):** Commodity ETF, International
  ETFs, Commodity Mutual Fund and Global Funds units bought from 1 Apr 2023 were Specified mutual fund units (s.50AA:
  deemed short term, at the slab rate) for sales up to 31 Mar 2025; table v1 applies the new definition to sales from
  1 Apr 2025 (NE-50AA-2, line 568). A gate per class (`I21_PERIODS_GATES`, each with its table v1 line) makes such a lot
  short term as on a date before 1 Apr 2025, and the record names why. Its short-term I-21 rate is the slab rate, so
  its tax is the existing slab dash (no slab rate invented, PD-07). CHAT-012's case (a Commodity ETF, 100 units bought
  1 May 2023 at 100, CMV 13,000) as on 31 Jan 2025 is short 3,000 with the slab dash, no longer long 3,000 and tax 375;
  as on 1 Apr 2025 it is long 3,000 as before; lots bought before 1 Apr 2023 are unchanged; before 23 Jul 2024 round
  3's B-1 rule already leaves these classes not split. Round 3's period proof now covers every sale day from 23 Jul
  2024 to 31 Mar 2027 and derives each gate from table v1. Parity: book `tax-w1`, TX-15 to TX-17 and TXR-25 to TXR-29.
- **KI-323 (`ingest/capital-gains.ts`; MOD-05's rulings, "KI-323 narrow" and S-2):** `scrubText` also removes and counts
  a PAN written with a separator between its groups (after the letters, before the last letter, or both; one to three
  spaces, non-breaking spaces or hyphens) when it is in upper case, its fourth letter is a PAN holder-type letter (A, B,
  C, F, G, H, J, L, P, T) and no letter or digit touches it; without the last guard ordinary text such as "... April
  2033 Index Fund" in the reference names would be cut. A check over every reference string and fixture line shows
  nothing else is removed. Residual, by design and tested: an upper-case five-letter word whose fourth letter is one of
  the ten, four digits and one letter, with such separators, is removed too, counted and reported to the analyst, never
  silent. Fourth letters E and K are not confirmed (to revisit). The unbroken token is unchanged.
- **S-1 (`harvest.ts`; Q-49; the financial review of 7c6c4e9):** a slab-rate pool has no tax figure (PD-07: no slab
  arithmetic in the engine), so whenever one exists, slab rate entered or not, the tax before, tax after and saving of
  the client and of the family are PARTIAL: their coverage is the share of the pools' gains at a rate (the smaller one
  when holdings are also left out), and a label names the pools ("slab-rate gains of N pools not in the tax figures").
  No figure changes; a client with no slab-rate pool is unmarked as before. S-3 (the delta review of 0b95ff3; as M1 and
  D-1): when every gain is in slab-rate pools, those three are NOT AVAILABLE with the pools named, never Rs 0 at
  coverage 0, for the client and, when every worked client is so, the family. CHAT-012's case with a 30% slab entered
  was a present 0 with no label (the tax at that slab is 900); it is now NOT AVAILABLE, labelled.
- **contracts-4 (I-37, `model/tax.ts` and `engine/tax/**`; model file written by NB-03 on MOD-05's delegation of 28 Nov
  2026; text agreed by CHAT-012: the proposal's C4-1, C4-5, C4-7, delta 1's C4-2, C4-3, C4-4, C4-6, delta 2):** a
  figure that can be missing is a `Value` in the contract, never a plain 0 (Q-49): `Bucket.setOff` and `taxable`,
  `PersonYearTax.realised`, `exemption.applied`, `unabsorbed`, `coverage.economicGainNotComputed` and the family sum's;
  `RealisedGain.anniversaryLongTerm` holds the dash with its reason and a percent rate; `legs` each leg's cost, gain and
  tax. `TaxPosition` gains are Values with `notSplitKind`, `unclassified`, `locked`, `fundLevel`, `oversoldUnits`,
  `counts` (per holding), `product` and `asset`; `toTaxPosition` gives every record's contract form. `HarvestResult` takes
  a null client, nullable losses, the exemption as Values (source `analyst-confirmed-unused` kept) and the round 3 lines;
  the family harvest stays engine-local. `GainSource` adds 'mixed' (`MIXED_SOURCE`), `NotComputed` 'derived-not-taxed'
  (derived lots; lot index -1, so no lot mark reaches one), `RealisedForYear` is the realised figure per client and family.
  C4-2: the person key "person:n" is bound to the statement file (`personSource`); an entry for another file applies to
  no one and raises the Warning `tax.person-inputs-stale` (counts only), so that person's slab is "not set". C4-6 adds
  `TaxInputs.switchAnswers` only: nothing applies answers yet. Figures: the known answers and parity are unchanged, with
  two departures, both silent zeros closed: an all-slab harvest's plain tax before, tax after and saving are null like
  their Values (round 4's carried note), and a year with no client entry has its family realised figures missing, not
  Rs 0 (delta 2 B-4).
- **Not built:** round 2c L3 (row-level matching of a merger's switch in) needs the owner's answer on how the export
  writes a merger (Q-T5); S-2 stays as built (MOD-05: NO; on the owner's list).

### Fixed (new build: official income-option names written with AMFI's long form of IDCW, KI-321; 28 Nov 2026; no change to `index.html` or data; `/next/` changes)
- **The gap**: AMFI writes the income option of many schemes as "... Payout of Income Distribution cum capital
  withdrawal option". The words "capital withdrawal" stayed in such a name's tokens, and the stricter regime's guard
  then refused every candidate: 495 of 499 such official names were unmatched in the new build, where the live matcher
  resolves 459.
- **The rule** (`app/src/engine/match/normalize.ts`, one more entry of `COMPOUNDS_V2`): the second normaliser reads
  "capital withdrawal" after "cum" as option words, like the words before it. Anywhere else the two words are left
  alone ("Capital Builder", "Systematic Withdrawal"). With it (`instrument.ts`), the owner's alias list is asked by
  the name's key without those words, so the two Kotak income-option names (AMFI codes 133799 and 133800) reach the
  owner's lines 20 and 19, as the scheme's other names do. The legacy normaliser, the legacy name lists (pins, blocks,
  exact-only) and the live page are unchanged.
- **Measured both ways** (CLAUDE.md rule 4) on 499 public AMFI names, each with the answer known without the rule
  (`tests/parity/amfi-income-names.ts` builds `amfi-income-names.json`: the fund house and the category AMFI gives each
  scheme code tie an income-option name to its scheme; 141 names through the vendor's own scheme codes, 194 through
  the Growth-option names of the same house and category): 428 of the 499 resolve (4 before). Of the 335 names with
  one known answer 315 are right, none is wrong, 20 are blank. Of the 127 names whose house has several schemes in the
  category 113 resolve, each to one of those schemes or to the fund's own exact name. None of the 37 names is
  matched whose house and category have no Growth-option name that the new build resolves (the scheme is taken as
  not in the fund table). Wherever the live matcher also answers, the two agree on every name.
  The matching-corrections ledger (`tests/parity/matching-corrections-ledger.json`, the full sweep) is byte for byte
  unchanged at every stage.
- **What an income-option holding shows**: the scheme's Growth record, as every IDCW holding already does; the plan,
  Regular or Direct, is read from the name as before. Nothing new is worked out for it, and nothing on the page says
  the figures are the Growth record's (KI-324, an existing gap that this change widens). The fund table carries both a
  Growth and an income record for three liquid ETFs only; so that a holding of one of them written the long way takes
  that record, as one written "IDCW" does, `optionOf` now reads "Income Distribution cum Capital Withdrawal" as an
  income option also where the name has neither "IDCW" nor a payout word (the financial review's F-1; no reference
  name carries the words, so no other answer moves).
- **Left unmatched**: 71 names, a blank with its count and never another fund: the 37 above, and 34 of schemes whose
  Growth names resolve (further option words, spellings and one other word order, each listed in KI-321). The live
  matcher answers for 31 of the 71; for 10 of those it gives another fund or another plan of the fund (6 names of a
  close-ended series, 4 of a retirement fund's plans), which the new build leaves blank. No further rule is built.
  These counts are with the fund house as AMFI writes it; with no fund house given 440 resolve (the 12 names of
  TRUSTMF's liquid and short term funds too, each to its own scheme), again with no wrong fund.
- **Tests**: `tests/parity/income-option-names.test.ts` (the corpus, the known answers per tier, the agreement with
  the live matcher, the counts with and without the fund house, every answer read word by word, the three liquid
  ETFs, the rule by hand and its limits); `tests/unit/match/owner-aliases.test.ts` (the two Kotak names now reach
  their lines, and stay blank without the lines).


### Fixed (new build, M7a tax round 3: conditions before wiring; not wired into the page yet)
These are conditions before the tax engine is wired (PLAN-08, MOD-05, 28 Nov 2026; CHAT-012's Gate B of M7b b299804 and
the last section of its Gate B of round 2c). No page change: the engine is imported by no page module.
- **M1 (`harvest.ts`, Q-49):** a client with no harvest worked now carries null plain figures, used and unused losses,
  harvestable loss and Sec 198 rate, and the family carries null figures when no client is worked, never 0 (they read
  0 before). Parity TXR-24 (book `tax-invested-zero`, field level: the live gives 0). S-1 (the financial review of
  7c4d545): under the slab dash the used and unused loss totals, which do not depend on the order of set-off, are shown
  in the figures and the plain fields (the review's case: used 1,000; H-3 with no slab: 50,000); only tax after, saving
  and the amounts the order decides stay the dash.
- **M2 (`classify.ts`, `holdings-rollup.ts`, `harvest.ts`; Q-49, no new rates):** the I-21 table holds only the rates
  from 23 Jul 2024 (named once, `I21_RATES_FROM`, with its source). As on an earlier date every class of the roll-up is
  marked (`ratesMissing`) and the harvest's tax before, tax after, saving and the amounts the rate order of set-off
  decides are NOT AVAILABLE, labelled "the rates before 23 Jul 2024 are not in the table". CHAT-012's case as on 30 Jun
  2024 (long 30,000, short 5,000) is no longer 4,750; on and after 23 Jul 2024 it is computed as before. Owner
  question: whether the holdings side should read the dated table v1 (rates and holding periods) instead.
- **B-1 (the financial review of 7c4d545; `classify.ts`, `lots.ts`, `holdings-rollup.ts`, `harvest.ts`; Q-49):** the
  same day changed holding periods (s.2(42A): 36 months to 24 or 12 for most non-equity units), and the I-21 table holds
  only today's. As on a date before 23 Jul 2024 a holding is split only when its class's period is proven the same on
  both sides of that day from table v1's dated rows (`I21_PERIODS_UNCHANGED`: equity MF, equity ETF, ELSS, the 90/90
  equity ETF FoF, and the Sec. 76 classes, deemed short on both sides); every other class (non-equity funds, the
  equity-oriented hybrid, and every class table v1 does not cover, such as shares, bonds, REIT, InvIT and SGB) is
  unreconciled `periodsNotInTable`, "the holding periods before 23 Jul 2024 are not in the table", so long + short +
  unclassified = CMV holds, nothing of it reaches the harvest, and the figures are PARTIAL with it. The review's case (a
  gold FoF, an overseas FoF and a pre-2023 debt fund bought 1 Jan 2022, shown long 9,500 as on 30 Jun 2024) is not
  split; on 23 Jul 2024 it is long 9,500 as before. M2's label no longer says the gains and losses stand: they are those
  of the holdings still split.
- **P3 (tests only):** a scheme already paired one into one never joins a many-into-one subset, on both sides
  (CHAT-012's surviving mutant P3 is now killed).
- **L1 (`harvest.ts`):** a PARTIAL family harvest figure always carries its coverage, so a family whose only gap is a
  holding with an unknown gain is marked as the client is.
- **L2 (`holdings-rollup.ts`, `harvest.ts`):** the PARTIAL and not-worked labels of the harvest and of the legacy
  unrealised figures name each unreconciled kind by count (for example "unreconciled with the IRR file: transfer row 2,
  merger candidate 1"); no figure changes.
- **J1 (`lots.ts`):** over 16 sources the many-into-one subset search is exact by meet in the middle up to 32
  (`MANY_INTO_ONE_SOURCES_SPLIT`), so a day where no subset fits stays computed: the financial review's 17 schemes of
  12,000 into 1,00,000 and 1,04,000 give 34,000, not 17 gaps. Beyond 32 sources a possible fit is still a gap.
- **Round 2c L1 and L2 (`lots.ts`, `realised-irr.ts`):** on the holdings side the merger candidate's mark ends once the
  scheme's units are known to be back to 0 (a later fresh purchase is split), as on the realised side; at that reset the
  units left within the units tolerance are cleared on both sides, so no dust lot is computed. L3 (row-level matching
  of a merger written as its own switch-in row) stays an owner question with Q-T5.
- **Records:** KI-340 reads fixed by PR #76.
- Tests: `tests/unit/tax/{harvest,fifo-lots,realised-irr,holdings-rollup}.test.ts`, `tests/integration/review-tax.test.ts`
  (the labels), `tests/parity/tax-ledger.json` (TXR-24).

### Changed (new build: the returns note, and the since-inception return of a fund under one year old, KI-302; 28 Nov 2026; no change to `index.html` or data; `/next/` changes)
- **The returns note** (the owner, 28 Nov 2026: "Yes, add it"): "Returns up to one year are absolute; returns over one
  year are annualised." is the first note under every performance table of section 5, in both lists, and a "Returns" row
  of the workbook's Read Me when the Performance sheet is written.
- **A mutual fund under one year old** (the owner, 28 Nov 2026: "Absolute, and say so"; KI-302): its since-inception
  return is shown as an absolute return, marked "a" on screen with a note, and said in the row's Note on the Performance
  sheet with the days and the data's annualised figure. The conversion is (1 + SI/100)^(days/365) - 1
  (`app/src/engine/returns/performance.ts`, `sinceInception`) over the days from the fund's inception to the day its
  block is priced to, which is not the month-end label: the October 2026 Regular monitor is priced to Mon 2 Nov 2026 and
  the Direct monitor to Fri 30 Oct 2026 (the refresh log of October 2026; PD-56). The price days are a small table,
  `app/src/config/price-days.json` (one entry per data month and block, copied from the refresh log at each refresh,
  read by `app/src/data/price-days.ts`). The page still shows one label only (the owner, 28 Nov 2026: "No, one label
  only"): the price day is used, never shown. An uploaded monitor has no known price day: the date its file states may
  be the month's label (the October 2026 Direct file states 31 Oct and is priced to 30 Oct), so a fund under one year
  old in an uploaded monitor shows a dash, never a figure counted to the stated date, and the reason says that
  without the uploaded monitor the page shows this return from its own monthly data, where the fund is at least 30
  days old (the Moderator's ruling D-A as corrected on 28 Nov 2026 after the delta financial review, R2-1; the wording
  after the third review's R3-1). A fund a year old keeps its figure.
- **How the conversion is known** (the financial review of 28 Nov 2026): from the vendor's own figures. Thirteen funds in
  the committed data start exactly at a 1M, 3M or 6M window, and converted this way their since-inception figure gives
  the vendor's own figure for that tenor to four decimals (Edelweiss BSE Top 10 Bank ETF: -13.413% annualised over 94
  days is -3.6411%, its 3M figure; counted to the 31 Oct label it would be -3.5650%). And of the young funds launched at
  a NAV of 10, 146 of 173 (Regular) and 130 of 163 (Direct) land on a NAV of four decimals on the recorded price day,
  against 11 to 26 on any other day within three of it. Both are tests, so a wrong price day typed at a refresh fails
  CI. A Regular and a Direct figure of one young fund differ because the two blocks are of two price days, as every
  other tenor of the two lists already does under the one label.
- **A dash with its reason, never a figure of unknown basis and never a count to the label.** These are the
  Moderator's defaults of 28 Nov 2026 (MOD-05's rulings on this branch), not rulings of the owner; the questions for
  the owner are held by the Moderator: a mutual fund under 30 days old, where one day of count is a large share of the figure (22 Regular
  and 17 Direct records); a SIF at every age, because the SIF data does not state whether its since-inception return is
  annualised (all 30 records; KI-322); a month with no price day recorded. Where a date is missing (700 of the 721 PMS
  records carry no inception date; PMS and AIF no as-on date), the data's figure is kept only when a return of one year or more shows
  the strategy is a year old (620 of 690 PMS strategies, 10 of 12 AIFs), else a dash: the implementer's reading,
  confirmed by the Moderator. Such a figure is annualised by convention, which is not verified for a strategy between
  one and two years old (88 of those 620 PMS figures and 8 of those 10 AIF figures have a 1Y return and no longer
  one). In the committed data 246 Regular and 164 Direct mutual-fund records are shown as an absolute return. A limit
  that stays: about ten of the Direct figures shown are a day off, where the vendor counted those schemes to 31 Oct and
  not to the block's price day; the difference is at most 0.064 percentage points.
- **Parity**: `tests/parity/performance-ledger.json` PF-17 (a SIF's since-inception figure, a dash) and
  `tests/side-by-side/sbs-ledger.json` SB-59 and SB-60 (one fund in each list: 1.3790% over 76 days for 6.7987%
  annualised; 1.1980% over 73 days for 6.1353%) and SB-61 (three SIFs, under and over one year old). The live page
  shows the data's figure with no flag in each case.
- **Tests**: `tests/unit/returns/since-inception.test.ts`: the price-day table (the embedded month has its three
  entries; no entry is a missing value with its reason), the thirteen vendor figures, the landing measure on both
  monitors, conversions worked by hand (216.4712% over 38 days is 12.7430%; 263.9663% over 35 days is 13.188%; 10% over
  364 days is 9.9713%; 8% over 30 days is 0.6346%), the calendar boundary counted to the price day and a leap day, each
  dash reason, each list on its own block's price day, the screen's notes and marker, the sheet's Note, and that no
  text on screen names the price day.

### Changed (records, registers-10, 28 Nov 2026: docs only; no change to `index.html`, `app/` or data)
- **`docs/PROJECT_STATE.md`**, **`docs/coordination/{CODING_MAP,CRITICAL_PATH}.md`**: PRs #73 to #76; the conditions before
  the tax engine is wired (from the new-build reviewer's Gate B of the M7b seam); the M10 intake in review; a schedule
  note on the PC's three sleeps of 28 Nov; "next on the new build" refreshed (the holdings fix round closed by PR #74).
- **Compactions** recounted: MOD-05 at 1 (`CONTEXT_COMPACTION_TRACKER.md`, `CHAT_REGISTRY.md`).

### Changed (records, registers-9, 28 Nov 2026: docs only; no change to `index.html`, `app/` or data)
- **`docs/project-control/DECISION_LOG.md`**: PD-68, the decisions MOD-05 took under it (the month-labels ruling,
  confirmed by the owner on 28 Nov 2026 and added to section 2.4) and the window in practice (the PC slept from 04:28 to 12:00 IST for loss of mains power); the
  merge of PR #72 is recorded outside PD-68, under the standing `/next/` rule.
- **`docs/PROJECT_STATE.md`**, **`docs/coordination/{CODING_MAP,CRITICAL_PATH}.md`**: PRs #71 (the build fix) and #72 (M7a
  tax round 2c, not wired; KI-340 open).
- **`docs/coordination/FILE_OWNERSHIP_MAP.md`**: the base-file template's files to NB-05 (in review).
- **Compactions** recounted: no change (`CONTEXT_COMPACTION_TRACKER.md`, `CHAT_REGISTRY.md`).

### Added (new build, M7b: the tax seam; not wired into the page yet)
- **`engine/tax/review-tax.ts` (`reviewTax`, PLAN-07):** one pure call over the review's holdings and as-on day, the
  accepted IRR file, the accepted capital-gains statement and the analyst's answers (TaxInputs, with or without a
  statement). It runs today's engine in order and adds no arithmetic: the FIFO lots and their roll-ups by class,
  product, asset, client and family; the harvest per client and the family sum, the exemption already used being the
  analyst's entry, else the statement's person-year of the as-on year, else not applied (Q-52); the realised gains
  derived from the IRR file; the statement's lots and person-year tax; the reconciliation; `tax.realisedFY` for each
  financial year with a sale in either input up to the as-on year; the repeat evidence. Issues are de-duplicated by rule
  and scope and ordered by severity, then rule. The output is engine-local, mapped to the I-37 types where they exist,
  with the gaps marked `TODO(contracts-4)`; the I-41 wiring is to come.
- **Q-49 for absent inputs:** without an IRR file every holding is unreconciled with its class shown, and the unrealised
  split, the harvest and the derived gains are labelled missing values; without a statement the person-year tax is
  missing and `tax.realisedFY` is the derived figure, labelled "derived from transactions"; with neither, the classes
  only. The clock only through the caller's `now`.
- **Tests:** `tests/integration/review-tax.test.ts` (four input sets on a book with no switch pair, so the tests do not
  depend on the merger-candidate rule: all three, no IRR file, no statement, neither; H-1 to H-6 and R2-H7, KA-9 to
  KA-13, KA-15, KA-18 and KA-20 to KA-22 and the reconcile cases through the seam; each part equal to its module called
  directly; order independence; no client name or amount in an issue; no clock or browser global). No engine module
  changed.
- **After the financial review of 75561f0 (F-1 to F-5, N-2):**
  - **F-1 (Q-52, the seam):** the harvest reads the statement's exemption already used only for a client whose as-on
    year realised figure is the statement's, known and complete. A PARTIAL figure (the IRR file shows sales the
    statement leaves out, or a lot's gain is unknown) or a missing one means "exemption not applied", with a label; the
    analyst's entry still comes first. The reviewer's book: tax before 112.50 (75561f0: 0).
  - **F-2 (`holdings-rollup.ts`, the seam):** without an IRR file the roll-up's legacy `tax.unrealised.{st,lt}` is NOT
    AVAILABLE, never Rs 0, and a record not split has no contract `TaxPosition` (its long-term gain would read 0).
  - **F-3 (`holdings-rollup.ts`, `harvest.ts`):** holdings unreconciled with the IRR file make the legacy unrealised
    figures and the harvest (per client and the family) PARTIAL COVERAGE, with the count left out and a label
    (`unreconciled`).
  - **F-4 (`reconcile.ts`):** a client-year with a counted gain whose term is not known gives its long and short figures
    as NOT AVAILABLE (the total and the unknown-term figure stand); the family's long and short are then PARTIAL.
  - **F-5:** wiring tests on hand-set inputs (the classify context, the as-on boundary, the repeat evidence, the derived
    issues; deep equality for the no-IRR and no-statement sets) kill the reviewer's 8 surviving mutants.
  - **N-2:** the seam's Warning `tax.statement-after-as-on` (counts only) when statement lots are sold after the as-on
    date: they count as stated while the IRR side leaves later trades out (owner question).
  - No parity figure changed. Tests: `tests/integration/review-tax.test.ts` (49),
    `tests/integration/realised-gains-reconcile.test.ts`, and `tests/unit/tax/{harvest,holdings-rollup}.test.ts`.
- **After the delta review of 9d2b242 (D-1, N-6):**
  - **D-1 (`harvest.ts`):** a client none of whose holdings the IRR file reconciles has no harvest worked: its figures
    are NOT AVAILABLE with the reason (`notWorked`), as its unrealised figure is, not Rs 0 at coverage 0. The family
    leaves such a client out with a count (`clientsNotWorked`), with a coverage of the family's holdings in the pools
    (split holdings with a known gain over split and unreconciled holdings), and is NOT AVAILABLE when every client is
    left out.
  - **N-6 (the seam):** one Warning for statement sales after the as-on date in the seam's issues, its own
    `tax.statement-after-as-on`, in place of the lot engine's `capital-gains.after-as-on-date` (which stays with the
    statement's lots).
  - Tests: `tests/integration/review-tax.test.ts` (50), `tests/unit/tax/harvest.test.ts`.
- **B2, compound merger days (KI-340; CHAT-012's Gate B of a031769; MOD-05: the first item of M7b)** in
  `engine/tax/lots.ts` `mergerCandidates`: many into one is tested per receiving scheme, so another switch by the same
  client that day (the scheme switched into partly or wholly switched out, or a second merger) no longer hides it. The
  sources are the day's emptied schemes other than the receiving one, not already paired one into one; every subset of
  two or more whose switch outs sum to its switch ins within the amount tolerance fits, and when several fit all of
  their sources are gaps (never one picked); over 8 sources the day's emptied sources into it are not decidable, a gap,
  never a sale. The one-into-one rule, the B1d guard (the receiving scheme's own switch out is never a source; it is a
  successor gap), E1 chains and D1 stay. CHAT-012's case (Contra and Value into Small Cap for 20,000 while Small Cap,
  held before, is partly switched into Flexi Cap) is now a gap for FY 2023-24, not 8,500; Flexi Cap's own switch stays
  computed. One earlier expectation changed: in a same-day chain whose ends do not agree, the first link now fits many
  into one (a gap). No parity figure changed. Tests: `tests/unit/tax/{realised-irr,fifo-lots}.test.ts`.
- **After the financial review of 10ec846 (H1, H2):** sources that cannot be in any fitting subset (their own switch out
  already beyond the receiving scheme's switch in) are ruled out first, and up to 16 sources are searched (was 8); over
  16, the day is not decidable only when a fit is still possible (the total reaches the switch in and the smallest two
  do not pass it), so nine schemes into 50,000 and 58,000, where no subset can fit, stay computed (18,000) (H1). The
  candidate count takes each source once a day (it read 18 for 9 sources). On an ambiguous day (several subsets fit, or
  not decidable), another receiving scheme that one or more of the ambiguous sources could have made is a candidate too:
  its switch ins are lots not known and its holding unreconciled 'mergerCandidate' (H2). No parity figure changed.

### Added (new build: the owner's fund aliases, lines 18 to 22, 28 Nov 2026; no change to `index.html`; `/next/` changes)
- **`data/owner/fund-aliases.json`**, lines 18 to 22, approved by the owner on 28 Nov 2026 ("Approve all five
  (Recommended)", decision log 2.4): the four official AMFI scheme names that the stricter matching regime (two of them) and its
  normaliser follow-up (the other two) left unmatched now resolve to the vendor's name for the same scheme, in the Regular and the Direct plan: UTI Focused Fund
  (30 stocks); Kotak Infrastructure & Economic Reform Fund, with and without "Standard Plan" (two lines); Navi Nifty
  Smallcap 250 Momentum quality index fund; Baroda BNP Paribas Best-in-Class Strategy Fund. They are spellings, not
  renames: each official name and its vendor name carry the same AMFI scheme code (AMFI's NAV file and
  `data/refdata/FUND_RANKS_CODES.json`). Each line carries its own `approved` date and `approvedBy`; the file's date
  stays that of lines 1 to 17. Evidence links in `data/owner/fund-aliases-evidence.json`.
- **`app/src/engine/match/owner-aliases.ts`**: the reader accepts a line's own approval (both fields or neither; a date
  on or after the file's). No change to how an alias applies.
- **Measured both ways** (`tests/parity/matching-corrections.ts`, `matching-corrections-ledger.json`): a fifth stage with
  the owner's aliases, a full sweep. Of 1,206 official names it resolves 1,202 correctly (1,198 before; the live matcher
  1,195), loses none that the live matcher resolves, and changes no other answer: the four stages before it are
  unchanged in the ledger, and its own changes are those of the stage before less the four recovered names.
- **Tests**: `tests/unit/match/owner-aliases.test.ts` (per line: each official AMFI name whose key is the line's, 12 of the
  four schemes' 14, is unmatched without the line and resolves to the vendor's fund in its own plan with it; the other
  two, the Kotak scheme's income option, stay unmatched and are pinned so, KI-321; the Direct list's record of each
  target is the line's own direct target; the vendor's rank file gives the
  target the official name's code; no MF_PERF or MF_PERF_DIRECT name moves), `tests/unit/match/corpus.test.ts` (the last
  stage loses no official name).
- **`app/src/views/matching.ts`**: the import report's label of an alias match no longer says "renamed scheme" alone: "a
  renamed scheme, or another spelling of it".
- **Known issue KI-321**: official names with the words "capital withdrawal" (the income option) are not matched by the
  new build: 495 of the 499 such names, 444 of which the live matcher resolves. Not caused by these lines.
- **`tests/side-by-side/`** (the kit): SB-15, SB-16 and the rows that followed them, SB-37 and SB-38, are retired: they
  were known gaps, and both builds now match the same fund with the same figures. No known gap is left in the kit.

### Added (new build, M10 before wiring: the pack intake for the section 1 slot; not wired, `/next/` unchanged)
- **`app/src/services/screener-intake.ts`**: `intakeScreenerPack` reads a picked MF Screener data pack and offers it to
  the browser store, and returns the source register record (role `screener-pack`, class N, as-on = the pack's cycle;
  stage `review` when stored, `upload` when refused) and the status the slot shows: stored or already loaded with the
  pack overview (cycle, kind, provisional, month-ends, backfill cycles, warnings, the cycle it replaced), or refused at
  the read stage (the reader's reason and the file at fault) or the store stage (the store's reason; the stored pack
  kept). `screenerStoreStatus` gives the sidebar line ("MF Screener pack: cycle 2026-10-15, provisional"). No pack
  figure (D-026), no UI, no global.
- Tests: `unit/services/screener-intake.test.ts` (synthetic packs, the memory backend); `tests/browser/screener-store.cdp.mjs`
  runs the intake against the real IndexedDB too (17 checks).

### Changed (tooling: the new app's build ignores where `node_modules` really lives, 28 Nov 2026; `/next/` byte-identical)
- **`scripts/build.mjs`**: esbuild's `preserveSymlinks` is on, so a worktree whose `node_modules` is a junction to
  another worktree's builds the same page. Before, the bundler wrote the resolved path into three Preact module
  comments, and such a build differed by a few bytes. The page is byte-identical before and after (5,133,832 B, SHA-256
  `dde507b6…`); `docs/new-build/toolchain.md` §4 says so.

### Added (new build, M10 before wiring: the pack store in a real browser; tests only, `/next/` unchanged)
- **`tests/browser/screener-store.cdp.mjs`** (ARC-03's condition for wiring M10): the MF Screener data pack reader and
  browser store run in headless Edge or Chrome against the real IndexedDB, from a `file://` harness bundled by esbuild
  (JSZip from the vendored PptxGenJS, as the app passes it) with a fresh profile; synthetic packs picked through a file
  input. 13 checks: offer, read-back SHA-checked, re-offer no-op, older cycle refused, newer cycle replacing with
  history kept, a damaged IndexedDB record refused and removed, a tampered pack refused, no exception and no request.
  Local only, as the other `*.cdp.mjs` scripts; no real pack content (D-026). Listed in `docs/TESTING.md`.

### Changed (records, registers-8, 28 Nov 2026: docs and one test comment; no change to `index.html`, `app/` or data)
- **The direct-equity CAGR rule** (`docs/PRD.md`, `new-build/{01-legacy-system-audit,02-capability-inventory,
  07-implementation-roadmap,observation-rule-bank,open-questions}.md`): the older "exact anniversaries" sentence replaced
  by the rule on main: no look-ahead, the latest price on or before the as-on date, dated by its own day (Moderator
  decision of 26 Nov 2026 under PD-67; CHAT-011's finding). `DATA_DICTIONARY.md` and `03-architecture.md` carry the rule
  since PR #68.
- **`docs/project-control/DECISION_LOG.md`**: PD-68, the owner's delegation of 28 Nov 2026, with the owner's words; the
  owner's six answers of 28 Nov 2026 in section 2.4 (the five alias lines, the returns note, a new fund's return as
  absolute, no price-day line, month labels, the base-file XIRR for a line without transactions); the four unmatched
  names marked answered in section 2.5, and the 26 Nov stricter-matching row updated (the aliases approved).
  **`docs/DECISIONS.md`**: a dated note under D-023 (its own text unchanged). **`docs/KNOWN_ISSUES.md`**: KI-302 answered
  by the owner (absolute, marked), open until built.
- **`docs/PROJECT_STATE.md`**, **`docs/coordination/{CODING_MAP,MODULE_DEPENDENCY_MAP,CRITICAL_PATH}.md`**: PRs #65 to #69 and
  what comes next (CHAT-016's note N4); decision log 2.5: the CAGR figure date in the code since PR #68.
- **Compactions** recounted (`CONTEXT_COMPACTION_TRACKER.md`, `CHAT_REGISTRY.md`).
- **`tests/unit/match/corpus.test.ts`**: a comment and a reason text no longer say the owner accepted losses it was not
  asked about (CHAT-016's note N3).

### Changed (new build, M7a tax engine, round 2c: Gate B of 5c9ae0a F1 to F4 and merger candidates; not wired into the page yet)
- **Q-49 throughout: a gap is named, never estimated.** The owner has not said how the IRR export writes mergers,
  transfers or bonuses (Q-T1, Q-T5); nothing below assumes it.
- **F1 (`engine/tax/reconcile.ts`):** the difference of the two sides is taken from each side's sum rounded to whole
  paise and compared with the tolerance with a relative epsilon of a few ULPs, so a difference exactly at the tolerance
  reconciles (10,200 against 10,198.98 at 1.02; 136 paise against the 72-row tolerance Rs 1.36). The Q4 and Q5 pairs
  hold.
- **F2 (`engine/tax/realised-irr.ts`):** the TR-21 Warning `stripping-candidate` only when the loss is inside the
  s.94(8) window: b minus 3 months <= purchase <= b < sale <= b plus 9 months (calendar months, clamped to the month
  end), the bonus row's date standing for the record date b, which the export does not give (said in the Warning). A
  bonus after the sale, or before the window, no longer flags.
- **F3, F4 (`engine/tax/lots.ts`):** on a shared instrument the holdings oversell (`oversoldUnits` and its reason, which
  now gives the units) is the holding's share (OD-15); a sale of 0 within the 1% band keeps the split and is named in
  the reason.
- **The merger condition (MOD-05):** a switch out that empties a scheme into exactly one other scheme on the same day
  for the same amount (within the reader's amount tolerance) is a merger candidate. On the realised side the switch out
  is the gap `merger-candidate` (no sale value, no gain) and every later sale of the scheme switched into is the same
  gap; the Warning `tax.derived-merger-candidates` asks the analyst, in counts only (a merger is not a sale,
  s.47(xviii)). On the holdings side a holding with the candidate's switch in is unreconciled `mergerCandidate`, never
  split. Ordinary switches (partial, unequal amounts, the scheme kept, several partners) stay computed; where the
  statement shows the merger, the reconciliation reads the candidate as before (its existing merger handling is
  unchanged). The fixture's Contra to Small Cap merger (5,000 in FY 2023-24 from the IRR side) is now a gap without a
  statement. The analyst's answer needs a model field (contracts-4).
- **After the financial review of 0e860c3 (V1 to V5, N1, N3):** a merger written as several switch rows (one per folio
  or distributor) is a candidate: emptiness is tested after all of the day's switch outs of the scheme, and the pairing
  is by the day's sums per scheme, exactly one partner scheme both ways (V1); when the scheme's units are not known, a
  switch out that is its last trade with exactly one equal-sum partner is a candidate too (V2). The reconciliation reads
  a successor's ordinary-switch lots only where the statement shows the merger in the candidate's own scheme (V3) and
  holds the successor's scheme in the sale's year (V4). The amount tolerance is worked from the sale-value sums in whole
  paise (V5). The oversell reason no longer says "this holding's share" when the apportionment failed (N1), and the
  candidate texts say the IRR file does not say whether it was a merger (N3). No parity figure changed.
- **After CHAT-012's Gate B of 4001f8f (B1, D1, D2):** a many-into-one merger is a candidate too: on a client-day where
  every scheme switched out is emptied (or its units are not known), every switch in goes to one other scheme and the
  totals agree within the amount tolerance, all those switch outs and switch ins are the candidate's, on both sides
  (B1; the one-into-one rule is kept). A switch that the scheme's priced trades prove partial stays an ordinary switch
  even when its units are not known (D1: a lower bound of the units while every unknown trade is a purchase). A test
  pins both holdings of a scheme switched into through two folios (D2). The successor gap ends once the scheme switched
  into is back to 0 units, so a later fresh purchase and sale is computed. No parity figure changed.
- **Same-day merger chains (E1, the delta review of 8ed1dc7):** the switches of a client-day are followed through any
  scheme that both receives a switch in and is switched out whole that day. When every starting scheme is emptied (or
  its units are not known), the chain ends in exactly one scheme, and the starting total out equals that scheme's total
  in within the amount tolerance, every switch of the chain is a 'merger-candidate' gap and the end scheme's switch ins
  are lots not known (two schemes into B with B switched out whole the same day; A into B into C). The B1d guard stays
  for a scheme switched out only in part. An unequal chain stays computed. No parity figure changed.
- **Parity:** book `tax-r2c`, ledger TX-13, TX-14 and TXR-19 to TXR-23, with its known answers; no other expected figure
  changed.
- **Open limit (B2, CHAT-012's Gate B of a031769; KI-340): the merger condition is not fully met yet.** A many-into-one
  merger on a client-day that also holds any other switch by the same client (for example the scheme switched into is
  itself partly switched out that day, or a second merger the same day) is still computed as a sale: no merger
  candidate is found. Binding before the engine is wired; the next tax round tests many-into-one per receiving scheme.
  Nothing here says Q-T5 is answered or the condition met.
- **Tests:** `tests/unit/tax/{realised-irr,fifo-lots}.test.ts`, `tests/integration/realised-gains-reconcile.test.ts`,
  `tests/parity/tax.parity.test.ts`; each fails on main 0d38184's engine file.

### Changed (new build, M3b: the E-147 footnote names other-date funds; one share format; E-148 month labels; `/next/` changes)
- **`app/src/engine/returns/portfolio-returns.ts`** (ARC-03's L3, moved to NB-04 by MOD-05; the follow-up's financial
  review S5): a fund absent from its plan's primary table and from every same-date table, whose return is only in a
  table of another date, is excluded as `other-date` and footnoted "not in the primary table (its 3Y return is only in
  a table of another date)" instead of "without a 3Y return"; a fund listed without the tenor, or absent everywhere,
  stays "without a 3Y return". The coverage share has a fixed one decimal ("63.0%" beside "89.8%"). Weights, values
  and coverage are unchanged; only the reason and the text change. Tests in `unit/returns/portfolio-returns.test.ts`.
- **`app/src/engine/returns/stock-cagr.ts`** (E-148, not wired; the owner's answer to F1 on 27 Nov 2026, "As month
  labels"): on a month-end source (the pack, by its kind; the analyst's file is daily unless declared) the
  no-look-ahead rule compares month labels, not calendar days, under rule c2 (MOD-05 under the owner's delegation
  PD-68): the review month's point counts when its own date is on or before the review date, or when the review date
  is on or after the month's last weekday (no holiday calendar); otherwise the month before. A 30 Oct 2026 review
  (October's last weekday) and a 31 Oct review use the point labelled 31 Oct and give the same 1Y, 3Y and 5Y; 29, 25
  and 15 Oct use September. The figure is dated by the month-end label, marked "month-end label" on that source's
  footnote clause; the true price day goes in the result's `notes`. Daily sources keep true days.

### Added (new build: the base file template, the Templates group and Account Name, 28 Nov 2026; no change to `index.html` or data; `/next/` changes)
- **A blank base file template** (`app/src/exports/xlsx/base-template.ts`, parity row U-06): "Base file template.xlsx",
  built in the browser on request, no binary committed. Sheet "Base File" holds 17 headings of the platform's holding
  report (MOD-04's selection of 26 Nov 2026 under the owner's answer of that day: only the columns that are necessary),
  exactly as the platform writes them, with column formats as column defaults
  (none on the two XIRR columns: a percent format on a pasted 8.79 would read as 879%). Sheet "Read Me" has one row per
  column, eight rules, and the product names the application knows with what each is read as.
- **A Templates group in section 1** (`app/src/ui/components/templates-group.tsx`; one line each in `s1-uploads.tsx`,
  `store.ts` and `wiring.ts`): the base file template and the transactions (IRR) file template, available before any file.
  The IRR slot keeps its own template button.
- **Account Name is read, kept and shown** (`app/src/ingest/base-file.ts`; the Moderator's default D1 (a) of 27 Nov 2026,
  not yet ruled on by the owner): a column headed exactly "Account Name" is kept on each holding (`Holding.accountNames`,
  each different name once for merged folios; a PAN in the cell is removed at read, as the capital-gains reader removes
  it, with an Information result `base-file.account-pan-removed`). It is shown as one count line in the import report
  (the number of different names) and as a last column
  "Account Name" on the workbook's Holdings (as loaded) sheet, written only when a holding has a name, so a workbook from a
  file without the column is unchanged. No figure, no grouping and no account identity uses it. Merged folios under more
  than one account name stay one holding, with an Information result (`base-file.merged-accounts`).
- **Model types, proposed to the Moderator, who writes `app/src/model/**`**: `BaseField` gains `accountName`, and `Holding`
  gains the optional `accountNames`.
- **Known issue KI-320**: the template's "Valuation Date" column is not read; the Read Me says so.
- **The blank template uploaded as it is downloaded** (the Guardian's Gate B finding B1): it is now refused plainly, "The
  sheet "Base File" has a header row but no holding rows.", with the sheets in either order. Before, one Read Me row
  held both words of the reader's header test, so the reader took the Read Me for the holdings sheet and read its
  sentences as 33 holdings. The row is reworded; a test holds every Read Me row to it and uploads the blank template.
- **A dependency between two readers**: `app/src/ingest/base-file.ts` imports `scrubText` from
  `app/src/ingest/capital-gains.ts` (the PAN removal, one rule for both files). **Known issue KI-323**: a PAN written
  with spaces or hyphens inside it is not removed.
- **Tests**: `tests/exports/xlsx/base-template.test.ts` (the headings against a hand-typed list and the full report's
  order; a filled template read back with no result of any severity and each value as typed; the Read Me's product list
  against `data/refdata/PRODUCT_CLASS_RULES.json`: every row's example classifies as the row says and every label of the
  table is listed), `tests/unit/ingest/account-name.test.ts` (kept as given; the same file with and without the column
  gives the same holdings, accounts, counts and results; the import report line; the workbook column), and a real-click
  download check in `tests/browser/overview.cdp.mjs`.

### Changed (records, registers-7, 27 Nov 2026: docs only; no change to `index.html`, `app/` or data)
- **Chat registers** (`docs/coordination/{CHAT_SUCCESSION_REGISTER,CONTEXT_COMPACTION_TRACKER,FILE_OWNERSHIP_MAP}.md`,
  `docs/project-control/CHAT_REGISTRY.md`): CHAT-016 (ARC-04, Guardian, successor of CHAT-008) and CHAT-017 (NB-05, new
  build, successor of CHAT-009) opened on the owner's "Open both" of 27 Nov 2026 and took over that day; ARC-04 is
  the only chat named as ARC-01's rule-10 successor (through ARC-02) from this record's merge; next free number CHAT-018.
- **`docs/project-control/DECISION_LOG.md`** 2.4: the owner's "Open both".
- **`docs/PROJECT_STATE.md`**, **`docs/coordination/CRITICAL_PATH.md`**: the E-148 condition list closed before "tax round
  2" (CHAT-008's note N1 on registers-6).

### Changed (tests only: the side-by-side kit's Gold rows, 27 Nov 2026; no change to `index.html`, `/next/`, `app/` or data)
- **`tests/side-by-side/`**: SB-13, SB-14, SB-40 and SB-41 now say their holding names ("Axis Gold -Reg(G)", "Kotak Gold
  (G)") are synthetic spellings, the vendor's name without the word "Fund", and that under the real spellings (the
  vendor's name, tested; the AMFI Regular and Direct Growth names, the new-build chat's run) both
  builds match the Gold fund, so they are not alias candidates (the Moderator's correction on the new-build chat's
  evidence). Classes after the financial review: SB-13, SB-14 (and SB-35, SB-36, which follow them)
  corrections (the live page shows another scheme's figures); SB-40, SB-41 accepted differences under KI-036 (ties left
  unmatched; the owner's "New build first" of 25 Nov 2026; no owner question is open). Two parity rows with the real spellings are added to the performance probe and tested (both builds, both lists). SB-25 (the all-dash gold price row) also covers the
  performance probe.

### Fixed (new build, M3b after the follow-up's Gate B: the IRR file's lines, and the shares and dates in the notes; `/next/` only, no change to `index.html`)
- **In a table that has rows from the IRR file, a line whose holdings have flows in that file no longer shows the base
  file's figure** (Gate B of the M3b follow-up, condition M1; `views/holdings.ts` `irrHookFrom`):
  - An instrument whose benchmark flows give no rate is left out of the IRR tree (OD-4). Its line then had no node, and
    section 5 and the client sheets showed the base file's market-value-weighted XIRR for it beside rows from the IRR
    file.
  - Such a line is now a dash, NOT COMPARABLE, with its reason under the table ("1 holding of 1 on this line has flows
    in the IRR file that are left out of the IRR tree for an invalid benchmark, ..."). Whether a holding has flows is
    read from the file's reconciliation, not from the tree.
  - A line none of whose holdings has a flow keeps the base file's figure, as before (the owner's answer of 28 Nov 2026:
    "Base-file XIRR, marked (Recommended)", as built).
  - Not changed: a client whose every instrument with flows is left out has no place in the IRR tree at all, so its
    whole table stays the base file's, under the caption that says so (an owner question).
- **The ‡ note's share of CMV** (note L1): a holding that has a value never reads "0.00% of CMV"; it reads "under 0.01%
  of CMV". When a market value of the client is negative, or the CMV is 0, no share is given and the note says why.
  When the holdings without an invested value hold all the market value the share reads 100.00%; it could read 99.99%.
- **The Performance sheet's Weighted rows** (note L2): As On holds a date only when the 3Y and the 5Y figure share it.
  When they come from tables of different dates, the cell is blank and the Note says so before the two footnotes. A
  figure with no value brings no date; a figure built from tables of two dates keeps its first table's date, and its
  footnote names both (an owner question).
- **Mutual-fund holdings with no client** are among the Family row's holdings in the weighted returns and in no client
  row's. A note under the table, and in the sheet's Family row, now says so with the count (note L5).
- **A PMS, AIF or SIF holding whose key has no record in that bucket's data** is "not matched to reference data", as a
  mutual fund already is, never a matched fund "with no returns" (Gate B of M3b, note N2).
- The rows of the weighted-returns table and the notes lists are keyed by position, so two clients with one name cannot
  share a row (note L5).

### Changed (records, registers-6, 27 Nov 2026: docs only; no change to `index.html`, `app/` or data)
- **`docs/project-control/DECISION_LOG.md`**: the stricter-matching row of 26 Nov corrected to the measured result (the
  follow-up recovered 20 of option B's 22 lost names and lost 2 others; 4 correct names unmatched, named: a known gap,
  owner asked 27 Nov 2026, alias candidates); section 2.5, the Moderator's decisions of 27 Nov with a financial meaning.
- **`docs/project-control/README.md`**, Gates A and B: a change that calculates or shows a figure carries the financial
  review and a known-answer test in its Gate A; the Guardian refuses it at Gate B intake without them.
- **`docs/PROJECT_STATE.md`**, **`docs/coordination/{CODING_MAP,MODULE_DEPENDENCY_MAP,CRITICAL_PATH}.md`**: PRs #59 to #63;
  test build 1 complete on `/next/` (owner Gate E pending) and what follows.
- **`docs/coordination/CONTEXT_COMPACTION_TRACKER.md`**, **`docs/project-control/CHAT_REGISTRY.md`**: compactions
  recounted; CHAT-008 and CHAT-009 at their third: succession ordered by MOD-05 on 27 Nov 2026 (successors ARC-04 and
  NB-05, not yet opened), also in `CHAT_SUCCESSION_REGISTER.md`.
- **`docs/project-control/FILE_OWNERSHIP_AND_CHANGE_CONTROL.md`**: KI ranges for the current chats (EX-03 KI-302 to KI-319,
  NB-02 and its successor KI-320 to KI-339, NB-03 KI-340 to KI-359, NB-04 KI-360 to KI-379).
- **`docs/KNOWN_ISSUES.md`**: KI-302 (a young fund's annualised since-inception return) and KI-303 (loosely matched PMS
  and AIF benchmark words), both open with an owner question.

### Changed (tests only: side-by-side kit phase 2 (c), AIF, SIF and the Diversified group, 27 Nov 2026; no change to `index.html`, `/next/`, `app/` or data)
- **`tests/side-by-side/`**: a performance probe book with five AIFs (equity Mid Cap; hybrid long-short; an Equity and a Hybrid
  one sharing a category; an Equity one with a generic category),
  two SIFs, and Dividend Yield, Contra and Value funds beside a Flexi Cap fund; benchmark rows now compare the groups
  they sit under (CHAT-008's note N1). SB-46 to SB-58: the three funds under Diversified Funds (brief 7.3, the Q-45
  default not yet confirmed by the owner), no equity index for an AIF group not all Equity (KI-024), a fund with no Direct plan kept
  blank in the Direct list (KI-054), and the groups of Nifty 500 following the decisions already classified. The test
  checks the AIF and SIF figures against their records, both AIF benchmarks, the empty SIF benchmarks and a moved
  benchmark group (unclassified). 23 tests, in IST and UTC.

### Changed (tests only: side-by-side kit phase 2 (b), the performance tables, 27 Nov 2026; no change to `index.html`, `/next/`, `app/` or data)
- **`tests/side-by-side/`**: the performance tables are compared on both sides now that M3b is merged (PR #59): the new
  build's `computePerformance` with the sources `/next/` reads, against the live page's Regular and Direct lists; fund
  rows and benchmark rows per bucket, each tenor on its own with the kit's tolerance, and a fund's group. SB-01 (not
  built) is retired.
- SB-18 to SB-29 classify the tables' decisions, each a correction already in `tests/parity/performance-ledger.json`
  (PF-02, PF-03, PF-04, PF-06, PF-11, PF-13 to PF-16; KI-024, KI-072, KI-073, OD-7); SB-42 to SB-45 from three new
  probe holdings (a hybrid PMS with an equity category, an ELSS fund, a Direct-only scheme) and an arbitrage fund's
  all-dash index; SB-45 (no benchmark for a multi-asset fund, OD-7) is an accepted difference. SB-30 to SB-39: on the
  matching probe, each fund row follows its holding's match (SB-08 to SB-17) with the same class; SB-40 and SB-41: the
  Gold holdings in the Direct list are known gaps (the live page shows their own Direct plans). The test checks every
  followed figure, Regular and Direct, against the record its row came from. 20 tests, in IST and UTC.

### Added (new build, M3b follow-up for test build 1: the IRR file in section 5, the weighted 3Y and 5Y returns, and the financial review's notes; `/next/` only, no change to `index.html`)
- **The IRR file in section 5 and the client sheets** (MOD-05's financial review of M3b, N2; KI-048, KI-100):
  - With an accepted IRR file, a subtotal's XIRR and BMXIRR come from it, through NB-03's `irrAggregateFor`
    (`views/holdings.ts` `irrHookFrom`). The same hook serves the workbook's client sheets, so screen and file agree.
  - A subtotal the IRR file cannot give is a dash, with its reason listed under the table ("XIRR covers 1 of 2 holdings
    on this line: ...").
  - A line whose holdings have flows under another asset or product label is a dash too, NOT COMPARABLE.
  - A line none of whose holdings has a flow keeps the base file's CMV-weighted figure, as NB-03's adapter defines. The
    live page leaves such a line blank; this is recorded as an owner question.
  - A table that mixes the two bases marks each IRR subtotal with § and says so in its caption.
- **The dagger note** counts the holdings of the rows marked † and says so ("of their CMV"), so a Grand Total taken from
  the IRR file no longer reads "0.00% of CMV covered" (N2a).
  - The dagger goes with every figure that carries "p", and a share below 100% never reads 100.00%.
  - A CMV-weighted subtotal that is NOT COMPARABLE has its reason listed under the table.
- **Negative market values** (N3):
  - The coverage is counted in holdings.
  - A subtotal whose holdings with the rate have market values of both signs is blank, NOT COMPARABLE: a CMV of
    1.0000001 beside one of -1 gave -19,99,99,989.88%.
  - Weights of one sign keep their average, as the live page does. Ledger entry HS-05.
- **The ‡ note gives the share of CMV again**, in the live page's wording, and a legend explains the "p" marker (N5).
- **E-147, the weighted average return of current holdings (mutual funds), 3Y and 5Y** (D-023 point 3; NB-04's
  `portfolio-returns.ts`):
  - Computed for the family and for each client.
  - A holding of a Direct plan is read from its Direct twin. With no twin it is excluded and counted, never weighted at
    the Regular plan's figure (the matcher reads both names alike).
  - The sources, in order: the uploaded MF Monitor, then the embedded `MF_PERF` and `MF_PERF_DIRECT`.
  - Section 5 shows it as a table with one coverage footnote per figure, its dates in the screen's format. A figure with
    no source is the dash with "no source".
  - The Performance sheet ends with one Weighted row per scope.
- **The Direct list's single-plan ETF rows** show the Regular block's figures under that block's date, on screen and in
  the sheet (N8).
- **PF-02's wording**: Debt MF has no 10Y in either build (N9).
- **The Direct block's keys are normalised once per block** (`directTwinIndex`), not once per fund; the same twins
  for every `MF_PERF` key (N11).

### Changed (new build, M3b: E-148 conditions before wiring; E-148 not wired; `/next/` changes: E-147, on the page since PR #65, gets the F7 wording and the fixed part order)
- **`app/src/engine/returns/stock-cagr.ts`** (ARC-03's Gate B of the M3b engines, F2, F3, F7; MOD-05's rulings of
  27 Nov 2026): a present stock CAGR's provenance carries the end day it used (F2); the figure carries the latest end
  day among the primary source's stocks, and every other end day used is listed with its count, ascending, in `used`
  and the footnote ("as on 2026-10-30 (1 stock; also 2026-10-28: 1 stock, 2026-10-29: 2 stocks)") (F3); parts of both
  engines are ordered by source, then date, so no figure depends on the order of the holdings; an unmatched holding
  reads "1 holding not matched to a fund" (F7). The rule is named "the no-look-ahead rule (Moderator decision of
  26 Nov 2026 under PD-67)" in code and docs, and the three old "exact anniversaries ... within 7 days" sentences
  (DATA_DICTIONARY §7, architecture §8, this file) are replaced (F8).
- Two price or fund sources of one kind are refused (`assertOneSourcePerKind`): parts and the footnote are grouped by
  kind. A stock line without an ISIN or a price series keeps the review as-on in its provenance.
- Tests: every permutation of four holdings gives the same figure, parts, `used` and footnote; end days and counts;
  F2 dates; F7 wording; the financial review's known answers (mixed pack and file sources, 13.00% over all 120 orders;
  the primary ending earlier, 5.15%; a holding outside the base).

### Changed (tests only: side-by-side kit phase 2 (a), fund matching, 27 Nov 2026; no change to `index.html`, `/next/`, `app/` or data)
- **`tests/side-by-side/`**: the new side runs the new build's wired matcher (`resolveHoldings` with the shipped blocks
  and the owner's aliases, as `/next/` does) instead of the kit's copy of the live routing rule, so routing (E-15), ISIN
  first, the owner's aliases (PD-36) and the stricter regime (OD-5 option B) are compared. Both sides write the routes
  MF, PMS, AIF, SIF, STOCK or `other (<class>)`; a listed share's STOCK_RET key is compared too; the new build's method
  is shown, not compared.
- New case `matching-probe`: public scheme names from `tests/parity/matching-corrections-ledger.json`, each with its
  known answer, plus an owner alias, two listed shares (one with an ISIN column), a REIT and an unlisted share. Its ten
  differences: SB-08 to SB-12 corrections (KI-036, KI-050 with PD-36, the normaliser follow-up), SB-13 and SB-14
  accepted differences (a Gold fund the live page matches to its sibling ETF), SB-15 and SB-16 known gaps (the live
  page is right and the new build leaves the name unmatched; not yet ruled on by the owner, asked 27 Nov 2026; alias
  candidates under PD-36; new non-failing class `known-gap`), SB-17 an improvement (a share found by its ISIN; KI-184). Entries over
  two fields pin each field's value (`byField`).
- The report has a "Fund matching" section per case: holdings matched alike, the count per class, and one quotable line
  per differing holding. 19 tests, in IST and UTC.

### Changed (records, registers-5, 27 Nov 2026: docs only; no change to `index.html`, `app/` or data)
- **Chat registers** (`docs/project-control/CHAT_REGISTRY.md`, `docs/coordination/CHAT_SUCCESSION_REGISTER.md`,
  `CONTEXT_COMPACTION_TRACKER.md`): CHAT-013 (MOD-04) handed over to CHAT-015 (MOD-05) on 26 Nov 2026 on the owner's
  order; CHAT-013 is a historical record; CHAT-007 is retired; compactions recounted from the markers (CHAT-008 and
  CHAT-009 at 2); next free number CHAT-016.
- **`docs/coordination/FILE_OWNERSHIP_MAP.md`**: MOD-05 the Moderator and CHAT-014 EX-03 the live-page chat;
  `tests/side-by-side/**` to EX-03; `engine/returns/{portfolio-returns,stock-cagr}.ts` to NB-04 (`performance.ts` stays
  NB-02); no price-file reader in test build 1; `exports/xlsx/irr-template.ts` and `engine/returns/irr-aggregate.ts` to
  NB-03.
- **I-40 addendum** (`docs/coordination/INTERFACE_CONTRACTS.md`): the rule fields `nameAny` and `andAny`, the product
  classes of the new build's model (P2P lending is OTHER, its Debt asset set by the live engine), and the import report
  for a rule with an unknown field or class.
- **`docs/coordination/CODING_MAP.md`, `CRITICAL_PATH.md`, `MODULE_DEPENDENCY_MAP.md`**: PRs #43 to #57 and their
  module statuses; M11a (PR #41) corrected.
- **`docs/project-control/DECISION_LOG.md`**: PD-67 (the 15-hour delegation of 26 Nov); the publishes of KI-032, LP-16b
  and KI-301 under PD-30; the owner's decisions of 26 and 27 Nov in section 2.4.
- **`docs/coordination/MODEL_ROUTING_LOG.md`**: the successor Moderator CHAT-015 (MOD-05) runs on the Fable model.
- **`docs/project-control/README.md`**, Gate D: a live change that regenerates `data/refdata` changes `/next/` too (since
  PR #49), so its Gate D states the expected `/next/` SHA-256.
- **`docs/PROJECT_STATE.md`**: LP-16b live (`04079A77`); test build 1's status; the merged M2.1, M3a, M7a R1 and M11a
  items.

### Changed (tests only: the side-by-side kit's ledger class and a KI-032 case; no change to `index.html`, `/next/` or `app/`)
- **`tests/side-by-side/`**: SB-04 to SB-07, the decided difference of client names between the live page (KI-032's
  variant join) and the new build (exact labels, D9), are now class `accepted-difference`: an owner-accepted difference,
  reviewed at M15 (MOD-04, 26 Nov 2026), neither an improvement nor a regression. The test fails on a class outside the
  list and on any regression entry (17 tests).
- **`tools/regression/KI-032-irr-client-join.js`**: initials "U. G." read as the guardian marker; the same spelling joins
  exactly, the full name never joins (the safe direction; CHAT-008's Gate B note N2). 193 checks.

### Changed (docs: the refresh runbook's risk-ratio chain for the December refresh; no change to `index.html` or `app/`)
- **`docs/MONTHLY_REFRESH.md` step 4** names the month-parameterised scripts of item 6 (`ReconcileMonth`, `BuildMonth`,
  `VerifyMonth`, `GenMonthMetrics`, `VerifyPRMonth`; installed 26 Nov 2026, reviewed by ARC-02 with a known-answer run)
  in place of the October ones, with their arguments and SHA-256 prefixes. `BuildPRSep.ps1` is reviewed now too. The
  review's conditions are in the launch rule: local `C:\Temp` work folders only, `BuildPRSep` always with explicit
  arguments and checked by `VerifyPRMonth` at once, and the regression output never over last month's metrics.
- `docs/PROJECT_STATE.md`: nothing toolchain-side is left before the December window.

### Changed (live page, LP-16b: the platform's Product Name values; `index.html` `04079A77756282B284016FBFB02212C0`, 16,416,337 bytes, on KI-301's page)
- **The platform's own Product Name values are classed as the owner decided** (CR-0012; 26 Nov 2026):
  - "Global Exposure" is a GIFT City fund when the instrument name says GIFT or IFSC, otherwise an Offshore fund (it was
    looked up as a mutual fund).
  - "Bonds", and every bond, NCD or debenture without USD, US$, US, dollar or LRS in its product or name, are "Rupee bonds and
    NCDs" on the listed bond tax rows. The label "US-dollar bonds (through LRS)" (and no tax row) is kept for those that
    say so. This changes the 25 Nov 2026 rule, which labelled every bond US-dollar.
  - "P2P Lending" is its own class, "P2P lending" (product class OTHER in the shared table), not looked up as a fund, and
    a Debt asset whatever its Asset Name says (asset allocation, debt look-through); still no tax row.
  - "Unlisted-Direct" is an unlisted share held directly (no fund fee), as "Unlisted Shares" is.
  - "AIF-Listed" is a Listed AIF: Category III with its note (D-043), as the category "Listed AIF" is.
  - The tax rule reads USD, US$, US (a whole word: not "Plus" or "Bus"), dollar or LRS in the name only for a product or
    category that says bond, NCD or debenture, so a fund, AIF or PMS named "... Bond ..." keeps its own row; a currency
    word may be followed by a figure ("US$500mn", "USD5.25").
  - Mutual Funds, Direct Equity, PMS and SIF are unchanged.
- `PRODUCT_CLASS_RULES` (contract I-40) gains two optional fields, `nameAny` and `andAny`; `data/refdata` is regenerated.
- `tools/patches/2026-11-26-lp16b-platform-product-names.js`; `tools/regression/LP16b-platform-product-names.js` (105
  known-answer checks); the LP-16 test follows the new bond rule; the side-by-side kit's routing copy reads the new fields.

### Fixed (live page, KI-301 (IRR-SI): the cashflow file's since-inception sheets; `index.html` `6896AFEC8626BEB22357A258AB69508D`, 16,414,518 bytes, on 9C973F61)
- **Transaction XIRRs come from the since-inception sheets** (CR-0013; found by CHAT-010, flagged by CHAT-012, MOD-04's
  order, 26 Nov 2026). The platform's cashflow file holds SI Xirr, SI Bmxirr, YTD Xirr, YTD Bmxirr, QTD Xirr and QTD
  Bmxirr, in that order. The IRR reader took the last matching sheet names, QTD Xirr and QTD Bmxirr, so every transaction
  XIRR, the client sheets, the Fund IRR tree and the tax lots used quarter-to-date flows only, with no error.
  - A sheet named YTD, QTD, MTD or FYTD is never taken, by name or by content. A sheet named SI or "Since Inception" is
    preferred ("SIP Xirr" is not SI). Otherwise the last match wins, as before. A file with period sheets only gives no
    fund rows, and the upload asks for an SI Xirr sheet.
  - `tools/patches/2026-11-26-irr-si-sheets.js` (parsers script only); `tools/regression/IRR-SI-since-inception-sheets.js`
    (19 known-answer checks: the six-sheet file's review equals the SI pair's, and each holding's XIRR an independent XIRR of
    its SI flows; 7 of the checks fail on the page before the fix).

### Added (new build, M3b data side: the weighted returns engines; not wired into the page yet)
- **`app/src/engine/returns/portfolio-returns.ts`** (E-147, D-023 point 3): the MF portfolio's 1Y/3Y/5Y "weighted
  average return of current holdings", weighted by share of the MF value. A fund without the tenor is left out of the
  weights and counted in the coverage, never 0% (funds at 50/30/20% with 14%, 6% and none: 11.00% at 80% coverage,
  not 8.80%). Sources in order: the uploaded MF Monitor, then the embedded monthly monitor (the pack joins in M10u); a
  fund missing in the primary is filled from a later source only at the same as-on date. A fund is its plan and scheme
  name: Regular and Direct are separate tables with their own dates (36 names of the October 2026 data are in both,
  with different returns); a plan the first source lacks is read from the next source that has it. One coverage
  footnote text for screen, slide and sheet ("3Y covers 80% of MF value; 1 fund without a 3Y return excluded", with
  the sources and dates, and the holdings outside the base), which goes with every rendering of the figure; `asOnDay()`
  reads the monitor's as-on text. The figure names what it used (ARC-03 Gate B): its source is the first primary
  actually used and its date that primary table's date (missing when it has none; I-31), `mixed` flags tables of
  more than one source or date, and with no source at all there is no figure. A
  holding's plan comes from the vendor table the match came from; an unknown plan is excluded and counted (`no-plan`),
  as is an account plan that disagrees (`plan-mismatch`). MOD-04's rulings of 26 Nov 2026: a figure from more than one
  (source, as-on) pair lists each part with its share of the weights used (`parts`, I-31 since contracts-3); a
  table's date is the month-end label, its true price day only in the notes (PD-57, PD-58; `monitorAsOn()`); an
  explicit "no 3Y" in the primary is never overridden by another source.
- **`app/src/engine/returns/stock-cagr.ts`** (E-148, D-023 point 4): each stock's 1Y/3Y/5Y CAGR from split- and
  bonus-adjusted prices under the no-look-ahead rule below, else the tenor is missing (INSUFFICIENT EVIDENCE when the
  series starts later, never 0%); the direct-equity figure weighted by direct-equity value (60/40% at 10% and 20%: 14.00%; without the 40%
  stock's 3Y: 10.00% at 60%). A stock takes the first price source with a non-empty series for it, labelled with that
  source; the figure names the source used, and with no price source at all there is no figure. No look-ahead
  (the no-look-ahead rule, Moderator decision of 26 Nov 2026 under PD-67): a price after the review as-on is never used; the end price is the latest on or before the as-on (on
  month-end data the latest month-end point in the as-on's month or the one before: 15 Oct and 30 Oct use 30 Sep,
  2 Nov uses 31 Oct; the start is the point of the month of that point's anniversary, so 28 Feb 2025 uses 29 Feb 2024).
  A series too short for the tenor is filled by a later source only at the same as-on date. The figure, its parts and
  the footnote are dated by the day of the end prices used (never a file's own date). The footnote counts each
  exclusion reason apart (no return, not matched or no ISIN, no known plan, plan differs; `footnoteOf(result)`).
- Tests: `unit/returns/portfolio-returns.test.ts`, `unit/returns/stock-cagr.test.ts` (the known answers of
  08-regression-test-plan). Parity rows E-147 and E-148: in progress.

### Added (new build, M3b data side: the reference data embedded in the page; not read by any screen yet)
- **`scripts/build.mjs`** writes each file of its `REFDATA_BLOCKS` list whole as a data block
  `<script type="application/json" id="refdata-<NAME>">`: MF_PERF, MF_PERF_DIRECT, SIF_PERF, BENCH_RET, STOCK_RET and
  VINTAGE (format agreed by NB-02 and NB-04, 26 Nov 2026; NB-02 adds the matcher's blocks); a block file must be a
  .json file directly inside `data/refdata/` or `data/owner/`, else the build stops. Data blocks are not hashed
  into the build id or the CSP: the build id is unchanged, the page grows from 2,003,823 to 4,656,615 bytes (the
  check-next budget is 25 MB). The build id names the code, not the data: the data's provenance is `VINTAGE.json`
  (each file's SHA-256 and the data month), in the page as `refdata-VINTAGE`. The data is what `index.html` already
  publishes (class P).
- **`app/src/data/refdata.ts`**: `readBlock(name)` parses a block once and keeps it; `blockOf(name, overrides)` returns
  an uploaded MF or SIF Monitor in place of the embedded block (for the matcher and the views); `asOnOf(name)` dates a
  block from VINTAGE (STOCK_RET: NOT AVAILABLE IN SUPPLIED DATA). Not a pure layer: engines get blocks as arguments.
- Tests: `tests/next/refdata-blocks.test.mjs` (each block equals its committed file, in list order, the same names as
  `BLOCK_NAMES`; the page passes check-next; a data change leaves the build id and the CSP unchanged; deterministic),
  `tests/unit/data/refdata.test.ts`.

### Fixed (live page, KI-032: the IRR client join; `index.html` `9C973F615E6601B08277F6F8227DB569`, 16,413,720 bytes)
- **A client never takes another client's transaction figures** (CR-0011; the owner's "Careful variant match", 26 Nov
  2026). The IRR client join is now the exact name, else a unique name variant (a salutation, initials, one middle name or
  the word order; marker words such as HUF, Karta, trust, company, minor, guardian, Jr, Late or Deceased, or a joint "&" or "Joint" equal on both
  sides; the first and last words equal when the lengths differ; one candidate each way), else no join. The client key
  keeps marker words written in brackets, so "X (HUF)" is no longer the individual X's key (an IRR file holding both
  merged their flows on the client sheet). Before, a client without an exact name took whichever IRR client shared two
  name words, so it could show a family member's or an HUF's Grand Total and holding XIRRs.
  - A client not joined keeps the base file's CMV-weighted figures; its § note says why when a near name was refused,
    and names no one. A variant join is named in the § note. The counts are in the review model (`irrJoin`).
  - Clients whose names are in the IRR file exactly, and the family Fund IRR tree, are unchanged.
  - `tools/patches/2026-11-26-ki032-irr-client-join.js`; `tools/regression/KI-032-irr-client-join.js` (180 known-answer
    checks). Side-by-side kit: SB-03 retired; SB-04 to SB-07 for the client-name variant case (the new build keeps exact
    client labels, D9); 16 tests.

### Added (new build, M3b for test build 1: section 5 holdings and performance)
- **Holding sheets** (E-25, `engine/aggregate/holdings-sheet.ts`): per client, asset, product and holding rows with CMV-weighted
  XIRR and coverage (KI-006), invested and gain only over holdings with an invested value (KI-007, OD-18), and a hook for
  the IRR file's aggregates (KI-048, KI-100). At parity with the live page's client sheets except for the base-file and
  aggregation decisions already recorded (`tests/parity/holdings-sheet-ledger.json`, HS-01 to HS-04).
- **Section 5 holdings tables** (U-23, `views/holdings.ts`, `ui/sections/s5-holdings.tsx`): one table per client with column
  chips, the double dagger and dagger markers with their notes, and the XIRR caption per client (KI-121).
- **Client holdings sheets in the workbook** (E-80, `exports/xlsx/sheets/client-holdings.ts`): one per client, names sanitised
  and unique against every sheet (KI-021); PARTIAL COVERAGE on a subtotal that leaves out a holding with no invested value
  (KI-123).
- **Performance tables** (E-31, E-32, E-30, `engine/returns/performance.ts`, `config/performance.json`): buckets by route and
  class (KI-072); one benchmark table (OD-7); the brief's group order and no 2Y for Debt MF (Q-45); missing or empty series
  recorded, never an all-dash row (KI-073); a data date per bucket (KI-083); a debt-like PMS or AIF without an equity
  benchmark (KI-024); the Direct list by the same scheme only, an ETF as a single plan, no twin as a blank counted row
  (KI-054). Parity ledger `tests/parity/performance-ledger.json` (PF-01 to PF-07).
- **Section 5 performance** (U-41, `views/performance.ts`, `ui/sections/s5-performance.tsx`): one Regular/Direct switch
  (OD-10); captions with plan and date (KI-034, KI-083); funds with no returns named under the table. The store computes the
  tables with the review (`AppState.performance`), uploaded monitors standing in for their blocks
  (`data/performance-sources.ts`).
- **Performance sheet** (E-84, `exports/xlsx/sheets/performance.ts`): the Regular and Direct lists, every row with its plan and
  data date, every fund kept, statuses in their own column.
- **Financial review of 27 Nov 2026 (CHANGES NEEDED, fixed before merge):**
  - B1, KI-024: a PMS or AIF group gets an equity benchmark only when every holding in it is of asset class Equity;
    the note says why otherwise.
  - S1: the debt benchmark rules are the live page's again (Floater, Ultrashort, Gsec, Banking PSU), with a test of
    every SEBI category; the parity ledger's PF-05 and PF-06 are narrowed to the names they cover.
  - S2: a weighted XIRR or BMXIRR that covers part of the market value carries that share, so the cell shows the
    partial marker and the sheet says PARTIAL COVERAGE.
  - S3: a scheme the Regular block carries only as a Direct plan is shown as a single plan, never "Regular".
  - S5: "YYYY-Mon-DD" dates are read, and an unreadable uploaded date is reported with its text.
  - N6 and N10: notes tell an unrecognised category and an unmatched fund apart.
  - The delta's own financial review:
    - S-A: gold and silver say "no benchmark named yet" (OD-7), not "not recognised".
    - S-B: the category table test runs each category on its own, with exact equality.
    - S-C: PF-05 is split into one ledger entry per list and bucket.
### Fixed (new build, base-file reader: the platform's full holding report)
- **KI-300** (`app/src/ingest/base-file.ts`): a money heading that is exactly the field's (Invested Value, Market Value or
  Current Market Value, Total Gain/Loss, with any unit in brackets) is taken before a partial match, and a heading with
  "price" is never the invested value, nor one with the word "realized" or "realised" the gain or loss. In the platform's
  holding report "Invested Price" and "Realized Gain/Loss" come first, and the live page reads them instead (KI-300, open
  there). Synthetic test in the report's layout (`tests/fixtures/holding-report.ts`); base-file ledger BF-27 and BF-28.

### Added (new build, M2.1 wiring for test build 1: holdings matched in section 1)
- **Section 1 matches the base file's holdings** when the file loads (`engine/match/resolve-holdings.ts`): each holding goes to one
  universe as the live page routes it (listed shares to STOCK_RET by ISIN or company name; LP-16's non-MF classes unmatched with
  their class; PMS, AIF, SIF, else MF) and resolves through the crosswalk with `NEW_BUILD_MATCHING` and the owner's aliases. The
  product class is a port of the live page's rule on PRODUCT_CLASS_RULES (`engine/match/product-class.ts`).
- **The import report's matching section** (E-19, `views/matching.ts`) replaces the M2 placeholder: counts by how each holding
  resolved, the non-fund classes, a "matched to a differently named fund" table and the unmatched list. Matching never blocks
  a file.
- **Monitor uploads** (U-08, U-09, U-10; `ingest/load-monitor.ts`, "Fund monitor files" in section 1): an MF Monitor (Regular,
  Direct) or SIF Monitor read in the browser stands in for the embedded block and re-matches the holdings; the monitors stay when
  the family changes.
- The page carries five more refdata blocks through NB-04's loader (AIF_PERF, PMS_PERF, FUND_RANKS_CODES, PRODUCT_CLASS_RULES,
  OWNER_FUND_ALIASES); the alias evidence links move to `data/owner/fund-aliases-evidence.json` (the page carries no remote URL).
- **Product classes read LP-16b's table** (`engine/match/product-class.ts`; CHAT-008's Gate B finding B1): `nameAny` (the
  instrument name must say it: Global Exposure is a GIFT City fund only for GIFT or IFSC, else Offshore) and `andAny` (the
  product or the name: a bond is US-dollar only with USD, US$, US, dollar or LRS, else a rupee bond or NCD), ported from the
  live page; LP-16b's own known answers pass. A rule with a field or class the reader does not know is skipped and named in
  the import report, never applied loosely and never taking matching down; P2P lending is class OTHER (MOD-04, 26 Nov
  2026), so a DEBT rule is skipped.
- **A matching failure is said, never silent:** the file still loads and the import report shows an error card with the
  reason, instead of every holding reading as unmatched.
- An uploaded monitor is refused before a sheet is expanded when the sheet's declared range exceeds the cell limit; an
  uploaded monitor's names also rebuild the matcher's known words, a vocabulary the ledger has not measured.

### Added (new build, M2.1 sprint 2a: matcher corrections, opt-in; not wired into the page yet)
- **Owner fund aliases** (`data/owner/fund-aliases.json`, `engine/match/owner-aliases.ts`; KI-050, PD-36): the 16 renames the
  owner approved on 25 Nov 2026, each with public evidence and Regular and Direct targets; line 17 applies only to names
  saying "regular savings" (ICICI Pru Savings Fund shares its normalised key). Line 10 is on hold.
- **KI-036** (`MatchOptions.nullOnTies`): a candidate equal to the raw name wins first; Growth and IDCW of one scheme are told
  apart by the holding's own option ("Dividend Yield" is a category); any other tie gives no match.
- **KI-101** (`MatchOptions.houseTokens`): a fund house's words (the leading words at least 90% of its names share) and the
  holding's AMC words never count as distinctive; the thresholds are unchanged. The audit's idf weighting was measured and
  not adopted (it lost correct official AMFI names or added wrong matches).
- Measured both ways over the real universes (`tests/parity/matching-corrections.ts`, ledger with every changed answer;
  official AMFI names as a real-world recall corpus, `tests/parity/amfi-names.json`): self regressions 0; leave-one-out
  wrong matches 3,932 to 2,725; official names right 1,195 to 1,194 (one score tie the legacy won by candidate order).
- **Option B, the stricter regime** (`MatchOptions.absentFundGuard`; the owner chose it on 26 Nov 2026, on in
  `NEW_BUILD_MATCHING`, the preset the wiring will use): rejects a candidate that leaves a known rare word of the holding's
  name unmatched; measured 2,725 to 1,594 wrong matches for absent funds and 21 of 1,206 correct official names unmatched
  (mostly normaliser gaps; a measured follow-up aims to recover them).
- **Second normaliser and candidate-side word guard** (`MatchOptions.normaliserV2`, `candidateWordGuard`; on in
  `NEW_BUILD_MATCHING`): matching tokens drop "(Formerly Known as ...)" and "S&P" before "BSE", split letters from digits,
  collapse spaces before the compounds and add a few synonyms; the guard also checks the candidate's own rare words.
  A word of the holding's name the reference data knows elsewhere counts too (`knownWords`, `referenceVocabulary`: every set's words
  less its fund-house words). The legacy normaliser, the alias keys and the name lists are unchanged. Full sweep against the
  legacy: self regressions 0; leave-one-out wrong matches 3,932 to 1,094 (0 added); official AMFI names right 1,195 to 1,198,
  wrong 8 to 1. Four official names now get no match (all to null, none to another fund): two were already among the
  stricter regime's 22 losses (UTI Focused Fund (30 stocks), Navi Nifty Smallcap 250 Momentum Quality) and two are new
  (Kotak Infrastructure & Economic Reform Fund, Standard Plan; Baroda BNP Paribas Best-in-Class Strategy Fund).
- **KI-052, OD-23, KI-054** (`engine/match/rekey.ts`): FUND_RANKS_CODES and MF_RISK re-keyed onto MF_PERF keys by spelling
  and owner alias, never by fuzzy match (`tests/parity/rekey-ledger.json`, also the FUND_RANKS_CODES vintage record);
  the Direct twin only for the same scheme; the look-through key.
- **Fund ISIN map** (`engine/match/amfi-isin.ts`, `scripts/amfi-isin.ts`): from the monthly NAV fetch's ids file, ISINs of the
  form only, ambiguous ones left out; the crosswalk resolves a fund ISIN or AMFI code through FUND_RANKS_CODES and the
  official AMFI names, each re-keyed (opt-in: `MatchOptions.identifierJoin`, in `NEW_BUILD_MATCHING`). The first real file comes
  from the December refresh.

### Fixed (new build)
- **S3-1:** a merged holding whose rows carry different ISINs keeps none, with the Warning `base-file.isin-disagree`.

### Changed (new build, model contracts-3: two additive type changes; types only, `/next/` build byte-identical)
- **`app/src/model/tax.ts`** (I-37): `NotComputed` gains `'amount-missing'` (a lot whose Sell Amount is blank, the
  reader's `required-cell-blank`; a blank Invested Value stays `'cost-input-missing'`). DATA_DICTIONARY §5.5 lists it.
- **`app/src/model/returns.ts`** (I-31): `WeightedReturn` gains an optional `parts` list (source, as-on date and share of
  the weights) for a figure built from more than one source or date, such as Regular and Direct plans read from
  monitors of different dates; a rendering names every part. Asked for by NB-03 (M7a engine) and ARC-03's review of
  NB-04's M3b data side.

### Added (side-by-side kit for test build 1: tests only; no change to `index.html`, `/next/` or `app/`)
- **`tests/side-by-side/`** runs the same book through the legacy engine (`tools/engine-host.js`) and the new build
  (`app/src`: base file, matcher, IRR file, scope returns, contributions). It compares the holdings matches, the holding
  and scope XIRRs and the contributions field by field. Each difference carries its parity-matrix row and an entry of the
  new ledger `sbs-ledger.json` (`SB-nn`). An unclassified difference fails `side-by-side.test.ts` (14 tests, synthetic books
  only).
  - `node tests/side-by-side/run.ts` writes `report.json` and `report.html` to `test-data/side-by-side/`, which is
    git-ignored. A real base and IRR file can be given locally, with `--out` and `--as-on` required; that report carries
    a "LOCAL ONLY" banner and never leaves the PC. With a real file, an `--out` inside any working tree of the
    repository (except its git-ignored `test-data/`) or in OneDrive is refused, after resolving links and junctions.
  - The performance section lists the legacy rows only, as not compared (`SB-01`), until M3b's modules merge (E-31,
    E-147). The adviser XIRR is new and has no reference (`SB-02`, E-142).
  - The new build has no product-class routing yet (E-15), so the kit copies the live page's rule (direct equity and
    the non-MF classes not looked up) on both sides; routing is not tested. Each holding's route is still compared: the
    legacy side's comes from the engine's own fields, so a stale copy shows as an unclassified E-15 difference.
  - Six synthetic cases, three with an IRR file, including a probe book: a fund through two distributors, a share, an FD,
    an NCD, and a client without IRR flows. Every holding, match, holding XIRR and contribution agrees.
  - One known legacy defect shows: a client without flows takes another client's flows by the fuzzy name match
    (`SB-03`, KI-032; the new build keys clients by id, D9). The README lists the decided differences a real file can
    show.
  - Owner of the folder: EX-02 (MOD-04, 26 Nov 2026).

### Added (new build, M10 pre-wiring tests: the zip directory defences; no change to the app, `/next/` or `/`)
- **`tests/unit/ingest/screener-pack-zip.test.ts`** (ARC-03 R7 of M10's Gate B): each directory check of the Screener
  pack reader has a test that fails when that check alone is removed: a second archive appended (the end-record
  refusal is now asserted, not only a refusal), a gap between the directory and the end record, a local header whose
  name differs at the same length, two entries whose data overlap, and a second directory that only JSZip would read
  (the entry-list comparison). Synthetic archives only; 24 cases in the file.

### Changed (records, registers-4, 26 Nov 2026: docs only; no change to `index.html`, `app/` or data)
- **`docs/project-control/DECISION_LOG.md`**: the owner's answers of 17 to 26 Nov 2026. PD-01, PD-04 and PD-44 accepted
  (25 Nov, "Accept all"); PD-16 answered except item 4, which stays with the tax adviser (26 Nov); PD-36 answered for
  the renamed-scheme list (16 aliases approved, line 10 held; C4 and C5 covered); PD-54 confirmed; PD-56 changed; the
  PD-30 publishes listed; PD-07 still open. PD-57 to PD-66 added with plain-language sections (PD-62 and PD-63 open).
  New section 2.4: owner decisions without a PD number (Stage 0, the D-7 labels and the bond label, the "ISIN" column
  for the new build only, the D-028 exception for matching corrections, the standing `/next/` rule, the M12a
  defaults, Q-12, matching option B, the one-time item 6 run, the Gate E acceptances, the test build target).
- **Chat registers**: CHAT-006 (MOD-03) handed over to CHAT-013 (MOD-04) on 25 Nov 2026, a planned early succession
  under PD-65; CHAT-010 NB-03, CHAT-011 NB-04 and CHAT-012 ARC-03 opened 24 and 25 Nov; ARC-02 (CHAT-008) is ARC-01's
  sole rule-10 successor; compactions from the transcripts' markers; next free number CHAT-014
  (`CHAT_REGISTRY.md`, `docs/coordination/CHAT_SUCCESSION_REGISTER.md`, `CONTEXT_COMPACTION_TRACKER.md`).
- **`docs/coordination/FILE_OWNERSHIP_MAP.md`**: `app/src/engine/scope.ts` to NB-03 (first consumer of I-45, decision
  D8 of 25 Nov; NB-02's M4b imports it); `tests/side-by-side/` to EX-02.
- **`docs/coordination/CODING_MAP.md`, both `INTERFACE_CONTRACTS.md`**: statuses for PRs #28 to #40; I-21 now 34
  rows on main; I-31, I-32, I-44, I-45 and C-01 on main (PR #29), I-37 (PR #40); a pointer row for I-28 to I-45.
- **KI-184 and TA-06**: no live fix planned; TA-06 and LP-03 dropped (the owner's "ISIN" column is for the new build's
  template only, 25 Nov 2026).
- **`docs/PROJECT_STATE.md`**: the records entry, the live page after PR #36, the data vintage, and the merged
  M2.3 sprint 3a, M10 and M12a.

### Changed (new build, model contracts-1: contracts I-31, I-32, I-44, I-45 and decision C-01; types only, `/next/` build byte-identical; merged 25 Nov 2026 in PR #29, entry added by registers-4)
- **`app/src/model/returns.ts`** (I-31): `XirrResult` with its gap and status mapping, `ReturnsCoverage`, the IRR tree
  nodes, the OD-4 reconciliation, unassigned flows, contributions, `ScopeReturns`, `WeightedReturn` (E-147, E-148).
- **`app/src/model/transactions.ts`** (I-32): `Transaction`, `IrrFileImport` and the free-text date rule (KI-186): a
  date written as text is that day in every time zone.
- **`app/src/model/index-series.ts`** (I-44): `IndexId`, `IndexSeries`, `IndexSeriesImport`.
- **`app/src/model/scope.ts`** (I-45): `Scope`, `ScopeKey`, `ScopeBasis` (the re-basing rule, Q-57).
- **Decision C-01**: `BaseFileImport`, `MoneyFinding` and their parts move from `ingest/base-file.ts` to
  `model/base-file.ts`, and `MoneyUnit` from `engine/units.ts` to `model/value.ts`; both old places re-export them, so
  no importer changed, and `model/` imports nothing outside `model/`.
- `tests/unit/model/contracts.test.ts`: the cycle broken, the re-exports intact, types only, contract ids cited, the
  I-32 date rule in IST and UTC.

### Added (new build, M11a monthly update engine core; the legacy refresh pipeline is unchanged)
- **`scripts/monthly-update/`** reads a month's files from the private inbox and `monthly_updates/YYYY-MM/`, classifies
  each by content, then structure, then name (client material detected first and quarantined, never copied; a name and
  content that disagree stop the file, and a name that looks like client material stops it even when the content is
  vendor data, so it is never staged and its name stays out of the committed files), fingerprints them (SHA-256 + role + key + month), stops a role on competing
  files or a stale copy of an earlier month, reports files whose as-on belongs to another month, validates the MF
  Screener data pack with the app's own reader and records only its fingerprint, contract version, cycle and counts
  (D-026), and writes `MANIFEST.json` and `UPDATE_REPORT.md` atomically. Dry run by default; a repeat run changes no byte
  (AC-24). Office files are read as zip and XML only. Checked privately on the real October inbox (dry run).
- Tests on synthetic files built at run time (`tests/fixtures/make-monthly-files.ts`): `unit/monthly-update/{classify,
  ledger,zip,report}`, `integration/monthly-update` (53 cases; AC-12, AC-21 pack in a tracked folder, AC-24).

### Changed (new build, model contracts-2: contract I-37 and the analyst question; types only, `/next/` build byte-identical)
- **`app/src/model/tax.ts`** (contract I-37): the lot and roll-up types of the capital-gains and tax engine
  (`RealisedGain`, `TaxInputs`, `Bucket`, `PersonYearTax`, `FamilyTaxYear`, `TaxPosition`, `HarvestResult` and their
  parts; DATA_DICTIONARY §5.5 and the `tax.*` paths of §6). Its header names the sources of record (statement lots:
  `data/owner/tax-rules.json` table v1; holdings, FIFO lots and harvesting: `data/refdata/TAX_RULES.json`, I-21; the
  agreement test between them) and the known-answer file `tests/fixtures/cg-known-answers.json` with its schema.
- **`app/src/model/value.ts`**: units `inr` (rupees, unrounded) and `inr-per-unit` (a price); Crore stays the basis of
  every weight.
- **`app/src/model/validation.ts`**: `AnalystQuestion` is a union on `kind` of `XirrUnitQuestion` and
  `CapitalGainsRepeatsQuestion`; `CgRepeatAnswer` moves into the model, and `ingest/capital-gains.ts` re-exports it and
  aliases `CgRepeatQuestion` to the model type. The base file's questions are typed `XirrUnitQuestion[]`, so the import
  report can render only XIRR-unit questions. `tests/unit/model/contracts.test.ts` covers I-37 and the union (10 tests).
### Changed (LP-19, the December refresh prep: docs only; no change to `index.html` or the pipeline)
- **`docs/MONTHLY_REFRESH.md` brought up to the October run** (refresh log 2026-10). This is a docs branch under
  MOD-04's exception to FILE_OWNERSHIP row 20, which allows the runbook to change only on a `data/YYYY-MM-refresh`
  branch.
  - Files: the vendor's benchmark exports (`Benchmarks`), the Investment Reckoner PDF (`Outlook export`), the pagers
    deck and Other Funds Analytics; niftyindices only as the fallback.
  - Step 3: Market Update slides from the Reckoner PDF with Windows' PDF renderer, no Office. The scripts are pinned
    by SHA-256 as ARC-02 reviewed them (render-pdf 958b095e GO on conditions C1 to C3; shrink
    530357e6 GO after the one-line fix). The PowerPoint COM snippet is removed.
  - Step 4: the in-house risk chain (tools, launch rule, inputs, hard stops).
  - Step 4b: the AmfiFetch ids file for the new build.
  - Step 7f: Other Funds analytics for carried look-throughs.
  - Step 8: IST and UTC with `run-regression` and `node --test`, the heavy-run lock, and a read-only FUND_RANKS_CODES
    rename check with its known answer (55 "renamed?", 0 "gone?").
  - Step 10: the archive with SHA-256 lists before and after.
  - Part 3 brought up to date.
- `docs/MONTHLY_UPDATE_GUIDE.md`: the same file list.
- `docs/refresh-log/2026-10.md` §8: published (PRs #21 to #36) and archived on 26 Nov 2026.
- `docs/refresh-log/TEMPLATE.md`: sections for slides, the risk chain, the ids file, Other Funds, the rank check and
  the archive.

### Added (new build, M12a drawdown engine on index data; not wired yet; the index for each asset class awaits the owner)
- **`app/src/engine/drawdown.ts`** (E-149, D-023 point 2): per index series the maximum peak-to-trough fall, its peak and
  trough days, the recovery day and the months to recover from the trough (or not yet recovered); a blend of series at
  given weights on the days every series has. `compareDrawdowns` applies the owner's answers of 25 Nov 2026 as named
  defaults: month-end points measured from the period's first day, months to recover counted in month-end steps, one
  common period for every index and the blend (returned so it can be shown), and monthly rebalancing to today's weights
  (`buy-and-hold` also built). Months with no point are listed per index and for the blend, and the result is flagged,
  never hidden. Which index stands for each asset class is still open with the owner, so the caller passes the weights.
  Built on the I-44 index-series type. Known-answer tests (`unit/engine/drawdown.test.ts`, 28 cases, IST and UTC),
  including the matrix's -30.00% case.

### Added (new build, M10 Screener data pack: reader and browser store; not wired into the page yet)
- **`app/src/ingest/screener-pack/`** reads an MF Screener data pack (contract `pr-datapack-v1`, D-026): the zip's central
  directory is checked against archive limits before anything is inflated (path traversal, entry count, nesting,
  encryption, declared sizes and ratio, local headers against the directory; inflation stops at the declared size);
  then the manifest (contract version, cycle, every entry listed, required files),
  each file's size, SHA-256, header cycle and record count, and a schema per file, including the contract's unit suffixes
  on every field. A refused pack gets one reason naming the file. Extensions seen in real packs (extra fields,
  off-contract status codes, the `equity_sleeve` basis, a provisional pack) are accepted with warnings. The backfill pack
  is read with its month-ends and earlier cycles. The vendored JSZip is passed in; no new library.
- **`app/src/services/screener-store.ts`** keeps an accepted pack in IndexedDB (`prd.next.v1.screener`): a newer cycle
  replaces it as a whole, an older one is refused, the same SHA-256 is a no-op, month-end holdings of replaced packs and
  the backfill stay as history (newest cycle wins per month-end), every read is SHA-256 checked, a quota error keeps
  nothing. No score, rank or pack figure is written outside the pack's own files; nothing leaves the browser.
- Tests on synthetic packs only (`tests/fixtures/make-screener-pack.ts`): `unit/ingest/screener-pack`,
  `unit/ingest/screener-pack-zip`, `unit/services/screener-store`, `integration/screener-pack-reimport`.
- **`scripts/validation/check-next.mjs`** fails the build on MF Screener pack content in any form (D-026): quoted or
  unquoted keys (a pack JSON bundled by esbuild), escaped JSON, the summary CSV header, the fixture marker
  (`tests/next/check-next-pack.test.mjs`).

### Fixed (fix batch 3: tax rules per the TY2026-27 reckoner, CR-0008)
- **Tax batch, stage S12 (CR-0008): ARC-02's Gate B points on d7683a0, settled conservatively (MOD-04, 25 Nov 2026), and
  foreign bonds.** `index.html` MD5 `8A233F94CA795FFA26029DC7CE6C744F` → `5EA6990734AB65C1C243B3990C234198` (patch
  `tools/patches/2026-11-25-tax-6-wording.js`; test `tools/regression/TA03-tax-6-gate-b.js`, 50 checks, 34 fail on d7683a0).
  - T1: the Crypto row's source note, shown on the Taxation tab, ends "to be confirmed with the tax adviser." instead of
    "for the owner to confirm." (a client may read "the owner" as the portfolio's owner); the latent set-off note records
    the decision of 2 Nov 2026 (D-043). `KI-182-crypto-source.js` asserts neither note names the owner.
  - T2: an AIF entry's category is read as a statement about the holding only when the two names are the same word for
    word (PD-54: letter case, punctuation, brackets and the word AIF ignored; no word dropped, replaced or de-duplicated).
    "X Income Opportunities Strategy" and "The X Opportunities Strategy" are no longer the entry "X Opportunities
    Strategy": Category I or II, assumed, with the note. No existing check changes.
  - T3: the tab's crypto set-off sentence says "(confirm with the tax adviser)", as the slide does.
  - A bond whose Product or Category names a foreign or US-dollar route (LRS, USD, US$, dollar, foreign, overseas,
    international, global, offshore, GIFT City, IFSC, eurobond) is no longer taxed as a domestic row (MLD, G-Sec,
    unlisted or listed bonds): no tax class, with the reason "No tax row is published for a foreign or US-dollar bond
    (held through the LRS, GIFT City or abroad). Confirm its tax with the tax adviser." (MOD-03 and MOD-04, with LP-16;
    widened and moved first by the financial review). "NCD", "Bonds" and "Debenture" keep their rows: the tax class is
    not read from LP-16's product labels.
  - A share whose Product or Category says offshore ("Offshore Equity Shares") is a foreign-listed share, as "foreign",
    "international" and "overseas" already were. Question 27 for the tax adviser covers foreign bonds and GIFT City shares.
- **Tax batch, part T5 (CR-0008, D-040, D-043): the follow-ups to parts T1 to T4, the owner's answers to questions 17,
  18 and 24, and the corrections from two reviews.** `index.html` MD5 `0713C6BEEFCB35D778730AB9BEF3E430` →
  `32CE9C58307178C4A76379AA6170C413` (16,898,566 → 16,917,748 bytes; patch `tools/patches/2026-10-27-tax-5-followups.js`).
  On branch `fix/legacy-batch-3-tax-cr-0008`, which carries the whole batch; the batch merges as one change.
  - Aggressive hybrid, arbitrage and equity savings funds take the reckoner's usual bucket only when the review is valued
    on or after 1 Apr 2026, labelled "usual bucket per the tax reckoner; confirm with the fund house"; before that date
    they are unclassified, with a reason (KI-170). Equity savings funds are now classed from that date; aggressive
    hybrid and arbitrage funds are no longer classed in a review valued earlier. The AI Analyst's tax signal follows the
    class, so a book that holds these funds can get different trims, target weights, action labels (an Exit can become a
    Partial) and plan summary (PD-50, CR-0008 question 21; D-040 has ARC-01's figures).
  - A fund called a Listed AIF is Category III, fund level, with a note that asks the analyst to confirm the category
    (question 17, D-043); an AIF whose category the file does not state stays Category I or II with a note; a fund's own
    stated category wins; the category the performance data gives is a statement about the fund only when the names
    are the same, "AIF" and brackets ignored (the name matcher is loose); the category is read once, in `taxClassify`;
    the data's Listed AIF label counts only for the fund of the entry's own name, "AIF" and brackets ignored (question
    24, stage S10; the same equality for the category the data states, stage S11; below).
    Question 18: crypto stays out of set-off, with no change to the rule or to any figure (two sentences were reworded,
    below).
    On the sample book no tax, LTCG, STCG, estimated tax, saving, harvest or total CMV moves; the not-classified CMV and
    gain move into a Fund level amount (2.7051 to 2.0535 Cr, new 0.6516 Cr).
  - An IRR date written with an explicit zone ("2023-04-01T20:00:00Z") is read as the day written in every time zone
    (KI-186, interface I-04); other zone text keeps the machine-local day.
  - The harvest inputs are text fields that read Indian and international digit grouping, a rupee sign, Rs, INR (with
    or without a dot), "/-", "/=", a trailing INR or Rs, a "%" in the slab rate and an exponent; no "-Rs 0.00"; the
    unreconciled table says why, and a sale with no price has its own reason; the class footnote fits the slide (KI-109) and the class and harvest slides count holdings in the singular and the plural; the wording
    says "the tax reckoner" because the AI Analyst slide goes to the client.
  - `ENGINE.taxDefaults` is frozen and `check-invariants` lists all 28 engine names and checks them both ways (KI-185). KI-184 is filed (the base
    file's ISIN column is not read; D-040 point (c) corrected). The independent review (8 reviewers, 51 findings) and
    the delta review of its corrections (6 reviewers) and ARC-01's pre-review of the stages are answered in CR-0008; KI-200 to KI-206 are the first review's
    open findings, KI-207 to KI-212 the delta review's and ARC-01's, and KI-213 and KI-214 were filed after the gate
    review (below).
  - The owner answered on 2 Nov 2026: the fund's own statement wins when an AIF's category is read (PD-47, D-043) and the AI
    Analyst keeps following the class, with the effects disclosed (PD-50, D-040). The two sentences that said crypto is kept out
    of set-off "pending" a ruling now state the rule (KI-182; no figure moves).
  - 4 new regression files (`CR-0008-T5-followups.js`, `CR-0008-T5-item10-listed-aif.js`,
    `CR-0008-T5-item11-irr-zone-dates.js`, `KI-185-engine-keys.js`); `KI-166` and `KI-169` (one assertion each), `KI-170`, `KI-171`, `KI-180` and
    `KI-182` changed. 47 files, 1,649 checks (1,619 before stage S10), pass in IST and UTC; `node --test` 234/234 (at
    stage S9); `smoke-review` 36/36; `test-ai-analyst` 24/24. The final head's results go into the pull request.
  - The five-reviewer review of the committed head (two financial-domain reviewers, a security and release reviewer, a
    documentation auditor and a test-quality auditor; 62 findings, 2 Nov 2026) is answered in CR-0008, "The gate reviews
    of the committed head". The page was unchanged by those corrections (`index.html` stayed
    `391E722FFDC585D8D614CA7029FB8EA1` until stage S10, below). The records were corrected (D-040, D-043, KNOWN_ISSUES, TESTING, PROJECT_STATE, legacy ARCHITECTURE, and `CLAUDE.md`, whose
    `smoke-review` count is now 36); 30 checks were added to `CR-0008-T5-followups.js` (130 in all) and 5 to
    `CR-0008-T5-item10-listed-aif.js` (90 in all), `KI-182-crypto-no-set-off.js` no longer pins the stale data text and
    `KI-185-engine-keys.js` cleans up after itself and plants a number, a string, a function and an object; there is one
    new question for the owner, CR-0008 question 24 (a fund that the loose name matcher only links to a Listed AIF
    entry; answered 9 Nov 2026, below), and two for the tax adviser, questions 25 and 26.
  - Stage S10 (9 Nov 2026), the owner's answer to question 24, "Restrict it (Recommended)": the data's Listed AIF label
    gives Category III only for the fund of the entry's own name ("AIF" and brackets ignored; all 11 genuine entries of
    the data are unchanged, also written "Name AIF" or "Name (AIF)"); a fund that the loose name matcher only links by a
    similar name is Category I or II, assumed, with the note (D-043, KI-166, KI-171). The Taxation tab's crypto
    sentence no longer cites the owner ("as the reckoner is silent on them", KI-182). No tax figure moves.
    `CR-0008-T5-item10-listed-aif.js` has 116 checks (90) and `KI-182-crypto-no-set-off.js` 33 (32). KI-213 (a dash in
    the AI Analyst's "Not assessed" reason) and KI-214 (the regression runner passes a test file that runs no checks)
    are filed.
  - Stage S11 (9 Nov 2026), ARC-01's pre-check of stage S10: the same name equality now serves step 2 of the AIF
    category reader. The category that the performance data states (Category I, II or III) counts for the fund of the
    entry's own name, "AIF" and brackets ignored, as the Listed AIF label already did at stage S10. Before, the one
    genuine Category III entry written "Name AIF" or "Name (AIF)" read as an assumed Category I or II while a Listed AIF
    written the same way read Category III. It is now Category III as the data states it (fund level, no note that it
    is called a Listed AIF, no assumed note); an entry that states Category I or II is a statement for those spellings
    too; a merely similar name still reads Category I or II, assumed, with the note; the 11 Listed AIF entries are
    unchanged (D-043, KI-166, KI-171). No tax, LTCG, STCG, estimated-tax, saving or harvest figure moves. `index.html`
    MD5 `98320D28…` → `32CE9C58…` (16,917,896 → 16,917,748 bytes; the engine block only);
    `CR-0008-T5-item10-listed-aif.js` has 119 checks (116).
- **Tax batch rebased on fix batch 4 (CR-0008): the branch merged `main` (PR #14 to #16) and its page was rebuilt**
  from main's page (fix batch 4) with the four tax patches in file-name order: `index.html` MD5
  `12B5E5727FCA01EF2EA162C59913F01D` → `0713C6BEEFCB35D778730AB9BEF3E430`. Parts T1, T3 and T4 apply unchanged. Part T2
  has two anchor revisions where the batches meet: the TX-17 sentence on an unreconciled holding with no lots anchors
  on the end of that reason (its one-line anchor occurred twice once fix batch 4, KI-140, added an unreconciled exit for
  a merged folio with blank units), and a new edit puts the same sentence after fix batch 4's reason for that holding,
  which is unreconciled too, when one of its IRR trades is dated after the valuation date. New checks: KI-176 (2),
  KI-166 (1: a merged AIF with blank units stays fund level) and KI-169 (2: a merged PMS with blank units is
  unreconciled; one whose folios all lack units stays not split). 43 regression files, 1,277 checks, pass in IST and
  UTC; detail in CR-0008, "Rebased on fix batch 4".
- **Tax batch, part T4 (CR-0008, D-040): the financial re-review of part T3. Crypto is kept out of set-off until the
  owner rules.** `index.html` MD5 `BB888D8E272AADE90291ED0A6ECA1721` → `61FC0FB25FB1429F805B140FBA6B308E` (patch
  `tools/patches/2026-10-27-tax-4-review.js`). On branch `fix/legacy-batch-3-tax-p3-r2` with part T3, on top of part
  T2; the batch merges as one change.
  - The Crypto row carries `noSetOff` and its basis (`noSetOffSource`): no loss is set against a crypto gain, which is
    taxed in full before and after; a crypto loss reduces no other gain, is never shown as carried forward and is not
    offered as a holding to sell. One sentence on the tab's harvest card and on the harvest slide says so (KI-182,
    KI-175; CR-0008 question 18). A book with no crypto is unchanged.
  - Known answer: a Rs 1,00,000 crypto gain, a Rs 20,000 equity short-term loss and a Rs 2,00,000 equity long-term
    gain save Rs 2,500 (part T3: Rs 6,000), crypto tax Rs 30,000 before and after; a Rs 1,00,000 crypto loss against a
    Rs 1,00,000 equity short-term gain saves 0 (part T3: Rs 20,000).
  - Corrections: the PMS probe's former saving is Rs 62,500, not Rs 63,000 (KI-169); the findings fixed are 22 of the
    23 and KI-177 in part, not 21; the part T2 entry below had lost its heading line.
  - `data/refdata/` regenerated. 1 regression file, `KI-182-crypto-no-set-off.js` (30 checks, 28 failing on the T3
    page); 36 files in all. `smoke-review` sums the two new harvest figures in its family check.
- **Tax batch, part T3 (CR-0008, D-040): the harvest, AIF and PMS treatment and the wording follow the TY 2026-27 Tax
  Reckoner.** `index.html` MD5 `AE70F78B0C89E57692EE9C71A2AC8358` → `BB888D8E272AADE90291ED0A6ECA1721` (patch
  `tools/patches/2026-10-27-tax-3-harvest.js`). On branch `fix/legacy-batch-3-tax-p3-r2`, on top of part T2; the batch
  merges as one change.
  - The harvest is worked out per client and the family view adds the clients' results; one client's loss is never set
    against another's gain, and the tab and slide say whose loss is left over (KI-167).
  - The Rs 1.25 lakh Sec 198 exemption applies per client after set-off, to listed shares, equity-oriented funds and
    REIT and InvIT units only, less the amount the analyst enters as already used this tax year (default 0); it has its
    own line in the pool table and the footnote no longer implies it for other gains (KI-168, closes KI-130).
  - Losses go first to the gains taxed at the highest rate: slab-rate gains are ranked at the analyst's slab rate
    (default 30%, never given a tax figure, the gains they shelter shown); gains inside the exemption are reached last;
    ties follow a fixed order (KI-175).
  - AIF Category III is taxed at fund level: no investor-level gain, loss or tax, its own "Fund level" amounts, out of
    the harvest (KI-166). AIF Category I and II are pass-through and a PMS is taxed per security: neither is split by
    the investor's own flows any more; both stay in the totals as not classified, out of the harvest, with a note
    (KI-171, KI-169).
  - Carry-forward reads "for up to eight tax years, provided the return is filed by the due date" on the tab and the
    slide (KI-181). The Crypto row keeps 30% for any period and states its source (KI-182).
  - Both assumptions (slab rate, exemption already used) are inputs per client on the Taxation tab, marked default
    until changed, stated on the harvest slide, and cleared when another family is loaded (`resetFamilyState`, KI-001).
  - The synthetic sample book: tax before harvesting Rs 0.267175 Cr → Rs 0.181787 Cr (its PMS and Category I/II AIF
    leave the long-term pools; each of the two clients' exemption applies); long term 5.547273 → 3.639173 Cr, not
    classified 0.797 → 2.7051 Cr.
  - TAX_RULES still 34 rows (fields `sec198`, `fundLevel`, `passThrough`, `perSecurity`, `source`; `data/refdata/`
    regenerated). 8 regression files (142 checks), each failing on the T2 page; 9 earlier tax tests state their
    figures with the exemption taken as used; 35 files in all. `smoke-review` 36 checks.
- **Tax batch, part T2 (CR-0008, D-040): holding periods and lots follow the TY 2026-27 Tax Reckoner.** `index.html`
  MD5 `5717A7967294FA13ED3A65111D80DA61` → `AE70F78B0C89E57692EE9C71A2AC8358` (patch
  `tools/patches/2026-10-27-tax-2-holding-period.js`). On branch `fix/legacy-batch-3-tax-p2`, on top of part T1; the
  batch merges as one change.
  - A lot is long term from the day after the anniversary of its purchase (more than 12 or 24 months), not after 13 or
    25 whole months; the months are calendar months, clamped to the month end (29 Feb to 28 Feb, for the tax adviser to
    confirm) (KI-160). "Long term after" reads "More than N months".
  - Debt fund units (with target maturity funds, debt ETFs and debt FoFs) and conservative hybrid units bought before
    1 Apr 2023 are no longer Specified: two new rows give them the general rule, long term after 24 months (12 for a
    listed ETF) at 12.5%; a holding bought on both sides of the date is split into two records that add back to it and
    count as one holding (KI-161). Free-text IRR dates are read as their calendar day.
  - Holding periods run to the base file's valuation date: its own Valuation Date column, else the portfolio date set
    for the review, else (with a note) the IRR sheet's latest date; IRR trades after it are left out of the lots and
    named (KI-176, with KI-022).
  - Lots of shares, equity-oriented funds and REIT or InvIT units bought before 1 Feb 2018 are counted and disclosed as
    measured on actual cost, without the 31 Jan 2018 step-up (KI-177, step 1; no figure changes).
  - TAX_RULES 32 → 34 rows (`data/refdata/` regenerated). 4 regression files (118 checks), each failing on the T1
    page; 27 files, 950 checks in all. The synthetic sample book's taxation is unchanged.
- **Tax batch, part T1 (CR-0008, D-040): the tax classes follow the TY 2026-27 Tax Reckoner.** `index.html` MD5
  `911A04659CB34383E478416B54E9C306` → `5717A7967294FA13ED3A65111D80DA61` (patch
  `tools/patches/2026-10-27-tax-1-classification.js`). On branch `fix/legacy-batch-3-tax`; it merges with the later
  parts of the batch, never alone (the 1 Apr 2023 rule of KI-161 is needed by the Specified rows it maps).
  - Listed Indian companies named "International", "Global" or "Overseas" are listed equity shares, not Global Funds
    (KI-162, 286 names); Equity, Shares and Stocks count as direct-equity products; a share with a foreign marker takes
    the new row "Foreign-listed shares (held directly)".
  - Gold and silver ETF FoFs are 24-month Commodity Mutual Funds (KI-163, 35 per plan); international funds and FoFs are
    Global Funds and international ETFs a new 12-month slab row (KI-164); funds of funds get their own branch: equity
    ETF FoF (new row), debt FoF (Sec. 76), general rule (new row) (KI-165).
  - Hybrids take the reckoner's buckets in three new rows that replace the obsolete 35% rows (KI-170); SIFs are classed
    by strategy in two new rows (KI-172); ELSS has a 3-year lock-in row, and locked units leave the long- and
    short-term amounts and the harvest (KI-173); REIT FoFs and index funds are not REIT units (KI-174); "ETF", "Index
    Fund" and "FoF" products are mutual funds for the tax classes, through the AMC tab's one test (KI-178, KI-099);
    retirement and children's funds are unclassified with the reason instead of equity (KI-179).
  - The debt row cites Sec. 76 (old 50AA) of the Income-tax Act 2025 (KI-180, OD-28); a class with no TAX_RULES row is
    unclassified with a reason. Every unclassified holding shows why on the Taxation tab and in the AI Analyst tax
    signal; the slides count them.
  - TAX_RULES 25 → 32 rows (`data/refdata/` regenerated). 11 regression files (333 checks), each failing on the
    previous page. The synthetic sample book's taxation is unchanged apart from the debt row's name.
  - Recorded: D-040 (the lead's defaults for the rules the reckoner leaves open, each open to the owner), KI-160 to
    KI-182, CR-0008.

### Added (new build, M2.3 sprint 3a: the MF Monitor read by header name; no change to `/next/` or `/`)
- **`app/src/ingest/vendor/`:** the shared cell readers and the Daily MF Monitor reader (Regular and Direct issues) with the
  monthly pipeline's rules, so an upload and the refresh read a monitor the same way (OD-11): AUM from the label row,
  market-cap shares, debt figures to 4 places, the Direct issue's unnamed sheets mapped to their category, benchmark rows.
  On the October 2026 monitors (read locally, never committed) it reproduces the embedded MF_PERF, MF_PERF_DIRECT and
  BENCH_RET exactly. Not called by the app yet; the upload buttons wait for the spreadsheet-reader decision.
- **The monitor's expense ratio (KI-058):** read from the "Ratio" header column, one scale decision per file (median
  below 0.05 means fractions), always stored as a fraction, values above 5% dropped and counted. It is the all-in ratio and
  is labelled so: never used for a missing base expense ratio (CLAUDE.md rule 3). October 2026: 2,125 Regular and 1,803
  Direct ratios read, percent scale, none above the cap.
- **The SIF Monitor (E-07):** read as the pipeline does: the benchmark group, index rows, rows with no category and no AUM
  and the disclaimer are not schemes; a Month End date is not a fund house. October 2026: equal to the embedded SIF_PERF
  (30 schemes).
- **The base file's ISIN column** (the owner's answer of 25 Nov 2026: ISIN first, then the name): any heading containing
  "ISIN" is read; a cell is kept only in the ISIN form; a file without the column reads exactly as before. Read only: no
  figure changes; the import report lists the column among those read when a file has one.
- **The PMS performance file (E-08, KI-033):** read by header name as the monthly pipeline reads it (returns as stated,
  never multiplied by 100; AUM from rupees to whole crore; duplicates by the normalised key; a missing column refuses the
  file). The monthly merge into the previous block stays with M11.
- **The portfolio analytics files (E-10, E-11):** the Equity, Debt and Hybrid Analytics read by header name instead of
  column position (the file repeats "Holding(%)" for the previous month; the first is read), with the legacy rules and the
  pipeline's tidy step: cash in the total only, issuers collapsed to their entity, ratings by label then basket, the issuer
  list cut to the top 30. Equal to the legacy positional parsers on synthetic files and 18 issuer spellings.
- **Tests:** `tests/unit/ingest/vendor/mf-monitor.test.ts` on synthetic issues; `tests/parity/monitor.parity.test.ts`
  against the browser's legacy parser, every difference a ledgered pipeline correction.

### Added (new build, M2.1 sprint 1: identifiers and the matcher at parity; no change to `/next/` or `/`)
- **`app/src/engine/match/`:** the legacy name normalisation, instrument and PMS matchers, the fund-house key
  (KI-061, OD-32, OD-34) and the three name lists (pins, blocks, exact-only: CR-0010 A2, A2b) ported at parity, and a
  crosswalk that resolves identifiers first (ISIN, AMFI scheme code, vendor key) and then the legacy name unit unchanged,
  built at load time from `data/refdata`. Nothing in the app calls it yet: the built page is byte-identical.
- **Tests:** `tests/parity/matching.parity.test.ts` compares the port with the live matcher over every candidate set the
  legacy uses (0 differences on the same candidates; in the shipped order only score ties, ledgered as KI-036); unit
  tests in `tests/unit/match/`; the CR-0010 A2, KI-061, OD-32 and OD-34 known answers in `tests/regression/`.

### Added (new build, M3a: the returns core; not wired into the page yet, `/next/` and `/` unchanged)
- **`app/src/engine/returns/xirr.ts`** (E-26): the legacy XIRR solver ported exactly, on whole days (KI-047: flows on one
  day have no rate). Equal to the shipped solver on 500 seeded random flow sets.
- **`app/src/ingest/irr-file.ts`** (E-05, E-142): the IRR file's fund and benchmark sheets read by header name, with the
  DISTRIBUTOR column, row kinds (OD-16), skipped rows with their reason, and repeated folios warned (OD-4).
- **`app/src/engine/returns/irr-tree.ts`** (E-27, E-28): the legacy IRR tree, clients by id; the benchmark joined by
  client and normalised instrument name, and instruments grouped on the same key.
- **`app/src/engine/returns/contributions.ts`** (E-29): contributors, laggards and drags as the legacy contribLag, with
  one correction: no line is called a contributor when every line is negative.
- **`app/src/engine/returns/scope.ts` and `app/src/engine/scope.ts`** (E-142, I-45): returns per family, client and
  advisor scope. A scope takes whole instruments, so its fund and benchmark XIRRs cover the same money; an advisor
  scope holding an instrument split between distributors is not reconciled until a rule shares it (Gate B of
  1bbca77). Clients with flows and no holding, redeemed instruments and invalid benchmarks are listed (OD-4); the
  unassigned line shows its share of the money paid in (D15). The reconcile tolerance (D13) is still to be set.
- **Tests:** unit tests for each module, `tests/regression/ki-047-xirr-same-day.test.ts`, and
  `tests/parity/contributions.parity.test.ts` against the legacy contribLag. The IRR parity ledger waits for a real
  export (TA-03, KI-186).

### Added (new build, M3a wiring for test build 1: the IRR upload and the returns view on `/next/`)
- **Section 1:** a "Transactions (IRR) file" upload with the base file's stages, usable once a base file is accepted
  and cleared when a new base file is picked. It shows the file's import notes and says plainly that issues in the
  transactions file do not block the workbook download yet.
- **Section 4 (Analytics):** the returns view with a scope picker (the family, each client, and each adviser when the
  file has a DISTRIBUTOR column). It shows fund XIRR against benchmark XIRR, the IRR tree, and contributors, laggards
  and drags labelled "allocation x XIRR (an approximation, not an attribution)". The reconciliation notes cover
  IRR-only clients, redeemed instruments, invalid benchmarks, holdings without flows, the unassigned line, and the
  reconcile rule not yet set (D13).
- **Workbook:** a "Fund IRR" sheet before the Audit Log, only when an IRR file is accepted. Its values are labelled as
  computed by the app; the Excel XIRR check column waits (Q-60). Workbooks without an IRR file are byte-identical.
- **Without a model change** (PLAN-04 option B): `engine/returns/review-returns.ts` gives the output that
  `Review.returns` will hold once I-41 is written.
- **Tests:** `unit/views/returns`, `unit/engine/review-returns`, `exports/xlsx/fund-irr`, `workflows/w-02-irr`,
  `integration/returns-cross-output`.
- **After the Gate B review and MOD-04's answers:**
  - **Benchmark coverage:** the benchmark XIRR shows its coverage when it is partial.
  - **Dates:** the IRR file's last flow date is shown beside the as-on date, with a count of any flows after it. No
    figure changes.
  - **One row per line:** the Fund IRR sheet writes each contributor, laggard and drag once, with a Role column, so no
    percentage-point sum counts a line twice.
  - **Unassigned share:** it has its own column, "Share of Money Paid In".
  - **Missing figures:** the sheet's note says a missing figure is a blank cell with its status, where the screen
    shows the dash.
  - **Read Me:** it names the transactions file.
  - **Spelling:** "Adviser" in user text.
  - **New tests:**
    - hand-worked known answers on screen and in the sheet (`integration/returns-known-answers`);
    - cross-output for every figure cell;
    - a refused IRR file;
    - a synthetic IRR file whose distributors match the base book, so adviser scopes have flows;
    - the browser check `tests/browser/irr-slot.cdp.mjs`.

### Added (new build, the transactions (IRR) file template and two reader rules for the platform's cashflow file; PLAN-05)
- **The blank template** (`exports/xlsx/irr-template.ts`): the platform's six-sheet cashflow layout (SI, YTD and QTD
  pairs, the export's exact headings) with a Read Me. Client names must be written exactly as in the holding report:
  the two files are joined on the exact name only, never by similarity (the owner, 26 Nov 2026). It is downloaded from
  the IRR slot in section 1.
- **The reader** (`ingest/irr-file.ts`):
  - It reads the since-inception pair of the six-sheet file: a sheet whose first word is "SI" is preferred over the
    legacy last match, which would take the QTD sheets. Recorded as a difference from the live parseIRR, which CR-0013
    corrects there.
  - The fund and benchmark sheets must name the same period (SI, YTD or QTD), or no benchmark is read and a Warning
    names both sheets (CR-0013 follow-up).
- **On screen and on the Fund IRR sheet:** the base-file clients with no rows in the transactions file are listed.
- **For the M3b holdings sheet:** `engine/returns/irr-aggregate.ts` gives the IRR tree's client, asset and product
  XIRRs, or nothing when the IRR file has no such line.

### Added (new build, M7a: the capital-gains statement reader and the blank template; not wired into the page yet)
- **`app/src/ingest/capital-gains.ts`** (E-150, D-036, design `docs/new-build/capital-gains-upload.md` §2 to §4, §6, §7,
  §11): the wealth platform's capital-gains export read as produced. Columns are found by header name in any order, and
  extra columns are listed. The instrument tag gives scheme, folio and asset, and the Account Name is split. Lot rows are
  told from the totals row; excluded lots and the footer text are never kept. Each lot gets its row checks, and the
  statement's totals are reconciled.
- **PAN removed at read time** (E-151, reader half): PAN tags and PAN-shaped tokens are removed from every text cell and
  sheet name before anything is kept. Only the counts are recorded.
- **Repeated lot rows** (E-153, reader half): found and reported by sale event and year, with the analyst's answer per
  event ("as stated", "once", "apply to all"); a year without an answer is INSUFFICIENT EVIDENCE.
- **Blank and unreadable cells** (MOD-04's R1, design §11): a blank required cell is reported per column, never read as
  0. A plain number in Sale Date is not a date. Review clients that differ only in letter case stay apart (D-039).
- **`app/src/exports/xlsx/cg-template.ts`** (E-156, design §12): the blank template with the export's 29 headers in
  order, date, money and unit formats as column defaults, a frozen header and a Read Me (how to enter a merger and a
  loss). It loads back through the reader without loss. The workbook writer gains an optional column-default style;
  the M1.4 workbooks are byte-identical (pinned by a test).
- Lot classes, the tax rules and the tax engine (E-152, E-154, E-155) stay owner-gated (PD-16, LP-01).
- **Tests:** `tests/unit/ingest/capital-gains.test.ts`, `tests/exports/xlsx/cg-template.test.ts` and
  `tests/exports/xlsx/column-default-style.test.ts`, on synthetic statements only (`tests/fixtures/make-cg-statements.ts`).

### Added (new build, M7a tax engine, round 1: the indicative tax of capital-gains statement lots; not wired into the page yet)
- **`data/owner/tax-rules.json` and `engine/tax/rules.ts`** (E-154, E-106, E-144): the dated rule table v1 of the design
  (§10, approved 27 Oct 2026) as data, from 1 Oct 2004: the rate rows, exemptions, both Cost Inflation Index series,
  cess, surcharge maxima and caps, and the category map; the rule key to exactly one rate row.
- **`engine/tax/tax-class.ts`, `lot-class.ts` and `realised.ts`** (E-152): per lot, the tax class, lot class (mergers
  and successors), term, cost for tax, taxable gain and rule; NE-LT-1 both legs per lot.
- **`engine/tax/rollup.ts`** (E-155): per person and financial year, never pooled: set-off, the exemption, tax,
  surcharge, cess, the statement's split and the alternatives; the family sum as the sum of separate computations.
- **The owner's PD-16 answers of 26 Nov 2026:** the dated table (item 1); an anniversary-day sale short term with the
  long-term figure beside it (item 2); persons numbered by PAN per file in memory only, never from the PAN itself
  (item 3); repeated rows decided by the analyst, with the units evidence beside each question (item 5); the FY 2024-25
  exemption on the 12.5% gains first (item 6); the usual buckets from tax year 2026-27 (item 7). Item 4 stays with the
  tax adviser.
- **The slab rate** is the analyst's per person and year; the default is one named parameter while PD-07 is open.
- **Tests:** `tests/unit/tax/{rules,lots,rollup,repeat-evidence,statement-engine}.test.ts` and the known answers KA-1
  to KA-22 (`tests/fixtures/cg-known-answers.json`), to Rs 0.01.

### Added (new build, M7a tax engine, round 2: the holdings' tax, harvesting and the IRR reconciliation; not wired into the page yet)
- **`engine/tax/classify.ts` and `lots.ts`** (E-41, E-42): the live tax classification and FIFO lots (TA-03) ported on
  the I-21 table, at parity with the live on 10 synthetic books. Recorded corrections: the OD-16 trade kinds, and OD-15
  (one instrument over several holdings split by folio, else apportioned by units).
- **`engine/tax/holdings-rollup.ts` and `harvest.ts`** (E-43): the live roll-ups and per-client harvest, at parity with
  equal inputs. New-build rules: the exemption only when the amount already used is known (Q-52), otherwise "exemption
  not applied"; no slab default (PD-07, one named parameter). Hand-worked H-1 to H-6.
- **`engine/tax/realised-irr.ts` and `reconcile.ts`** (E-141): realised gains derived from the IRR file by FIFO (a gap
  is stated, never guessed), reconciled with the statement per scheme and financial year. The tolerance is the larger
  of the amount tolerance on the sale value and Rs 1 plus Rs 0.005 per statement row (MOD-04, 26 Nov 2026). Beyond it,
  a High result with both figures kept. The statement is the source of record for a year it covers.
- **After ARC-03's Gate B of aa67a45 (Q-49: a gap is named, never estimated):** until the owner rules how the IRR
  export writes transfer and bonus rows, a transfer out is not a sale and a sale reaching a transfer in, stock in,
  demerger in or bonus lot is a named gap (`transfer-row`, `bonus-row`); a holding with such a row is unreconciled
  (`transferRow`, `bonusRow`), never split; a sale of 0 is a gap (`sale-without-amount`; `noPxSell` on the holdings
  side); a holdings-ledger oversell is named on the record; a statement covering part of a client-year is PARTIAL; the
  harvest labels say what the figures leave out. Tests pin the units tolerance (0.0004 absorbed, 0.0006 a gap) and the
  reconcile tolerance's per-row part and its boundary. Parity ledger TX-06 to TX-12 and TXR-14 to TXR-18 (book
  `tax-gate-b`).
- **After the delta financial review (N-1 to N-5):** every sale after a transfer in, stock in or demerger in is
  `transfer-row` (the FIFO order is not known); a holdings transfer out keeps the FIFO split and is named on the record;
  a short-held derived loss of a scheme with a bonus row carries the TR-21 Warning `stripping-candidate`, computed
  normally; the holdings oversell is pinned at 0.0006 units; only derived sales make a statement year PARTIAL. No parity
  figure changed.
- **Tests:** `tests/unit/tax/{fifo-lots,holdings-rollup,harvest,realised-irr}.test.ts`,
  `tests/parity/tax.parity.test.ts` with its ledger, `tests/regression/ki-065-debt-mf-tax.test.ts`,
  `tests/integration/realised-gains-reconcile.test.ts`.

### Fixed (CR-0010 A3; not published until the owner says "publish")
- **The SWOT's international share no longer counts names that merely contain "us ".** "Plus" (the Income Plus Arbitrage
  funds of funds and others), Taurus, Abakkus, Focus, Marcellus, Citrus and Equirus are no longer international; "U.S." now is.
  Over 4,741 fund names: 278 → 117 (163 domestic names out, 2 genuine in, none genuine out). Patch
  `tools/patches/2026-11-22-intl-word-boundary.js`; test `tools/regression/CR0010-a3-intl-word-boundary.js`.

### Fixed (CR-0010 A5; not published until the owner says "publish")
- **The SWOT's international share no longer counts Indian companies held directly because their names say
  "International", "Global", "Overseas" or "World", and counts two overseas funds of funds on evidence.** A share whose
  STOCK_RET entry has an Indian company ISIN (INE..., IN9...) is domestic: over 10,439 company names held as direct
  equity, 360 → 63 (297 Indian companies out, none in; the overseas ETFs with INF ISINs stay). Baroda BNP Paribas Aqua
  FoF and ICICI Pru Strategic Metal and Energy Equity FoF (Regular, Direct) count: the vendor's Other Funds file shows
  97.59% and 99.42% overseas fund units; over 4,741 fund names 139 → 143. `index.html` MD5 `49207832…` → `2883FE7464AAC583AF6BBE2A41476300`
  on the branch; with LP-16 on main, `B7CA316F…` → `5B6776E8AFE2EFE94CF4DE93FA7C4D5A`.
  Patch `tools/patches/2026-11-25-a5-isin-domestic.js`; test `tools/regression/CR0010-a5-isin-domestic.js`.
  [CR-0010](docs/change-requests/CR-0010-other-funds-october.md).

### Fixed (CR-0010 A4; not published until the owner says "publish")
- **The SWOT's international share counts the overseas funds it missed** ("Intl.", Asian, Asia Pacific, ASEAN, Brazil,
  Europe, Hang Seng, NYSE FANG+, Emerging Markets, Off-shore) **and no longer counts "First Global", "SMC Global" or the
  "MSCI India Domestic & World Healthcare 45" index fund.** Over 4,741 fund names: 117 → 139 (27 in, 5 out, no genuine name
  out). A direct-equity holding keeps the A3 test, except an ETF held as a share, which takes the fund test. Patch `tools/patches/2026-11-24-intl-terms.js`; test
  `tools/regression/CR0010-a4-intl-terms.js`. [CR-0010](docs/change-requests/CR-0010-other-funds-october.md).

### Fixed (CR-0010 A2b; not published until the owner says "publish")
- **The AMC's own "The 30s Plan" / "The 40s Plan" spellings of Aditya Birla SL Retirement Fund** get their own fund's
  look-through and never Retirement Fund-50's returns: an ALIASES pin to their own hybrid entry plus exact-only (patch
  `tools/patches/2026-11-23-retirement-plan-pins.js`). Measured over every universe; nothing else moves.

### Fixed (LP-16, KI-051 P0; not published until the owner says "publish")
- **Six non-mutual-fund product types are their own product class, never a mutual fund** (the owner's labels, D-7): "GIFT City
  funds", "Offshore funds", "US-dollar bonds (through LRS)", "Fixed deposits", "REITs and InvITs", "Unlisted shares", read from the
  Product column without regard to letter case, by the rules in the new REFDATA key `PRODUCT_CLASS_RULES` (contract I-40; registered
  in `scripts/data-extract.ts` and `tools/check-invariants.js`; `data/refdata/PRODUCT_CLASS_RULES.json` generated). Such a holding
  no longer takes a mutual fund's, PMS's or AIF's look-through or returns, is never read as a listed stock, and is listed as
  excluded with its class instead of as unmatched; a share held directly (an unlisted share) keeps its zero fund fee on the Cost tab, its Direct Equity performance bucket and its IPS "Direct Unlisted investment" line and the SWOT's narrow name test for the international share. Every bond, NCD
  and debenture (rupee 54EC, tax-free, RBI and corporate NCDs included) takes "US-dollar bonds (through LRS)": the owner, 25 Nov
  2026, "No, keep as recorded"; the Taxation tab keeps its own tax classes. A product that also says ETF, MF or
  fund stays a mutual fund (OD-6); sovereign gold bonds and MLDs keep their old class until labelled. Patch
  `tools/patches/2026-11-25-lp16-product-classes.js`; test `tools/regression/LP16-KI051-product-classes.js`.

### Fixed (CR-0010 A2; not published until the owner says "publish")
- **Three holdings no longer take another fund's data.** Motilal Oswal Nasdaq 100 ETF no longer gets the Nifty 100 ETF's
  look-through (Indian large caps) or the Nasdaq 100 FOF's Direct-plan returns; Aditya Birla SL Global Emerging Opp Fund no
  longer gets Special Opportunities' (or the Arbitrage or Gilt Fund's) look-through; Aditya Birla SL Retirement Fund-40 and
  -30 (and "The 40s Plan") no longer show Retirement Fund-50's returns. Their own returns, Direct rows and look-through stay.
  These names now match only their own exact name (`EXACT_ONLY` in the engine; patch
  `tools/patches/2026-11-22-scoped-match-blocks.js`); measured over every universe, only wrong matches change, to none.
  Test `tools/regression/CR0010-a2-scoped-blocks.js`. [CR-0010](docs/change-requests/CR-0010-other-funds-october.md).

### Data (October 2026: 40 children's and retirement funds, CR-0010 A1; not published until the owner says "publish")
- **The 40 HYBRID_ANALYTICS look-throughs carried at 30 Sep 2026 now hold 31 Oct 2026 data**, from the vendor's "Other Funds
  Analytics" file through the monthly hybrid route (`buildtools/build_other_funds.js`, new; `build_refresh.js` exports
  `hybridFromAoa`, which `buildHybrid` now calls, output unchanged). Only those 40 keys change and their `vintage` tag goes; no
  other block or date changes. Known-answer check: the file's Sep-26 columns reproduce the embedded 30 Sep entries (debt
  40/40, equity 39/40, one vendor rename). `data/refdata/` regenerated. `index.html` MD5 `5995FA490D8043E51DA9E3CC5F45F621` →
  `27EF056BC1BEF56C12D4714642260A81` (data only, no code change). Test `tools/regression/CR0010-a1-other-funds-hybrid.js`.
  Log: [docs/refresh-log/2026-10.md](docs/refresh-log/2026-10.md), section 10; [CR-0010](docs/change-requests/CR-0010-other-funds-october.md).

### Data (October 2026 risk ratios, TA-10; not published until the owner says "publish")
- **MF_RISK refreshed to 31 Oct 2026, computed in-house** (PD-61) from the vendor NSE TRI export and the AMFI October NAVs;
  the last trading day is Fri 30 Oct 2026 (log section 9). 1,088 funds; risk ratios 966 → 981; 3Y rolling 433 → 439; 151
  flags. `DATA_DATES.risk` "30 Sep 2026" → "31 Oct 2026"; `data/refdata/` regenerated. `index.html` MD5
  `A6AD7B104521D0ABE95ADA61B61E615E` → `5995FA490D8043E51DA9E3CC5F45F621` (data only, no code change). Log:
  [docs/refresh-log/2026-10.md](docs/refresh-log/2026-10.md), section 9.

### Data (Market Update slides, TA-10 Step 3; not published until the owner says "publish")
- **The Market Update slides are the November 2026 Reckoner's pages 5 to 10 (October data), labelled "Nov 2026" (6).**
  They were rendered from the owner's PDF; the two new pager pages follow later. No REFDATA change. `index.html` MD5
  `5995FA490D8043E51DA9E3CC5F45F621` → `5A9D56DA43CE21F1BAB9DD65218AE346` (738,136 bytes smaller). Log:
  [docs/refresh-log/2026-10.md](docs/refresh-log/2026-10.md), section 4b.

### Data (October 2026 refresh, TA-10; not published until the owner says "publish")
- **Performance and analytics refreshed to the October 2026 files, labelled "31 Oct 2026"** (the owner's words: "Use the 2 Nov
  files", "Show 31 Oct"). The true price days are in the log only: the Regular and SIF monitors are as on Mon 2 Nov 2026 and
  the Direct monitor as on Fri 30 Oct 2026. MF_PERF 2,130 → 2,144, MF_PERF_DIRECT 1,765 → 1,775, SIF_PERF 30, BENCH_RET 108,
  EQUITY_ANALYTICS 1,144 → 1,161, HYBRID_ANALYTICS 243 → 244 (40 carried at 30 Sep 2026 vintage), DEBT_ANALYTICS 486 → 490,
  STOCK_INFO 8,684 → 8,695; `data/refdata/` regenerated. Risk stays 30 Sep 2026; PMS, AIF, fund ranks, fund managers, expense
  ratios, stock returns and the Market Update slides are unchanged. `index.html` MD5 `12B5E5727FCA01EF2EA162C59913F01D` →
  `A6AD7B104521D0ABE95ADA61B61E615E` (data only, no code change). Log: [docs/refresh-log/2026-10.md](docs/refresh-log/2026-10.md).
- **Pipeline:** `buildtools/build_refresh.js` carries a still-listed scheme's last look-through also in an analytics-only build,
  never carries a renamed scheme (15 "Zerodha" keys became "Zerodha CASE"), and counts a Regular key the monitors list only as
  its Direct plan as listed (17 retirement funds; without it 9 holdings matched a sibling fund). Test
  `tools/regression/TA10-analytics-carry-forward.js` (26 checks).
- **Test:** `tools/regression/KI-067-cvs-hybrid-split.js` takes its known answers from the embedded hybrid sleeve weights, so it
  follows each refresh (the 30 Sep audit figures stay in its header).

### Changed
- **The new app's layout (CR-0006, D-037, the owner's request of 24 Oct 2026): the nine section tabs run across the
  top** in the look of the owner's design reference, and each section uses the full page width. The black masthead
  with the gold rule carries the MF Screener link at its right; the preview banner stays first and in view on a wide
  screen; on a narrow screen nothing is pinned and the tab row scrolls sideways (which also fixes M1.2's QA note of
  a header covering a focused heading at 375 px). The tab row never wraps (one row from 1280 px; narrower, it scrolls
  sideways, bringing the current tab into view), and the app keeps a focused heading, the skip link's target and a
  section address opened directly below the pinned header, without moving the page when focus enters the header.
  A tab reached with the keyboard is brought fully into its row, the focused current tab shows a gold ring, and the
  skip link no longer scrolls the page. The headless browser spike now runs at 1440 x 900 and checks the layout at
  1440, 1366, 1280, 1024 and 375 px (99 of 99 pass). The `/next/` build: 46,905 bytes, SHA-256 `0407eb12…`
  (deterministic). `index.html` is unchanged (MD5 `911A04659CB34383E478416B54E9C306`).

### Added
- **Milestone M1.4 of the new build (CR-0006): the portfolio overview.** Section 1 reads a base file through its
  Upload, Validate, Preview and Review stages, and section 2 shows the headline figures, the allocations and the pies;
  the overview deck (slide C-08) and the overview workbook download from it. Every number on screen, slide and sheet
  is a figure of one view-model (D-038, D-039). The `/next/` build, after round 3: 2,003,039 bytes, SHA-256
  `b5756412…` (deterministic, build id `2418a5b671cd7622`), with the four vendored libraries inlined.
  M1.4 leaves `index.html` unchanged (MD5 `12B5E5727FCA01EF2EA162C59913F01D`, main after PR #16); the libraries were vendored
  from `911A04659CB34383E478416B54E9C306`. CLAUDE.md keeps one Office rule text (rule 10); the new-build paragraph
  points to it.
  - Platform (D-038). Chart.js 4.4.0, chartjs-plugin-datalabels 2.2.0, SheetJS CE 0.18.5 and PptxGenJS 3.12.0 are
    vendored byte for byte from `index.html` (`scripts/vendor-extract.mjs`, `--check` in CI); licence texts are in
    `app/vendor/licences/`. The build accepts vendored files under the HTML parsing rule and the jszip alias, and
    writes `buildId` and each library's SHA-256 in build-info. `check-next` adds pinned per-library allowances, the
    OOXML namespace names, a licence-URL rule and the pure-layer globals rule (U-53). New
    `app/src/services/download.ts`: CSP-safe Blob downloads, the object URL revoked after 30 s. The built-in logos are
    extracted to `app/src/config/brand-logos.json`. The browser spike drives the keys through a CDP helper
    (`tests/browser/lib/cdp.mjs`): R8's gates (a real Shift+Tab walk, focus-ring contrast, controls scrolled clear of
    the pinned header, section 1's file and date inputs included) and the four-library page from disk and served,
    whose Blob downloads save the page's bytes with no request: 141 of 141.
  - Engine. The KI-147 money-column rule: there is no fallback for text that is not an amount (the owner's answer of
    24 Oct 2026); a blank or placeholder Crore cell takes the Lakh value with a notice, and Crore and Lakh amounts more
    than 0.005 Cr apart are warned. `computeReview` gives totals over included holdings (gain is CMV minus invested
    over the holdings with an invested value), the asset allocation in one order with Unknown last, liquidity by the
    legacy rule, client and distributor matrices with "not given" columns, reconciliation, the export gate, the audit
    log and the review fingerprint. Tests: the overview variants of the synthetic books, the hand-worked
    `OVERVIEW_ANSWERS`, and the aggregation parity ledger AG-01 to AG-14 with no regression.
  - Section 1, Uploads and inputs: the base file through its stages, with an import report (the sheet and header row
    used, the sheets tried, the money unit, the counts, the skipped rows by reason, the excluded holdings by name, the
    XIRR question with one-click answers, and "Instrument matching arrives in M2"); the as-on date (never a fallback,
    KI-087); the family and client labels; the logo (built in or uploaded, kept in this browser); "Disclaimer in use"
    (not available in supplied data until M11); a basic validation panel with Acknowledge on High results; and the
    source register.
  - Section 2, Portfolio overview: headline figures, the asset and product allocation table, the asset class and
    liquidity pies, the client and distributor allocation (hidden behind one line for a single client or
    distributor, OD-21), the notes, and the downloads, disabled with the gate's reasons until the review may be
    exported. One formatter (`views/format.ts`) and one overview view-model (`views/overview.ts`) serve the screen,
    the slide and the workbook; chart colours are fixed by category name (KI-150).
  - The look of the owner's design reference (D-037, R4): a review bar under the tabs (logo, family label, as-on
    date), bordered groups with a sand header band, dashed upload slots, stage pills, status chips, ledger KPI tiles,
    and black-header tables that scroll inside their own box on a phone; the tab row's scrollbar is slim and keeps a
    focused tab's ring clear. `tokens.json` gains the deck design system tokens and the status colours.
  - The overview deck: slide C-08 Asset Allocation with three KPIs (Invested Value, Current Market Value, Unrealised
    Gain/Loss, OD-18), the asset and product table over continuation pages with the header and the Grand Total on
    every page, and the asset class and liquidity pies with colours fixed by category name, labels to one decimal and
    no label under 2%. Cambria throughout; the preview marker in the footer band of a preview build; native, editable
    charts with their workbooks; the same view-model and clock give byte-identical files.
  - The overview workbook, written by an in-house deterministic STORE zip and SpreadsheetML writer
    (`app/src/exports/xlsx`, D-038 amends A3) with a typed formula builder: Read Me and Controls, Source Register,
    Holdings (as loaded), Portfolio Overview, Client and Distributor Allocation (only for two or more, OD-21), Audit
    Log and a hidden `_manifest`. Every aggregate is a SUMIFS over the holdings by generated keys, cached at the
    view-model figure; a missing figure is a blank cell with its status. An independent formula evaluator checks every
    formula in the tests. Spike gate R1 passed in Excel on 27 Oct 2026, so the ExcelJS fallback (Q-13) is not needed;
    the Office acceptance scripts are `npm run accept:office` (local only).
  - Integration: `app/src/ui/wiring.ts` joins the reader, the engine and both exporters to the page;
    `tests/helpers/node-wiring.ts` builds the same wiring in Node; `tests/integration/overview.test.ts`,
    `cross-output.test.ts` (one figure, one text on screen, slide and sheet) and `labels.test.ts` (labels in every
    output, never in the audit; the family switch leaves nothing behind).
  - Fixed in the new app (the legacy page is unchanged, D-028): KI-007, KI-020, KI-021, KI-071, KI-078, KI-084,
    KI-087, KI-089, KI-091, KI-092, KI-093, KI-094, KI-147 and, in the second fix round, KI-148. Filed for the legacy
    page: KI-150 (PptxGenJS random pie colours). KI-151 is the new app's guard against labels such as "constructor"
    (groups in Maps, pinned by a 7 by 5 grid); the live page's defect is KI-183 (Workstream A).
  - **Fix round, 27 Oct 2026** (CR-0006; the lead's decisions after the browser QA and the financial, Office and
    security reviews; D-039 points 1 to 15, D-037 point 1 amended, D-038's counts):
    - Numbers and Excel. Display rounding agrees with Excel (half up on the 15-significant-digit decimal; 0.145 shows
      0.15, family-a's Hybrid absolute return 35.68%). The KI-147 notes count the holdings whose figure changes, name
      the file's column and never come from the file's gain or loss, which only reaches the import report and the
      Audit Log. Labels with an en or em dash no longer break the workbook (the raw label is the join key). Client
      and distributor letter case is kept, as in the legacy, with a Warning for labels that differ only in case.
      Workbook money is in Indian grouping. The pie label threshold applies to the displayed share. The share row of
      the client and distributor sheets sits outside the filter and the red. The source register records the Review
      stage. The Exclusion Reason follows the market value's status. The partial invested note counts holdings when
      the share is meaningless. The Office scripts' quit and stop rules of this round were replaced in the
      second fix round by the owner's rule of 2 Nov 2026 (below);
      the Office acceptance adds syn-negative-gain (red at I2), the date
      format at R2, a Lakh book above 1,00,000 L and Excel's `Range.Text` of every figure compared with the screen.
      `npm run accept:office --full` passed on the FC branch: 6 workbooks and 6 decks.
    - Sections 1 and 2. The review bar stays in view when a section opens from its tab. Pie labels no longer collide
      with the legend or get cut off at the canvas edge, and the percent alone shows on a narrow canvas. A one-slice
      pie shows no label or radius line. The source register and the stage strip agree (Preview before Accept).
      Keyboard focus is kept after every action. A file with no holding is refused, and refusals read as plain
      sentences; an internal error reads "could not be reviewed", never "unreadable". A missing date is the dash
      alone with a footnote. The import report shows the full SHA-256.
    - Slide C-08. The pie labels sit on two lines, the category then the percent, in a text body that never wraps,
      so PowerPoint no longer breaks a label inside a word ("Commodi / ty 3.9%"). A pie of one slice has no label and
      no outline. The footnote states the excluded holdings once, in the view-model's words. A chart not drawn names
      its status in words ("Chart not drawn: not applicable.").
    - Tests: the M1.4 cross-unit tests. `tests/integration/upload.test.ts` (U-04): the upload limits at and one past
      20 MB, 40 sheets and 400,000 cells on a sheet; unreadable files; a refused file builds no review; re-picking the
      same file (KI-089). `tests/integration/as-on-change.test.ts` (U-05): a changed date recomputes the review id,
      the as-on note and the Read Me and keeps labels and figures; a cleared date is Blocking with no fallback
      (KI-087). `tests/workflows/w-01-load-family.test.ts` (W-1). `tests/acceptance/ac-01-standard-review.test.ts`
      (AC-01): family-a and its Lakh and rupee variants against sums of the file's own money column; deck and
      workbook equal to the screen; one display unit; house style D-029. New browser check
      `tests/browser/overview.cdp.mjs` (112 of 112, served and from disk); the spike now 149 of 149. The suite: 837
      tests under IST and under UTC. The parity matrix has 49 rows in progress (AC-01 and W-1 added).
  - **Second fix round, integrated 2 Nov 2026** (CR-0006; the lead's decisions N1 to N19 of 27 Oct 2026 and the
    owner's Office rule of 2 Nov 2026; D-039 points 16 to 20, D-037 point 1 reworded):
    - Reader and parity. The base-file reader skips rows named Total or Grand Total and dates merged folios by their
      earliest purchase date, as the live page does (D-041 points 2 and 3; KI-148 fixed in the new app). A negative
      market value is warned, and the overview notes the pie slices and liquidity lines left out at a market value
      of 0 or less. A joint-holder label in another letter case is reported, not linked. The parity re-run against
      the live page after fix batch 4 retires AG-01, AG-02, AG-05, AG-06 and AG-08 and rewords AG-04, AG-09, AG-13
      and AG-14 (KI-147 now differs from the live page by design). A 7 by 5 grid of label fields and
      Object.prototype names pins the KI-151 guard. Tests no longer pin the live page's MD5 (N4).
    - Workbook. The "Share of family (%)" row sits one blank row below the Grand Total, so Excel no longer takes it
      into the Client and Distributor Allocation filter (N7). Money and units read in Indian grouping at the
      rounding edge ("1,00,000.00", never "100,000.00" or "100,00,000.00"), and percents of 1,000 or more read as on
      screen ("1,900.00%") (N8, N9).
    - Sections 1 and 2, and slide C-08. Client and distributor column headers show the labels as the file spells
      them; the group notes count named clients and put the rest in words ("2 clients, and 2 holdings with no
      client"); an empty liquidity table is a sentence; the review bar never names a refused file ("Base file
      refused") (N12). From 5 categories the C-08 pie leaves 26 pt above its two-row legend, so a label at 6
      o'clock no longer sits on the legend (N13). The deck post-processing replaces with functions, so labels
      holding $ patterns are written as they read (N14). The browser checks retry the DevToolsActivePort read on
      EBUSY, EPERM and ENOENT, and pin the review-bar gap at 8 to 20 px.
    - Office acceptance under the owner's rule (K1). The scripts attach only to an Excel or PowerPoint already
      running, open only their own synthetic file read-only without a window, change no application option, close
      only that file and never quit, stop or kill Office; with no instance running the result is NOT RUN with the
      paths of the files for the owner to open, never a pass, and the damaged-file negative controls are never run
      against the owner's Office. Excel hides its own workbook window at once after the open, so frozen panes are
      checked in the file only. After the first TIMEOUT of an application no later case of it is started (NOT RUN,
      "not attempted: Office did not answer"), and the Excel edit check runs only in manual calculation (in automatic
      calculation, Excel's default, it is reported "not checked in Excel", never as a pass). The run builds 8
      workbooks and 10 decks (the six-class decks syn-pie6-reits and syn-pie6-hybrid, and the cases syn-six-classes
      and syn-big-return). On 2 Nov 2026 the run was NOT RUN for all 18 cases (Office was not running, and the
      session's execution policy refuses scripts; the runner never overrides it).
    - Tests: 1,012 of 1,012 under IST and under UTC with node_modules, 948 of 948 without (the four "(needs npm
      ci)" suites skipped); the spike 149 of 149 and overview.cdp 124 of 124.
  - **Round 3, 2 Nov 2026** (CR-0006; QA passed and the financial-domain reviewer approved `5a4d4c0`, naming D-039
    point 13; the owner accepted the half-way rounding for the new app, PD-48):
    - The Office runner (the security gate's F-1). On Windows, Node keeps the processes it spawns in a job object
      that ends them when Node exits, so a script abandoned at a TIMEOUT was ended with the run and could leave its
      synthetic workbook open, hidden, in the owner's Excel. `run-acceptance.ts` now spawns, not detached, only a
      PowerShell wrapper passed as `-EncodedCommand`, which starts the script with `Start-Process` (hidden, its
      output and errors redirected to two logs), waits for it and passes its exit code through. The script is
      outside Node's job, so it runs on to its own deadline and closes its file; nothing kills anything. No
      execution policy argument: a refusal is NOT RUN with its reason, read from both logs. Proven with a sleep
      child outside the suite and outside Office (abandoned after 2 s, it outlived Node and wrote its marker file).
    - Section 1 (QA's D1). A file the browser cannot read (gone from the disk) is refused ("Refused: the file
      could not be read as an Excel workbook.", the review bar "Base file refused") and clears the previous
      review, as a new pick does; it used to leave the old review on screen with an unhandled error. The logo
      picker says "The logo file could not be read: choose it again."
    - Records: KI-190 (badly grouped text reads as an amount), KI-191 ("Grand-Total" read as a holding with no
      result) and KI-192 (pies drawn with a negative total market value) are filed for a follow-up; D-039 point
      13 records the owner's acceptance (PD-48).
    - Tests: 1,017 of 1,017 under IST and under UTC with node_modules, 953 of 953 without (the four "(needs npm
      ci)" suites skipped); the spike 149 of 149 and overview.cdp 128 of 128.
  - **Rule 10 as amended, 9 Nov 2026:** the Office scripts read no name or path of a document they did not open, so
    the Excel script no longer remembers or re-activates the owner's workbook and window and no longer scans Excel's
    repair logs in the temporary folder, and a static guard in `tests/exports/xlsx/office-scripts.test.ts` pins it
    (`docs/TESTING.md` section 6.1, point 9).
- **The capital-gains upload design for M7 (CR-0006, D-036, amending D-032).** Documents only; no code, `/next/` and
  `index.html` unchanged. The upload accepts the wealth platform's "Capital Gain Report" export as produced (columns
  by header name, PAN removed at read time, folio parsed from the instrument name, totals row reconciled, footer text
  never kept, exactly repeated rows put to the analyst), with a blank template of the same headers for other sources;
  lots are classed (non-taxable or taxable consolidation, grandfathered, indexed cost shown, standard, other) and indicative tax is computed per person and
  financial year from the dated tax-rule table v1 (§10, approved by the financial-domain reviewer on 27 Oct 2026), with the slab rate, surcharge rate and regime the analyst enters per person and year.
  Revised on 27 Oct 2026 after a financial, a completeness and a security review (the design's §10.11: decision ids
  TR-n, the rule key with the listed flag and sub-type, the category map, the merger date gates, one repeats answer
  per sale event, the footer and totals rules, set-off and exemption order, the validation ids, the known answers and
  the tests), and again the same day after the financial and completeness re-reviews (long-term losses set off before
  short-term losses, successor lots after a taxable merger, the Sectoral and Thematic default flagged, funds of funds
  never equity-oriented on the statement's Equity label, the valid rule keys, known answers KA-18 and KA-19, and the
  lead's two defaults put to the owner), a third time after their approval reviews (the old-law NE-LT-1 choice
  made per lot before set-off, with known answer KA-20; a person-year with lots not computed shown as PARTIAL
  COVERAGE, known answer KA-21; the analyst's class on a fund of funds; the successor re-base formula; each fixture's
  analyst inputs recorded), and a fourth time after the second approval reviews (no claim that the per-lot NE-LT-1
  choice is the lower, with the year's-total figure shown beside it, known answer KA-22; the 90/90 class per year).
  Approved by the financial-domain reviewer on 27 Oct 2026. Design: `docs/new-build/capital-gains-upload.md`, with its synthetic fixture generator;
  `docs/DATA_DICTIONARY.md` v0.4 (§3, §5.5, §5.17, §6, §7, §8), PRD 0.5 (R-IN-6, R-TX-3), parity rows E-141, E-150 to
  E-156, U-71, U-72 and BR-3.1 (385 rows), the test plan's capital-gains fixtures, cases and test rows (§4, §5.6,
  AC-20), the roadmap's M7 scope and acceptance, D-036.
- **Milestone M1.3 of the new build (CR-0006): the shared model, the base-file reader, the reference data and the
  parity ledger.** No page uses them yet: the `/next/` shell builds to the same bytes (42,280 bytes, SHA-256
  `e74e8a07…`). `index.html` is unchanged (MD5 `911A04659CB34383E478416B54E9C306`).
  - The shared model (`app/src/model/`, erasable TypeScript, types and constants only): the missing-data statuses and
    `Value<T>`, identifiers, source files and import records, holdings, clients, accounts, folios and ownership,
    validation results and analyst questions, audit entries (`docs/DATA_DICTIONARY.md` v0.3).
  - The workbook reader (`app/src/ingest/workbook.ts`: raw Excel serials, number formats kept, formulas with their
    cached values) and the base-file reader (`app/src/ingest/base-file.ts`): the header searched over 20 rows and
    every sheet, with a report of the rows skipped (KI-074); money in Crore from the Crore, Lakh or rupee column;
    XIRR as percent numbers, the analyst asked when a column could hold fractions (OD-3); a holding without a market
    value excluded and listed (OD-8); a blank Asset Name unknown, never Equity (OD-7), and REITs/InvITs the fifth
    class; text that is not a number or a date marked INVALID SOURCE DATA; duplicate folios merged with no partial
    totals (KI-007, KI-113), each gap named in `Holding.mergeGaps`. Helpers in `app/src/engine/`: dates without time
    zones, units, asset classes, identifiers, ownership.
  - `data/refdata/`: the 20 reference blocks of `index.html` as JSON with `VINTAGE.json`, written by
    `scripts/data-extract.ts` and checked equal to the page (D-035); `FUND_RANKS` reduced to AMFI scheme codes
    (D-026); `MF_BENCHMARKS` recorded as class C until its source is confirmed. The generated block files are exempt
    from the private deny-list as `index.html` is, each by its exact path, pinned by a test.
  - Tests run from source by Node's type stripping, under IST and UTC: unit tests against answers worked out by
    hand, a time-zone test, and the parity suite: the new reader against the legacy `parseBaseRows` on 18 synthetic
    books (generated by `tests/fixtures/make-books.ts`, never committed), every difference classified in
    `tests/parity/base-file-ledger.json` (BF-01 to BF-26), and the reference data deep-equal to the embedded blocks.
    `scripts/validation/traceability.mjs` checks that every test names the parity-matrix rows it covers.
  - The financial review and its re-review: the asset class compared exactly with the legacy label, which exposed
    "EQUITY" beside "Equity" (BF-26); the owner's open questions in `DATA_DICTIONARY.md` §8.
  - CI job `next`: the tests run `"tests/**/*.test.mjs"` and `"tests/**/*.test.ts"` in IST and UTC, then the
    traceability report and `node scripts/data-extract.ts --check`, before the release check.
  - Integration with M1.2 (`feat/m1-3-int`): the type check covers `app/src/model`, `ingest`, `engine` and `views`
    (one type-only fix); `package.json` sets `"type": "module"`, and `tools/package.json` and
    `buildtools/package.json` keep the legacy tooling CommonJS; `engines` asks for Node 24.2 or later; M1.2's tests
    carry their `// covers:` headers.
- **Milestone M1.2 of the new build (CR-0006): the toolchain, the one-file build and the nine-section shell, previewed
  at `/next/`.** The first application code. `index.html` is unchanged (MD5 `911A04659CB34383E478416B54E9C306`).
  - Pinned npm tooling (D-025, D-034): esbuild 0.28.2, TypeScript 7.0.2 (type check only, erasable syntax) and
    Preact 10.29.8, all `devDependencies` at exact versions with a committed `package-lock.json`; `.npmrc` disables
    install scripts and the audit and fund calls; `npm ci` only.
  - `scripts/build.mjs`: one offline file, `app/dist/index.html` (git-ignored), with a CSP meta tag first in `<head>`
    that allows the inline script and style by SHA-256 and sets `connect-src 'none'`; deterministic; the navigation and
    the single MF Screener link (D-027) written as static HTML; vendored libraries (none yet) inlined only when
    imported as `vendor:<name>` and checked against `app/vendor/MANIFEST.json`. Built on 23 Oct 2026: 42,280 bytes,
    SHA-256 `e74e8a07ca1008152a2429439c9677ff3d00b96ed39e75d9723ca7b60b63a3bb`.
  - `scripts/validation/check-next.mjs`: the built page's invariants (CSP, no network API, no remote URL but the
    Screener link in its exact form, the "Preview, not for client use" banner, no en or em dash in static text, clean
    bytes, size budget), a scan of `app/src` for DOM sinks and network APIs, and with `--rebuild` a byte-identical
    rebuild. `scripts/serve.mjs` serves the legacy page at `/` and the new app at `/next/` on 127.0.0.1:8100.
  - The shell (`app/src`): the nine sections of the PRD as empty states saying what arrives in which milestone, the MF
    Screener data pack slot in section 1 (M10), hash navigation, the house palette and Cambria.
  - Tests in `tests/next/` (build determinism, the vendored-library mechanism, every check-next rule against a planted
    violation, the shell, the Pages workflow) and the browser spike `tests/browser/next-spike.mjs` (headless Edge and
    Chrome, from disk and served: the CSP runs the page and blocks a wrong hash and a `fetch`, one request only,
    keyboard and mouse navigation, IndexedDB kept across a reload and a restart): 49 of 49 in Edge 155 and Chrome 155.
  - QA defect D1, fixed before the merge: Enter or a click on the link of the section already on screen, or after the
    skip link, left keyboard focus on the page; every activation of a section link now moves focus to the section's
    heading, and each link's accessible name reads "1 Uploads and inputs" (it read "1Uploads and inputs").
  - CI job `next`: after the privacy scan, the docs links and the monthly PRD check, `npm ci`, the type check, the
    build and `check-next.mjs --rebuild`, then the tests in IST and UTC and, last, the release check.
  - Pages (`pages.yml`): `/next/` publishes the new app beside the legacy page (D-024). The legacy gates stay
    blocking, but a failure to install, build or check the new app never blocks the legacy page: `/next/` then shows
    a short static notice and the log a warning (D-034, replacing M1.2's "fix forward" note).
  - `docs/new-build/toolchain.md`, the M1.2 record: packages, commands, the build, the invariants, the spike results
    and the browser QA steps.
- **The rest of milestone M1.1 of the new build (CR-0006): the release checks, the folder skeleton and the living
  architecture.** `index.html` is unchanged (MD5 `911A04659CB34383E478416B54E9C306`).
  - `scripts/validation/release-check.mjs` (BR-1.1), read-only: the state a release of the legacy page or of `/next/`
    must be in before its merge. It checks the recorded remote (no token in its URLs), the default branch, a named
    branch other than `main`, a clean working tree, the commits ahead of and behind `origin/main` (conventional
    prefixes), no local or generated file in the change, `index.html` changed only with a patch script in
    `tools/patches/` or on a `data/` refresh branch (`--expect-md5` pins it), `CHANGELOG.md` and `PROJECT_STATE.md`
    changed with the release, and the commit identity setting; `--after-push` checks the remote's copy of the branch
    (`git ls-remote`) and `--ci` reads the branch names from GitHub. It prints the change by area and
    `git diff --stat`, the report attached to the pull request.
  - `scripts/validation/monthly-prd-check.mjs` (Q-76; AC-23 from M14): each
    `docs/monthly-prds/YYYY-MM-Portfolio-Review-PRD.md` has its month in the file name and title, the nine sections A
    to I of `TEMPLATE.md` in order and none empty, no template placeholder left, working links and no privacy or
    deny-list hit, and `docs/HANDOVER.md` was refreshed in the same cycle.
  - Tests in `tests/validation/` (throwaway git projects with a bare remote; a synthetic monthly PRD fixture). The CI
    job `next` gains two steps: the monthly PRD check and, last, the release check in its CI form, after fetching
    `main` (the checkout is shallow). The `checks` job is unchanged.
  - The folder skeleton, READMEs only: `app/` (code from M1.2), `data/` (M1.3), `product_bank/` (M11) and
    `monthly_updates/` (the `YYYY-MM` layout and the drop rules), with
    `monthly_updates/_policy/publication-classes.json`: the publication classes of D-023 and D-026 by role (every
    Accord file and Centricity material class P; client data and the MF Screener data pack class N, never
    committed), pinned by a test to the decisions and to the pre-push scan's month-folder pattern and size limit.
  - `docs/ARCHITECTURE.md` is now the new application's living architecture, condensed from
    `docs/new-build/03-architecture.md` (kept as the dated Phase 0 record) with the same section numbers; field and
    calculation definitions stay in `DATA_DICTIONARY.md`.
  - KNOWN_ISSUES: KI-129 to KI-139, the Phase 0 audit's N-1 to N-10 and the Holdings download-bar finding U-23, each
    re-checked on `main` at `2a65a62` before it was filed. KI-135 is the same defect as KI-126 and is tracked there;
    KI-138 (former fund-house names not aliased) was already fixed by fix batch 2a (OD-32) and is filed as fixed.
- **The owner's answers to the new-build decisions (22 Oct 2026), milestone M1.1.** Documentation and one test;
  `index.html` is unchanged.
  - DECISIONS D-024 to D-033: the `/next/` preview and no client use of its exports (D-024); npm for build tooling
    (D-025); data classes, with every Accord file publishable (the owner confirmed that the licence covers all Accord
    files), MF Screener scores and ranks never in a public page and the pack uploaded by the owner into a section 1
    slot and kept in the browser until a newer pack (D-026); the MF Screener link (D-027); the live
    page's fix policy (D-028); missing values keep the dash, sentences never use one (D-029); thresholds approved with
    a fund pair overlapping from 35% (D-030); borders and the Actionables tan (D-031); capital-gains statements in our
    own template (D-032); full charge of GitHub and the dashboard, no branch ruleset (D-033). D-023 gains an addendum:
    the five Index TRI files are its index data.
  - `docs/MONTHLY_UPDATE_GUIDE.md`: "Files the owner supplies each month", the single tracked list (who sends each
    file, when, where it goes, public or private, what it feeds), with the new build's additions; MONTHLY_REFRESH and
    the docs index point to it.
  - A privacy-scan test pinning the deny-list exemption to `index.html` alone, with the generic rules still applied
    to it.
- **Phase 0 of the new build (CR-0006), recorded in milestone M1.1.** Documentation only; `index.html` is unchanged.
  - `docs/new-build/`: the Phase 0 deliverables of 21 Oct 2026, revised on 22 Oct 2026 (legacy system audit,
    capability inventory, architecture, reuse and migration plan, feature-parity matrix, data-source inventory,
    implementation roadmap, regression test plan, repository and docs structure, observation rule bank, deck design
    system, open questions, and the ten decisions still open with the owner, ND-1 to ND-10), beside the owner's
    brief; a `README.md` that indexes them and says which living document owns each fact.
  - `docs/new-build/inputs/`: the eight investigator files in their public-safe form.
  - Living documents: `docs/PRD.md` (the PRD, draft 0.3 for the owner's review), `docs/DATA_DICTIONARY.md` (v0: the
    new data model's entities, fields, metric paths, statuses, units and calculation definitions),
    `docs/MONTHLY_UPDATE_GUIDE.md` (the planned monthly flow; today's process stays `docs/MONTHLY_REFRESH.md`), and
    `docs/monthly-prds/` (the README and the sections A to I template for the monthly PRD, from the 2026-10 cycle).
  - Every new file passed the privacy scan with the private deny-list and the docs link check.
- **Safety tooling for the new build (CR-0006, milestone M1.1)**, Node 24 built-ins only, described in
  `docs/new-build/safety-tooling.md`. `index.html` is unchanged.
  - `scripts/validation/privacy-scan.mjs`: scans files, or only the lines a change adds (`--staged`,
    `--diff <base>`), for e-mail addresses, PAN patterns, tokens, private keys, passwords, local user paths,
    OneDrive organisation paths and personal GitHub account URLs, with folio-like digit runs as warnings; a
    public allow-list (`privacy-allowlist.json`) and an optional private deny-list of names named by
    `PRD_PRIVACY_DENYLIST`, kept outside the repository.
  - `scripts/validation/docs-links.mjs`: every relative link and anchor in the root and `docs/` Markdown resolves.
  - `scripts/validation/prepush-scan.mjs` and the hook `scripts/hooks/pre-push` (enable with
    `git config core.hooksPath scripts/hooks`): privacy on every added line, commit message and identity of
    the commits to be pushed, no file over 50 MB, no new binary or data file outside `monthly_updates/YYYY-MM/`.
  - Tests in `tests/validation/` (`node --test "tests/**/*.test.mjs"`), and a CI job `next` that runs the privacy
    scan of the documentation, the link check and the tests in IST and UTC. The `checks` job is unchanged.
- **The full audit of 19 Oct 2026** (CR-0005), under `docs/audits/`:
  - the issue register, with 67 issues, their evidence and fix approach;
  - the owner-decision sheet, with 25 questions and a recommendation for each.
- KNOWN_ISSUES: KI-047 to KI-098, the 52 new issues from the audit. Status updates for KI-006, KI-007 and KI-044
  (no longer reproduces), and for KI-045 (contradicted in part).
- Change requests CR-0004 (the second export request) and CR-0005 (audit, fixes and redesign).

### Changed
- **New build records for M1.3:** DECISIONS D-035 (the reference data in the repository: extracted from
  `index.html` and checked equal, fund ranks reduced to scheme codes, the deny-list exemption of the generated
  files, the classes of `MF_RISK`, `PMS_PERF`, `AIF_PERF` and `MF_BENCHMARKS`; the base-file ledger's corrections
  BF-01 to BF-25 except BF-19 accepted, BF-18 as KI-113 extended to units, BF-19 and BF-26 waiting for the owner);
  KNOWN_ISSUES KI-140 to KI-147 (the legacy page's base-file reading defects that the parity work exposed and their
  IPS consequence, live-page data fixes for a later legacy batch under D-028; KI-147 the new reader's money-column
  fallback, for M1.4); CLAUDE.md (M1.3, the generated reference data, the parity ledgers and `// covers:` lines, the
  repository layout); the living architecture (status, §5 layout, §18 commands and CI, §21); HANDOVER (refreshed
  for M1.3), PROJECT_STATE, CR-0006, the PRD's §13 status, DATA_DICTIONARY §8, the safety-tooling note (the
  exemption confirmed; the CI job's M1.3 steps), `app/README.md`, `data/README.md`, `data/refdata/README.md`, the
  root README, MONTHLY_REFRESH (Step 8 regenerates `data/refdata/` after a splice), the test plan's ledger file
  names and the roadmap (the M1.4 items carried from M1.3).
- **New build records for M1.2:** DECISIONS D-034 (the toolchain, the one-file build, static navigation, and the
  preview never blocking the legacy page); CLAUDE.md (Pages publishes `index.html` and `/next/`, the repository
  layout, and the new app's working rules: `npm ci`, the type check, the build, `check-next.mjs`, no network API, no
  `innerHTML` or `eval` in `app/src`, the single Screener link, vendored libraries only through `vendor:<name>` with a
  SHA-256 in `app/vendor/MANIFEST.json`, `serve.mjs`); the living architecture (what M1.2 built, §5, §17, §18,
  §22); DEPLOYMENT (the fallback notice); the root README (the two applications during the parallel run and how to
  run both, the last M1.1 item); HANDOVER (refreshed for M1.2), PROJECT_STATE, CR-0006, the PRD's §13 status,
  `app/README.md`, TESTING and the safety-tooling notes; the `security-release-reviewer` agent's Pages check.
- **The legacy architecture moved to `docs/legacy/ARCHITECTURE.md` (M1.1)**, a pure rename in a commit of its own so
  that `git log --follow` keeps its history. Every link follows it: `docs/README.md`, the PRD, DATA_DICTIONARY,
  MONTHLY_UPDATE_GUIDE, REPLICATION_REPORT, `docs/new-build/README.md`, CLAUDE.md (conventions and repository
  layout), HANDOVER (reading order) and three project agents (`dashboard-archaeologist`, `financial-domain-reviewer`
  and `implementation-engineer`; the pointer only).
- **`CHANGELOG.md` stays at the repository root**, rather than moving to `docs/CHANGELOG.md` as
  `docs/new-build/09-repository-and-docs-structure.md` §6 planned (the lead's decision, 22 Oct 2026).
- **New build records at the end of M1.1:** CLAUDE.md (the new architecture in the "New build" list, the release
  check before a merge, the monthly PRD check, the Screener pack kept in the browser until a newer one (D-026), the
  new folders in the repository layout), HANDOVER (refreshed 23 Oct 2026: status, reading order, git state),
  PROJECT_STATE (M1.1 complete once this branch merges, M1.2 and M1.3 next), CR-0006 (Changes, and what is left of
  M1.1), the PRD's §13 status, the root README's folder table, `docs/README.md`, TESTING (the two checks and their
  tests), the safety-tooling notes and the monthly PRD README.
- **New build documents updated for the owner's answers (22 Oct 2026):** the architecture (the Screener pack slot and
  browser store, §6.9; the capital-gains template, §6.10; the dash rule; §21 now a record), the rule bank (35% pair
  threshold, approved table, lint), the deck design system (dash marker, heat bands at 35% and 50%, D-031 tokens), the
  roadmap (M1.2 can start; M7, M10, M11 and the "what waits" table), the test plan (new section 5.6, AC-16, AC-18,
  AC-22, CI gates), the parity matrix, the data-source inventory, the reuse plan, the open questions (eleven questions
  answered; a third change log) and the owner decisions (answers added). PRD 0.4, DATA_DICTIONARY v0.1 (stored
  Screener pack §5.16, capital-gains template §5.17), CR-0006 (Phase 0 done, M1.1 ready for its PR), PROJECT_STATE,
  HANDOVER, DEPLOYMENT (no ruleset; `/next/` from M1.2) and the safety-tooling notes. "n.a." is no longer proposed
  anywhere. The new app takes only scheme codes from the Fund Ranks workbook; the legacy `FUND_RANKS` block (fund
  ranks issued 15 Aug 2026) is an open item in PROJECT_STATE.
- **New build records (M1.1):** HANDOVER (a "last refreshed" date, the new-build reading order, the monthly PRD duty,
  a git-state section), PROJECT_STATE (Phase 0 delivered, M1.1 in progress, new blockers and next steps), CR-0006
  (Phase 0 done; changes so far), `docs/README.md` (the new documents) and CLAUDE.md (a short "New build" section
  pointing to them).
- **Privacy fixes found by the new scan:** the previous owner's personal GitHub account address (DECISIONS D-002,
  DEPLOYMENT, REPLICATION_REPORT), their local user name in two paths (previous-owner handover) and the
  organisation's OneDrive folder name (previous-owner knowledge dump) are replaced by descriptions or placeholders.
  Earlier commits still hold them; history is not rewritten.
- **CR-0006, the new build:** the owner's brief of 21 Oct 2026 (sanitised copy in `docs/new-build/00-owner-brief.md`).
- **D-023 (22 Oct 2026):** the vendor licence allows publishing every Accord file (the monitor files first; the owner
  confirmed later the same day that the licence covers all Accord files), which closes the open question under
  D-008. Drawdown comparisons use index data. Portfolio 3Y and 5Y returns are the weighted average of the holdings'
  returns, with missing returns left out and footnoted. Direct-equity returns follow the owner's stock price
  calculator. CLAUDE.md, MONTHLY_REFRESH, DEPLOYMENT and `.gitignore` comments updated; the licence blocker removed
  from PROJECT_STATE.
- **Owner decisions OD-29 to OD-36 accepted (D-022, 21 Oct 2026).** OD-32 (renamed fund houses as aliases) and
  OD-34 ("AMC not given" for a blank AMC) are to be built; OD-35 comes with OD-19.
- KNOWN_ISSUES: KI-124, the Home tab's "Download slide" gives an empty deck (found in an export on 21 Oct 2026).
- **Owner decisions recorded (D-021):** all 28 audit recommendations accepted except OD-11. The MF and Direct
  Monitor uploads stay, and are to be fixed to match the monthly refresh.
- CR-0003 marked done; PROJECT_STATE rewritten around the audit's fix order.

### Fixed (fix batch 1a: engine numbers, the first part of the audit's batch 1, CR-0005)
`index.html` MD5 `F0EB0101…` → `FB6676DCEEDEA162318CDA02FEB86AA9` (16,771,979 bytes), by the patch
`tools/patches/2026-10-19-engine-numbers-1.js`.
- **KI-047, XIRR solver:** flows that all fall on one day now give no XIRR instead of a wrong one. The Newton step
  reports a rate only when it has converged and the NPV is near zero; otherwise the bisection result or nothing.
- **KI-055, hybrid look-through stocks:** a hybrid fund's top stocks were scaled by its equity weight twice, which
  understated them in Stock Exposure and Overlap. Each is now its share of the fund.
- **KI-006, partial XIRR coverage:** a subtotal's XIRR and BMXIRR now average only holdings that have a value,
  instead of counting the others as 0%. Partial figures carry a †, and a footnote gives the coverage (on screen, on
  the Holdings slide and in the client's Excel sheet). Question OD-26 asks whether fund and benchmark should cover
  the same holdings.
- **KI-065, taxation of debt mutual funds:** debt fund categories (gilt, liquid, money market, duration, credit
  risk, Banking & PSU, floater, target maturity, FMP) and G-Sec/SDL/gilt-named funds are taxed under Sec. 50AA
  instead of as listed bonds or equity. Equity : G-Sec blends ("… 75:25") stay unclassified (OD-27, KI-037).
- Smoke test: 26 → 35 checks, with known answers for each fix. New `tools/run-regression.js` runs the per-issue
  tests of later batches in CI and before every publish.
- Decisions OD-26 to OD-28 added; KI-099 and KI-100 recorded (found while fixing, not regressions).

### Fixed (fix batch 1b: the rest of the audit's batch 1, CR-0005)
`index.html` MD5 `FB6676DC…` → `EF2FF4F198A41FE02404B3617CBAD36E` (16,817,827 bytes), by four patches replayed from `main` in
file-name order: `2026-10-19-ai-analyst-amc-bookkeeping.js`, `-apply-plan-members.js`, `-cvs-hybrid-split-and-refresh.js`
and `-invested-and-irr-join.js`. Each fix had two financial reviews and known-answer tests that fail on the old build.
- **KI-007, blank invested value:** shown as "—" instead of 0.00, and left out of invested and gain/loss totals
  instead of counting the whole market value as gain. Partial totals carry ‡ with a footnote giving the count and
  share of CMV (screen, deck, workbook). Taxation treats the gain as unknown and names the count.
- **KI-048, client-sheet IRR subtotals:** built from the client's own holdings joined to the IRR file by client and
  instrument, so they no longer depend on the IRR file's asset/product spelling ("Equity", "EQUITY", "Mutual Fund").
  Redeemed or unmatched instruments still count (the since-inception scope of OD-4), placed by the IRR file's labels;
  anything that cannot be placed is listed in a § footnote. Client sheets reproduce the earlier figures whenever the
  labels were consistent.
- **KI-100:** a holding whose transactions give no rate is blank and footnoted, instead of showing the base file's
  figure as "transaction-based". Such holdings drop out of the Observations counts and the AI Analyst return signals.
- **Holdings slides:** a client's †/‡/§ notes get their own box above the black band, and that client's pages
  carry fewer rows (10–12 instead of 13). Slides without notes are unchanged.
- **KI-061, AMC cap and fund-house names:** one fund-house key, whatever the label ("HDFC", "HDFC Mutual Fund";
  "PPFAS", "Parag Parikh"; "ABSL", "Aditya Birla Sun Life"). The AI Analyst could take a house from 19% to 29%; it
  now stays within 20%, and the AMC tab shows one row per house. House figures move only with mutual-fund holdings:
  trimming or topping up a PMS, AIF, SIF or listed stock never frees or uses a fund house's room (OD-33).
- **KI-062, degraded Exit bookkeeping:** the unplaced amount is what the Exit actually releases ("₹7.50 Cr
  released … ₹7.80 Cr unplaced" could appear), and "largest AMC after" is read off the final plan. The behaviour
  itself (fall back to Retain, OD-14) follows in a later batch.
- **KI-120, AI Analyst summary:** named the after-plan house beside the before-plan "largest AMC" figure; each
  figure now carries its own house.
- **KI-063, Apply plan to Portfolio Rebalancing:** every holding of a position (Regular and Direct plans, several
  clients) gets the plan's release %, so the Rebalancing tab releases what the AI plan does (it released 3.46 vs
  4.58 Cr, and 2.35 vs 3.67 Cr, on synthetic books). Each row of a split reduction states its own amount; the status
  line counts rows and holdings; the "Applied" badge turns red with both figures once the tab no longer matches.
- **KI-067, Current vs Sample hybrid split:** each hybrid is split by its own equity sleeve, not the portfolio's
  (80% large cap + 20% conservative hybrid: 84.08 / 15.92, was 96.82 / 3.18). Funds of funds and hybrids with no
  sleeve data go to an "Unallocated †" row. Its expected return starts blank and, until the analyst types one, the
  totals and 3/5/10-year values show "—" (OD-29); the analyst is warned before exporting such a deck.
- **KI-068, Current vs Sample follows the plan:** the Sample column and slide refresh when the rebalancing plan
  changes, keeping typed cells; exports apply a pending refresh first.
- **KI-114, typing in Current vs Sample cells:** every keystroke redrew the table and dropped the focus, so "12"
  typed at a normal pace became 1.00. Typing now updates the figures only; the table and totals redraw when the
  entry is committed (Enter, leaving the cell, or a spinner step).
- **Tooling:** `tools/patch-lib.js` refuses a patch that is only partly present (a later patch rewrote its text),
  instead of silently re-inserting code (KI-119). AI Analyst acceptance test 17 → 24 checks; nine regression test
  files in `tools/regression/` (380 checks); browser check `tools/browser-checks/cvs-refresh.js`.
- **Docs:** decisions OD-29 to OD-36 (answered by the as-built behaviour unless the owner says otherwise);
  KI-101 to KI-123 recorded (found while fixing; none caused by this batch).

### Fixed (fix batch 4: base-file reading, CR-0009)
`index.html` MD5 `911A04659CB34383E478416B54E9C306` → `558A50F356406B2237AF247179A2186E` (16,836,871 bytes), by the
patch `tools/patches/2026-10-27-basefile-reading.js` (engine and UI scripts), then →
`12B5E5727FCA01EF2EA162C59913F01D` (16,837,249 bytes) by `tools/patches/2026-10-27-basefile-review.js` (engine), the
financial review's fix. The reading defects the new build's parity work found (M1.3, D-035), fixed on the live page
under D-028; the choices are D-041.
- **KI-140, merged units:** duplicate folios add up units only when every folio has them; otherwise the units are
  blank, never a partial sum, and Taxation leaves the fund unsplit with its reason instead of matching it on invested
  value.
- **KI-141, merged purchase date:** a merged holding shows its earliest purchase date, whatever the row order; its
  holding days are recomputed from it when the folios count to one date, and are blank otherwise. So a merged holding
  whose folios were bought on different dates can lose its "Avg. Holding Days": the figure becomes the oldest folio's
  age on the file's own count date, or blank (D-041 point 2; owner question 1).
- **KI-142, total rows:** a row named "Total" or "Grand Total" is skipped, not added to the book as a holding.
- **KI-143, text in number cells:** "12abc" or "1.25 Cr" is blank, never read as 12 or 1.25; the status line names the
  columns and counts the holdings left out.
- **KI-144, impossible dates:** "31-02-2024" is blank, no longer 2 Mar 2024.
- **KI-145, Asset Names:** "EQUITY" and "Equity", "REITs / InvITs" and "REITs/InvITs" are one Asset Allocation row;
  "Fixed Income" and "Debt Funds" are Debt (OD-7), so such funds are also routed, benchmarked and taxed as debt
  funds; "Commodities" is Commodity. `ENGINE.assetLabel` is new.
- **KI-146 (P1), IPS actuals:** each asset class adds up all its allocation rows (it kept only the last); on the
  synthetic book `family-a-odd-asset-labels` the equity CMV is 4.7545 Cr instead of 0.5427 Cr. With look-through
  data (the live page's normal state) that book's IPS actuals move from Equity 47.31%, Debt 9.51%, REITs 2.06%,
  Commodities 14.37%, Listed Equity 201.8% to 39.86%, 20.51%, 7.40%, 32.22%, 136.4% (true CMV shares 54.37%, 27.96%,
  3.30%, 14.37%): the IPS hybrid remainder (KI-066, open with the owner) hands equity and debt the look-through does
  not cover to REITs and Commodities, and the summed class rows make that larger. Not changed in this batch.
- **Notices:** each case above shows a plain sentence on the status line after the load summary, escaped.
- **A row that repeats the header** (financial review): skipped before its cells are read and not counted, so its
  column labels are no longer reported as text in number cells and as a holding left out (a false warning on the
  synthetic book `family-a-skipped-rows`); the rows read are unchanged.
- **Census (private, counts only):** 32 real base files with 1,705 holding rows show none of these cases except
  merged folios: 18 merged holdings take an earlier purchase date (16 in files the live page reads today), and 6 lose
  their "Avg. Holding Days" (3 in files read today), each a holding whose folios carry different holding days; the 6
  merged holdings whose folios all carry the same holding days keep them. CR-0009 has the counts.
- **Tests:** seven regression files, `KI-140-merged-units.js` to `KI-146-ips-actuals.js` (136 checks at first, 150
  after the financial review; 19 files, 649 checks in all), each failing on `main`. The new build's parity ledger retires BF-15,
  BF-16, BF-18 and BF-20 to BF-26 (the live page now agrees with the new reader there; a retired entry matches nothing)
  and lists the two differences D-041 opens that no fixture exercises yet (KI-148, for M1.4); 234 of 234 tests pass
  in IST and UTC. `check-invariants` lists `assetLabel` in the engine surface.
- **Browser acceptance** (27 Oct 2026, commit `b8a8d7f`, synthetic data): passed; recorded in CR-0009.

### Fixed (fix batch 2a: KI-124, OD-32 and OD-34, CR-0007)
`index.html` MD5 `EF2FF4F1…` → `911A04659CB34383E478416B54E9C306` (16,826,633 bytes), by the patch
`tools/patches/2026-10-22-legacy-batch-2a.js` (the first build of the batch, `F7123A83…`, was revised after its
financial review).
- **KI-124, empty slide download:** the Home tab's "Download slide" wrote a deck with no slides. Home has no download
  bar now, and any single-tab download whose deck would be empty is refused with a status message.
- **OD-32, renamed fund houses:** a former name counts as the current house: IDFC is Bandhan, L&T (also "L and T",
  "Larsen and Toubro") is HSBC, Reliance (also "Reliance Nippon", "Reliance Nippon Life") is Nippon India, DSP
  BlackRock is DSP, Birla Sun Life (also "Birla SL") is Aditya Birla Sun Life, IIFL is 360 ONE. The AMC tab, the AI
  Analyst cap and the summary measure the house as one, and its mutual-fund rows show the current name. A stock or
  PMS with such a name keeps its own label and counts in no house.
- **OD-34 and KI-112, mutual funds with no AMC:** a blank label, or a placeholder ("NA", "N/A", "N.A.", "Not
  Available", "Unknown", "Others", "Other", "-", "--"), is "AMC not given". It was one unnamed house that could be a
  breach and head the AI Analyst's largest AMC. Now it is a grey bar with a count and footnote on the AMC tab, slide
  and workbook, outside every house's cap but still in the mutual-fund book total; the AI Analyst shows those rows as
  "AMC not given" and adds a caveat.
- **AMC sentence and AMC slide insight (financial review):** with holdings that have no AMC, both give their share
  and say "well diversified" only if the largest house would stay within the 20% cap even if it held all of them.
  Otherwise they say diversification cannot be confirmed; with no AMC on any mutual fund, that concentration cannot
  be assessed. The insight is now written as plain sentences for every book (its dashes became full stops) and says
  "breaches" for a single house.
- **Tests:** three regression files (`KI-124-empty-slide-export.js`, `OD-32-renamed-amc.js`,
  `OD-34-amc-not-given.js`; 12 files, 499 checks in all). The nine OD-34 checks added after the financial review
  fail on the first build and pass on this one. Nine more, after the financial re-review, pin the "well
  diversified" boundary (18.00% + 2.00% not given is cap-safe, 18.10% + 2.00% is not, on the breach test's own
  arithmetic) and the wording (one house "breaches"; main's no-breach sentence unchanged; no en or em dash).
  `smoke-review` adds any "AMC not given" share to its AMC sum.
- **Browser acceptance** (22 Oct 2026, commit `a777490`, synthetic data): passed; recorded in CR-0007.
- **Docs:** KI-125 and KI-126 recorded (both pre-date the batch); after the browser QA, KI-125 extended (a PptxGenJS
  colour warning) and KI-127 and KI-128 recorded (both also on main).

## 2026-10-15 — Repository organised, monthly refresh restored (PR #2, merged as `df25dcd`)

Organise the repository and set up the monthly refresh (CR-0003). `index.html` is unchanged
(MD5 `F0EB0101E27DD165A23A62CF548E26A2`).

### Added
- `buildtools/`: the monthly data-refresh pipeline, restored from the previous owner's export. Two scripts
  were adapted:
  - `splice_refresh.js` writes the single `index.html`;
  - `postcheck.js` takes the month folder as an argument.

  The pipeline was proved on the September 2026 data: the rebuild is byte-identical to the live blocks, and a
  real splice leaves `index.html` unchanged. See `buildtools/README.md`.
- `buildtools/intake_check.js`: a read-only check of a month's inbox. It reports expected files, hashes, as-on
  dates, stale copies, re-saved workbooks (people shown as "person N") and the TRI downloads, and writes a
  manifest that is rechecked before the splice.
- `docs/MONTHLY_REFRESH.md`: the monthly process, covering the owner's part and Claude's runbook.
- `docs/README.md`: a documentation index.
- New records folders:
  - `docs/change-requests/`: CR-0001 to CR-0003;
  - `docs/refresh-log/`: README, template, and the September refresh with its fidelity rebuild.
- `docs/previous-owner/`:
  - README;
  - public copies of the previous owner's `KNOWLEDGE_DUMP.md` and `DECISIONS_LOG.md` (sensitive sections left
    out, D-019).
- `.claude/agents/refresh-operator.md`.
- `tools/open-dashboard.cmd`: double-click to start the local server if needed and open the dashboard.
- Decisions D-017 (keep GitHub up to date; merge verified requested work), D-018 (OneDrive layout) and D-019
  (what from the export may be published).
- KNOWN_ISSUES: KI-005 rewritten (both unit forms seen); KI-036 to KI-046 from the previous owner's notes.

### Changed
- `serve-dashboard.js` moved to `tools/`, and `.claude/launch.json` updated.
- The local server now serves only the dashboard and the files in `test-data/` (everything else returns 404,
  including `buildtools/out/`). It also accepts only requests addressed to `127.0.0.1` or `localhost`, which
  blocks DNS rebinding.
- `docs/reference/` renamed to `docs/previous-owner/handover/`.
- `tools/test-ai-analyst.js` replaced with the previous owner's current version. It passes 17/17, and CI now
  runs it as a blocking check.
- `CLAUDE.md` updated:
  - rule 8 follows D-017;
  - the repository layout includes `buildtools/` and the new docs folders;
  - the monthly refresh is described.
- `HANDOVER.md`, `DEVELOPMENT_SETUP.md`, `ARCHITECTURE.md`, `TESTING.md` and `PROJECT_STATE.md` updated.

### Fixed
- **KI-010:** the stale AI Analyst test (see Changed).
- **Local link http://127.0.0.1:8099 not working.** The preview server had stopped with the Claude session that
  started it. `Open Dashboard.cmd` now starts it on demand.

## 2026-10-15 — KI-001 fix (PR #1, merged as `9f018e4`)

### Fixed
- **KI-001**: loading a second client's base file in the same tab no longer inherits anything from the
  previous review (client IRR / PMS-AIF / bonds uploads, post-rebalancing look-through, rebalancing plan,
  slide-picker ticks, overlap selection, Taxation scope, CVS edits — and the "Fund IRR" sheet of the
  Excel export). The status line names any upload that was cleared. `index.html` MD5
  `173F86CAC1E5D0AC8FFD5A66042A3B4C` → `F0EB0101E27DD165A23A62CF548E26A2`
  (`tools/patches/2026-10-15-ki001-reset-family-state.js`).

### Added
- `tools/patch-lib.js`: anchored, idempotent, invariant-checked edits to `index.html`; one script per
  change in `tools/patches/`.
- `tools/browser-checks/family-isolation.js`: browser regression checks for KI-001.

### Changed
- CI workflow comment corrected (runs on pushes to `main` and on pull requests).

## 2026-10-14 — Baseline replication (Stage A)
Product unchanged: `index.html` is byte-identical to the previous owner's production build
(`cab22e6`, MD5 `173F86CAC1E5D0AC8FFD5A66042A3B4C`, 16,765,556 bytes, data vintage 30 Sep 2026).
New home: public repository `productsteamcentricity/portfolio-review-dashboard`, fresh history
(D-002, D-008), published to https://productsteamcentricity.github.io/portfolio-review-dashboard/.

### Added
- `CLAUDE.md` operating contract; `docs/` (architecture, setup, testing, deployment, decisions, known
  issues, project state, replication report, handover); the previous owner's handover and project
  history in `docs/previous-owner/handover/`.
- `tools/check-invariants.js`, `tools/smoke-review.js`, `tools/make-sample-base.js`,
  `tools/extract-blocks.js`; recreated `serve-dashboard.js` and `.claude/launch.json`.
- CI (`.github/workflows/ci.yml`) and a Pages workflow that publishes `index.html` only
  (`.github/workflows/pages.yml`).
- Project subagents in `.claude/agents/`.
- `.gitattributes` (`* -text`).

### Changed
- `tools/engine-host.js`: `ROOT` resolves to the repository instead of a personal OneDrive path.
- `.gitignore`: client-name pattern removed; blocks office/data formats, vendor folders, backups.
- `tools/render-slides.js`: client name removed from a usage comment.
- `README.md`: maintainer section and analyst safety notice.

### Known issues
34 baseline issue entries (KI-001–KI-034) recorded in `docs/KNOWN_ISSUES.md`; most important: KI-001 (reload the page
between clients), KI-002/003 (overlap matrices missing from exported decks).

## Before 2026-10-14 — previous owner
May 2026 first build → June analytics, overlap, IRR → July CMS, rebalancing, PMS universe → Aug AI
Analyst, Taxation, base expense ratio, XIRR solver fix, `buildtools/` pipeline, date fix,
product-class matching → Sep/Oct data refreshes to 30 Sep 2026. Full narrative:
`docs/previous-owner/handover/PROJECT_HISTORY_Portfolio_Review_Dashboard.md`.
