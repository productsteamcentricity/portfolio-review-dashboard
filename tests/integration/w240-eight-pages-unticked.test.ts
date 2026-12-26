// covers: CR-0020 D239 D257 insights stage 2 and stage 3 page texts, the release round
// W-240: with the eight further CIO pages (stages 2 and 3) unticked, every existing slide and sheet is byte for byte the one
// main publishes today (main at c5875a12, which carries pages 1 and 2). Measured against main's own pins
// (tests/integration/two-plans-no-direct-unchanged.test.ts at c5875a12):
//   - the 20 deck-scan families of W-108d pin 1 (synthetic): with every stage 2 and stage 3 line unticked, the joined deck
//     hashes equal main's pin (0f8f5047...) but for the one sentence decision D270 rewords (below);
//   - the two-families fixture of W-108d pin 2 (synthetic): its decks equal main's; its workbooks, written without the eight
//     page sheets (their Read Me rows and Audit Log lines go with them), equal main's pins, byte for byte.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { families, fullDeckOf } from '../helpers/w115a-families.ts';
import * as TF from '../helpers/two-families.ts';
import { cioStage2OfState, cioStage3OfState, cioStateOf, createStore } from '../../app/src/ui/store.ts';
import { cioStage2PageVM, STAGE2_IDS, type CioStage2 } from '../../app/src/views/cio-stage2-vm.ts';
import { cioStage3PageVM, STAGE3_IDS, type CioStage3 } from '../../app/src/views/cio-stage3-vm.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

const sha = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');
/** Main's W-108d pin 1 and pin 2 at c5875a12; pin 1 was 0f8f5047... there. W-240 round 3, D270 (a limit is breached only above it): the positive sentence of slide C-44 on the single-stock limit reads "No company is
 * above the profile's 10.0% limit ..." where it read "No company reaches ...", on five families (F04-one-holding,
 * F07-stale-monitors, F08-refused-monitor, F14-gold-and-cash, family-a-all-classes); every other slide's text is unchanged
 * (compared slide by slide). */
// W-243 (release/batch-4 step 1): re-pinned from the printed values. Main's decks here are main's with CR-0027 (feat/cio-live-r4) merged: the reference moves with the CR-0027 side only (C-12 and its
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
// CR-0037 (W-261, the client-ready deck, batch 3): re-pinned from the printed values, the Balanced profile now chosen by the test.
// Compared slide by slide with batch 1 (c980388a) on the 20 deck-scan families and the three deck books: the cover, dividers,
// Market Update slides, disclaimer and closing slide are redrawn, the Asset Allocation sentence names the chosen profile (C-07,
// C-08, C-13; the Observations sheet) and C-21's title reads "Portfolio Holdings"; every other text, figure, place, chart and note is equal.
// CR-0038 (W-262, the client-ready deck, batch 4): re-pinned from the printed values. The decks move by the slides C-08 to C-11, C-15 to
// C-18 and the footnote of C-45, the workbooks by the Audit Log line that carries the deck's size and digest. Compared slide by slide with
// CR-0035's head c980388a on the four deck books: every other slide is equal; no section 4 (vm) digest moves.
// Round 2 of CR-0038 moves them again by the wording of C-08, C-15, C-16, C-17 and C-45 alone; no figure moves.
// Re-pinned again at the merge of CR-0037 (main 9a90ecfa): the decks carry both batches; no other cause.
// CR-0042 (W-265, layout faults seen in PowerPoint): re-pinned from the printed values. The decks move by the slides C-08 to C-11 and C-15
// to C-18 (layout and words) and, where every slide is ticked, by the second title page C-02, now in no deck; the workbooks by the Audit
// Log line that carries the deck's size, digest and slides. Compared part by part with main feb5b168 on the deck-scan families and the
// two-families fixture: every other slide is equal once its number is set aside; no figure and no section 4 (vm) digest moves.
// Round 2 of CR-0042 moves them again by the footnote of C-11 and the colours of C-16's chart alone (compared part by part with round 1).
const MAIN_DECKS = '0e3b33dbfba6a9e77d063339379be556244534477d81e64a4f39254c97a16b7a';
const MAIN_TWO = [
  'pptx efc8c14d4542fed169c21bef10f11044d2648752703a68d0bd64d0d7a2b1e023 xlsx c841ec7c8672fc78556f64280bf4c8d0c241659341c27dfcd9ac2809ca142b73',
  'pptx 674c6bfec6749fd97a35bc1d3e6c5d622732e4ad9b8b53027370c3529cc1c7a9 xlsx b839e02f6d256ef337590c6b867262ed31c876ebfecfb3d00cea4b0e55ddf4cd',
];
type Store = ReturnType<typeof createStore>;
/** Every stage 2 and stage 3 line and point of the store's scope, unticked; the ones ticked by default, named. */
function untickEight(store: Store): string[] {
  const ticked: string[] = [];
  const b2 = cioStage2OfState(store.get());
  if (b2 && !('why' in b2)) for (const id of STAGE2_IDS) for (const it of cioStage2PageVM(b2 as CioStage2, id, cioStateOf(store.get())).sections.flatMap((s) => s.items)) {
    if (it.inDeck) ticked.push(`${id}:${it.testIds.join('+')}`);
    store.dispatch({ type: 'cio-tick', key: it.key, on: false });
  }
  const b3 = cioStage3OfState(store.get());
  if (b3 && !('why' in b3)) for (const id of STAGE3_IDS) {
    const vm = cioStage3PageVM(b3 as CioStage3, id, cioStateOf(store.get()));
    for (const it of [...vm.sections.flatMap((s) => s.items), ...vm.points]) {
      if (it.inDeck) ticked.push(`${id}:${it.testIds.join('+')}`);
      store.dispatch({ type: 'cio-tick', key: it.key, on: false });
    }
  }
  return ticked;
}

test('W-108d families: with the eight pages unticked, the decks are main\'s', async () => {
  const unticked: string[] = [];
  let lines = 0;
  for (const f of families()) unticked.push(`${f.id} ${sha((await fullDeckOf(f, (s) => { lines += untickEight(s).length; })).bytes)}`);
  assert.equal(sha(unticked.join('\n')), MAIN_DECKS, unticked.join('\n'));
  assert.ok(lines > 0, 'some line of the eight pages was ticked by default and is unticked here');
});

test('the two-families fixture: with the eight pages unticked the decks are main\'s; the workbooks without their sheets are main\'s', async () => {
  const out: string[] = [];
  for (const f of [TF.ZULU, TF.YANKEE]) {
    const { w, saved } = TF.familyWiring();
    const own = w.exportWorkbook;
    // the workbook without the eight pages (their sheets, Read Me rows and Audit Log lines)
    w.exportWorkbook = (review, vm, returns, extra, still) => {
      if (!extra?.cioPages) return own(review, vm, returns, extra, still);
      const { stage2: _s2, stage3: _s3, ...cio } = extra.cioPages;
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
    untickEight(store);
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    await store.exportFrameDeck({ kind: 'full' } as never);
    await store.exportWorkbook();
    out.push(saved.map((s) => `${s.kind} ${sha(s.bytes)}`).join(' '));
  }
  assert.deepEqual(out, MAIN_TWO);
});
