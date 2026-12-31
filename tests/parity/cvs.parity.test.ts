// covers: U-29 E-62 KI-067 KI-068 OD-29 OD-30
// W-179: parity of section 6's Current vs Sample block (views/cvs-vm.ts, through the store) with the live page's own
// renderCVS, cut out of index.html and run on a fake page by tools/regression/lib/cvs-harness.js (the harness the live
// regressions KI-067 and KI-068 use), on the SAME synthetic books: every allocation of both columns, the Unallocated row and
// its footnotes (screen and slide), each group row, the Grand Total, the inflation-adjusted return and the 3, 5 and 10-year
// values and differences, before and after a typed return, and with a rebalancing plan that exits a fund into a proposed
// hybrid that is not held. CI runs this under TZ=Asia/Kolkata and TZ=UTC.
// One named difference, CR-0076 (the owner, 30 Dec 2026; new dashboard only): the live page splits an arbitrage fund by the shares it holds
// before hedges (OD-30 (a)), the new page counts all of it as debt. The last test shows that nothing else differs with such a fund.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, type Store } from '../../app/src/ui/store.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { CVS, type CvsVM } from '../../app/src/views/cvs-vm.ts';
import { addRowInput, pickerVM, withDestinationAdded, withDestinationShare, worksheetVM } from '../../app/src/views/worksheet-vm.ts';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
type Host = { E: unknown; REF: unknown; XLSX: { write(wb: unknown, o: unknown): Uint8Array } };
const H = require(path.join(REPO, 'tools', 'engine-host.js')) as { load(): Host };
type Live = {
  api: { renderCVS(o?: unknown): void; cvsRefreshFromPlan: (() => void) | null };
  dom: { tableHtml(): string; typeUn(k: string, v: string): boolean };
  setPlan(p: unknown): void;
  snap(): { groups: Array<{ rows: Array<{ ca: number; cr: number; pa: number; pr: number }> }>; unalloc: null | { ca: number; pa: number; cr: number | null; pr: number | null; note: string } };
};
const C = require(path.join(REPO, 'tools', 'regression', 'lib', 'cvs-harness.js')) as {
  loadCvs(env: unknown): Live; bookModel(host: Host, spec: unknown[]): unknown; sampleModel(host: Host): { fx: { baseBuf: Uint8Array }; model: unknown };
  rowCells(html: string, label: string): string[][];
};
const host = H.load();

/** [name, category, asset, amc, cmvCr, product?]: synthetic holdings, public scheme names so matching and look-through resolve. */
type Spec = [string, string, string, string, number, string?];
const WIDE: Spec[] = [
  ['HDFC Large Cap Fund(G)', 'Large Cap Fund', 'Equity', 'HDFC Mutual Fund', 2.0],
  ['HDFC Short Term Fund(G)', 'Short Duration Fund', 'Debt', 'HDFC Mutual Fund', 1.5],
  ['Aditya Birla SL Conservative Hybrid Fund(G)', 'Conservative Hybrid Fund', 'Hybrid', 'Aditya Birla Sun Life Mutual Fund', 1.0],
  ['360 ONE Multi Asset Allocation Fund-Reg(G)', 'Multi Asset Allocation', 'Hybrid', '360 ONE Mutual Fund', 0.8],
  ['Nippon India Conservative Hybrid Fund-Segregated Portfolio 2-(G)', 'Conservative Hybrid Fund', 'Hybrid', 'Nippon India Mutual Fund', 0.05],
  ['ICICI Pru Income plus Arbitrage Omni FOF(G)', 'FoF Domestic', 'Hybrid', 'ICICI Prudential Mutual Fund', 0.4],
  ['Zzyzx Notional Balanced Hybrid Fund(G)', 'Balanced Advantage', 'Hybrid', 'Zzyzx Mutual Fund', 0.3],
  ['Synthetic Equity Strategy', 'Multi Cap', 'Equity', 'Synthetic PMS House', 1.2, 'PMS'],
  ['Synthetic Credit Opportunities', 'Category II', 'Debt', 'Synthetic AIF House', 0.9, 'AIF'],
  ['Synthetic Long Short Fund', 'Category III Long Short', 'Equity', 'Synthetic AIF House', 0.6, 'AIF'],
  ['Synthetic 8.5% NCD 2029', 'Corporate Bond', 'Debt', 'Synthetic Issuer', 0.7, 'Bonds'],
  ['Synthetic Nifty Linked Debenture', 'Market Linked Debenture', 'Debt', 'Synthetic Issuer', 0.3, 'MLD'],
  ['Synthetic Office REIT', 'REIT', 'REITs/InvITs', 'Synthetic Trust', 0.25, 'REITs'],
  ['Synthetic Gold ETF', 'Gold ETF', 'Commodity', 'Synthetic Mutual Fund', 0.35],
  ['Synthetic Listed Share Ltd', 'Equity', 'Equity', 'Synthetic', 0.5, 'Direct Equity'],
  ['Synthetic Pre-IPO Holding', 'Unlisted', 'Equity', 'Synthetic', 0.2, 'Unlisted Shares'],
  ['Synthetic Global Feeder Fund', 'International Feeder', 'Equity', 'Synthetic Mutual Fund', 0.45],
  ['Synthetic Hybrid Long Short', 'Hybrid Long Short', 'Debt', 'Synthetic SIF House', 0.4, 'SIF'],
];
const AS_ON = ymdToDay(2026, 9, 30)!;

