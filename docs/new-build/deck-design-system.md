# PowerPoint design system and slide component catalogue

Phase 0 deliverable 12. Draft of 21 Oct 2026, revised 22 Oct 2026 (Phase 0 review, then D-023) and 22 Oct 2026 (the
owner's answers: D-026, D-029, D-030, D-031; change log at the end of `open-questions.md`). The design tokens, building blocks and the 43 slide components of the new
deck, derived from reference deck A [DA], reference deck B's layout patterns [OP §5], the legacy exporter
(`08_exporters.js`, [IE §5, §6]) and the brief's Phase 9. Reference deck A is an analytical and design reference only:
none of its client data or wording is reused, and nothing here identifies a client.

Implementation: `app/src/exports/pptx/` (architecture §15). Tokens live in `app/src/config/tokens.json` and are shared
by the screen, the deck and the workbook. Items that follow a default are marked with their owner question (Q-nn);
the owner decisions ND-1 to ND-10 were answered on 22 Oct 2026 and are cited by their decision numbers (D-024 to
D-033).

---

**Since 26 Dec 2026 (CR-0035) for the deck:** the content area, the sizes of type and rows (`fit.ts`: 9 to 14 pt, a slide more only
when the rows do not fit), the table styles, the chart helpers, the default order and the toggles are those of
[CR-0035](../change-requests/CR-0035-client-ready-deck.md); where sections 2.2, 2.3, 6 and 7 below differ, CR-0035 holds.
The rows of C-08 to C-11 and C-15 to C-18 below are replaced, for the deck, by
[CR-0038](../change-requests/CR-0038-client-ready-deck-analytics.md).
The cover, dividers, Market Update slides, disclaimer and closing slide are those of
[CR-0037](../change-requests/CR-0037-deck-cover-names-profile.md).
The table slides C-12, C-19 to C-25 and C-45: [CR-0039](../change-requests/CR-0039-deck-table-slides.md) holds, also over sections 4 and 5.
Since 27 Dec 2026 [CR-0042](../change-requests/CR-0042-deck-visual-fixes.md) sets the doughnut's labels, the sector bars' axis, the overlap
colours and the shares in the allocation tables, and C-02 is in no deck.
[CR-0043](../change-requests/CR-0043-deck-rebalancing-views.md) sets C-27 ("Portfolio Actions"), the exit tint, one colour for each debt
rating and the places of the Market Update charts' labels.
[CR-0047](../change-requests/CR-0047-deck-followups.md) adds the Review Snapshot (Proposed), a second Snapshot slide of a deck with a plan, and
reads the advice of C-44, C-11 and C-17 against the plan in the same deck. C-46 to C-49 are analyst toggles since then. [CR-0048](../change-requests/CR-0048-cio-tables-look.md) draws those four again.
[CR-0052](../change-requests/CR-0052-rebalancing-analytics.md) adds C-54 (Portfolio Analytics, before and after the plan) and C-55 (Rebalance and Why), gives C-27 one short
reason a row (tan, bold: D-031) in place of the rationale, and withdraws C-46.
[CR-0063](../change-requests/CR-0063-deck-tax-impact.md) builds C-39 (Cost and Tax Impact) straight after C-27 and puts the tax of the plan's sales under C-27 in place of "not assessed".
[CR-0067](../change-requests/CR-0067-plan-in-stages.md) builds C-32 (What to Sell, and When) straight after C-39: the sales in units on at most three dates.
[CR-0050](../change-requests/CR-0050-review-snapshot-design.md) draws the Review Snapshot as cards, rows and a strip of measures, and folds the
proposed one into it.
[CR-0054](../change-requests/CR-0054-debt-analytics-chart.md) lays out C-16 again and gives each credit category one colour, in place of
CR-0042's labels and CR-0043's rating colours on that slide.

## 1. Canvas and chrome

| Item | Specification | Source |
|---|---|---|
| Canvas | 16:9, 960 x 540 pt (13.333 x 7.5 in, PptxGenJS `LAYOUT_WIDE`) | [DA §1] |
| Content area | x 13 to 947 pt; y 70 to 495 pt | [DA §2.1] |
| Grids | two columns 13-466 / 486-947 (analytics); 13-488 / 504-947 (allocation); 295 + 625 (snapshot) | [DA §2.1] |
| Header bar | (0, 0) 960 x 64.8 pt, `#000000` | [DA §2.4]; exporter `base()` |
| Header rule | (0, 63.4) 960 x 3.6 pt, gold `#BD9568` | same |
| Title | (13, 10.1) 738 x 47.5 pt; Cambria 22 pt bold, white, upper case, anchored middle | same |
| Logo, content slides | (768, 13) 178.8 x 38.9 pt, right edge at 946.8 pt, white logo on the bar (Q-39); Centricity Global Private Client, whose tagline runs past its word: (759.6, 10.1) 187.2 x 44.6 pt, the same right edge and centre line (CR-0081) | same |
| Logo, placeholder slides (cover excluded, title, dividers, closing) | lower right, right edge 946.8 pt, bottom 520 pt, no black plate (brief Phase 9; Q-39) | [I] |
| Footer band | (0, 520.6) 960 x 19.4 pt, `#000000`; carries "Preview build, not for client use" at (13, 520.6) 931 x 19.4 pt, Cambria 8 pt italic white, anchored middle, exactly when the build channel is preview; empty on a release build (M1.4, D-039 point 7) | same; [I] |
| Footnote | (13, 498.2) 931 x 18.7 pt; Cambria 8 pt italic `#6B6B6B`; sources, as-on dates, method, status markers | same |
| Market Update pages | no logo (owner decision of 27 Aug) | [PO §3.5] |
| File properties | title "<family label> Portfolio overview" for the M1.4 overview deck (D-039 point 6) | [I] |
| Theme | Cambria as heading and body theme fonts; palette as theme accents so text added by hand matches (verified in the M9 spike) | [DA §7 item 8] |

No object may extend below the footnote line (y 495 pt) or outside x 13 to 947 pt; a test checks every slide.

## 2. Tokens

### 2.1 Colour

| Token | Hex | Use |
|---|---|---|
| `ink` | `#000000` | header and footer bars, table header row, grand total row |
| `gold` | `#BD9568` | header rule, KPI strip, section bands, label blocks, single-series bars, Debt |
| `goldRing` | `#C69958` | title and divider artwork ring |
| `tan` | `#DBC8B2` | sleeve and category subtotal rows, Equity, Actionables cells (D-031), analyst input cells (Excel) |
| `grey75` | `#BFBFBF` | asset-class subtotal rows, Hybrid, chart slice outlines |
| `grey85` | `#D9D9D9` | table borders (the one border token), KPI outlines, product subtotal rows |
| `greyBand` | `#8C8C8C` | "before" bands |
| `warmBorder` | `#E8E0D5` | retired as a table border (one border token, D-031); kept for the overlap legend |
| `cream` | `#FCFAF7` | KPI fill, evidence cards, zebra rows |
| `panel` | `#FBF7F1` | chart panels |
| `sand` | `#F4EEE6` | insight boxes, verdict banner, metric panels |
| `stone` | `#F2F0EC` | zebra rows on plan tables; app chrome |
| `honey` | `#FFF8E1` | benchmark (TRI) rows |
| `brown` | `#5C3E17` | benchmark row text |
| `negative` | `#931621` | negative numbers and breaches only, never a category colour |
| `positive` | `#2E7D32` | "above peer" marks only |
| `exit` | `#FCE8E8` | rows proposed for exit |
| `new` | `#E6F4E6` | new additions |
| `topup` | `#DBC8B2` | top-ups (one colour across screen, deck and workbook; replaces the exporter's `#FDE7EF`) |
| `commodity` | `#808080` | Commodity |
| Text greys | `#222222` body, `#555555` KPI label, `#6B6B6B` footnote, `#777777` sub-label | |
| Rating ramp | `#8C6B43`, `#BD9568`, `#C9A876`, `#DCC4A5`, `#BFBFBF`, `#D9D9D9`, `#E5DACB` | rating detail and other ordered categories |
| Overlap heat | `#F2E9DC` under 15%, `#DCC4A5` from 15% to under 35%, `#C49A66` from 35% to under 50%, `#8C6A43` 50% and above, diagonal grey `#BFBFBF` (both since CR-0042); the 35% and 50% boundaries are the overlapping and very-high pair thresholds of D-030 (the legacy bands were 15/30/50) | C-17 (native table, white ground) |

**Fixed category colours** (chosen by category name, never by position; the legacy pie assigned by position, so Debt
and Hybrid swapped colours between slides [DA §2.7]): Equity `tan`, Hybrid `grey75`, Debt `gold`, Commodity
`commodity`, REITs/InvITs `#8C6B43`, Alternatives `#C9A876`, Cash `#E5DACB` (no review has the class), Unknown `#D9D9D9`.

**Fixed credit colours** (CR-0054, `app/src/config/credit-colours.json`; by the rating group's name): Sovereign (SOV) `#1F2A38`, AAA/A1+ `#BD9568`, AA+ `#DBC8B2`, AA & Below `#8C7B5C`, Unrated `#5C3E17`, Cash & Equivalents `#A3B5C4`, Non-credit items `#4B6D87`, Other ratings `#789628`, Not classified by the source `#ECE7DF`.

### 2.2 Typography (Cambria throughout)

| Role | Size and style |
|---|---|
| Slide title | 22 pt bold white upper case (one standard; deck A's 20.5 pt exception removed) |
| Title slide | 28 pt bold (report name, date), 54 pt bold (family label) |
| Divider title | 40 pt bold black, native text |
| Panel heading | 11 pt bold black with a gold block |
| Table caption | 8.5 pt bold upper case; optional 7 pt italic note |
| Section band | 9.5 pt bold white upper case on gold (or `greyBand` for "before") |
| KPI value / label | 13.5 pt bold / 7.5 pt `#555555`; comparison line 7 pt italic |
| Snapshot figure / caption | 15 pt bold / 7.5 pt |
| Body and bullets | 9 pt default; narrative observation slides 10 to 11 pt justified, bold lead sentence (Q-44) |
| Table header and body | 9 pt default (brief Phase 9); 8 pt only in components declared dense (C-19, the C-20 fund list, Q-43); otherwise paginate |
| Footnote | 8 pt italic `#6B6B6B` |

The type scale lives in `app/src/config/tokens.json` under the key `type` (M1.4); the deck reads it from there, and a
test checks every run against it. Every text run's size must equal the token for its role in this table; a size that is not a token, or 8 pt body text in
a component not declared dense, fails the QA check (section 8 item 3).

### 2.3 Tables (one style)

| Element | Rule |
|---|---|
| Borders | 0.5 pt `#D9D9D9` on every cell edge; optional 1 pt `ink` outer frame on plan tables only. No all-black grids (the holdings sheets' 1 pt black grid is the "slide 25" item, D-031) |
| Header row | `ink` fill, white bold, centred |
| Subtotals | asset class `grey75` bold; product `grey85` bold; category or sleeve `tan` bold |
| Grand total | `ink` fill, white bold, repeated on each page of a paginated table |
| Zebra | `cream` on long lists |
| Benchmark rows | `honey` fill, italic, `brown` text |
| Alignment | numbers centred on presentation tables; the first column (instrument, category, fund) left; performance sheets centre every column except Instrument Name (brief 7.3) |
| Row heights | from measured text (one or two lines), never a fixed count |
| Merges | only adjacent identical distributor labels on holdings slides (Q-34); never in Excel |
| Missing values | a dash, "—", alone and centred in the cell, plus a footnote naming the status, as in the legacy deck (OD-13, OD-29); STALE and PARTIAL values carry "s" and "p" markers (D-029; architecture §6.4) |
| Coverage footnotes | a weighted return or CAGR computed over part of the holdings (D-023 points 3 and 4) carries the "p" marker and a footnote: coverage %, the count excluded and why, the source and its date, and the label "weighted average return of current holdings"; an excluded item is never shown as 0% |
| Negatives | hyphen-minus and `negative` red; on the black Grand Total row a negative stays white, and its minus sign marks it (M1.4) |
| Cell margins | 3, 5, 3 and 5 pt; product labels indented 14 pt (M1.4) |

### 2.4 Charts (native, editable, with embedded workbooks)

| Rule | Value |
|---|---|
| Colours | fixed by category name (section 2.1), written per data point |
| Pie and doughnut outlines | 0.75 pt `grey75` (`#BFBFBF`) on every slice and on the series (brief: consistent grey outlines; deck A used near-white `#F9F9F9`). A pie of one slice has no outline (`<a:ln><a:noFill/></a:ln>` on the slice and the series): the outline of a 360 degree slice shows as a radius at 12 o'clock (M1.4 fix round) |
| Labels | category and percent with one decimal (KI-091), from the view-model's label (`PieSlice.label`, "Equity 59.3%"), so screen and slide show the same characters. On the slide the label is two lines, the category and then the percent: in each data label the text body is `<a:bodyPr wrap="none"/>`, then the category run, a line break (`<a:br>` with the run's properties), the percent run; the separator is a new line and the format `0.0%`, so a label reset in PowerPoint reads the same way. PowerPoint caps the width of a pie label, and a label on one line broke inside a word ("Commodi / ty 3.9%"); a text body that never wraps without the break was clipped at the chart edge (Office acceptance, 27 Oct 2026). A slice whose share, rounded to two decimals as the table shows it, is under 2.00% has no label (its label is deleted), and a pie of one slice has none either: the value stays in the legend and the table. 9 pt Cambria `#222222`, placed best fit, or outside its slice (`outEnd`) when `#222222` on the slice colour reads under 4.5:1 (Commodity `#808080` 4.03:1, REITs/InvITs `#8C6B43` 3.26:1) (M1.4, D-039 point 6) |
| Liquidity colours | Open Ended `gold`, Close Ended `grey75`; other file labels take the rating ramp in alphabetical order, skipping colours already used, never at random (KI-150) |
| Legend | horizontal, bottom, Cambria 9 pt |
| Pie plot area | PowerPoint places a pie whose legend is one row. From 5 categories the legend wraps to two rows, and the pie takes a manual plot layout (`c:plotArea/c:layout/c:manualLayout`, layout target inner, edge modes) that leaves 26 pt between the pie and the legend's top, the height of a two-line label (24.1 pt) and its gap to the slice: on the 220 x 190 pt chart a 106.1 pt circle, x 0.2589, y 0.0868, w 0.4823, h 0.5584 (`piePlotLayout`, `C08_LAYOUT.piePlot`). Without it, a label outside a slice at 6 o'clock sat about 2.5 pt above the legend and read as part of it (Office acceptance, 27 Oct 2026); with it, PowerPoint drew the six-class decks of `tests/exports/pptx/pie-6-oclock.ts` with the label clear of the legend (M1.4 fix round 2, N13) |
| Post-processing | the deck's XML is edited as text by `app/src/exports/pptx/postprocess.ts`; every replacement there is a function, never a replacement string, so a label from the file holding `$&`, `$'` or `$$` is written as it reads (M1.4 fix round 2, N14) |
| Gridlines | none, unless an axis needs a scale (stacked 100% bars keep a 0 to 100 axis without gridlines) |
| Sizes | one panel size per chart role (pie 220 x 190 pt; bar panel 454 x 144 pt; level chart 458 x 245 pt) |
| Totals | chart values come from the same view-model as the table beside them and must reconcile |
| Sub-2% rule | debt issuer, sector and rating-detail charts fold components under 2% into "Others" with a note under the chart; never equity sectors (brief 6.2, 6.3; Q-47) |
| One dimension, one basis | every chart shows categories of one dimension (rating bucket, rating, issuer, sector, instrument type, market cap, duration bucket) on one basis (equity exposure, debt exposure, MF book or total CMV), named in the panel title or caption; "Others" names its dimension ("Other issuers under 2%"); "Derivatives and hedges" and "Non-credit holdings" are separate bars or table lines beside the credit-bucket doughnut, never slices of it; never combine incompatible dimensions (brief 6.3; architecture §9 rule 8) |

### 2.5 Text rules (presentation writing)

No en or em dashes in any sentence, title, footnote, label, note or chart series name (D-029). The one dash on a slide
is the missing-value marker "—", alone in a table cell or tile and generated from a status, with the status in the
footnote; it never appears inside text. Dates "D Mon YYYY"; Indian digit grouping for rupee amounts and units; money in the file's unit with "(Cr.)" or "(L)" in
headers; percentages with 2 decimals; "pp" for allocation changes; units to 3 decimals; cross-references by component
name, resolved to slide numbers at export (never hard-coded "slide 9"). A lint test fails the export test suite on any
breach.

## 3. Building blocks

| Block | Spec | Exporter equivalent |
|---|---|---|
| KPI tile | 154 x 47.5 pt; `cream` fill; 0.75 pt `grey85`; 4 pt gold top strip; value 13.5 pt bold; label 7.5 pt; optional comparison line (wide variant 149.7 pt for six tiles) | `kpi()` |
| Section label | 8.6 x 17.3 pt gold block + 11 pt bold text | `sectionLabel()` |
| Section band | content width x 18.7 pt, gold or `greyBand`, 9.5 pt bold white caption | new |
| Insight box | `sand` rounded rectangle, 0.75 pt gold outline, 6.5 pt gold left bar; label 8.5 pt bold gold; text 9.5 pt | `insight()` |
| Verdict banner | full width x 36 pt, insight style; label, headline 11.5 pt bold, one sentence 10.5 pt | new |
| Evidence card | 295 x 67 pt, `cream`, 5 pt gold left bar; figure 15 pt bold; sentence 9.5 pt | new |
| Attention row | 625 x 44 pt; 108 pt metric panel (`sand`); diagnosis 10 pt bold; evidence 8.5 pt; action tag after a 2.5 pt gold rule | new |
| Before/after strip | full width x 47.5 pt, `sand` with gold outline; up to six metrics "before -> after" | new |
| Facts strip (RO Snapshot) | full width x 50 pt, two rows of tiles (cream, 0.75 pt `grey85`); eleven fixed slots F1 to F11 of architecture §11 (value 11 pt bold, label 7.5 pt); a slot without data shows the dash "—" with its status in the footnote, never disappears | new |
| Trade-offs and constraints box (RB Snapshot) | insight style, three labelled lines: tax (estimated plan tax), liquidity (lock-ins, exit-load windows or their status), execution (transactions and dates) | new |
| Chart panel | rounded rectangle, white or `panel`, 0.75 pt `grey85`; title 11 pt bold | exists |

## 4. Component catalogue

Each component takes a view-model and a layout box, and declares: inclusion rule, variants, pagination, data fields and
footnote content. "Deck A" gives the reference slide; "Legacy" the exporter group.

| Id | Component | Purpose and layout | Variants | Inclusion | Deck A | Legacy |
|---|---|---|---|---|---|---|
| C-01 | `cover` | Brand cover photo (supplied artwork, no client data) | none | full deck (Q-32) | 1 | none |
| C-02 | `title` | In no deck since CR-0042; was: report type, family label, review date; native shapes (grey circle, gold ring, black rule and band); logo lower right | RO / RB report name | full deck | 2 | none |
| C-03 | `section-divider` | Native divider with editable title and the live divider's artwork as shapes; logo lower right on the black band, y 475 to 540 (D207; the same band on C-06) | per section | only when the section has at least one slide; never two in a row; none in single-section downloads (Q-40); each has a tick in the slide picker, on by default: unticked, it is left out of the selected slides (CR-0065) | 20, 24, 25, 34 | dividers (images) |
| C-04 | `market-update` | Monthly market pages from the folder, in folder order, analyst may exclude; two of the month's slides that follow each other under one title share a deck slide where both read there (CR-0065): the two Commodity charts one above the other at their own width, and the two Recent Market Updates slides in the largest type that holds them, never under 70% of their own sizes nor under 9 pt, all their bullets in one size wherever one holds | images (v1) or native (Q-38) | first section after the title | 35-39 | Market Update images |
| C-05 | `disclaimer` | Approved disclaimer text, native, 14 pt, centred in a thin frame as on the live slide (D207), standard chrome | none | every full and picker deck (Q-40) | 40 | image |
| C-06 | `closing` | Thank-you slide: the live slide's photograph at the left, native text, logo lower right (D207) | none | full deck | 41 | image |
| C-07 | `review-snapshot` | Verdict banner; RO: the facts strip (current and invested value, unrealised G/L, asset mix, market cap, top sectors, performance against benchmark, risk-adjusted metrics, concentration, overlap, fund quality); up to 4 "what is working" cards; up to 6 attention rows (Evidence, Diagnosis, Implication, Action) that always cover concentration, overlap and fund quality (a fired rule or the neutral fact line). RB: principal issues with "In the plan" / "Next step" tags, the "what the plan changes" strip (both sides computed only), the trade-offs and constraints box, conclusions and next steps; footnote with sources | RO (default) / RB | exactly one per deck | 4 | none |
| C-08 | `asset-allocation` | 3 KPIs (invested, CMV, unrealised gain/loss), asset and product table, asset-class pie and liquidity pie, insight box (M1.4 builds all but the insight box, which arrives with the observation engine in M5; a chart with nothing to show reads "Chart not drawn: " and its status in the words of the screen's notes, "Chart not drawn: not applicable."; the footnote is the as-on date and the view-model's notes of the page's figures, each sentence once, so the excluded holdings are the view-model's own sentence) | scope | always | 3 | `asset` |
| C-09 | `alloc-level-client` | Client-level table and 100% stacked chart on one slide | scope | 2 or more clients (OD-21) | 17 (half) | `clalloc` (2 slides) |
| C-10 | `alloc-level-advisor` | Distributor-level table and chart on one slide | scope | 2 or more distributors | 17 (half) | `distalloc` (2 slides) |
| C-11 | `amc-allocation` | Horizontal bar of each house's share of the MF book, 20% cap line, breaches in red, "AMC not given" row | scope | MF holdings present | 18 | `amc` |
| C-12 | `ips-compliance` | IPS band, actual, within or deviation, per row | profile | IPS profile chosen | none | `ips` |
| C-13 | `observations-narrative` | Ranked observations as bullets under two headings, "What drives portfolio risk" and "What drives portfolio return" (each rule's `driver`), one text box per heading, (1/2) and (2/2) continuation | RO / RB; topic deep-dive | fired rules | 13 | `obs` |
| C-14 | `swot` | One slide, four quadrants of up to four concise pointers each, taken from fired rules through each rule's `swot` quadrants and pointer templates (rule bank §1, §4 item 10, §8); an empty quadrant says "None identified on the data supplied" with its status | RO / RB | fired rules | none | `obs` SWOT (2 slides) |
| C-15 | `analytics-equity` | Stock counts, market-cap column, top sectors bar (top three highlighted), top 20 holdings, coverage line | current / post; scope | equity look-through present | 15, 21 | `analytics`, `postan` |
| C-16 | `analytics-debt` | Duration and YTM KPIs; the ten largest issuer types (bars); rating groups (doughnut, legend with shares at the right); the twenty largest issuers (CR-0054) | current / post; scope | debt look-through present | 16, 22 | same |
| C-17 | `overlap-matrix` | Native table with heat fills, numbered funds, selection and threshold, pair footnote, index overlap line | current / post | 2 or more eligible funds | 14, 23 | `overlap`, `rbovlp` (broken) |
| C-18 | `mf-equity-overview` | 3 KPIs, category table, CMV bar by category | scope | equity MFs present | 19 | `mfanalysis` summary |
| C-19 | `mf-analysis-category` | Per category: funds with Beta, SD, Alpha, Sortino, Sharpe, down capture, 3Y rolling against the peer median (Q-51), benchmark rows, age-gate counts | per category | risk data present | none | `mfanalysis` pages |
| C-20 | `portfolio-quants` | Six wide KPIs (funds, weighted score with % of value scored, weighted 3Y return of current holdings with its coverage (D-023 point 3), 3Y Sharpe, 3Y alpha, equity overlap with Nifty 500); category table (Score, 1Y, 3Y, 5Y, Beta, SD, Alpha, Sortino, Sharpe, Down Cap, 3Y Roll); fund list; source and date per metric group; without a stored Screener pack the score and rank cells show the dash with the footnote "Screener data not supplied for this review" and the ratios name their fallback source (D-026) | current / proposed (with comparison line) | MF holdings present | 5, 7 | none (partly `mfanalysis`) |
| C-21 | `holdings-sheet` | Per client: asset, product, instrument rows; Purchase Date, Distributor, Invested, CMV, Gain/Loss, Allocation %, XIRR %, BMXIRR %, Absolute Return %; sort by CMV within product; distributor merges; grand total on each page | per client; column choice | always | 26-28 | `holdings` |
| C-22 | `performance-sheet` | Per bucket; equity groups Index, Large, Diversified, Mid, Small, Thematic and Sectoral, Global, FoF with benchmark rows; hybrid and debt by risk; Debt MF without 2Y; centred columns | Equity, Hybrid, Debt, Commodity, PMS, AIF, SIF, Direct Equity (1Y, 3Y, 5Y CAGR from adjusted month-end prices with the price dates in the footnote, D-023 point 4); Regular / Direct | bucket has holdings | 29-32 | `perf` |
| C-23 | `proposed-funds-performance` | As C-22 for proposed funds; "matched to" line; held funds marked; a "no performance data" page variant | as C-22 | RB with proposals | 33 | `proposedperf` |
| C-24 | `fund-irr` | Top contributors and laggards (analytics section, brief Phase 3 section 4; Q-77); optional IRR tree page (Annexure, Q-48) | contributors / tree; scope (family, client, distributor) | IRR data present | none | `irr` |
| C-25 | `cost-analysis` | Weighted cost KPIs; per instrument base ER and contribution; blanks with footnote (OD-9) | plan switch; scope | always (Annexure) | 12 (part) | `cost` |
| C-26 | `current-vs-sample` | Current and sample allocation with expected returns, values after 3, 5, 10 years, inflation-adjusted, illustrative label | none | analyst opens it | none | `cvs` |
| C-27 | `rebal-proposal` | Client, instrument, amount, Actionables (tan `#DBC8B2`, black bold action word, D-031), proposed funds, amount / %, rationale; totals; unallocated note | none | RB | 6 | `rebal` |
| C-28 | `rebal-holding-sheet` | Holdings with the plan applied: signed proposed amount, rebalanced CMV and allocation, deviation | none | RB | none | `rebalhold` |
| C-29 | `rebal-impact` | Current vs post: market cap, sectors, holdings; ratings, sectors, issuers | equity / debt | RB | none | `rbimpact` |
| C-30 | `prepost-composition` | Before and after by category: schemes, value, % of portfolio, change in value and pp | none | RB | 8 | none |
| C-31 | `prepost-projection` | Current value; pre and post 3Y and 5Y returns weighted over the pre and post fund sets with coverage (D-023 point 3); illustrative values after 3 and 5 years; rupee difference; analyst expected returns for products without history; "historical" and "illustrative" labels; never a guarantee | none | RB (Q-36 answered) | none (brief) | `cvs` partly |
| C-32 | `redemption-plan` | What to Sell, and When ([CR-0067](../change-requests/CR-0067-plan-in-stages.md)): instrument, NAV, units (three decimals) and value in ₹ Lakh on each date and on all dates, gain, tax by financial year, rationale; an investor's line over his sales, a total; a 1 pt gold outline round the columns of each date (Q-37); no "Reinvest into" column (calculation kept in the model); under it the tax all now beside the tax on these dates; one native table, one text box | none | RB, a plan whose tax has a figure (C-39); on by default where a sale has a later date, else to tick (D508) | 9, 11 | none |
| C-33 | `transition-plan` | Buckets by tax cost and timing with cumulative tax; schedule by date and financial year; analyst thresholds stated | none | RB, analyst opts in (Q-54) | 10 | none |
| C-34 | `tax-lt-st` | Long vs short term by class with KPIs | scope | IRR data | none | `tax` |
| C-35 | `tax-totals` | Roll-ups by product and asset | scope | IRR data | none | `tax` |
| C-36 | `tax-holding-detail` | Per holding units and amounts LT/ST, lots | scope | IRR data | none | `tax` |
| C-37 | `tax-harvesting` | Pools, set-off order, exemption note (Q-52) | scope | IRR data | none | `tax` |
| C-38 | `tax-losses` | Holdings at a loss | scope | IRR data | none | `tax` |
| C-39 | `tax-plan-impact` | Cost and Tax Impact ([CR-0063](../change-requests/CR-0063-deck-tax-impact.md)): the tax on the plan's sales, a row an investor and the total, in ₹ Lakh (value redeemed, gains by term, losses set off, exemption, gains at slab rate, tax before and with surcharge and cess), and how the estimate is made and what it leaves out; one native table, one text box. Not built: "execute all now" vs phased plan, harvest effect, value turning long-term by month | none | RB, a plan that sells a holding with purchase lots on file | 12 | none |
| C-40 | `ai-analyst` | Draft plan summary, source to destination pairs, rationale, not assessed; "draft" label | pages | analyst includes it (Q-55) | none | `aia` |
| C-41 | `annexure-product` | Approved PMS/AIF product card or one-pager from the product bank, with its as-on dates and return basis | per product | approved list (Q-04) | none | none |
| C-42 | `historical-analytics` | Same structure as C-08/C-15/C-16 for a dated snapshot, with as-on and coverage | per date | historical data present (fund holdings from the Screener pack, Q-27) | none | none |
| C-43 | `drawdown-comparison` | Native line chart of index levels with the drawdown periods shaded, and a table per index and for the blend at current asset-class weights: maximum drawdown, peak and trough dates, months to recover or "not yet recovered"; footnote "index data; the blend uses today's weights and is not the portfolio's own history" and the data source and date (D-023 point 2) | indices chosen from the review's asset mix | index data present (Q-69 default) | none (reference deck B) | none |
| C-44 | `portfolio-observations` | Page 1 of the CIO pages (CR-0020): overall view, needs attention (numbered, at most 6 a slide), what is right (at most 4 a slide), to confirm, nothing to report; the insight engine's text or the analyst's edit, one text box per part, body size; set-aside edits named in the notes | continuation pages | a ticked item (overall, attention and right ticked by default) | none | none |
| C-45 | `funds-same-job` | Page 2 of the CIO pages (CR-0020): the engine's opening, then native tables of the equity funds (with the owner's reading labels), categories, closest pairs and companies held through the most funds, and the page's lines; the heat map as C-17's native table on its own slides, or a line pointing to the deck's Overlap Matrix slide when that slide covers every fund | matrix pages | three or more equity funds | none | none |
| C-46 | `cio-reading-quality` | Withdrawn by CR-0052 (in no deck). Was: Fund quality and risk, a stage 2 supporting CIO page (W-211), after Performance: the stage 2 insight engine's text or the analyst's edit under its part labels, one editable text box, body size; then the page's chart as native shapes (a bar or point a sentence names in gold, with its source and date line) and native tables of the screen's seven columns (the rest in the workbook), a reason code in a cell and its reason listed under the table; a page whose only line is "Nothing to report" makes no slide; no rank or score | continuation pages | a ticked line (every line ticked by default but "to confirm" and "nothing to report") | none | none |
| C-47 | `cio-reading-cost` | Cost efficiency, after Cost analysis, one page on every book (CR-0055): one line that says what the portfolio costs a year against the ceiling of the profile; a strip of three or four figures; a native bar chart of the five largest fees and one bar for the other holdings, beside a short table of the same lines with their total; one or two sentences of what it means, or the analyst's edited text; every amount in ₹ Lakh; what has no disclosed fee in the footnote. Every holding is in the workbook's Cost Efficiency sheet | none | a ticked line (as C-46) and a holding with a fee | none | none |
| C-48 | `cio-reading-debt` | Debt portfolio, a stage 2 supporting CIO page (W-211), after Debt analytics: as C-46 | continuation pages | a ticked line (as C-46) | none | none |
| C-49 | `cio-reading-alternates` | PMS and AIF, a stage 2 supporting CIO page (W-211), after Fund quality and risk: as C-46 | continuation pages | a ticked line (as C-46) | none | none |
| C-50 | `cio-stage3-lookthrough` | Economic look-through, a stage 3 CIO page (W-232), after Equity analytics: the stage 3 insight engine's text or the analyst's edit, numbered where the page numbers it, one text box per part, body size; then native tables of the screen's seven columns (the rest in the workbook) and native bar charts with their source line, a reason code in a cell and its reason listed under the table; no engine version or rule code | continuation pages | a ticked line (needs attention and what is right ticked by default) | none | none |
| C-51 | `cio-stage3-liquidity` | Liquidity and cash flow, a stage 3 CIO page (W-232), after Holdings: as C-50 | continuation pages | a ticked line (as C-50) | none | none |
| C-52 | `cio-stage3-points` | Discussion points, a stage 3 CIO page (W-232), after Portfolio Observations: the ticked points under "Points for the meeting", each by its number, and the points table with the ticked points' rows only (a point on several fund houses: its row, the houses together, and one line a house under it, W-236; W-238: the rows carry the list's numbers, a point no question fits a dash with its reason, and the base each point rests on, in rupees where it is not the portfolio, with its share of it); as C-50 otherwise | continuation pages | a ticked point (none ticked by default) | none | none |
| C-53 | `cio-stage3-methodology` | Data and methodology, a stage 3 CIO page (W-232), last of the annexure: as C-50 | continuation pages | a ticked line (as C-50) | none | none |
| C-54 | `weighted-analytics` | Portfolio Analytics; with a plan Pre- and Post-Rebalancing Portfolio Analytics (CR-0052): five tiles (six with a Screener pack) with what each covers, and after the plan the figure before it; the categories with their weighted analytics; every fund with its share, tinted by the plan's action; up to three paragraphs (13 down to 11 pt, 10 or 9 pt where that alone keeps a side on one slide). Two native tables, one text box. `*` marks a figure that rests on a part of its line's value. The slides before and after a plan have one arrangement, and each the slides its own funds need (CR-0065): one slide up to about 29 funds (28 with a score), then a first slide with as many funds as fit and only the rows left on further slides, never fewer than eight lines there, and under a fund table that goes on a line that says so ("23 of 30 lines, continued on the next slide"); tables never under 9 pt. A side of which no tile's figure is known has no strip, and a page of which no figure at all is known, or only that no mutual fund is held, is left out before a plan, after it and without one, with its reason in the picker; no heading stands over paragraphs that are not there (CR-0065) | now / pre / post; tables side by side, the fund table over the whole column, the funds down the whole slide with the tiles over the categories, or (many categories) the funds on slides of their own | any holding; pre and post: a plan that moves money | 40, 43 of the owner's example | none |
| C-55 | `rebalance-why` | Rebalance and Why (CR-0052): the composition before and after the plan by class and equity category (funds, value, share, change), and up to four paragraphs; one native table, one text box | continuation pages | a plan that moves money | 44 of the owner's example | none |
| C-56 | `logo-page` | Logo page (CR-0062): the first page of a deck, before the cover: the chosen logo alone, centred on a white page (a room 5.8 x 1.6 in; Centricity Global Private Client 7 x 1.6 in, CR-0081), an object of its own layout; no band, no text, no preview marker | none | a logo is chosen (always, in the app); ticked by default; not in a single-section download | 1 (the September client deck, without its photograph) | none |

## 5. Brief slide rules mapped to components

| Brief rule (Phase 9 and others) | Component | Implementation |
|---|---|---|
| Cambria default, 9 pt table and body | all | tokens §2.2; minimum 8 pt for dense tables |
| Fixed legend colours, consistent outlines, grey borders, no full-slide placeholder images | all charts and tables; C-01 to C-06 | tokens §2.1, §2.3, §2.4; native dividers and closing |
| "Slide 8": pre/post 3Y and 5Y CAGR, illustrative values after 3 and 5 years, rupee difference, alternate-product returns, historical vs illustrative | C-31 (after C-30) | `engine/projection.ts`; D-023 point 3 (Q-36 answered) |
| "Slide 9": redemption in units with INR; instrument, units, reference NAV, estimated value, timing, rationale; borders highlighting differences; no "Reinvest into" column, calculation kept | C-32 | `engine/tax/redemption.ts`; Q-37 |
| "Slide 6": Actionables from black to tan | C-27 | `tan` fill, black bold action word (D-031) |
| "Slide 25": lighter grey borders | C-21 (and the single border token everywhere) | 0.5 pt `#D9D9D9` (D-031) |
| Holding sheet sorted by value, repeated distributor labels grouped | C-21 | sort within product; adjacent merges on slides only (Q-34) |
| Placeholder slides editable, logo lower right | C-02, C-03, C-06 | native shapes and text |
| Market-update slides at the beginning | C-04 | manifest order (Q-32) |
| Conditional Review Snapshot per mode, only one in the deck | C-07 | manifest allows one instance |
| Four allocation slides into two | C-09, C-10 | chart and table together |
| Debt sub-2% into Others with a note; full detail kept | C-16 | §2.4 sub-2% rule |
| Equity: top-three sector concentration; never the sub-2% rule | C-15 | top three highlighted with their combined share |
| Performance: centre all but Instrument Name; order; no 2Y | C-22 | §2.3 alignment; `config/category-order.json` |
| Portfolio Quants (deck A slides 5, 7) with source tracking | C-20 | per-metric source and date in the footnote |
| Map to components, not hard-coded slide numbers | manifest and cross-references | `exports/pptx/xref.ts` |
| No en or em dashes in presentation writing (sentences); the dash only as the missing-value marker (D-029) | all | lint (§2.5) |
| No excessive text boxes, redundant shapes, duplicated metrics or full-slide placeholder images (brief Phase 9) | all | QA §8 items 2 and 7 |
| No overflow or overlaps, no unintended watermarks, no stale client data (brief Phase 14) | all | QA §8 items 4 to 6 and 11 |
| Debt: never combine incompatible dimensions (brief 6.3) | C-16, C-29 | §2.4 "One dimension, one basis" |
| Drawdown comparison on index data (D-023 point 2) | C-43 | `engine/drawdown.ts`; labelled as index data |

## 6. Presentation manifest (default order, configurable)

Order recommended in Q-32; each line lists components in order. A section appears only with content; its divider
(C-03) only then.

1. Opening: C-56 logo page (CR-0062), C-01 cover.
2. Market update: C-03, C-04.
3. Review Snapshot: C-07 (RO or RB).
4. Portfolio overview: C-03, C-08, C-09, C-10, C-11, C-12.
5. Observations: C-44, C-52 (W-232), then C-13 and C-14 when the earlier cards are ticked (CR-0020).
6. Analytics and overlap: C-03, C-15, C-50 (W-232), C-16, C-48 (W-211), C-17, C-45, C-24 (contributors and laggards), C-18, C-19, C-20 (current), C-42
   (when historical data is used), C-43 (when index data is present).
7. Holdings and performance: C-03, C-21, C-51 (W-232), C-22, C-49 (W-211), and C-54 when the deck has no plan (CR-0052).
8. Rebalancing (RB only): C-03, C-54 (pre), C-27, C-39 (CR-0063), C-32 (CR-0067), C-54 (post), C-55 (CR-0052), C-20 (proposed), C-30, C-31, C-33, C-28, C-15 and C-16 (post),
   C-17 (post), C-29, C-23, C-40 (if included), C-26 (if opened).
9. Taxation: C-34 to C-38.
10. Annexure: C-03, C-25, C-47 (W-211), C-41, C-24 tree page (optional), C-53 (W-232).
11. Closing: C-05 disclaimer, C-06 closing.

Picker decks and single-section downloads follow Q-40. Every download button is generated from this manifest, so a
button exists only where at least one content slide would be produced (KI-124 class).

## 7. Pagination

Tables paginate by measured row heights, using a committed Cambria width table (`exports/pptx/measure.ts`) measured
once in the browser and used identically in Node tests. Header row and grand total repeat on every page; titles carry
"(n/N)"; a group header never ends a page (KI-122); text slides continue on "(2/2)" instead of shrinking the font.

**C-08 as built in M1.4.** A continuation page has the section label "Allocation by Asset Class & Product
(continued)" at (13, 76), the table from y 101.5, and no KPIs or charts. A row is lines x 10.8 + 6 pt high, from the
committed Cambria width table `app/src/exports/pptx/cambria-widths.json` (advance widths, regular and bold, in 1/1000
em, for code points 32 to 126, 160 to 255, U+20B9 and U+2014, measured once with canvas `measureText` at 1000 px in
headless Microsoft Edge 156 on Windows 11, 27 Oct 2026; a code point not listed takes the widest letter or digit). An
asset row never ends a page.

## 8. QA checks run on every generated deck (tests/exports/pptx)

1. Slide order and count per mode and scope against the manifest; exactly one Review Snapshot; market updates first.
2. Every chart native with an embedded workbook; every data table native; pictures only for C-01, C-04 (v1) and the
   logos; no full-slide placeholder image.
3. Fonts Cambria; title 22 pt; every text run at its role's token size (section 2.2): body and table text 9 pt, 8 pt
   only in components declared dense; legend colours by category name; slice outline `#BFBFBF` (none on a pie of
   one slice).
4. No object outside the content area or below y 495 pt; footnote present on content slides.
5. **No overlapping objects.** Bounding boxes of the objects on a slide do not intersect, except the layering each
   component declares (text on its panel, a label on its card, a chart inside its chart panel, the logo on the
   header bar).
6. **No unintended watermark.** No rotated or semi-transparent text, no picture or full-slide shape behind content,
   no background picture on a master or layout; the only permitted marker is "Preview build, not for client use" in
   the footer band, present exactly when the build channel is "preview" (architecture §15; D-039 point 7).
7. **No excessive text boxes, redundant shapes or duplicated metrics.** Text boxes per slide within the component's
   declared budget; no empty, zero-size or off-slide text box or shape; no two shapes with identical geometry and
   fill; each metric of the cross-output registry printed at most once per slide, except declared repeats (a
   paginated table's grand total). C-08 declares in `C08_LAYOUT` its layering, its text-box budget (14 on the first
   page, 4 on a continuation page) and its repeats: the KPI tiles repeat the Grand Total's invested value and CMV,
   the asset pie labels repeat the table's % CMV to one decimal, and the Grand Total repeats on every page (M1.4).
8. No en or em dash in any text run, except a run that is exactly the missing-value marker "—" in a table cell or
   tile generated from a status, with that status in the footnote (D-029); no "slide n" literal in text; no missing
   value printed as a number.
9. Logo placement by component type; none on market-update pages.
10. Figures in the deck equal the view-model (cross-output test); charts and tables obey one dimension and one basis
    (section 2.4).
11. **No stale client data after a family switch.** A deck built after loading a second family contains no label,
    name or amount of the first in slide text, notes, alternative text, embedded chart workbooks or file properties
    (`integration/export-isolation.test.ts`, AC-20).
12. Local Office acceptance (M9, and whenever an exporter changes): the deck opens in PowerPoint without repair; PNG
    export of every slide reviewed.
