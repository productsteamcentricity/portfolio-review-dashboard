// W-241 (CR-0025): what the two CIO pages print on a parity book, scope by scope, as SHA-256 digests: the pages' texts
// (the engine's run.text), their view-models (cioPage1VM, cioPage2VM), the two section decks that carry slides C-44 and
// C-45, and the workbook (sheets CIO page 1 and CIO page 2 among the others). Store only, the default IPS profile, no value of
// the analyst's. Written against main's store API as well (c5875a12), so the same file run on main's tree gives the pins
// tests/parity/cio-main-pins.json held (W-241). W-243: on release/batch-4 test (c) compares the ten pages with step 2 instead
// (tests/helpers/cio-ten-outputs.ts, tests/parity/cio-batch4-step2-pins.json); parityStore is still used by (a) and (b).
// Synthetic books only.

import crypto from 'node:crypto';
import { cioRunOfState, cioStateOf, createStore, type Store } from '../../app/src/ui/store.ts';
import { cioPage1VM, cioPage2VM, type CioRun } from '../../app/src/views/cio-pages-vm.ts';
import { nodeWiring, type NodeWiring } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { bookById } from '../parity/both-books.ts';

export const PARITY_BOOKS = ['family-a', 'sweep-1'] as const;
const sha = (x: string | Uint8Array): string => crypto.createHash('sha256').update(x).digest('hex');

/** The parity book through the store, as the CIO agreement test loads it (base file, as-on day, the IRR file when given). */
export function parityStore(id: (typeof PARITY_BOOKS)[number]): { store: Store; wiring: NodeWiring } {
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

const ran = (r: CioRun | null | undefined, where: string): Extract<CioRun, { run: unknown }> => {
  if (!r || 'why' in r) throw new Error(`${where}: no run (${r && 'why' in r ? r.why : 'none'})`);
  return r as Extract<CioRun, { run: unknown }>;
};

/** One line per output: "<book> <scope> <what>" and its digest; `texts` keeps the page texts for a row-by-row report. */
export async function cioOutputsOf(id: (typeof PARITY_BOOKS)[number]): Promise<{ pins: Record<string, string>; texts: Record<string, string[]> }> {
  const { store, wiring } = parityStore(id);
  const pins: Record<string, string> = {};
  const texts: Record<string, string[]> = {};
  for (const sc of store.get().lookthrough.result!.scopes) {
    store.dispatch({ type: 'scope-picked', key: sc.basis.key });
    const s = store.get();
    const at = `${id} ${sc.basis.key}`;
    const r = ran(cioRunOfState(s), at);
    const words = [r.run.text.page1, r.run.text.page2].flatMap((p, i) => (p ? p.sections.flatMap((x) => x.items.map((it) => `p${i + 1} ${x.heading}: ${it.text}`)) : []));
    texts[at] = words;
    pins[`${at} texts`] = sha(JSON.stringify(r.run.text));
    pins[`${at} page1-vm`] = sha(JSON.stringify(cioPage1VM(r, cioStateOf(s))));
    pins[`${at} page2-vm`] = sha(JSON.stringify(cioPage2VM(r)));
    for (const sectionId of ['portfolio-overview']) {
      const out = await store.exportFrameDeck({ kind: 'section', sectionId });
      if (out.kind !== 'deck') throw new Error(`${at} ${sectionId}: no deck (${JSON.stringify(out)})`);
      pins[`${at} deck ${sectionId}`] = out.result.sha256;
    }
    await store.exportWorkbook();
    pins[`${at} workbook`] = sha(wiring.last.xlsx!.bytes);
  }
  store.dispatch({ type: 'scope-picked', key: 'family' });
  return { pins, texts };
}
