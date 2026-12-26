// The new dashboard on one book (W-184): the real store with the real wiring, the plan entered through the worksheet's own
// functions, the full deck through the deck picker's export and the workbook through section 9's. Test code only.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { createStore, type Store } from '../../app/src/ui/store.ts';
import { FILE_BLOCK_TEXT, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { entry } from '../helpers/rebalancing-plan.ts';
import { pageLogos } from '../helpers/two-families.ts';
import { addRowInput, withDestinationAdded } from '../../app/src/views/worksheet-vm.ts';
import { draftRationale } from '../../app/src/views/rebalancing-after.ts';
import { mfAnalysis } from '../../app/src/engine/mf-analysis.ts';
import { mfaSources } from '../../app/src/data/mfa-sources.ts';
import { mfaAsOn } from '../../app/src/views/mfa-vm.ts';
import type { ScenarioRow } from '../../app/src/model/scenario.ts';
import type { BookInput } from './both-live.ts';

export type NewRun = { deck: Uint8Array; slideIds: string[]; book: Uint8Array; store: Store;
  /** The deck of each client's own scope: the holdings slide (C-21) is drawn there and not in the family's deck. */
  clientDecks: Array<{ client: string; deck: Uint8Array }> };

function enter(store: Store, b: BookInput): void {
  for (const r of b.plan ?? []) {
    const e = entry(store, r.fund);
    const c = e.clients.find((x) => x.label === r.client);
    if (!c) throw new Error(`${r.client} does not hold ${r.fund}`);
    const q = r.action === 'Partial Rebalance' ? { basis: 'pct' as const, bp: r.pct * 100 } : null;
    // as section 6's Add button does: the row with the rationale drafted from the fund's whole holding
    const review = store.get().review!;
    const rationale = draftRationale(review.holdings.filter((h) => e.holdingIds.includes(h.id)), review, store.get().performance, mfAnalysis({ holdings: review.holdings, ...mfaSources(mfaAsOn(review)) }));
    store.dispatch({ type: 'plan-row-add', row: { ...addRowInput(e, c.client as string, r.action, q)!, rationale } });
    if (!r.to.length) continue;
    let row = store.get().scenario.plan.rows.at(-1)!;
    for (const t of r.to) row = { ...withDestinationAdded(row, { kind: 'held', holdingIds: entry(store, t.fund).holdingIds })!, id: row.id } as ScenarioRow;
    if (row.action !== 'Exit' && row.action !== 'Partial Rebalance') continue;
    const { id, ...rest } = { ...row, destinations: row.destinations.map((d, i) => ({ ...d, share: { basis: 'pct' as const, bp: r.to[i]!.pct * 100 } })) };
    store.dispatch({ type: 'plan-row-change', id, row: rest as never });
  }
}

/** The page's embedded data blocks (its refdata-<NAME> elements) from the committed files they are built from: the risk ratios,
 * the expense ratios, the fund managers and the Market Update are read from the page itself, not through the wiring. */
function withPageBlocks<T>(run: () => Promise<T>): Promise<T> {
  const g = globalThis as unknown as { document?: unknown };
  const keep = g.document;
  g.document = { getElementById: (id: string) => { const t = /^refdata-/.test(id) ? FILE_BLOCK_TEXT(id) : null; return t === null ? null : { textContent: t }; } };
  return run().finally(() => { if (keep === undefined) delete g.document; else g.document = keep; });
}

/** Loads a book into the new dashboard and takes its full deck and its workbook. */
export const runNew = (b: BookInput): Promise<NewRun> => withPageBlocks(() => run(b));

async function run(b: BookInput): Promise<NewRun> {
  const w = nodeWiring();
  const logos = pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: `${b.id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  if (store.get().upload.stage !== 'review') throw new Error(`${b.id}: the base file was not accepted: ${JSON.stringify(store.get().upload.error)}`);
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  store.dispatch({ type: 'family-label', label: b.family });
  if (b.irr) {
    store.dispatch({ type: 'irr-picked', fileName: `${b.id}-irr.xlsx`, bytes: b.irr });
    store.dispatch({ type: 'irr-accept' });
    if (store.get().irr.stage !== 'review') throw new Error(`${b.id}: the IRR file was not accepted: ${JSON.stringify(store.get().irr.error)}`);
  }
  if (b.plan?.length) {
    enter(store, b);
    store.dispatch({ type: 'review-mode', mode: 'RB' });
  }
  acknowledgeAllCatalogue(store);
  tickEverySlide(store); // CR-0035: the comparison reads every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  if (out.kind !== 'deck') throw new Error(`${b.id}: no deck: ${JSON.stringify(out).slice(0, 400)}`);
  await store.exportWorkbook();
  const { pptx, xlsx } = w.last;
  if (!pptx || !xlsx) throw new Error(`${b.id}: the files were not saved: ${JSON.stringify(store.get().exports ?? null).slice(0, 300)}`);
  const done = { deck: pptx.bytes, slideIds: pptx.slideIds ?? [], book: xlsx.bytes };
  const clientDecks: NewRun['clientDecks'] = [];
  for (const c of store.get().review!.clients) {
    store.dispatch({ type: 'scope-picked', key: `client:${c.id}` });
    acknowledgeAllCatalogue(store);
    const one = await store.exportFrameDeck({ kind: 'section', sectionId: 'holdings-performance' });
    if (one.kind === 'deck') clientDecks.push({ client: c.label, deck: w.last.pptx!.bytes });
  }
  store.dispatch({ type: 'scope-picked', key: 'family' });
  return { ...done, clientDecks, store };
}
