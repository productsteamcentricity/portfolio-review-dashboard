// covers: E-132 PERF-07
// W-108d (ticket check 28, amendment 6; D153 (1) and D154, the Moderator's decisions under the owner's delegation of 10
// Dec 2026, he can overturn them): books with NO Direct-plan holding are byte-identical. Two hash pins, the same in
// Asia/Kolkata and UTC, taken on the base main cb04820 and unchanged by W-108d: (1) the full deck of every family of the
// permanent deck scan (helpers/w115a-families.ts), hashed one by one and the list hashed once; (2) the two-families
// fixture (ZULU and YANKEE: base file, external IRR, both monitors) deck and workbook. A later piece that changes one of
// these outputs on purpose re-pins here and says why. Re-pinned once, when the client-wording piece (no pointer to the
// review screen on a slide) merged: its wording moves these decks; the new values were taken on that piece alone and on
// the merge of the two, in both time zones, and are equal. Re-pinned by W-115d1b (one voice on the client slides, the
// Moderator's decisions D148, D150, D151, D155): its wording moves these decks, and the workbooks through their Audit Log line.
// Re-pinned by the November 2026 data refresh (the data blocks as on 30 Nov 2026; no code change): the decks print the
// month's dates and figures ("Equity analytics as on 30 Nov 2026", market-cap, sector, company and overlap shares, the
// PERF-06 lines); with the October data at the same code the old values are reproduced.
// The workbooks move with the figures and through their Audit Log line. The decks of F01 to F03, F06, F11, F13 and F15
// to F18 do not move.
// W-260 (CR-0036): re-pinned from the printed values, in both zones where they differ: the figure rules of the change record move the decks,
// the workbooks and the view-models; before and after were compared line by line on six seeded books, not part by part here.
// CR-0062 (W-288): every deck and workbook digest below is re-taken once from this head, in both zones, the same values in both. A deck moves by
// its section dividers (the logo on the white ground with no plate, the thin line from under it); where it is built with a logo, by the logo
// page before the cover; and where tables now share a slide at the floor for a table (Holdings, Performance Sheet), by those slides and the
// page numbers after them. A workbook moves by its Audit Log line on the deck (its size, digest and slides).
// CR-0068 (W-295): the deck and workbook digests below that moved are re-taken once from this head, in both zones, the same values in both, each deck compared
// slide by slide with main 88af98b7. A deck moves by its Portfolio Cost slides: each line under its own class, "Not given" for a fee that is not on
// record, and the share of the value the total covers. The 20 deck-scan families: see w153-total-zero-by-rounding.
// A workbook moves by its Audit Log line on the deck (its size, digest and slides).
// The join of the deck's pieces (W-305: CR-0061, CR-0064, CR-0065, CR-0068, CR-0077): the deck and workbook digests below that moved are re-taken once
// from the joined head, in both zones, the same values in both. A deck moves by its Review Snapshot and Portfolio Observations (CR-0061: the points of the
// Snapshot, no "Refer to" after an observation; CR-0064: a sentence names a fund without its plan and option, and a fund of funds keeps its name); by the
// Market Update's last slide, Portfolio Analytics and the tables whose header keeps room at the end of its lines (CR-0065); by the lines CR-0068
// reworded ("Not classified" and the notes its record lists); where it has a plan, by the one line of a scheme held in two plans and the fund houses
// after the plan (CR-0064) and by the returns of a Direct plan the plan buys (CR-0077); and by the page numbers after a slide that is no longer there.
// A workbook moves by its Audit Log line on the deck (its size, digest and slides) and by the sheets that carry the same words and lines. The decks
// were not compared part by part with the base: the causes are the ones the five records name. No section 4 (vm) digest was changed by hand.
import { tickEverySlide } from '../helpers/every-slide.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { families, fullDeckOf } from '../helpers/w115a-families.ts';
import * as TF from '../helpers/two-families.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

