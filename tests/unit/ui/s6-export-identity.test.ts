// covers: U-35 BR-3.6 BR-5.4
// W-138: a plan built THROUGH SECTION 6 (the worksheet's own functions: the "+ Add fund" entries and rows, the action select's
// rule, the typed field's commit, the cash tick, "Remove this row"), dispatched to the real store with the real wiring, leaves
// every Review Only export byte-identical: the full deck and the workbook on the same clock, with and without the plan (AC-03;
// the plan is in a file only in the With Rebalancing mode, design note section 4, D68 M7: the Moderator's decisions under the
// owner's delegation of 10 Dec 2026). Synthetic family syn-standard only; the files are compared as bytes, never opened in
// PowerPoint or Excel.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, type Store } from '../../../app/src/ui/store.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs, sampleBytes, AS_ON_30_SEP_2026 } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { addRowInput, changeAction, commitField, withQuantity, withRationale, worksheetVM as worksheetVMOf } from '../../../app/src/views/worksheet-vm.ts';
import type { AppState } from '../../../app/src/ui/store.ts';

/** W-139 (D120 (a)): the view-model reads the store's scenarioStatus() and fundList(), as the section does. */
let current: Store | null = null;
const worksheetVM = (s: AppState) => worksheetVMOf(s, { status: current!.scenarioStatus(), list: current!.fundList() });

/** The analyst's steps on the screen, as the section's handlers run them (s6-rebalancing.tsx). */
function buildThroughScreen(store: Store): void {
  current = store;
  const vm0 = worksheetVM(store.get());
  assert.equal(vm0.kind, 'review');
  if (vm0.kind !== 'review') return;
  const [e1, e2, e3] = vm0.entries;
  store.dispatch({ type: 'plan-row-add', row: addRowInput(e1!, 'combined', 'Exit', null)! });
  store.dispatch({ type: 'plan-row-add', row: addRowInput(e2!, 'combined', 'Partial Rebalance', { basis: 'pct', bp: 2500 })! });
  store.dispatch({ type: 'plan-row-add', row: addRowInput(e3!, 'combined', 'Top-Up', { basis: 'amount', paise: 50_000_000 })! });
  const s = store.get();
  const [r1, r2] = s.scenario.plan.rows;
  store.dispatch({ type: 'plan-row-change', id: r1!.id, row: changeAction(r1!, 'Partial Rebalance', 0)! });
  const vm = worksheetVM(store.get());
  if (vm.kind !== 'review') return;
  const c = commitField(vm.rows[1]!.amount, 'pct', '50', vm.unit);
  assert.equal(c.kind, 'change');
  if (c.kind === 'change') store.dispatch({ type: 'plan-row-change', id: r2!.id, row: withQuantity(store.get().scenario.plan.rows[1]!, c.q)! });
  store.dispatch({ type: 'plan-row-change', id: r2!.id, row: withRationale(store.get().scenario.plan.rows[1]!, 'Synthetic rationale text')! });
  store.dispatch({ type: 'plan-cash', on: true });
  store.dispatch({ type: 'plan-row-remove', id: store.get().scenario.plan.rows[2]!.id });
}

describe('W-138: Review Only exports are byte-identical with and without a plan built through section 6', () => {
  test('the full deck and the workbook (the real wiring, the same clock)', async () => {
    const make = async (plan: boolean) => {
      const w = nodeWiring();
      const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
      store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
      store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
      store.dispatch({ type: 'accept' });
      acknowledgeAllCatalogue(store);
      if (plan) {
        buildThroughScreen(store);
        const s = store.get();
        assert.equal(s.scenario.plan.rows.length, 2);
        assert.equal(s.scenario.audit.length, 8, 'every step reached the store');
        assert.equal(s.observations.mode, 'RO');
        current = store;
        const vm = worksheetVM(s);
        assert.equal(vm.kind === 'review' && vm.refused, false);
      }
      const deck = await store.exportFrameDeck({ kind: 'full' });
      assert.equal(deck.kind, 'deck');
      const pptx = w.last.pptx!.bytes;
      await store.exportWorkbook();
      return { pptx, xlsx: w.last.xlsx!.bytes };
    };
    const without = await make(false);
    const withPlan = await make(true);
    assert.ok(without.pptx.length > 10_000 && without.xlsx.length > 10_000);
    assert.equal(Buffer.from(withPlan.pptx).equals(Buffer.from(without.pptx)), true, 'the deck bytes');
    assert.equal(Buffer.from(withPlan.xlsx).equals(Buffer.from(without.xlsx)), true, 'the workbook bytes');
  });
});