function newStore(bytes: Uint8Array): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes });
  store.dispatch({ type: 'as-on', day: AS_ON });
  store.dispatch({ type: 'accept' });
  if (!store.get().review) throw new Error(`no review: ${JSON.stringify(store.get().upload.error)}`);
  return store;
}
const bytesOf = (spec: Spec[]): Uint8Array => baseWith(spec.map(([name, cat, asset, amc, cr, product]) =>
  bookRow({ client: 'Synthetic Client', name, cat, asset, amc, product: product ?? 'Mutual Funds', mv: Math.round(cr * 1e7), invested: Math.round(cr * 0.8e7) })));

function liveOf(model: unknown): Live {
  const cv = C.loadCvs({ E: host.E, REF: host.REF, model });
  cv.api.renderCVS();
  return cv;
}

/** Every figure of the two pages, side by side. */
/** A note without its mark: the current page's dagger, the new page's asterisk (CR-0086; ticket W-324 moves the current page's). */
const words = (s: string | null): string | null => s && s.replace(/^[†*] /, '');
function compare(cv: Live, vm: CvsVM, label: string): void {
  assert.ok(vm.present, `${label}: the block is present`);
  if (!vm.present) return;
  const s = cv.snap();
  vm.groups.forEach((g, gi) => g.rows.forEach((r, ri) => {
    const l = s.groups[gi]!.rows[ri]!;
    assert.deepEqual(r.cells.map((c) => c.value), [l.ca, l.cr, l.pa, l.pr], `${label}: ${g.label} / ${r.label}`);
  }));
  assert.equal(vm.unalloc === null, s.unalloc === null, `${label}: an Unallocated row on both or neither`);
  if (vm.unalloc && s.unalloc) {
    assert.deepEqual([vm.unalloc.ca, vm.unalloc.pa, vm.unalloc.cr, vm.unalloc.pr], [s.unalloc.ca, s.unalloc.pa, s.unalloc.cr, s.unalloc.pr], `${label}: Unallocated`);
    assert.equal(words(vm.slideNote), words(s.unalloc.note), `${label}: the slide's footnote`);
  }
  const html = cv.dom.tableHtml();
  const row = (l: string): string[] => C.rowCells(html, l)[0]!;
  for (const g of vm.groups) assert.deepEqual([g.label, g.currAlloc, g.currRet, g.propAlloc, g.propRet], C.rowCells(html, g.label).find((x) => !x[1]!.startsWith('['))!, `${label}: group ${g.label}`);
  assert.deepEqual([CVS.grand, vm.grand.currAlloc, vm.grand.currRet, vm.grand.propAlloc, vm.grand.propRet], row('Grand Total'), `${label}: Grand Total`);
  assert.deepEqual([vm.comp.inflLabel, vm.comp.cadj, vm.comp.padj], row(vm.comp.inflLabel), `${label}: inflation-adjusted return`);
  const real = C.rowCells(html, CVS.real);
  const diff = C.rowCells(html, CVS.difference);
  vm.comp.years.forEach((y, i) => {
    const liveLabel = y.label.replace(', Nominal', () => ' — Nominal'); // D-029: the new page's words carry no long dash
    assert.deepEqual([liveLabel, y.cn, y.pn], row(liveLabel), `${label}: ${y.label}`);
    assert.deepEqual([CVS.real, y.cr, y.pr], real[i], `${label}: real ${y.y}Y`);
    assert.deepEqual([CVS.difference, y.dn], diff[i], `${label}: difference ${y.y}Y`);
  });
  const note = words(vm.note);
  if (note) assert.ok(html.includes(note.replace(/&/g, '&amp;').replace(/'/g, '&#39;')) || html.includes(note), `${label}: the screen's footnote`);
  assert.equal(vm.remaining === null, C.rowCells(html, CVS.remaining).length === 0, `${label}: the remaining row`);
}

describe('W-179 Current vs Sample: the new block equals the live renderCVS on the same books', () => {
  test('a wide book: every product row, hybrids with and without a sleeve, a Fund-of-Funds; blank, then typed Unallocated returns', () => {
    const store = newStore(bytesOf(WIDE));
    const cv = liveOf(C.bookModel(host, WIDE));
    compare(cv, store.cvs(), 'wide, blank returns');
    const vm = store.cvs();
    assert.ok(vm.present && vm.unalloc && vm.unalloc.ca > 0, 'the book has an Unallocated share');
    assert.ok(vm.present && vm.grand.currRet === '—', 'OD-29: the totals are "—" while the return is blank');
    assert.ok(cv.dom.typeUn('cr', '9') && cv.dom.typeUn('pr', '7.5'));
    store.dispatch({ type: 'cvs', edit: { kind: 'un', k: 'cr', text: '9' } });
    store.dispatch({ type: 'cvs', edit: { kind: 'un', k: 'pr', text: '7.5' } });
    compare(cv, store.cvs(), 'wide, typed returns');
  });

  test('the synthetic sample book (tools/make-sample-base.js), as the live regressions use it', () => {
    const { fx, model } = C.sampleModel(host);
    const store = newStore(new Uint8Array(fx.baseBuf));
    compare(liveOf(model), store.cvs(), 'sample book');
  });

  test('a plan: the large-cap fund exits into a hybrid not held; the Sample column follows it (KI-068) and splits it by its sleeve (KI-067)', () => {
    const store = newStore(bytesOf(WIDE));
    const ws = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
    if (ws.kind !== 'review') throw new Error('no worksheet');
    const entry = ws.entries.find((e) => e.name.startsWith('HDFC Large Cap Fund'))!;
    const pick = pickerVM(store.fundList()!, 'Axis Balanced Advantage', ws.pick).results[0]!;
    store.dispatch({ type: 'plan-row-add', row: addRowInput(entry, 'combined', 'Exit', null)! });
    let row = store.get().scenario.plan.rows[0]!;
    store.dispatch({ type: 'plan-row-change', id: row.id, row: withDestinationAdded(row, pick.choice)! });
    row = store.get().scenario.plan.rows[0]!;
    store.dispatch({ type: 'plan-row-change', id: row.id, row: withDestinationShare(row, 0, { basis: 'pct', bp: 10000 })! });
    const out = store.scenarioOutcome();
    assert.equal(out?.kind, 'applied');
    const choice = pick.choice as { name: string };
    const cv = liveOf(C.bookModel(host, WIDE));
    cv.setPlan({ cmv: { 'HDFC Large Cap Fund(G)': 0 }, proposed: [{ name: choice.name, asset: 'Hybrid', product: 'Mutual Funds', cmvCr: 2.0 }] });
    cv.api.cvsRefreshFromPlan!();
    const vm = store.cvs();
    compare(cv, vm, 'plan');
    // the proposed hybrid is split by its own sleeve: the sample's Equity MF row is neither 0 nor the whole 2.0 Cr
    assert.ok(vm.present && vm.groups[1]!.rows[0]!.cells[2]!.value > 0 && vm.groups[1]!.rows[0]!.cells[2]!.value < vm.groups[1]!.rows[0]!.cells[0]!.value);
  });

  test('CR-0076: an arbitrage fund: its shares are in the live page\'s Equity row and in the new page\'s Debt row, and nothing else differs', () => {
    const spec: Spec[] = [...WIDE, ['Axis Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 'Hybrid', 'Axis Mutual Fund', 2.0]], total = spec.reduce((t, r) => t + r[4], 0);
    const store = newStore(bytesOf(spec)), vm = store.cvs(), live = liveOf(C.bookModel(host, spec)).snap();
    if (!vm.present) throw new Error(vm.reason);
    const fund = store.get().review!.holdings.find((h) => h.instrumentName === 'Axis Arbitrage Fund-Reg(G)')!;
    const shares = store.get().lookthrough.result!.holdings.find((x) => x.holdingId === fund.id)!.equity!.weightPct;
    assert.ok(shares > 50 && shares < 100, `${shares}% of the fund is in shares`);
    const moved = ((2.0 * shares) / 100 / total) * 100;
    vm.groups.forEach((g, gi) => g.rows.forEach((r, ri) => [0, 2].forEach((c) => {
      const l = live.groups[gi]!.rows[ri]!, was = c === 0 ? l.ca : l.pa, by = ri !== 0 || gi > 1 ? 0 : gi === 0 ? moved : -moved;
      assert.ok(Math.abs(r.cells[c]!.value - was - by) <= (by === 0 ? 1e-9 : 0.0201), `${g.label} / ${r.label}: ${was} on the live page, ${r.cells[c]!.value} here, ${by.toFixed(2)} expected`);
    })));
    assert.deepEqual([vm.unalloc!.ca, vm.unalloc!.pa], [live.unalloc!.ca, live.unalloc!.pa]);
    assert.equal(words(vm.slideNote), words(live.unalloc!.note));
    assert.equal(vm.arbitrageAsDebt, CVS.arbitrageAsDebt);
  });
});
