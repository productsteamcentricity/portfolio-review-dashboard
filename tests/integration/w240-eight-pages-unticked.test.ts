// covers: CR-0020 D239 D257 insights stage 2 and stage 3 page texts, the release round
// W-240: with the eight further CIO pages (stages 2 and 3) unticked, every existing slide and sheet is byte for byte the one
// main publishes today (main at c5875a12, which carries pages 1 and 2). Measured against main's own pins
// (tests/integration/two-plans-no-direct-unchanged.test.ts at c5875a12):
//   - the 20 deck-scan families of W-108d pin 1 (synthetic): with every stage 2 and stage 3 line unticked, the joined deck
//     hashes equal main's pin (0f8f5047...) but for the one sentence decision D270 rewords (below);
//   - the two-families fixture of W-108d pin 2 (synthetic): its decks equal main's; its workbooks, written without the eight
//     page sheets (their Read Me rows and Audit Log lines go with them), equal main's pins, byte for byte.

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
const MAIN_DECKS = '2d44f232dc2e107c10c8df8b5eab71e8fbd33c4caa0552366488bc4ed1b96abb';
const MAIN_TWO = [
  'pptx 5faf90056a7af5be6c213ca73925112d9e8e435c7b78c0c732f9651c07e55001 xlsx 100b20617df2535d985549da7f962d91d3b9bc8d7847cee89e232d7eff04f14d',
  'pptx f81c2918f0056ad5c2f7ef5e1fce7ca61e03341aaf6fee0e00afd9cc51c78bac xlsx f1e9ef6116cf5eb74587a56522f8840745faa382ea02fc98170bd817fc38838e',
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
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
    store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: TF.irrBytes(f) });
    store.dispatch({ type: 'irr-accept' });
    for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
    acknowledgeAllCatalogue(store);
    untickEight(store);
    await store.exportFrameDeck({ kind: 'full' } as never);
    await store.exportWorkbook();
    out.push(saved.map((s) => `${s.kind} ${sha(s.bytes)}`).join(' '));
  }
  assert.deepEqual(out, MAIN_TWO);
});
