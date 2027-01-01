// covers: CR-0020 D239 insights stage 3 page texts
// W-232 (ticket point 4): with no stage-3 finding and the stage-3 pages unticked, every existing slide and sheet is byte for
// byte as before W-232. Measured against the branch's own pins as they stood before W-232 (commit 2c399145):
//   - the 20 deck-scan families of W-108d pin 1 (synthetic): with every stage-3 line unticked, the joined deck hashes equal
//     the pin before W-232, 527f0ad5...; as they are made by default, exactly the four families whose review has a CIO-B7
//     finding (its lines ticked for the deck by default) move, by their C-50 slides;
//   - the two-families fixture of W-108d pin 2 (synthetic): its decks are unchanged; its workbooks, written without the four
//     stage-3 sheets (the Read Me row and the Audit Log line go with them), equal the pins before W-232, byte for byte.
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
import { cioStage3OfState, cioStateOf, createStore } from '../../app/src/ui/store.ts';
import { cioStage3PageVM, STAGE3_IDS, type CioStage3 } from '../../app/src/views/cio-stage3-vm.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

const sha = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');
/** W-108d pin 1 and pin 2 as they stood before W-232 (tests/integration/two-plans-no-direct-unchanged.test.ts at 2c399145). */
// W-240: re-pinned from the printed values. The stage 2 slides and sheets moved in the release round (the reasons under the C-46
// table of F08 and F09, the stage 2 sheets), so the reference is now the decks and workbooks with the stage 3 pages unticked as
// this branch prints them; that every one of the eight pages unticked gives main's bytes is w240-eight-pages-unticked.test.ts.
// W-240 round 3, D270 (a limit is breached only above it): the positive sentence of slide C-44 on the single-stock limit reads "No company is
// above the profile's 10.0% limit ..." where it read "No company reaches ...", on five families (F04-one-holding,
// F07-stale-monitors, F08-refused-monitor, F14-gold-and-cash, family-a-all-classes); every other slide's text is unchanged
// (compared slide by slide).
// W-243 (release/batch-4 step 1): re-pinned from the printed values. The reference moves with the CR-0027 side only (C-12 and its
// notes of F01, F06, family-a-all-classes and family-a-fifty, and family-a-fifty's CIO-E2 sentences on C-44); the full decks were
// compared part by part with both heads (two-plans-no-direct-unchanged.test.ts).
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
// CR-0035 (W-259, the client-ready deck, batch 1): re-pinned from the printed values. The decks move by their order, their
// dividers and the size and paging of the holdings and performance tables (C-21, C-22, C-23), the workbooks by the Audit Log line that
// carries the deck's size and digest. Compared slide by slide with main 28ecd9a7 on the deck-scan families and the three deck books: every
// other slide's text, figures, places and notes are equal, and so is every table row; no section 4 (vm) digest moves.
// W-260 (CR-0036): re-pinned from the printed values, in both zones where they differ: the figure rules of the change record move the decks,
// the workbooks and the view-models; before and after were compared line by line on six seeded books, not part by part here.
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
// CR-0040, review round 3: of the 20 decks only family-a-all-classes moves: its largest issuers hold Treasury Bills (6.82%) again, as on main (KI-577).
// CR-0044 (W-268): of the 20 decks only F14-gold-and-cash moves, by one sentence: the footnote of the laggards counts its gold fund of funds
// with the index funds that are not ranked. Compared with main ff544ad5 slide by slide; the other 19 are byte for byte main's.
// CR-0043 at the merge of main ff544ad5 (CR-0041): re-pinned from the printed values on top of it. Compared with that main on the deck books, no
// figure changes value; a workbook moves by the Audit Log line on its deck and, with a large company, by the two observations of D339.
// CR-0043 (W-267, the rebalancing views and the layout follow-ups): re-pinned from the printed values. The decks move by the layout and words
// of the slides CR-0043 lists (on these families C-05, C-12, C-17 to C-20, C-25, C-45 and C-49); the workbooks by the Audit Log line that
// carries the deck's size and digest. No figure changes value and no section 4 (vm) digest moves.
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
// the 42 decks (976 slides) C-07 and C-44 in every one and C-16 in two, C-54 added to each, C-46 gone from four; in the two workbooks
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
const BEFORE_DECKS = '9376dd58aaf7fec9378a43cdaa101081c96446f3c74c9545380b7d4c7613233d';
const BEFORE_TWO = [
  'pptx 49315bb4c6b0a656b79744fb631fd597aa291e4cc66fdd6aa401a940a8ff041a xlsx c778a27df16e0990b4788d9533506894b2e421067ef77b4736b4256d3abb5c00',
  'pptx e90f6a15c924305a9c7aa6e2b9e891d1d35ad0891d21156fa2ffc7092e563632 xlsx f6aec75151f61b78449b4273c8aa41853dd92f26f541c6012064ff1a4705a938',
];
type Store = ReturnType<typeof createStore>;
/** Every stage-3 line and point of the store's scope, unticked. */
function untickStage3(store: Store): string[] {
  const b = cioStage3OfState(store.get());
  if (!b || 'why' in b) return [];
  const ticked: string[] = [];
  for (const id of STAGE3_IDS) {
    const vm = cioStage3PageVM(b as CioStage3, id, cioStateOf(store.get()));
    for (const it of [...vm.sections.flatMap((s) => s.items), ...vm.points]) {
      if (it.inDeck) ticked.push(`${id}:${it.testIds.join('+')}`);
      store.dispatch({ type: 'cio-tick', key: it.key, on: false });
    }
  }
  return ticked;
}