// W-139: the same with proposed funds (by share, by amount, a listed fund and a typed name) and New Additions (a listed fund
// picked through the fund picker over the store's own fund list, and a typed name): a Review Only deck and workbook stay
// byte-identical to the same files with no plan (the plan reaches a file only in With Rebalancing, D68 M7). The store's
// fund list is built on first use and the same array on every read (Store.fundList, W-136).
import { newAdditionInput, parseAmount, pickerVM, withDestinationAdded, withDestinationShare } from '../../../app/src/views/worksheet-vm.ts';

describe('W-139: Review Only exports are byte-identical with and without a plan of proposed funds and New Additions', () => {
  test('the full deck and the workbook (the real wiring, the same clock); the fund list built once, the same array', async () => {
    const make = async (plan: boolean) => {
      const w = nodeWiring();
      const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
      store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
      store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
      store.dispatch({ type: 'accept' });
      acknowledgeAllCatalogue(store);
      if (plan) {
        current = store;
        const list = store.fundList();
        assert.ok(list !== null && list.length >= 4706, String(list?.length));
        assert.equal(store.fundList(), list, 'the same array (memoised)');
        const vm0 = worksheetVM(store.get());
        if (vm0.kind !== 'review') throw new Error('no review');
        const ctx = vm0.pick;
        const found = pickerVM(list, 'hdfc mid', ctx).results;
        assert.ok(found.length >= 2);
        store.dispatch({ type: 'plan-row-add', row: addRowInput(vm0.entries[0]!, 'combined', 'Exit', null)! });
        let row = store.get().scenario.plan.rows[0]!;
        store.dispatch({ type: 'plan-row-change', id: row.id, row: withDestinationAdded(row, found[0]!.choice)! });
        row = store.get().scenario.plan.rows[0]!;
        store.dispatch({ type: 'plan-row-change', id: row.id, row: withDestinationShare(row, 0, { basis: 'pct', bp: 5000 })! });
        row = store.get().scenario.plan.rows[0]!;
        store.dispatch({ type: 'plan-row-change', id: row.id, row: withDestinationAdded(row, pickerVM(list, 'Synthetic Typed Fund', ctx).typed!.choice)! });
        row = store.get().scenario.plan.rows[0]!;
        const p = parseAmount('0.01', vm0.unit);
        store.dispatch({ type: 'plan-row-change', id: row.id, row: withDestinationShare(row, 1, { basis: 'amount', paise: p.ok ? p.value : 0 })! });
        const client = vm0.clients[0]!.value;
        store.dispatch({ type: 'plan-row-add', row: { ...newAdditionInput(found[1]!.choice, client), add: { basis: 'amount', paise: 10_000_000 } } });
        store.dispatch({ type: 'plan-row-add', row: newAdditionInput({ kind: 'typed', name: 'Synthetic Gilt Fund' }, client) });
        const s = store.get();
        assert.equal(s.scenario.plan.rows.length, 3);
        assert.equal(s.scenario.audit.length, 7, 'every step reached the store');
        assert.equal(s.observations.mode, 'RO');
        const vm = worksheetVM(s);
        assert.equal(vm.kind === 'review' && vm.rows[0]!.dests!.length, 2);
        assert.equal(vm.kind === 'review' && vm.rows[2]!.refusal, 'Row 3: an addition must be above zero.', 'D120 (b): the row is kept');
        assert.equal(store.fundList(), list, 'still the same array after the edits');
      }
      const deck = await store.exportFrameDeck({ kind: 'full' });
      assert.equal(deck.kind, 'deck');
      const pptx = w.last.pptx!.bytes;
      await store.exportWorkbook();
      return { pptx, xlsx: w.last.xlsx!.bytes };
    };
    const without = await make(false);
    const withPlan = await make(true);
    assert.equal(Buffer.from(withPlan.pptx).equals(Buffer.from(without.pptx)), true, 'the deck bytes');
    assert.equal(Buffer.from(withPlan.xlsx).equals(Buffer.from(without.xlsx)), true, 'the workbook bytes');
  });
});
