// covers: CR-0020 D239 insights stage 3 page texts
// W-232 (ticket point 4): with no stage-3 finding and the stage-3 pages unticked, every existing slide and sheet is byte for
// byte as before W-232. Measured against the branch's own pins as they stood before W-232 (commit 2c399145):
//   - the 20 deck-scan families of W-108d pin 1 (synthetic): with every stage-3 line unticked, the joined deck hashes equal
//     the pin before W-232, 527f0ad5...; as they are made by default, exactly the four families whose review has a CIO-B7
//     finding (its lines ticked for the deck by default) move, by their C-50 slides;
//   - the two-families fixture of W-108d pin 2 (synthetic): its decks are unchanged; its workbooks, written without the four
//     stage-3 sheets (the Read Me row and the Audit Log line go with them), equal the pins before W-232, byte for byte.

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
const BEFORE_DECKS = '31a336521969d9412ad6c7010f2d77276c30368045a745b66bb745a854cdc037';
const BEFORE_TWO = [
  'pptx ac0831cf3c00b2ff66a02020a101dcd9ee0ef2a539b680a6c1cad38b875a24f8 xlsx aa9c0a649a4ed5b5627bd138819c169c3e39fbc1b5a717aa57545ea5f391fe47',
  'pptx 31a1c3e86a3e65cd7e6b38ea9c905abbb19077503b49e8193df1105f304ee2f9 xlsx f7ba6941e078c609976da91ddc1cf5253f6925f3925e83fc862897a0634ab3a9',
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
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
    store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: TF.irrBytes(f) });
    store.dispatch({ type: 'irr-accept' });
    for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
    acknowledgeAllCatalogue(store);
    await store.exportFrameDeck({ kind: 'full' } as never);
    await store.exportWorkbook();
    out.push(saved.map((s) => `${s.kind} ${sha(s.bytes)}`).join(' '));
  }
  assert.deepEqual(out, BEFORE_TWO);
});