test('W-108d families: unticked, the decks are the ones before W-232; by default only the four with a CIO-B7 finding move', async () => {
  const unticked: string[] = []; const byDefault: string[] = [];
  const ticked = new Map<string, string[]>();
  for (const f of families()) {
    unticked.push(`${f.id} ${sha((await fullDeckOf(f, (s) => { ticked.set(f.id, untickStage3(s)); })).bytes)}`);
    byDefault.push(`${f.id} ${sha((await fullDeckOf(f)).bytes)}`);
  }
  assert.equal(sha(unticked.join('\n')), BEFORE_DECKS, unticked.join('\n'));
  const moved = families().map((f) => f.id).filter((id, i) => unticked[i] !== byDefault[i]);
  assert.deepEqual(moved, ['F04-one-holding', 'F07-stale-monitors', 'F08-refused-monitor', 'F14-gold-and-cash']);
  for (const id of moved) { const t = ticked.get(id)!; assert.ok(t.length > 0 && t.every((x) => x === 'lookthrough:CIO-B7'), `${id}: the lines ticked by default are CIO-B7 findings: ${t.join(', ')}`); }
  for (const [id, t] of ticked) if (!moved.includes(id)) assert.deepEqual(t, [], `${id}: nothing ticked by default`);
});

test('the two-families fixture: decks unchanged; the workbooks without the stage-3 sheets are the ones before W-232', async () => {
  const out: string[] = [];
  for (const f of [TF.ZULU, TF.YANKEE]) {
    const { w, saved } = TF.familyWiring();
    const own = w.exportWorkbook;
    // the workbook as before W-232: the same source without the stage-3 pages (their four sheets, Read Me row, Audit Log line)
    w.exportWorkbook = (review, vm, returns, extra, still) => {
      if (!extra?.cioPages) return own(review, vm, returns, extra, still);
      const { stage3: _s3, ...cio } = extra.cioPages;
      return own(review, vm, returns, { ...extra, cioPages: cio }, still);
    };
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
    out.push(saved.map((s) => `${s.kind} ${sha(s.bytes)}`).join(' '));
  }
  assert.deepEqual(out, BEFORE_TWO);
});
