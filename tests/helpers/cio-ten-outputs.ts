// W-243 (release/batch-4, CR-0025 with CR-0020's eight further pages): what the ten CIO pages print on a parity book, scope
// by scope, as SHA-256 digests: pages 1 and 2 (the engine's texts, cioPage1VM, cioPage2VM), the eight further pages' view-models
// (cioStage2PageVM, cioStage3PageVM), the full deck as made by default and with every line of the eight pages ticked, and the
// workbook (its CIO sheets among the others). Store only, the default IPS profile, no value of the analyst's. Written against
// the store API of release/batch-4 step 2 (13be1fab) as well, so this file run on that tree gives the pins
// tests/parity/cio-batch4-step2-pins.json holds; tests/unit/insights/cio-ips-profiles.test.ts (c) compares the head with them.
// Synthetic books only.

import crypto from 'node:crypto';
import { tickEverySlide } from './every-slide.ts';
import { cioRunOfState, cioStage2OfState, cioStage3OfState, cioStateOf, type Store } from '../../app/src/ui/store.ts';
import { cioPage1VM, cioPage2VM, type CioRefs, type CioRun } from '../../app/src/views/cio-pages-vm.ts';
import { cioStage2PageVM, STAGE2_IDS, type CioStage2 } from '../../app/src/views/cio-stage2-vm.ts';
import { cioStage3PageVM, STAGE3_IDS, type CioStage3 } from '../../app/src/views/cio-stage3-vm.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { nodeWiring, type NodeWiring } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { bookById } from '../parity/both-books.ts';

export const PARITY_BOOKS = ['family-a', 'sweep-1'] as const;
/** The parity book through the store, as tests/helpers/cio-main-outputs.ts loads it (that file is not on the step 2 tree). */
function parityStore(id: (typeof PARITY_BOOKS)[number]): { store: Store; wiring: NodeWiring } {
  const b = bookById(id);
  const wiring = nodeWiring();
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  if (store.get().upload.stage !== 'review') throw new Error(`${id}: the base file was not accepted`);
  acknowledgeAllCatalogue(store, { earlierCards: false });
  return { store, wiring };
}

const sha = (x: string | Uint8Array): string => crypto.createHash('sha256').update(x).digest('hex');
const ran = (r: CioRun | null | undefined, where: string): Extract<CioRun, { run: unknown }> => {
  if (!r || 'why' in r) throw new Error(`${where}: no run (${r && 'why' in r ? r.why : 'none'})`);
  return r as Extract<CioRun, { run: unknown }>;
};
function eightOf(s: ReturnType<Store['get']>, where: string, refs?: CioRefs): { b2: CioStage2; b3: CioStage3 } {
  const b2 = refs ? cioStage2OfState(s, refs) : cioStage2OfState(s), b3 = refs ? cioStage3OfState(s, refs) : cioStage3OfState(s);
  if (!b2 || 'why' in b2) throw new Error(`${where}: no stage 2 pages (${JSON.stringify(b2)})`);
  if (!b3 || 'why' in b3) throw new Error(`${where}: no stage 3 pages (${JSON.stringify(b3)})`);
  return { b2: b2 as CioStage2, b3: b3 as CioStage3 };
}

/** The eight further pages' view-models of the state's scope (the state's own edits and ticks); `refs` as cioRunOfState's. */
export function eightPagesOf(s: ReturnType<Store['get']>, where: string, refs?: CioRefs) {
  const { b2, b3 } = eightOf(s, where, refs);
  const st = cioStateOf(s);
  return { b2, b3, s2: STAGE2_IDS.map((id) => cioStage2PageVM(b2, id, st)), s3: STAGE3_IDS.map((id) => cioStage3PageVM(b3, id, st)) };
}

/** Every line and point of the eight pages on the store's scope, ticked. */
export function tickEight(store: Store): number {
  let n = 0;
  const { s2, s3 } = eightPagesOf(store.get(), 'tick');
  for (const vm of s2) for (const it of vm.sections.flatMap((x) => x.items)) { store.dispatch({ type: 'cio-tick', key: it.key, on: true }); n++; }
  for (const vm of s3) for (const it of [...vm.sections.flatMap((x) => x.items), ...vm.points]) { store.dispatch({ type: 'cio-tick', key: it.key, on: true }); n++; }
  return n;
}

/** One line per output: "<book> <scope> <what>" and its digest. */
export async function cioTenOutputsOf(id: (typeof PARITY_BOOKS)[number]): Promise<Record<string, string>> {
  const { store, wiring } = parityStore(id);
  const pins: Record<string, string> = {};
  for (const sc of store.get().lookthrough.result!.scopes) {
    store.dispatch({ type: 'scope-picked', key: sc.basis.key });
    const s = store.get();
    const at = `${id} ${sc.basis.key}`;
    const r = ran(cioRunOfState(s), at);
    pins[`${at} texts`] = sha(JSON.stringify(r.run.text));
    pins[`${at} page1-vm`] = sha(JSON.stringify(cioPage1VM(r, cioStateOf(s))));
    pins[`${at} page2-vm`] = sha(JSON.stringify(cioPage2VM(r)));
    const e = eightPagesOf(s, at);
    e.s2.forEach((vm, i) => { pins[`${at} ${STAGE2_IDS[i]}-vm`] = sha(JSON.stringify(vm)); });
    e.s3.forEach((vm, i) => { pins[`${at} ${STAGE3_IDS[i]}-vm`] = sha(JSON.stringify(vm)); });
    const deck = async (what: string): Promise<void> => {
      tickEverySlide(store); // CR-0035: these digests are of the full deck, the analyst toggles too
      const out = await store.exportFrameDeck({ kind: 'full' });
      if (out.kind !== 'deck') throw new Error(`${at} ${what}: no deck (${JSON.stringify(out)})`);
      pins[`${at} deck ${what}`] = out.result.sha256;
    };
    await deck('default');
    await store.exportWorkbook();
    pins[`${at} workbook`] = sha(wiring.last.xlsx!.bytes);
    tickEight(store);
    await deck('eight-ticked');
  }
  store.dispatch({ type: 'scope-picked', key: 'family' });
  return pins;
}
