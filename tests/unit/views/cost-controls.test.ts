// covers: U-27 E-60 OD-9 OD-10 KI-060 KI-035
// Section 9's Portfolio Cost controls (W-175; CR-0036): the ratio of the plan held, the distributor filter that re-bases the weights and the
// tiles, an analyst's ratio typed in a scheme's cell (350 bps kept, KI-060), double-click to reset, and the choices cleared
// with the family (OD-10). Figures hand-worked from the committed Expense Ratio file:
//   A Aditya Birla SL Large Cap Fund-Reg(G)  0.6 Cr  North  r 0.0134  d 0.0079
//   B 360 ONE Liquid Fund-Reg(G)             0.3 Cr  South  r 0.0030  d 0.0020
//   C Sovereign Gold Bond 2.50% 2031         0.1 Cr  North  0 (no expense ratio)
//   D Sample Unknown Opportunities Fund      0.1 Cr  South  unmatched: not given (OD-9), under MF (CR-0068)
// CR-0036 (item 7): D has no ratio, so it is left out of the average and the coverage says so: all, (0.0134 x 0.6 +
// 0.003 x 0.3) / 1.0 = 89.40 bps on 1.0 of 1.1 Cr, 90.9%. With A held in the Direct plan (0.0079): 0.00564 / 1.0 = 56.40 bps.
// North: 0.0134 x 0.6 / 0.7 = 114.86 bps, coverage 100%. A at 350 bps: 0.0219 / 1.0 = 219.00 bps. Invented names.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import * as TF from '../../helpers/two-families.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { createStore, NO_COST, type Store } from '../../../app/src/ui/store.ts';
import { portfolioCost, type ErTable } from '../../../app/src/engine/cost.ts';
import { buildCostVM, type CostVM } from '../../../app/src/views/cost-vm.ts';

const TABLE = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's9-annexure.tsx');
const A = 'Aditya Birla SL Large Cap Fund-Reg(G)';
const row = (name: string, asset: string, mv: number, o: Record<string, unknown> = {}) => bookRow({ name, asset, mv, client: 'Vela Client One', ...o } as never);
const BOOK = [
  row(A, 'Equity', 6e6, { amc: 'Aditya', cat: 'Large Cap Fund', dist: 'Vela Adviser North', folio: 'C1' }),
  row('360 ONE Liquid Fund-Reg(G)', 'Debt', 3e6, { amc: '360', cat: 'Liquid', dist: 'Vela Adviser South', folio: 'C2' }),
  row('Sovereign Gold Bond 2.50% 2031', 'Commodity', 1e6, { product: 'Bonds', cat: 'Gold', dist: 'Vela Adviser North', folio: 'C3' }),
  row('Sample Unknown Opportunities Fund', 'Equity', 1e6, { amc: 'Sample', cat: 'Thematic Fund', dist: 'Vela Adviser South', folio: 'C4' }),
];

function storeWith(book = BOOK): Store {
  const { w } = TF.familyWiring();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: TF.screenerPort().port });
  store.dispatch({ type: 'file-picked', fileName: 'cost.xlsx', bytes: baseWith(book as never) });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  acknowledgeAllCatalogue(store);
  return store;
}
const vmOf = (s: Store): CostVM => { const st = s.get(); return buildCostVM(portfolioCost(st.review!.holdings, st.cost, TABLE)); };
const kpi = (vm: CostVM, id: string): string => vm.kpis.find((k) => k.id === id)!.text;

type V = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
/** Every element of a rendered tree whose props pass the test (function components expanded). */
function find(node: unknown, pass: (p: Record<string, unknown>) => boolean, out: V[] = []): V[] {
  if (Array.isArray(node)) { for (const c of node) find(c, pass, out); return out; }
  if (!node || typeof node !== 'object' || !('props' in node)) return out;
  const v = node as V;
  if (typeof v.type === 'function') return find((v.type as (p: unknown) => unknown)(v.props), pass, out);
  if (pass(v.props)) out.push(v);
  return find(v.props.children, pass, out);
}

