// covers: E-62 U-29 KI-067 KI-081 N-5 AC-20
// W-179: the Current vs Sample slide, C-26. It prints section 6's view-model (views/cvs-vm.ts, the store's cvs()) cell for
// cell: the allocation table, the projections table (KI-081: "Exp. Return %" headers and the inflation rows), the
// Unallocated statement and a native chart of the group rows; nothing hard-coded (N-5). Long names, the most rows the table
// can have, and an empty review (no slide, with the picker's reason; a Review Only deck never holds it, AC-03). Invented and
// public scheme names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { CVS, unallocatedName, type CvsVM } from '../../../app/src/views/cvs-vm.ts';
import { HYBRID_SPLIT_NOTE } from '../../../app/src/views/ips-vm.ts';
import { NA_NOTE } from '../../../app/src/exports/pptx/client-table.ts';
import { C26_LAYOUT, C26_NAMES, c26AllocationRows, c26ProjectionRows, c26Text, renderC26 } from '../../../app/src/exports/pptx/components/C-26-current-vs-sample.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { deckPlanOf, R_C26_SCOPE } from '../../../app/src/views/deck-picker-vm.ts';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';
import { deckChange } from '../../../app/src/exports/pptx/deck-format.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, lib } from './sheet-deck.ts';

const AS_ON = ymdToDay(2026, 9, 30)!;
type R = [string, string, number, string?, string?];
const book = (rows: R[]) => baseWith(rows.map(([name, asset, cr, product, cat]) => bookRow({ name, asset, mv: Math.round(cr * 1e7), invested: Math.round(cr * 0.8e7), product: product ?? 'Mutual Funds', cat: cat ?? '' })));
function store(rows: R[]): Store {
  const s = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  s.dispatch({ type: 'file-picked', fileName: 'cvs.xlsx', bytes: book(rows) });
  s.dispatch({ type: 'as-on', day: AS_ON });
  s.dispatch({ type: 'accept' });
  return s;
}
const BOOK: R[] = [
  ['HDFC Large Cap Fund(G)', 'Equity', 6.0], ['HDFC Short Term Fund(G)', 'Debt', 2.5],
  ['Aditya Birla SL Conservative Hybrid Fund(G)', 'Hybrid', 1.0], ['Zzyzx Notional Balanced Hybrid Fund(G)', 'Hybrid', 0.5],
];
const present = (vm: CvsVM): Extract<CvsVM, { present: true }> => { if (!vm.present) throw new Error(vm.reason); return vm; };
const tableText = (s: Slide, name: string): string[][] => s.tables.find((t) => t.name === name)!.rows.map((r) => r.cells.map((c) => c.text));
const shape = (s: Slide, name: string) => s.shapes.find((x) => x.name === name);

