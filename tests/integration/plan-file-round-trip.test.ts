// covers: U-35 E-135
// CR-0073: a plan saved to a file, the page closed, the same base file read by a new page and the plan loaded from the file: the plan, its
// deck and its workbook are those from before, byte for byte (the clock stands still in both). Through the real store with the real
// wiring, on the sample family (tools/make-sample-base.js). What the file holds and what is left out of it: tests/unit/views/plan-file.test.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { FundChoice, Quantity, ScenarioRow } from '../../app/src/model/scenario.ts';
import type { Store } from '../../app/src/ui/store.ts';
import type { ScenarioOutcome } from '../../app/src/engine/scenario.ts';
import { auditNameLeaks } from '../../app/src/services/audit-log.ts';
import { joinPlan, planReviewOf, readPlanFile, type PlanLoad } from '../../app/src/views/plan-file.ts';
import { clientKeyOf } from '../../app/src/views/tax-vm.ts';
import { newAdditionInput, withDestinationAdded, withDestinationShare, withQuantity, withRationale, withWhen, type FundEntry } from '../../app/src/views/worksheet-vm.ts';
import { NODE_BUILD, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { entry, familyA, planned } from '../helpers/rebalancing-plan.ts';
import { readXlsx, sheetTable } from '../helpers/xlsx-read.ts';

const wiring = (): NodeWiring => nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
const rowsOf = (store: Store): readonly ScenarioRow[] => store.get().scenario.plan.rows;
const bare = (store: Store): object[] => rowsOf(store).map(({ id: _id, ...rest }) => rest);
const change = (store: Store, i: number, to: (row: ScenarioRow) => unknown): void => {
  const row = rowsOf(store)[i]!;
  const next = to(row);
  assert.ok(next, `row ${i + 1} takes the change`);
  store.dispatch({ type: 'plan-row-change', id: row.id, row: next as never });
};
const loadFrom = (store: Store, text: string): PlanLoad => {
  const file = readPlanFile(text);
  assert.ok(!('refused' in file), JSON.stringify(file));
  return joinPlan(file, planReviewOf(store.get().review!), store.fundList());
};

/** The helper's plan with everything a plan can hold besides: a listed and a typed fund, amounts, "when to sell", a reason, a new addition. */
function filled(w: NodeWiring): Store {
  const store = planned(w);
  const listed = store.fundList()!.filter((e) => !e.held && e.choice.list === 'MF_PERF' && e.choice.assetClass === 'Debt');
  assert.ok(listed.length > 1, 'the lists have funds nobody holds');
  const amount = (paise: number): Quantity => ({ basis: 'amount', paise });
  change(store, 0, (row) => withWhen(row, 'march'));
  change(store, 0, (row) => withRationale(row, 'One fund less.\n"Quoted", with a line of its own.'));
  for (const fund of [listed[0]!.choice, { kind: 'typed', name: 'Sample Typed Fund' }] as FundChoice[]) change(store, 1, (row) => withDestinationAdded(row, fund));
  change(store, 1, (row) => withDestinationShare(row, 0, { basis: 'pct', bp: 3333 }));
  change(store, 1, (row) => withDestinationShare(row, 1, amount(1_234_567)));
  change(store, 1, (row) => withDestinationShare(row, 2, { basis: 'pct', bp: 1 }));
  const client = (entry(store, 'Aditya Birla SL Midcap Fund(G)') as FundEntry).clients[0]!.client as string;
  store.dispatch({ type: 'plan-row-add', row: withQuantity({ ...newAdditionInput(listed[1]!.choice, client), id: 'row:0' } as ScenarioRow, amount(40_000_001))! });
  store.dispatch({ type: 'plan-row-remove', id: rowsOf(store)[2]!.id }); // so that the ids of the rows have a gap, as after an afternoon's work
  store.dispatch({ type: 'plan-cash', on: true });
  store.dispatch({ type: 'ips-profile', profile: 2 });
  const [one, two] = store.get().review!.clients.map((c) => clientKeyOf(c.id)) as [string, string];
  store.dispatch({ type: 'tax-choice', choice: { slab: { [one]: 20 }, used: { [two]: 60_000 }, surcharge: { [one]: 15 } } }); // W-319
  return store;
}

/** What the plan does to each holding, by its client and name and by the place of the rows: a row that is loaded, and the holding it adds, have ids of their own. */
function changesOf(store: Store, o: Extract<ScenarioOutcome, { kind: 'applied' }>): object[] {
  const at = rowsOf(store).map((r) => r.id), named = new Map([...store.get().review!.holdings, ...o.after].map((x) => [x.id, `${x.clientLabel}, ${x.instrumentName}`]));
  return o.changes.map(({ holdingId, rowIds, ...what }) => ({ ...what, holding: named.get(holdingId), rows: rowIds.map((id) => at.indexOf(id)) }));
}

/** The deck and the workbook with the plan, as downloaded. */
async function filesOf(store: Store, w: NodeWiring): Promise<{ deck: Uint8Array; sheets: Map<string, unknown> }> {
  store.dispatch({ type: 'review-mode', mode: 'RB' });
  store.dispatch({ type: 'deck-pick', id: 'C-28', on: true });
  const out = await store.exportFrameDeck({ kind: 'picked' });
  assert.equal(out.kind, 'deck', JSON.stringify(out));
  await store.exportWorkbook();
  return { deck: w.last.pptx!.bytes, sheets: new Map(readXlsx(w.last.xlsx!.bytes).sheets.map((s) => [s.name, sheetTable(s)])) };
}

describe('a plan saved, the page closed, the plan loaded by a new page', async () => {
  const w1 = wiring(), before = filled(w1);
  const name = before.savePlan();
  const { text, fileName } = w1.last.plan!;
  const saved = bare(before);
  const w2 = wiring(), after = familyA(w2);

  test('the file: one download, named by the date and no client; the plan stays as it was', () => {
    assert.deepEqual([name, fileName, rowsOf(before).length], ['Rebalancing-Plan_2026-09-30.json', 'Rebalancing-Plan_2026-09-30.json', 3]);
    assert.deepEqual(bare(before), saved);
    assert.equal((JSON.parse(text) as Record<string, unknown>)['version of the page'], NODE_BUILD.buildId);
  });
  test('the plan: every row as it was, its figures as typed, the cash tick and the profile', () => {
    const load = loadFrom(after, text);
    assert.deepEqual([load.total, load.left, load.notes], [3, [], []]);
    after.loadPlan(load);
    assert.deepEqual(bare(after), saved);
    assert.deepEqual([after.get().scenario.plan.keepUnallocatedAsCash, after.get().ipsProfile, after.get().tax], [true, 2, before.get().tax]);
    const [a, b] = [before.scenarioStatus(), after.scenarioStatus()];
    assert.ok(a.kind === 'outcome' && b.kind === 'outcome' && a.outcome.kind === 'applied' && b.outcome.kind === 'applied', JSON.stringify([a.kind, b.kind]));
    const [was, is] = [changesOf(before, a.outcome), changesOf(after, b.outcome)];
    assert.ok(was.length > 5 && was.every((c) => !('rows' in c && (c.rows as number[]).includes(-1))));
    assert.deepEqual([b.outcome.totals, is], [a.outcome.totals, was]);
  });
  test('its deck is the same to the byte, and its workbook the same but for the record of the work', async () => {
    const [a, b] = [await filesOf(before, w1), await filesOf(after, w2)];
    assert.ok(Buffer.from(a.deck).equals(Buffer.from(b.deck)), 'the two decks differ');
    assert.deepEqual([...b.sheets.keys()], [...a.sheets.keys()]);
    const other = [...a.sheets.keys()].filter((k) => { try { assert.deepEqual(b.sheets.get(k), a.sheets.get(k)); return false; } catch { return true; } });
    assert.deepEqual(other, ['Audit Log']);
  });
  test('the record: that it was saved, and that one was loaded, without a name or a figure', () => {
    const a = before.get().scenario.audit, b = after.get().scenario.audit;
    assert.equal(a.filter((e) => /saved to a file/.test(e.summary)).length, 1);
    assert.match(b[0]!.summary, /a saved plan loaded/);
    assert.equal(new Set(a.map((e) => e.id)).size, a.length);
    const names = before.get().review!.holdings.flatMap((h) => [h.instrumentName, h.clientLabel ?? '']).filter((s) => s !== '');
    assert.ok(names.length > 10);
    assert.deepEqual(auditNameLeaks([...a, ...b], names), []);
  });
});

describe('what is not on the file\'s side', () => {
  test('nothing is saved without a plan, and nothing is loaded without a review', () => {
    const w = wiring(), store = familyA(w);
    assert.deepEqual([store.savePlan(), w.last.plan], [null, null]);
    const other = wiring();
    planned(other).savePlan();
    const load = loadFrom(store, other.last.plan!.text);
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().review, null);
    store.loadPlan(load);
    assert.deepEqual([rowsOf(store), store.savePlan()], [[], null]);
  });
  test('a plan on the screen is replaced whole: its rows go, the ids of the new ones are new', () => {
    const w = wiring(), store = planned(w);
    store.savePlan();
    const ids = rowsOf(store).map((r) => r.id);
    store.loadPlan(loadFrom(store, w.last.plan!.text));
    assert.equal(rowsOf(store).length, 3);
    assert.ok(rowsOf(store).every((r) => !ids.includes(r.id)));
  });
});