const sha = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');
// W-163 (the Moderator's decisions D189 and D191 under the owner's delegation of 10 Dec 2026; he can overturn them): re-pinned
// after an unhashed dump of base e0de82f and the head (slides, notes pages, workbook cells): the decks move by the decided
// slide words only (sentences move between the footnote and the on-slide notes box; no page, row or name list moves), the
// workbooks only through their Audit Log lines on the deck (its bytes and SHA-256).
// W-163 fix round (the Moderator's decision D193, which corrects D189 U2 and U3; he can overturn it): re-pinned after an
// unhashed dump of base a773f5e and the head (slides, notes pages, charts, workbook cells): every deck and workbook equals the
// base's once the D193 words are put back ("the highest pair of the <n> funds compared", ", at or above", "Clients of the
// portfolio file") and the Audit Log lines on the deck (its bytes and SHA-256) are set aside; nothing else moves.
// W-166 (re-pinned in W-167): base 44d2230 and this head differ only on the C-05 disclaimer slide (placeholder to the approved
// text) and in the workbook's Audit Log line about the deck (its bytes and SHA-256); proven part by part by prove-pins.mjs.
// CR-0017 (the owner, 16 Dec 2026): re-pinned after comparing every file of base 275c91c and the head part by part and cell by
// cell: only the words about the average yield and duration on the debt analytics change (hybrids counted at their debt share),
// and the workbook's Audit Log line about the deck; no figure moves.
// W-172 (the Portfolio quants slide, C-20): re-pinned after comparing every file with the base: each deck that moves equals the
// base deck once its Portfolio quants slide is taken out, with the "Analytics and overlap" divider where the section had no slide
// before; every other deck and every workbook is byte-identical.
// The owner's ruling of 17 Dec 2026 (arbitrage funds in the debt averages as on the live page): re-pinned after comparing every file
// with the base cell by cell: only the note of the average yield and duration changes ("shares held against futures ... are not in
// it"), and the workbook's Audit Log line about the deck; no figure moves.
// The December 2026 data refresh (CR-0018: MF and SIF as on 15 Dec, PMS and AIF as on 30 Nov 2026): re-pinned after comparing every
// file with the base's: the new code with the November data gives the old values; every text that moves is a figure, a date, a name
// or a category of the data, or the PMS and AIF tables' own date, row notes and benchmark line.
// The new tabs of 17 Dec 2026 (IPS, MF Analysis, Cost, Taxation, Rebalancing, Current vs Sample, AI Analyst): re-pinned after comparing
// every file with the base: each deck is the base deck plus the new slides and their section dividers; each workbook differs only
// in the Audit Log's line about the deck (its slide list, bytes and SHA-256); no other slide or cell moves.
// The batch of 18 Dec 2026 (the same figures, slides and inputs as the live page): re-pinned after comparing every file with the
// released one by slide title and sheet name. What moved: insight lines, at-a-glance and SWOT slides, Direct Equity, every client's
// holdings, Performance columns, a holding's XIRR from the transactions file, the MF Analysis amounts in the file's own unit, the
// Client and Distributor Allocation on one page, and notes without internal words. No other figure moves.
// Re-pinned again the same day (the Review snapshot's banner carries the allocation insight): no other slide and no cell moves,
// but the Audit Log's line about the deck.
// Re-pinned on 17 Dec 2026 (D230): on the Holdings slides a group that runs over two slides prints its subtotal where it starts.
// CR-0020 (W-202): re-pinned: the decks gain C-44 Portfolio Observations (and C-45, how many funds do the same job, where the
// scope has three or more equity funds), so every deck hash moves and each workbook moves only through its Audit Log line
// about the deck; no section 4 (vm) hash moves. Re-pinned again the same way after the engine's second review round
// (its page texts) and the C-44 spacing of the fix-up round; still no section 4 hash moves. Re-pinned again the same way
// by W-205 (the page texts of review V-192 and CIO-E2), and again for its round 2 (D246) and round 3 (the IPS-row sentence; the two CIO pages sheets, the Read Me rows and the Audit
// Log line in every workbook) and round 4 (count agreement: "one line", never "one lines") and round 5 (the CIO page 1 sheet's evidence columns, workbooks
// only); no section 4 (vm) hash moves. Re-pinned again by W-223 (CIO pages round 7: one item for several fund houses, the
// debt in a sector, the unread-returns line under To confirm): the deck-scan list, and the two families' workbooks only.
// W-226 (round 3 of the four supporting CIO pages): re-pinned. Every workbook moves: the four supporting page sheets have 16
// value columns (was 11) and the tracking table its peer-status and peer columns; the merged stage 2 calculations move them too
// (the bases and lines of the debt and tracking tables). Decks move only where the merged stage 2 calculations change a C-46 to
// C-48 slide (already at the merge, before W-226's own code); no section 4 (vm) hash moves.
// W-230 (the merges of the CIO pages round 7 and of main with CR-0021, CR-0023, CR-0024 and CR-0026): re-pinned from the
// printed values; decks and workbooks move with the merged code; no section 4 (vm) hash moves.
// W-230 F1 (V-207): the C-49 table prints the minimum ticket and "under the ticket" in its seven columns: the one deck with
// such a slide here (family-a-fifty) moves; measured: with the old column order its old hash comes back. No workbook moves.
// CR-0024 (W-209): re-pinned after comparing every file of the two-families IRR fixture with base 6d0d97d, part by part: the
// family deck moves only on C-12 (the Single Scheme row names its scheme; its evidence is in the slide notes); each workbook moves
// only through its Audit Log line about the deck; no other slide or cell moves.
// Re-pinned again by CR-0024 round 2 (D254: schemes only, split spellings joined, one line on the slide): compared again with base
// 6d0d97d, the same: C-12 and the slide notes on the family deck, the Audit Log lines of the workbooks; no vm hash moves.
// Re-pinned by the merge of main (3904cfef) into the stage 3 branch: the decks and workbooks carry both re-pins above (C-44
// from the branch, C-12 from main); no section 4 (vm) hash moves.
// W-232: four families move (F04, F07, F08, F14): each review has a CIO-B7 finding, ticked for the deck by default, so the deck
// gains its C-50 Economic look-through slides; with the stage-3 lines unticked every deck is the one before
// (w232-stage3-unchanged.test.ts).
// W-240 (the release round of the eight further CIO pages): re-pinned from the printed values. Every workbook moves through
// the stage 2 and stage 3 sheets (a reason printed once after "Not read", the tracking table's headers naming their sign, a
// share's unit from the model, the rounding note of a point on several fund houses, a share beside a limit); no per-scope deck
// and no section 4 (vm) hash moves. Of the w115a families, F08 and F09 move, by the reasons under their C-46 table only.
// W-240 round 3, D270 (a limit is breached only above it): the positive sentence of slide C-44 on the single-stock limit reads "No company is
// above the profile's 10.0% limit ..." where it read "No company reaches ...", on five families (F04-one-holding,
// F07-stale-monitors, F08-refused-monitor, F14-gold-and-cash, family-a-all-classes); every other slide's text is unchanged
// (compared slide by slide).
// W-243 (release/batch-4 step 1, the merge of feat/cio-live-r4 into release/cio-screens-r1): re-pinned from the printed values.
// Every part of every deck equals the part of one side (compared part by part with both heads e53e819a and a346acdf): F01 and
// F06 are the CR-0027 side's decks, F04, F07, F08, F09 and F14 the release side's; family-a-all-classes and family-a-fifty take
// C-12 and its notes from CR-0027 and their other moved parts from the release side; no part differs from both.
// W-243 (release/batch-4 step 2, the merge of feat/cr0022-logos): re-pinned from the printed values. Compared slide by slide
// with step 1 (12a51c84): every slide of the 20 deck-scan families and of ZULU and YANKEE is the same, or the same once its
// title band, gold rule, foot band and logo are set aside (now the layout's, CR-0022), C-44 to C-53 included; notes and every
// other part equal. The two-families workbooks differ only in the Audit Log line about the deck (its bytes and SHA-256).
// CR-0035 (W-259, the client-ready deck, batch 1): re-pinned from the printed values. The decks move by their order, their
// dividers and the size and paging of the holdings and performance tables (C-21, C-22, C-23), the workbooks by the Audit Log line that
// carries the deck's size and digest. Compared slide by slide with main 28ecd9a7 on the deck-scan families and the three deck books: every
// other slide's text, figures, places and notes are equal, and so is every table row; no section 4 (vm) digest moves.
// CR-0037 (W-261, the client-ready deck, batch 3): re-pinned from the printed values, the Balanced profile now chosen by the test.
// Compared slide by slide with batch 1 (c980388a) on the 20 deck-scan families and the three deck books: the cover, dividers,
// Market Update slides, disclaimer and closing slide are redrawn, the Asset Allocation sentence names the chosen profile (C-07,
// C-08, C-13; the Observations sheet) and C-21's title reads "Portfolio Holdings"; every other text, figure, place, chart and note is equal.
// CR-0038 (W-262, the client-ready deck, batch 4): re-pinned from the printed values. The decks move by the slides C-08 to C-11, C-15 to
// C-18 and the footnote of C-45, the workbooks by the Audit Log line that carries the deck's size and digest. Compared slide by slide with
// CR-0035's head c980388a on the four deck books: every other slide is equal; no section 4 (vm) digest moves.
// Round 2 of CR-0038 moves them again by the wording of C-08, C-15, C-16, C-17 and C-45 alone; no figure moves.
// Re-pinned again at the merge of CR-0037 (main 9a90ecfa): the decks carry both batches; no other cause.
// CR-0039 (W-263, batch 5, the table slides): re-pinned from the printed values. The decks move by the slides C-12, C-19 to C-25 and C-45
// only; every other slide of the 20 deck-scan families equals main's (c8d10f40), compared slide by slide. The two-families workbooks
// move only by the Audit Log line on the deck (its bytes and SHA-256), compared cell by cell. No section 4 (vm) digest moves.
// CR-0039 round 2 (review V-231): re-pinned from the printed values. On the 20 deck-scan families 21 of 471 slides move, by their footnote
// only (C-19, C-22, C-24); the two-families workbooks move by the Audit Log line on the deck. No section 4 (vm) digest moves.
// CR-0039, merge of main 9a90ecfa (CR-0037): re-pinned from the printed values; on the 20 deck-scan families every slide of the table types
// is as before the merge (C-45's share has two decimals, C-21's title follows CR-0037 with one client) and every other slide is main's, compared slide by slide.
// CR-0039, merge of main feb5b168 (CR-0038): re-pinned from the printed values; the decks carry both batches: the table slides as before
// the merge but for C-45's sentences on its pairs and its matrix, every other slide main's, compared slide by slide.
// D315: re-pinned again, C-45's footnote alone.
// CR-0039, merge of main c2a2d665 (CR-0036): re-pinned from the printed values; the figures are CR-0036's, the table slides keep their
// layout and every other slide is main's, compared slide by slide.
// CR-0041 re-took the digests that moved: the words of the commentary slides, of the workbook's Portfolio Observations and Observations
// sheets and of the cost note. No figure moved.
// CR-0042 (W-265, layout faults seen in PowerPoint): re-pinned from the printed values. The decks move by the slides C-08 to C-11 and C-15
// to C-18 (layout and words) and, where every slide is ticked, by the second title page C-02, now in no deck; the workbooks by the Audit
// Log line that carries the deck's size, digest and slides. Compared part by part with main feb5b168 on the deck-scan families and the
// two-families fixture: every other slide is equal once its number is set aside; no figure and no section 4 (vm) digest moves.
// Round 2 of CR-0042 moves them again by the footnote of C-11 and the colours of C-16's chart alone (compared part by part with round 1).
// CR-0042, merge of main 2a0e2939 (CR-0036, CR-0039): re-pinned from the printed values; every slide but C-08 to C-11 and C-15 to C-18 is main's,
// compared part by part on the deck-scan families; the figures are main's and no section 4 (vm) digest moves.
// CR-0040 (W-264, the debt piece): re-pinned from the printed values, compared with main 2a0e2939 slide by slide and cell by cell. Of the 20
// deck-scan families four move: F10 and F12 by one company's partly paid shares counted with its stock (top ten, company count, the pair's
// overlap 44.29% to 47.11%), family-a-all-classes by the largest issuers (Treasury Bills, Reverse Repo and two commodity ETFs are none), and
// family-a-fifty by the bonds held directly (the single-issuer row is read and the debt slide prints). The two-families files move as F12 does.
// CR-0040, merge of main 5ffadab0 (CR-0042): re-pinned from the printed values; the decks carry both: CR-0042's layout, CR-0040's rows and shares.
// CR-0040, review round 1: of the 20 decks only family-a-all-classes moves, on its rating chart: "Others" is named "Non-credit items".
// CR-0040, review round 3: of the 20 decks only family-a-all-classes moves: its largest issuers hold Treasury Bills (6.82%) again, as on main (KI-577).
// CR-0044 (W-268): of the 20 decks only F14-gold-and-cash moves, by one sentence: the footnote of the laggards counts its gold fund of funds
// with the index funds that are not ranked. Compared with main ff544ad5 slide by slide; the other 19 are byte for byte main's.
// CR-0043 at the merge of main ff544ad5 (CR-0041): re-pinned from the printed values on top of it. Compared with that main on the deck books, no
// figure changes value; a workbook moves by the Audit Log line on its deck and, with a large company, by the two observations of D339.
// CR-0043 (W-267, the rebalancing views and the layout follow-ups): re-pinned from the printed values. The decks move by the layout and words
// of the slides CR-0043 lists; the workbooks by the Audit Log line that carries the deck's size and digest. On the four deck books, compared
// cell by cell with main d95c44eb, no figure changes value or goes; the added ones are 2Y returns. No section 4 (vm) digest moves.
// CR-0047 (W-271, the deck's follow-ups): re-pinned from the printed values. Compared slide by slide with main 2afa1139 on the 20 deck-scan
// families: 5 of 449 slides move, by their words alone: "On the return since purchase (XIRR)" on the Review Snapshot of F11,
// family-a-all-classes and family-a-fifty, and the benchmark and the periods named in the Observations of F08 and F15.
// No figure changes value.
// Round 2: one slide moves again, by one word: "No active equity fund ..." on the Observations of F08.
// CR-0048 (W-273, the look of C-46 to C-49): re-pinned from the printed values. Compared part by part with main f78edef7 on the 20 deck-scan
// families: 5 of 449 slides move, C-46 of F08 and F09 and C-48 and C-49 (two pages) of family-a-fifty, each with its new native chart; every
// other part of these three decks and the other 17 decks are main's, byte for byte. No table figure changes value.
// CR-0049 (W-274, the text pages use their page): re-pinned from the printed values at the merge with CR-0048. Compared part
// by part with that head on the 20 deck-scan families and the two-families fixture: 119 of 505 slides move (C-07, C-13, C-17 to C-20, C-22, C-45), all
// with the same text, and no other part; each workbook moves by one cell, the Audit Log line that carries the deck's size and digest. No section 4 (vm)
// digest moves.
// CR-0057 (W-283): the digests below that moved are re-taken once from this head, compared with main's part by part: in
// the 22 decks (525 slides) C-07 and C-44 in every one and C-16 in one, C-54 added to each, C-46 gone from two; in the two workbooks
// Read Me and Controls, Portfolio Observations and the Audit Log. Page numbers aside, no other slide, layout or sheet moved, and no
// view-model of section 4.
// CR-0058 (W-284): every deck and workbook digest below is re-taken once from this head. Decks: the Review Snapshot (a mix outside its range at the foot, no card),
// Contributors and Laggards (its basis), the Portfolio Observations (one advice on a gap) and Observations (taller boxes, the same words). Workbooks: Equity Analytics (the row of the largest
// companies together and the note on what is left out), that advice, and the deck's digest in the Audit Log. No view-model of section 4 moved.
// CR-0085 (W-318): the deck and workbook digests below that moved are re-taken once from this head, in both zones. Compared part by part with 714be1e7 on the 20
// deck-scan families and the two-families fixture: each deck moves by its Portfolio Holdings slides alone (the total rows that were NA are averages marked (w), and
// the caption says so; F04-one-holding by the caption only), each workbook by its client sheets and the Audit Log line on the deck. No section 4 (vm) digest moves.
// The January join (W-319: CR-0069, CR-0072, CR-0073, CR-0075, KI-599): the deck and workbook digests below that moved are re-taken once from the joined head, in both zones.
// Compared part by part with 05224ccb on the 20 deck-scan families, the two-families fixture, a book with a plan and the 188 books by scope of the w144b and w153 tests: a deck
// moves by Contributors and Laggards (the order of its foot, "since purchase", no contributor at 0.00 or less, the note on a fund in both lists), by the header word "Unrealised"
// and the caption of Portfolio Holdings, by the same word on Taxation and, on family-a-fifty, by two SIFs counted as SIFs on the Performance Sheet (KI-599). A workbook moves by its
// client sheets, Fund IRR and the Audit Log line on the deck. No printed figure of a row that stays differs; the contribution of a fund in several folios is its allocation times the XIRR
// of its row (CR-0072, section 3), which moves one cell of the parity book family-a (cio-batch4-step2-pins.json) at the ninth decimal.
// CR-0076 on the January join (W-321): the workbook digests below that moved are re-taken once from the joined head, in both zones: the sentence on how a hybrid fund is measured
// (Overlap sheet) loses "or arbitrage" (D495). With the old sentence put back every digest of before stood, in both zones, so nothing else moved.
// W-323 (CR-0086): the deck and workbook digests below that moved are re-taken once from this head, in both zones. Compared part by part with d7161b45 on 14 books and
// settings with the marks and notes set aside: the mark of a note is "*" alone, the notes say in words what they are about, a client's sheet has "XIRR by category". No figure moved.
// W-328 (CR-0087): the deck and workbook digests below that moved are re-taken once from this head, in both zones. With three things put back in memory alone (the SWOT's clause on
// market-cap risk, the sentence on transactions in no row, the mark of rows that share a figure) every digest of before stood, so nothing else moved.
const W115A_DECKS = '2297cc68f9385dcedb5d6b0e080b8df8cefda8414fea941bfcb28c758f6cf2cb';
// CR-0027 round 2 (W-234, D268 A): re-pinned after comparing every part of each deck with round 1's (bd374e1), part by part: the
// decks of F01-no-fund-matched, F06-no-benchmark and family-a-fifty move only on C-12 and its slide notes (their hybrid with no
// split on file is on no row and stated first in the footnote, one dash reason moving to the slide notes; family-a-fifty's REITs
// and Commodities rows read their classes, 19.58% to 12.23% and 23.89% to 14.93%); every other deck is byte-identical.
// CR-0027 round 3 (W-237), after the merge of main with the CIO pages (CR-0020): re-pinned after comparing every part of each
// deck with main c5875a1's, part by part: F01-no-fund-matched, F06-no-benchmark, family-a-all-classes and family-a-fifty move
// only on C-12 (rows, footnote) and its slide notes (round 2's sentence on the hybrids with no split on file; round 3's on the
// holdings in no IPS class, family-a-all-classes 0.18 Cr, 2.39%), and family-a-fifty on C-44, whose CIO-E2 sentences read the
// IPS rows (Commodities 23.9% to 14.9%); the other 16 decks are byte-identical to main's.
// Re-pinned by W-156 (the Moderator's decision D163 (4)(a)): on the Review Snapshot of ZULU and YANKEE the counted fallback
// reads "Concentration: 1 test could not be assessed on the data supplied." (was "Concentration: could not be assessed ...");
// the workbooks move only through their Audit Log line (the deck's bytes and SHA-256). Every other part of both files is
// byte-identical (unzipped and diffed, base 7c4e30c against the head); the same values in Asia/Kolkata and UTC.
// W-166 (re-pinned in W-167): base 44d2230 and this head differ only on the C-05 disclaimer slide (placeholder to the approved
// text) and in the workbook's Audit Log line about the deck (its bytes and SHA-256); proven part by part by prove-pins.mjs.
// W-232: the decks are unchanged; the workbooks move by the four stage-3 sheets, their Read Me row and Audit Log line only
// (written without them, each is the one before: w232-stage3-unchanged.test.ts).
// CR-0022 (W-242, on main c5875a1): re-pinned: the title band, gold rule, foot band and logo move from each slide to its slide
// layout and a full-slide picture becomes the slide background; compared slide by slide with main, nothing else moves; the
// workbooks move only through their Audit Log line about the deck; no section 4 (vm) hash moves.
// W-243 (release/batch-4 step 2, the merge of feat/cr0022-logos): re-pinned from the printed values. Compared slide by slide
// with step 1 (12a51c84): every slide of the 20 deck-scan families and of ZULU and YANKEE is the same, or the same once its
// title band, gold rule, foot band and logo are set aside (now the layout's, CR-0022), C-44 to C-53 included; notes and every
// other part equal. The two-families workbooks differ only in the Audit Log line about the deck (its bytes and SHA-256).
// W-246 (CR-0028 and its round 2, KI-535): re-pinned from the printed values. The decks move by their holdings slides (C-21:
// a row of several holdings is the XIRR of the pooled transactions of its holdings whose own flows give a rate, else a dash
// with the reason) and the workbooks by their client holdings sheets and Observations sheet (SWOT S6, O9) and by the Audit
// Log lines that carry the earlier exports' digests; no section 4 (vm) digest moves.
// Round 3 (the owner's ruling of 23 Dec 2026, "Keep the Grand Total as it is today"): re-pinned again from the printed values.
// The Grand Total cells are main's; the asset and product rows (the sleeve rule) and the captions keep these off main's digests.
// Compared part by part on family-a: only the holdings slides, the client sheets and the Audit Log's digest lines move.
// Round 7 (D277: the SWOT's S6 and O9 only where the sleeves with a figure hold 90% of the value): re-pinned from the printed
// values. Compared part by part with round 6 (847680a6): the decks of F06-no-benchmark, F07-stale-monitors and F14-gold-and-cash
// move only on their SWOT slide, which no longer carries S6; every other digest is unchanged.
// CR-0042 (W-265): re-pinned for the reasons given at W115A_DECKS.
const TWO_FAMILIES = [
  'pptx 49315bb4c6b0a656b79744fb631fd597aa291e4cc66fdd6aa401a940a8ff041a xlsx d04033c58f99957050a98f6a526239cb1a945d602769f43dc7f28383e8e16f4c',
  'pptx e90f6a15c924305a9c7aa6e2b9e891d1d35ad0891d21156fa2ffc7092e563632 xlsx 246b01de2f6a6fe35dd2958b7375dd81f88893073174fd2ebaa079b640f4a1ff',
];

async function deckAndBook(f: TF.FamilyDef): Promise<string> {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'f.xlsx', bytes: TF.baseBytes(f) });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: TF.irrBytes(f) });
  store.dispatch({ type: 'irr-accept' });
  for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  await store.exportFrameDeck({ kind: 'full' } as never);
  await store.exportWorkbook();
  return saved.map((s) => `${s.kind} ${sha(s.bytes)}`).join(' ');
}

test('W-108d pin 1: the deck-scan families (no Direct-plan holding) give the same decks, byte for byte', async () => {
  const each: string[] = [];
  for (const f of families()) each.push(`${f.id} ${sha((await fullDeckOf(f)).bytes)}`);
  assert.equal(each.length, 20);
  assert.equal(sha(each.join('\n')), W115A_DECKS, each.join('\n'));
});

test('W-108d pin 2: the two-families fixture gives the same deck and workbook, byte for byte', async () => {
  assert.deepEqual([await deckAndBook(TF.ZULU), await deckAndBook(TF.YANKEE)], TWO_FAMILIES);
});