async function slideOf(vm: CvsVM) {
  const { inv, result } = await deckOf((pptx) => renderC26(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
  return { s: inv.slides[0]!, result, n: inv.slides.length };
}

describe('C-26 prints the view-model, cell for cell', () => {
  test('a book with an Unallocated hybrid, then a typed return: both tables, the note, the chart, the footnote', async () => {
    const st = store(BOOK);
    for (const typed of [false, true]) {
      if (typed) st.dispatch({ type: 'cvs', edit: { kind: 'un', k: 'cr', text: '8' } });
      const vm = present(st.cvs());
      const { s, result, n } = await slideOf(vm);
      assert.equal(n, 1);
      assertContentArea(s);
      assertLint(s);
      const alloc = tableText(s, C26_NAMES.table);
      assert.deepEqual(alloc, c26AllocationRows(vm));
      assert.deepEqual(alloc[0], ['Particulars', 'Current Alloc %', 'Current Exp. Return %', 'Sample Alloc %', 'Sample Exp. Return %', 'Delta Alloc'], 'KI-081: no "IRR%"');
      // the rows are the view-model's: each group, each row's four cells, the Unallocated row, the Grand Total
      let i = 1;
      for (const g of vm.groups) {
        assert.deepEqual(alloc[i++], [g.label, g.currAlloc, g.currRet, g.propAlloc, g.propRet, ''].map(c26Text)); // CR-0043: a missing figure is "NA"
        for (const r of g.rows) assert.deepEqual(alloc[i++], [c26Text(r.label), ...r.cells.map((c) => `${c.text}%`), deckChange(r.deltaText)]); // D-029: 'Debt – AIF' reads 'Debt AIF'
      }
      assert.deepEqual(alloc[i++], [unallocatedName(), vm.unalloc!.caText, typed ? '8.00%' : 'NA', vm.unalloc!.paText, 'NA', deckChange(vm.unalloc!.deltaText)]);
      assert.deepEqual(alloc[i++], [CVS.grand, vm.grand.currAlloc, vm.grand.currRet, vm.grand.propAlloc, vm.grand.propRet, ''].map(c26Text));
      assert.equal(alloc.length, i);
      const proj = tableText(s, C26_NAMES.projections);
      assert.deepEqual(proj, c26ProjectionRows(vm));
      assert.deepEqual(proj[1], [vm.comp.inflLabel, vm.comp.cadj, vm.comp.padj, ''].map(c26Text));
      vm.comp.years.forEach((y, k) => {
        assert.deepEqual(proj[2 + 2 * k], [y.label, y.cn, y.pn, y.dn].map(c26Text));
        assert.deepEqual(proj[3 + 2 * k], [CVS.real, y.cr, y.pr, ''].map(c26Text));
      });
      assert.equal(shape(s, C26_NAMES.note)!.text, c26Text(vm.slideNote!), 'the slide statement, no instruction to the analyst');
      assert.ok(typed || shape(s, C26_NAMES.note)!.text.endsWith('are shown as NA.'), 'D-029: no dash in the text');
      assert.ok(!vm.slideNote!.includes('Enter an expected return'));
      assert.equal(shape(s, 'chrome footnote')!.text, `${CVS.slideIllustrative} ${HYBRID_SPLIT_NOTE} ${NA_NOTE}`);
      assert.ok(shape(s, C26_NAMES.lead)!.text.startsWith(`Portfolio CMV: ₹ ${vm.cmvText} Cr`));
      assert.equal(s.charts.length, 1, 'a native chart');
      assert.deepEqual(result.chart.categories, ['Debt', 'Equity', 'Commodity', 'REITs / InvITs', unallocatedName()]);
      assert.deepEqual(result.chart.current, [...vm.groups.map((g) => Math.round(g.ca * 100) / 100), vm.unalloc!.ca]);
      // typed: the current total is known (hand-worked below); blank: "—" (OD-29)
      assert.equal(vm.grand.currRet === '—', !typed);
    }
  });

  test('CR-0076: with an arbitrage fund one more sentence in the footnote, whole; the fund is in the Debt row', async () => {
    const ARB: R = ['Axis Arbitrage Fund-Reg(G)', 'Hybrid', 2.0, 'Mutual Funds', 'Arbitrage Fund'];
    /* beside a fund that is split, and an Unallocated one: every sentence the footnote can have */
    const all = present(store([...BOOK, ARB]).cvs());
    const { s } = await slideOf(all);
    assertContentArea(s);
    assertLint(s);
    assert.equal(shape(s, 'chrome footnote')!.text, `${CVS.slideIllustrative} ${HYBRID_SPLIT_NOTE} ${CVS.arbitrageAsDebt} ${NA_NOTE}`);
    assert.deepEqual(tableText(s, C26_NAMES.table), c26AllocationRows(all));
    /* alone beside an equity fund: no fund is split here, 6 of 8 Crore equity and 2 debt; 75% x 14 + 25% x 6.75 = 12.1875% */
    const one = present(store([BOOK[0]!, ARB]).cvs());
    const alone = await slideOf(one);
    assert.equal(shape(alone.s, 'chrome footnote')!.text, `${CVS.slideIllustrative} ${CVS.arbitrageAsDebt} ${NA_NOTE}`);
    assert.deepEqual(alone.result.chart.current, [25, 75, 0, 0]);
    assert.deepEqual([one.groups[0]!.currAlloc, one.groups[1]!.currAlloc, one.grand.currRet], ['25.00%', '75.00%', '12.19%']);
  });

  test('hand-worked: one large-cap fund of 10 Cr; CMV typed 20; Sample return typed 16', async () => {
    const st = store([['HDFC Large Cap Fund(G)', 'Equity', 10]]);
    st.dispatch({ type: 'cvs', edit: { kind: 'cmv', text: '20', sig: present(st.cvs()).cmvSig } });
    st.dispatch({ type: 'cvs', edit: { kind: 'cell', g: 1, r: 0, field: 'propRet', text: '16' } });
    const vm = present(st.cvs());
    // 100% Equity MF; current 14.00%, sample 16.00%; real (1.14 / 1.065 - 1) = 7.04%; 20 x 1.14^3 = 29.63; 20 x 1.16^3 = 31.22
    assert.deepEqual([vm.grand.currRet, vm.grand.propRet, vm.comp.cadj], ['14.00%', '16.00%', '7.04%']);
    assert.deepEqual([vm.comp.years[0]!.cn, vm.comp.years[0]!.pn, vm.comp.years[0]!.dn], ['₹ 29.6 Cr', '₹ 31.2 Cr', '+1.6 Cr']);
    const { s } = await slideOf(vm);
    assert.deepEqual(tableText(s, C26_NAMES.projections)[2], ['Valuation After 3Y, Nominal', '₹ 29.6 Cr', '₹ 31.2 Cr', '+1.6 Cr']);
    assert.equal(shape(s, C26_NAMES.note), undefined, 'no Unallocated share, no note');
    assert.equal(tableText(s, C26_NAMES.table).length, 1 + 4 + 16 + 1);
  });

  test('long names and the most rows: six unknown hybrids of 120-character names; allocations typed off 100% (the remaining row)', async () => {
    const long = (k: number): string => `Zzyzx Notional ${k} Balanced Hybrid Fund ${'with a very long invented plan name '.repeat(3)}(G)`.slice(0, 120);
    const st = store([['HDFC Large Cap Fund(G)', 'Equity', 3], ...[1, 2, 3, 4, 5, 6].map((k): R => [long(k), 'Hybrid', 0.5])]);
    st.dispatch({ type: 'cvs', edit: { kind: 'cell', g: 0, r: 1, field: 'currAlloc', text: '12' } });
    const vm = present(st.cvs());
    assert.ok(vm.remaining !== null && vm.unalloc !== null);
    assert.ok(vm.slideNote!.includes('and 1 more'));
    const { s, result } = await slideOf(vm);
    assertContentArea(s);
    assertLint(s);
    const alloc = tableText(s, C26_NAMES.table);
    assert.equal(alloc.length, 1 + 4 + 16 + 1 + 1, 'every row: groups, rows, Unallocated, Grand Total; the remaining row stays on the screen, as live');
    assert.equal(alloc.at(-1)![0], CVS.grand);
    assert.ok(!alloc.flat().some((t) => t.includes('⚠')));
    const t = s.tables.find((x) => x.name === C26_NAMES.table)!;
    assert.ok(t.y + t.h <= C26_LAYOUT.bottom + 0.01, `the table ends at ${t.y + t.h}`);
    const note = shape(s, C26_NAMES.note)!;
    assert.equal(note.text, c26Text(vm.slideNote!));
    const chart = shape(s, C26_NAMES.chart)!;
    assert.ok(note.y + note.h <= chart.y + 0.01 && chart.y + chart.h <= C26_LAYOUT.bottom + 0.01, `the note above the chart, both in the content area: ${JSON.stringify([note.y, note.h, chart.y, chart.h])}`);
    assert.ok(result.notes.length <= 1);
  });

  test('empty input: no slide, with the picker\'s reason; Review Only never holds it; a client scope is the family\'s', async () => {
    const empty: CvsVM = { present: false, reason: CVS.noReview };
    assert.throws(() => renderC26(null as never, empty, { logo: null, measure: cambria, previewMarker: null }), new RegExp(CVS.noReview));
    const st = store(BOOK);
    const inp = deckInputsOf(st.get())!;
    const c26 = (p: ReturnType<typeof deckPlanOf>) => p.manifest.slides.find((x) => x.id === 'C-26');
    assert.equal(c26(deckPlanOf(inp)), undefined, 'Review Only: no Rebalancing section (AC-03)');
    assert.equal(c26(deckPlanOf({ ...inp, mode: 'RB' }))!.dataPresent, true);
    assert.equal(c26(deckPlanOf({ ...inp, mode: 'RB', cvs: empty }))!.reason, CVS.noReview);
    const client = st.get().review!.clients[0]!;
    assert.equal(c26(deckPlanOf({ ...inp, mode: 'RB', scopeKey: `client:${client.id}` }))!.reason, R_C26_SCOPE);
  });

  test('a With Rebalancing deck of the picker draws C-26 from the store\'s view-model', async () => {
    const st = store(BOOK);
    const inp = deckInputsOf(st.get())!;
    const vm = st.cvs();
    const deck = await buildScreenDeck({ ...inp, mode: 'RB', cvs: vm, irrReturns: null }, { scope: 'section', sectionId: 'rebalancing', include: ['C-26'] }, { logo: null, now: () => '2026-10-24T00:00:00.000Z' }, lib);
    assert.equal(deck.kind, 'deck');
    if (deck.kind !== 'deck') return;
    assert.ok(deck.slideIds.includes('C-26'), deck.slideIds.join(' '));
    const inv = await slideInventory(deck.bytes, lib.JSZip as never);
    const s = inv.slides.find((x) => x.tables.some((t) => t.name === C26_NAMES.table))!;
    assert.deepEqual(tableText(s, C26_NAMES.table), c26AllocationRows(present(vm)));
  });
});
