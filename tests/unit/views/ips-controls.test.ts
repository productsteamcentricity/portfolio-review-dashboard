// covers: U-17 OD-10 OD-13 KI-035 CR-0027
// Section 2's IPS Profile compliance controls (W-180): the profile list, the one Regular/Direct switch shared by Cost, IPS
// and Performance (OD-10), both cleared with the family. Figures hand-worked on a book of 10 Cr (invented names unless a
// rule needs a scheme of the reference data; w and d are the hybrid record's equity and debt weights, read from it):
//   Book: large cap 3.0 (Equity), global 1.0 (Equity), unlisted share 0.6 (Equity), pre-IPO 0.4 (Equity), hybrid 1.0
//   (Hybrid), liquid fund 2.5 (Debt), REIT 0.5, gold bond 1.0 (Commodity); total 10.0.
//   OD-13: Equity = (5.0 + 1.0 x w/100) / 10; Debt = (2.5 + 1.0 x min(d, 100 - w)/100) / 10 (CR-0027 round 2, D268 B);
//   REITs = 0.5 / 10 = 5.00% and Commodities 1.0 / 10 = 10.00%, their classes alone (D268 A: no hybrid share); Listed
//   Equity = (4.0 + w/100) / (5.0 + w/100); Unlisted Equity = 1.0 / (5.0 + w/100); International = 1.0 / (5.0 + w/100);
//   Single Scheme = 3.0 / 10 = 30.00%.
//   D268 A, with an invented hybrid of 0.5 added (no split on file; total 10.5): the IPS group prints once, under the table,
//   "Hybrid funds with no equity and debt split on file: Rs 0.50 Cr (4.76% of the portfolio), on no row." (0.5 / 10.5).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { HYBRID, IPS_BOOK } from '../../helpers/ips-book.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import * as TF from '../../helpers/two-families.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { createStore, type Store } from '../../../app/src/ui/store.ts';
import type { ErTable } from '../../../app/src/engine/cost.ts';
import { IPS_DEFAULT_PROFILE, IPS_PROFILES } from '../../../app/src/engine/ips.ts';
import { ipsVMOf, type IpsVM } from '../../../app/src/views/ips-vm.ts';

const TABLE = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
const FILE = path.join(REPO, 'app', 'src', 'ui', 'components', 'ips-table.tsx');

function storeWith(book = IPS_BOOK): Store {
  const { w } = TF.familyWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: TF.pageLogos(), screener: TF.screenerPort().port });
  store.dispatch({ type: 'file-picked', fileName: 'ips.xlsx', bytes: baseWith(book as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'ips-profile', profile: 1 }); // CR-0037: chosen, never assumed
  acknowledgeAllCatalogue(store);
  return store;
}
const vmOf = (s: Store): IpsVM => { const st = s.get(); return ipsVMOf({ review: st.review!, lookthrough: st.lookthrough.result, choice: st.cost, erTable: TABLE, profile: st.ipsProfile! }); };
const rowOf = (vm: IpsVM, key: string) => vm.rows.find((r) => r.key === key)!;
const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;

type V = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
function find(node: unknown, pass: (p: Record<string, unknown>) => boolean, out: V[] = []): V[] {
  if (Array.isArray(node)) { for (const c of node) find(c, pass, out); return out; }
  if (!node || typeof node !== 'object' || !('props' in node)) return out;
  const v = node as V;
  if (typeof v.type === 'function') return find((v.type as (p: unknown) => unknown)(v.props), pass, out);
  if (pass(v.props)) out.push(v);
  return find(v.props.children, pass, out);
}

