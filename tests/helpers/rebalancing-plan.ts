// W-177: family-a (tools/make-sample-base.js) accepted in the real store with the real wiring, and one plan built through the
// worksheet's own functions: an Exit of a Client A fund to two Client A funds (60/40), a Partial Rebalance (25%) of a Client B
// fund to a Client B fund, and a Top-Up (0.05 Crore, fresh money). Synthetic data only.

import { createStore, type Store } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring, type NodeWiring } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { addRowInput, withDestinationAdded, worksheetVM, type FundEntry } from '../../app/src/views/worksheet-vm.ts';
import type { ScenarioRow } from '../../app/src/model/scenario.ts';

export function familyA(w: NodeWiring = nodeWiring()): Store {
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('family-a');
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: 20726 });
  acknowledgeAllCatalogue(store);
  return store;
}

export const entries = (store: Store): FundEntry[] => {
  const v = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (v.kind !== 'review') throw new Error('no review');
  return v.entries;
};
export const entry = (store: Store, name: string): FundEntry => entries(store).find((e) => e.name === name)!;
const last = (store: Store): ScenarioRow => store.get().scenario.plan.rows.at(-1)!;
const share = (row: ScenarioRow, bps: number[]): ScenarioRow => (row.action === 'Exit' || row.action === 'Partial Rebalance'
  ? { ...row, destinations: row.destinations.map((d, i) => ({ ...d, share: { basis: 'pct' as const, bp: bps[i]! } })) } : row);

/** One client's plan both pages read the same way: an Exit to two held funds of the same client, a Partial Rebalance to a held
 * fund of the same client, and a Top-Up (fresh money). */
export function planned(w: NodeWiring = nodeWiring()): Store {
  const store = familyA(w);
  const add = (name: string, client: string, action: 'Exit' | 'Partial Rebalance' | 'Top-Up', q: Parameters<typeof addRowInput>[3]) => {
    const e = entry(store, name);
    const c = e.clients.find((x) => x.label === client)!;
    store.dispatch({ type: 'plan-row-add', row: addRowInput(e, c.client as string, action, q)! });
  };
  const dest = (names: string[], bps: number[]) => {
    let row = last(store);
    for (const n of names) row = { ...withDestinationAdded(row, { kind: 'held', holdingIds: entry(store, n).holdingIds })!, id: row.id } as ScenarioRow;
    const { id, ...rest } = share(row, bps);
    store.dispatch({ type: 'plan-row-change', id, row: rest as never });
  };
  add('360 ONE Multi Asset Allocation Fund-Reg(G)', 'Sample Client A', 'Exit', null);
  dest(['360 ONE Flexicap Fund-Reg(G)', '360 ONE Dynamic Term Fund-Reg(G)'], [6000, 4000]);
  add('Aditya Birla SL Small Cap Fund(G)', 'Sample Client B', 'Partial Rebalance', { basis: 'pct', bp: 2500 });
  dest(['360 ONE Liquid Fund-Reg(G)'], [10000]);
  add('Aditya Birla SL Midcap Fund(G)', 'Sample Client B', 'Top-Up', { basis: 'amount', paise: 50_000_000 });
  return store;
}