describe('W-175: the Portfolio Cost controls', () => {
  test('each fund at the plan held, hand-worked', () => {
    const s = storeWith();
    let vm = vmOf(s);
    assert.equal(kpi(vm, 'cost-bps'), '89.4 bps');
    assert.equal(kpi(vm, 'cost-pct'), '0.894%');
    assert.equal(kpi(vm, 'annual'), 'Rs 0.01 Cr');
    assert.equal(kpi(vm, 'coverage'), '90.9%');
    const d = vm.rows.find((r) => r.kind === 'scheme' && r.name === 'Sample Unknown Opportunities Fund');
    assert.ok(d && d.kind === 'scheme' && d.missing && d.group === 'MF' && d.erBps === 'Not given' && d.contribution === 'NA', 'OD-9: not given, never an estimate; a mutual fund all the same (CR-0068)');
    assert.ok(vm.notes.some((n) => /^One instrument has no fee on record: its ratio is "Not given"/.test(n)));
    s.dispatch({ type: 'cost-plan', plan: 'direct' });
    assert.equal(kpi(vmOf(s), 'cost-bps'), '89.4 bps', 'the Performance section\'s plan moves no cost');
    const DIRECT = 'Aditya Birla SL Large Cap Fund(G)-Direct Plan';
    vm = vmOf(storeWith([row(DIRECT, 'Equity', 6e6, { amc: 'Aditya', cat: 'Large Cap Fund', dist: 'Vela Adviser North', folio: 'C1' }), ...BOOK.slice(1)]));
    assert.equal(kpi(vm, 'cost-bps'), '56.4 bps');
    assert.equal(vm.slide.kpis[0]!.text, '56 bps');
  });

  test('the distributor filter re-bases the weights, the tiles and the slide; a name the book does not have is dropped', () => {
    const s = storeWith();
    s.dispatch({ type: 'cost-distributor', name: 'Vela Adviser North' });
    const vm = vmOf(s);
    assert.equal(kpi(vm, 'cost-bps'), '114.9 bps');
    assert.equal(kpi(vm, 'coverage'), '100.0%');
    const a = vm.rows.find((r) => r.kind === 'scheme' && r.name === A);
    assert.equal(a && a.kind === 'scheme' ? a.weight : null, '85.71%');
    assert.deepEqual(vm.distributors, ['Vela Adviser North', 'Vela Adviser South']);
    assert.ok(vm.slide.notes.includes('Filtered to distributor: Vela Adviser North (weights re-based to this distributor).'));
    const total = vm.slide.rows.at(-1)!;
    assert.ok(total.kind === 'total' && total.cells[1] === '0.70' && total.cells[4] === '115 bps');
    // the IPS Portfolio Cost row reads the whole book's cost, whatever the filter
    const st = s.get();
    assert.equal(portfolioCost(st.review!.holdings, st.cost, TABLE).fullWtdSum.toFixed(8), (0.00894 / 1.0).toFixed(8));
    s.dispatch({ type: 'cost-distributor', name: 'No Such Adviser' });
    assert.equal(vmOf(s).distributor, null);
  });

  test('an analyst ratio of 350 bps is kept as typed (KI-060), and double-click resets it', async () => {
    const s = storeWith();
    const CostBlock = (await loadTsx(FILE))['CostBlock'] as (p: unknown) => unknown;
    const calls: Array<[string, number | null]> = [];
    const on = { distributor: () => {}, er: (n: string, b: number | null) => { calls.push([n, b]); s.dispatch({ type: 'cost-er', name: n, bps: b }); } };
    const inputOf = (vm: CostVM): V => find(CostBlock({ vm, on }), (p) => p['aria-label'] === `Expense ratio of ${A} in bps`)[0]!;
    let input = inputOf(vmOf(s));
    assert.equal(input.props['value'], '134.0');
    (input.props['onChange'] as (e: unknown) => void)({ currentTarget: { value: '350' } });
    let vm = vmOf(s);
    assert.equal(kpi(vm, 'cost-bps'), '219.0 bps');
    input = inputOf(vm);
    assert.equal(input.props['value'], '350.0');
    assert.equal(input.props['data-edited'], 'true');
    (input.props['onDblClick'] as () => void)();
    vm = vmOf(s);
    assert.equal(kpi(vm, 'cost-bps'), '89.4 bps');
    (inputOf(vm).props['onChange'] as (e: unknown) => void)({ currentTarget: { value: '' } });
    assert.deepEqual(calls, [[A, 350], [A, null], [A, null]]);
    assert.deepEqual(s.get().cost.overrides, {});
  });

  test('the screen: no plan to choose, the distributor list and every row of the view-model', async () => {
    const s = storeWith();
    const CostBlock = (await loadTsx(FILE))['CostBlock'] as (p: unknown) => unknown;
    const vm = vmOf(s);
    const r = render(CostBlock({ vm, on: { distributor: () => {}, er: () => {} } }));
    for (const w of ['Each fund at the plan held', 'All Distributors', 'Vela Adviser North', 'PORTFOLIO WEIGHTED AVG COST', 'MF Subtotal', 'Other Subtotal', ...vm.notes]) assert.ok(r.text.includes(w), w);
    assert.equal(find(CostBlock({ vm, on: { distributor: () => {}, er: () => {} } }), (p) => 'aria-pressed' in p).length, 0);
    const typed = (name: string): V => find(CostBlock({ vm, on: { distributor: () => {}, er: () => {} } }), (p) => p['aria-label'] === `Expense ratio of ${name} in bps`)[0]!;
    assert.deepEqual([typed('Sample Unknown Opportunities Fund').props['value'], typed('Sample Unknown Opportunities Fund').props['placeholder']], ['', 'Not given'], 'the empty cell says why it is empty');
  });

  test('OD-10: the choices belong to the family; a new base file starts on Regular, every distributor, no analyst ratio', () => {
    const s = storeWith();
    s.dispatch({ type: 'cost-plan', plan: 'direct' });
    s.dispatch({ type: 'cost-distributor', name: 'Vela Adviser North' });
    s.dispatch({ type: 'cost-er', name: A, bps: 350 });
    assert.equal(s.get().cost.overrides[A], 0.035);
    s.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: baseWith(BOOK as never) });
    assert.deepEqual(s.get().cost, NO_COST);
    s.dispatch({ type: 'cost-plan', plan: 'direct' });
    s.dispatch({ type: 'remove' });
    assert.deepEqual(s.get().cost, NO_COST);
  });
});