describe('W-180: the IPS Profile compliance', () => {
  test('OD-13 figures, hand-worked on market value with the hybrid sleeves', () => {
    const s = storeWith();
    const st = s.get();
    const h = st.review!.holdings.find((x) => x.instrumentName === HYBRID)!;
    const lt = st.lookthrough.result!.holdings.find((x) => x.holdingId === h.id)!;
    const w = lt.equity!.weightPct / 100, d = lt.debt!.weightPct / 100;
    assert.ok(w > 0.5 && w < 1 && Math.abs(w + d - 1) < 0.02, `the hybrid record's sleeves: ${w}, ${d}`);
    const vm = vmOf(s);
    assert.equal(vm.profile, 1, 'Balanced, as chosen (CR-0025: the second of three)');
    assert.equal(rowOf(vm, 'effEq').actual, pct((5 + w) / 10));
    assert.equal(rowOf(vm, 'effDebt').actual, pct((2.5 + Math.min(d, 1 - w)) / 10));
    assert.equal(rowOf(vm, 'reit').actual, '5.00%');
    assert.equal(rowOf(vm, 'commodity').actual, '10.00%');
    assert.equal(vm.unsplit, null, 'every hybrid has a split on file: nothing is stated');
    assert.equal(rowOf(vm, 'listedOfEq').actual, pct((4 + w) / (5 + w)));
    assert.equal(rowOf(vm, 'unlistedOfEq').actual, pct(1 / (5 + w)));
    assert.equal(rowOf(vm, 'intlEq').actual, pct(1 / (5 + w)));
    assert.equal(rowOf(vm, 'snScheme').actual, '30.00%');
    // Balanced: Equity 40-60% within; REITs 0-15% within; Single Scheme 0-10%: 30.00% is +20.00%
    assert.deepEqual([rowOf(vm, 'reit').status, rowOf(vm, 'snScheme').status, rowOf(vm, 'snScheme').state], ['Within', '+20.00%', 'breach']);
    assert.equal(rowOf(vm, 'rtBBB').actual, '—', 'rule 2b: not measured apart, a dash with its reason');
    assert.ok(vm.notes.some((n) => n.startsWith('BBB & below: not computed (not measured apart')));
    assert.equal(vm.rows.length, 28);
  });

  test('a family with no unlisted holding: a dash on the three unlisted rows, not a breach (OD-13)', () => {
    const vm = vmOf(storeWith(IPS_BOOK.filter((r) => !/Unlisted|Pre-IPO/.test(r.name))));
    for (const k of ['unlistedOfEq', 'dirUnlisted', 'fundUnlisted']) assert.deepEqual([rowOf(vm, k).actual, rowOf(vm, k).status, rowOf(vm, k).state], ['—', '—', 'none'], k);
    assert.equal(rowOf(vm, 'listedOfEq').actual, '100.00%');
  });

  test('the profile list: every profile, its bands, the choice dispatched; Nil for a 0% band', async () => {
    const s = storeWith();
    const IpsBlock = (await loadTsx(FILE))['IpsBlock'] as (p: unknown) => unknown;
    const picked: number[] = [];
    const on = { profile: (i: number | null) => { picked.push(i!); s.dispatch({ type: 'ips-profile', profile: i }); }, plan: () => {} };
    const sel = find(IpsBlock({ vm: vmOf(s), on }), (p) => p['id'] === 'ips-profile')[0]!;
    (sel.props['onChange'] as (e: unknown) => void)({ currentTarget: { value: '0' } });
    assert.deepEqual(picked, [0]);
    const vm = vmOf(s);
    assert.equal(vm.profile, 0);
    assert.equal(vm.header, 'PARTICULARS FOR IPS NORM: CONSERVATIVE (MIN TO MAX ALLOCATION RANGE)');
    assert.deepEqual([rowOf(vm, 'effEq').band, rowOf(vm, 'unlistedOfEq').band, rowOf(vm, 'portCost').band], ['0-20%', 'Nil', 'Max 50 bps']);
    const r = render(IpsBlock({ vm, on }));
    for (const w of [...IPS_PROFILES, 'Asset Class', 'Portfolio Actual', 'Across Portfolio', 'Single AMC exposure', ...vm.notes]) assert.ok(r.text.includes(w), w);
    s.dispatch({ type: 'ips-profile', profile: 9 });
    assert.equal(s.get().ipsProfile, 0, 'an index outside the list is refused');
  });

  test('OD-10: one Regular/Direct switch moves Cost, IPS and Performance; a new family clears it and the profile', async () => {
    const s = storeWith();
    const IpsBlock = (await loadTsx(FILE))['IpsBlock'] as (p: unknown) => unknown;
    const regular = rowOf(vmOf(s), 'portCost').actual;
    const buttons = find(IpsBlock({ vm: vmOf(s), on: { profile: () => {}, plan: (p: 'regular' | 'direct') => s.dispatch({ type: 'cost-plan', plan: p }) } }), (p) => 'aria-pressed' in p);
    assert.equal(buttons.length, 2);
    (buttons[1]!.props['onClick'] as () => void)();
    const st = s.get();
    assert.equal(st.cost.plan, 'direct', 'the Cost tab reads the same switch');
    const direct = rowOf(vmOf(s), 'portCost').actual;
    assert.notEqual(direct, regular, 'the Portfolio Cost row follows the plan');
    assert.match(vmOf(s).notes.join(' '), /on the Direct plan/);
    s.dispatch({ type: 'ips-profile', profile: 2 });
    s.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: baseWith(IPS_BOOK as never) });
    assert.deepEqual([s.get().cost.plan, s.get().ipsProfile], ['regular', null]);
  });

  test('CR-0027 round 2 (D268 A): a hybrid with no split on file is on no row and stated once, under the table', async () => {
    const book = [...IPS_BOOK, { ...IPS_BOOK.find((r) => r.name === HYBRID)!, name: 'Vela Balanced Hybrid Fund', folio: 'I9', mv: 0.5 * 1e7 }];
    const vm = vmOf(storeWith(book as never));
    const want = 'Hybrid funds with no equity and debt split on file: Rs 0.50 Cr (4.76% of the portfolio), on no row.';
    assert.equal(vm.unsplit, want);
    assert.deepEqual([rowOf(vm, 'reit').actual, rowOf(vm, 'commodity').actual], [pct(0.5 / 10.5), pct(1 / 10.5)], 'REITs and Commodities are their classes alone');
    assert.equal(vm.slide.notes[0], want, 'C-12 states it first in its footnote');
    const IpsBlock = (await loadTsx(FILE))['IpsBlock'] as (p: unknown) => unknown;
    const tree = IpsBlock({ vm, on: { profile: () => {}, plan: () => {} } });
    const r = render(tree);
    assert.equal(r.text.split(want).length - 1, 1, 'printed once');
    const p = find(tree, (x) => x['class'] === 'muted ips-unsplit');
    assert.equal(p.length, 1, 'its own paragraph under the table, not in the folded notes');
  });

  test('CR-0027 round 3 (R2-2): a holding in no IPS class (the AIF filed under Others) is on no row and stated once, under the table', async () => {
    const book = [...IPS_BOOK, { ...IPS_BOOK[0]!, name: 'Vela Private Equity Opportunities Fund', asset: 'Others', product: 'AIF', cat: 'Category II AIF', amc: 'Vela', folio: 'I9', mv: 0.5 * 1e7 }];
    const vm = vmOf(storeWith(book as never));
    const aif = book.filter((r) => r.asset === 'Others').reduce((t, r) => t + (r.mv as number) / 1e7, 0);
    const total = book.reduce((t, r) => t + (r.mv as number) / 1e7, 0);
    assert.ok(aif > 0, 'the book holds an AIF under Others');
    const want = `Holdings with no asset class for the IPS rows: Rs ${aif.toFixed(2)} Cr (${(aif / total * 100).toFixed(2)}% of the portfolio), on no row.`;
    assert.equal(vm.unclassed, want);
    assert.ok(vm.slide.notes.includes(want) && !vm.notes.includes(want));
    const IpsBlock = (await loadTsx(FILE))['IpsBlock'] as (p: unknown) => unknown;
    const tree = IpsBlock({ vm, on: { profile: () => {}, plan: () => {} } });
    assert.equal(render(tree).text.split(want).length - 1, 1, 'printed once');
    assert.equal(find(tree, (x) => x['class'] === 'muted ips-unclassed').length, 1, 'its own paragraph under the table');
  });

  test('the Performance section shows the shared switch (s5-performance.tsx reads store.ts cost.plan)', async () => {
    const S5 = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's5-performance.tsx')))['S5Performance'];
    assert.equal(typeof S5, 'function');
    const src = (await import('node:fs')).readFileSync(path.join(REPO, 'app', 'src', 'ui', 'sections', 's5-performance.tsx'), 'utf8');
    assert.match(src, /state\.cost\.plan/);
    assert.match(src, /type: 'cost-plan'/);
    assert.doesNotMatch(src, /useState<PerformancePlan>/);
  });
});