describe('W-175: the screen deck carries C-25 as section 9 shows it', () => {
  test('the Annexure section deck: C-25, with the distributor and the analyst ratio set on screen', async () => {
    const { buildScreenDeck } = await import('../../../app/src/exports/pptx/screen-deck.ts');
    const { deckInputsOf } = await import('../../../app/src/ui/store.ts');
    const { loadPptxGenJS } = await import('../../helpers/pptxgenjs.ts');
    const { slideInventory } = await import('../../helpers/slide-inventory.ts');
    const s = storeWith();
    s.dispatch({ type: 'cost-distributor', name: 'Vela Adviser North' });
    s.dispatch({ type: 'cost-er', name: A, bps: 350 });
    const st = s.get();
    const inp = { ...deckInputsOf(st)!, irrReturns: null };
    assert.deepEqual(inp.cost!.choice, st.cost, 'the deck reads the choices of section 9');
    const lib = loadPptxGenJS();
    const deck = await buildScreenDeck({ ...inp, cost: { choice: st.cost, erTable: TABLE } }, { scope: 'section', sectionId: 'annexure', include: ['C-25'] }, { logo: null, now: () => '2026-12-17T00:00:00.000Z' }, lib);
    assert.equal(deck.kind, 'deck');
    if (deck.kind !== 'deck') return;
    assert.deepEqual(deck.slideIds, ['C-22', 'C-25', 'C-05'], 'a section deck: Performance, C-25 (ticked, CR-0035) and the disclaimer');
    const inv = await slideInventory(deck.bytes, lib.JSZip);
    const vm = buildCostVM(portfolioCost(st.review!.holdings, st.cost, TABLE));
    const cost = inv.slides.find((x) => x.tables.some((t) => t.name === 'C-25 table'))!;
    const cells = cost.tables.find((t) => t.name === 'C-25 table')!.rows.slice(1).map((r) => r.cells.map((c) => c.text));
    const want = vm.slide.rows.map((r) => (r.kind === 'group' ? [r.label, '', '', '', ''] : [...r.cells]));
    assert.equal(want.at(-1)!.at(-1), '300 bps', 'CR-0043: the total in whole bps, with the unit');
    assert.deepEqual(cells, want);
    // A at 350 bps over North's 0.7 Cr: 0.035 x 0.6 / 0.7 = 300.00 bps
    assert.equal(vm.slide.kpis[0]!.text, '300 bps');
  });
});
