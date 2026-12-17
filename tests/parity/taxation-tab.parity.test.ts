// covers: E-41 E-42 E-43 W-176
// W-176: section 7's tab against the live renderTaxation's own figures. The live computeTaxation (index.html, through
// tools/engine-host.js, read and call only) runs on the same synthetic base file and IRR file as the new store; the tab's
// view-model (views/tax-vm.ts) is compared figure by figure: the headline tiles, every class row, every product and asset
// row, the grand total, every holding's six split cells, units and open lots, the harvest's three tiles, its pools and
// its candidates, at the family scope and at each client's. The live harvest runs with its defaults (slab 30%, exemption
// unused); the tab with the same entered for every client (PD-07 and Q-52 leave both unset until entered: the ledger's
// corrections, tested in tax.parity.test.ts). Money is compared in rupees to Rs 0.005 against the live's Crore x 1e7.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTaxVM, clientKeyOf, NO_TAX, taxAsOnOf, type TaxChoice, type TaxVM } from '../../app/src/views/tax-vm.ts';
import { formatDay } from '../../app/src/engine/dates.ts';
import { FILE_BLOCK_TEXT } from '../helpers/node-wiring.ts';
import type { Figure } from '../../app/src/views/overview-vm.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { AS_ON, TAB_BOOK, flow, hold, tabFiles, tabStore, type TabBook } from '../helpers/tax-tab-book.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the legacy engine is untyped JavaScript
const host = loadLegacyHost();
function live(book = TAB_BOOK): Any {
  const { XLSX, E, REF } = host;
  const f = tabFiles(book);
  const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(XLSX.read(f.base, { type: 'array', cellDates: true }).Sheets['Base File'], { header: 1, raw: true }));
  const iw = XLSX.read(f.irr, { type: 'array', cellDates: true });
  const irr = E.parsers.parseIRR(iw.SheetNames, (n: string) => XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true }));
  return E.computeTaxation(rows, Object.assign({}, REF, { IRR: irr }), new Date(AS_ON * 86400000));
}

const rupees = (f: Figure): number | null => (f.value.kind === 'value' ? f.value.v * 1e7 : null);
const crore = (x: unknown): number | null => (x === null || x === undefined || Number.isNaN(x) ? null : (x as number) * 1e7);
const diffs: string[] = [];
let compared = 0;
function same(where: string, ours: Figure | null, theirs: unknown): void {
  compared++;
  const a = ours === null ? null : rupees(ours); const b = crore(theirs);
  if (a === null || b === null ? a !== b : Math.abs(a - b) > 0.005) diffs.push(`${where}: tab ${a}, live ${b}`);
}

function compareScope(vm: Extract<TaxVM, { kind: 'tax' }>, T: Any, scope: string): void {
  const t = T.totals;
  same(`${scope} kpi lt`, vm.kpis.lt, t.ltcgGain); same(`${scope} kpi ltCmv`, vm.kpis.ltCmv, t.ltcgCmv);
  same(`${scope} kpi st`, vm.kpis.st, t.stcgGain); same(`${scope} kpi stCmv`, vm.kpis.stCmv, t.stcgCmv);
  same(`${scope} kpi gl`, vm.kpis.gl, t.gl); same(`${scope} kpi unclass`, vm.kpis.unclass, t.unclassGain);
  assert.deepEqual(vm.classes.map((c) => c.cls), (T.byClass as Any[]).map((g) => g.cls), `${scope}: the classes in order`);
  (T.byClass as Any[]).forEach((g, i) => {
    const c = vm.classes[i]!;
    if ('figure' in c.lt) same(`${scope} ${g.cls} lt`, c.lt.figure, g.ltGain);
    if ('figure' in c.st) same(`${scope} ${g.cls} st`, c.st.figure, g.stGain);
    same(`${scope} ${g.cls} gl`, c.gl, g.gl); same(`${scope} ${g.cls} cmv`, c.cmv, g.cmv);
    assert.equal(c.n, g.n, `${scope} ${g.cls} n`);
  });
  for (const [area, ours, theirs] of [['product', vm.products, T.byProduct], ['asset', vm.assets, T.byAsset]] as const) {
    assert.deepEqual(ours.map((r) => r.label), (theirs as Any[]).map((g) => g.label || g.key), `${scope} ${area} rows`);
    (theirs as Any[]).forEach((g, i) => {
      const r = ours[i]!;
      same(`${scope} ${area} ${g.key} cmv`, r.cmv, g.cmv); same(`${scope} ${area} ${g.key} lt`, r.lt, g.ltGain); same(`${scope} ${area} ${g.key} st`, r.st, g.stGain);
      same(`${scope} ${area} ${g.key} unc`, r.unclass, g.unclassGain); same(`${scope} ${area} ${g.key} gl`, r.gl, g.gl);
      assert.equal(r.n, g.n);
    });
  }
  same(`${scope} grand cmv`, vm.grand.cmv, t.cmv); same(`${scope} grand gl`, vm.grand.gl, t.gl);
  assert.equal(vm.grand.n, t.nHold);
  assert.equal(vm.holdings.length, T.positions.length, `${scope}: holdings`);
  // the same records; the family lists them in the engine's order (class by class), the live in the file's: matched by name and class
  (T.positions as Any[]).forEach((p) => {
    const hits = vm.holdings.filter((x) => x.name === p.name && x.cls === p.cls);
    assert.equal(hits.length, 1, `${p.name} (${p.cls}) once`);
    const h = hits[0]!;
    assert.equal(h.lots, p.lots, `${p.name} lots`);
    const s = h.split;
    if ('why' in s) { assert.ok(p.notSplit, `${p.name} not split`); return; }
    same(`${p.name} ltCmv`, s.ltCmv, p.ltCmv); same(`${p.name} ltGain`, s.ltGain, p.ltGain);
    same(`${p.name} stCmv`, s.stCmv, p.stCmv); same(`${p.name} stGain`, s.stGain, p.stGain);
    if (!p.amtMode) {
      assert.equal(h.units, Number(p.baseUnits).toLocaleString('en-IN', { maximumFractionDigits: 3 }), `${p.name} units`);
      assert.equal(s.ltUnits, Number(p.ltUnits).toLocaleString('en-IN', { maximumFractionDigits: 3 }), `${p.name} LT units`);
      assert.equal(s.stUnits, Number(p.stUnits).toLocaleString('en-IN', { maximumFractionDigits: 3 }), `${p.name} ST units`);
    }
  });
  const H = T.harvest;
  assert.ok(vm.harvest && !('why' in vm.harvest), `${scope}: a harvest`);
  const h = vm.harvest;
  same(`${scope} tax before`, h.kpis.before, H.taxBefore); same(`${scope} tax after`, h.kpis.after, H.taxAfter); same(`${scope} saving`, h.kpis.saving, H.saving);
  const livePools = (H.perClient ? H.byClient : [H]).flatMap((x: Any) => (x.pools as Any[]).slice().sort((a, b) => b.gross - a.gross));
  assert.deepEqual(h.pools.map((p) => `${p.cls}|${p.term}|${p.rate}`), livePools.map((p: Any) => `${p.cls}|${p.b === 'LT' ? 'Long term' : 'Short term'}|${p.rate !== null ? `${(p.rate * 100).toFixed((p.rate * 100) % 1 ? 2 : 0)}%${p.s198 ? '*' : ''}` : p.label}`), `${scope}: the pools`);
  livePools.forEach((p: Any, i: number) => { same(`${scope} pool ${p.cls} gross`, h.pools[i]!.gross, p.gross); same(`${scope} pool ${p.cls} left`, h.pools[i]!.left, p.left); });
  assert.deepEqual(h.candidates.map((c) => c.name), (H.candidates as Any[]).map((c) => c.name), `${scope}: the candidates`);
  (H.candidates as Any[]).forEach((c, i) => { same(`${scope} cand ${c.name} cmv`, h.candidates[i]!.cmv, c.cmv); same(`${scope} cand ${c.name} total`, h.candidates[i]!.total, c.ltLoss + c.stLoss); });
}

describe('section 7 against the live renderTaxation, family and each client (W-176)', () => {
  const store = tabStore();
  const s = store.get();
  const irr = s.irr.loaded!.irr;
  const L = live();
  // D204: nothing typed is the live page's start (slab 30%, exemption used Rs 0), so the live defaults are compared as they are
  const entered = (): TaxChoice => NO_TAX;
  test('the family scope', () => {
    const vm = buildTaxVM(s.review, irr, null, entered());
    assert.equal(vm.kind, 'tax');
    compareScope(vm as Extract<TaxVM, { kind: 'tax' }>, L, 'family');
  });
  for (const c of L.clients as Any[]) {
    test(`the scope of ${c.client}`, () => {
      const id = s.review!.clients.find((x) => x.label === c.client)!.id;
      const vm = buildTaxVM(s.review, irr, null, entered(), clientKeyOf(id));
      assert.equal(vm.kind === 'tax' && vm.scopeLabel, c.client);
      compareScope(vm as Extract<TaxVM, { kind: 'tax' }>, { ...c, positions: c.positions }, c.client);
    });
  }
  test('every figure compared agrees', () => {
    assert.ok(compared > 150, `${compared} figures compared`);
    assert.deepEqual(diffs, []);
  });
});

describe('the live date and classification facts (V-180 (3), Q5 and item 8)', () => {
  test('the IRR file ends before the as-on date: the live note on the tab and the tag on C-34', () => {
    const s = tabStore().get();
    const L = live();
    const d = new Date(L.irrThrough ?? s.irr.loaded!.irr.asOn);
    const vm = buildTaxVM(s.review, s.irr.loaded!.irr, null, NO_TAX) as Extract<TaxVM, { kind: 'tax' }>;
    assert.ok(s.irr.loaded!.irr.asOn.kind === 'value');
    const text = formatDay(s.irr.loaded!.irr.asOn.v);
    assert.equal(text, '1 Jun 2026');
    if (L.irrThrough instanceof Date) assert.equal(d.getUTCDate(), 1);
    assert.ok(vm.notes.some((n) => n.includes(`The IRR sheet runs only to ${text}, so a purchase or sale after that date is not in the lots.`)));
    assert.match(vm.deck.classFoot, new RegExp(`\\(IRR sheet to ${text}\\)`));
  });
  test('no valuation date and no as-on date: the IRR file\'s own date, as the live third choice', () => {
    const r = taxAsOnOf({ asOn: { kind: 'missing', status: 'NOT AVAILABLE', reason: 'x' } } as never, null, 20605 as never);
    assert.deepEqual(r && [r.source, r.day], ['irr', 20605]);
  });
  test('an AIF whose category only the performance data gives, and a share listed abroad with no ISIN: the live class', () => {
    const AIF = 'Aionios Alpha Fund I';
    const SHARE = 'NXP Semiconductors';
    const book: TabBook = {
      book: [hold('Sample Client A', AIF, '', 'Equity', 'AIF', null, 50000, 60000, { amc: 'Aionios' }),
        hold('Sample Client A', SHARE, 'Direct Equity', 'Equity', 'Equity', 10, 20000, 26000, { amc: '' })],
      flows: [flow('Sample Client A', AIF, [2025, 1, 10], 'Purchase', null, -50000), flow('Sample Client A', SHARE, [2025, 1, 10], 'Buy', 2000, -20000)],
    };
    const s = tabStore(book).get();
    const vm = buildTaxVM(s.review, s.irr.loaded!.irr, null, NO_TAX, 'family', FILE_BLOCK_TEXT) as Extract<TaxVM, { kind: 'tax' }>;
    const { XLSX, E, REF } = host;
    const f = tabFiles(book);
    const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(XLSX.read(f.base, { type: 'array', cellDates: true }).Sheets['Base File'], { header: 1, raw: true })) as Any[];
    Object.assign(rows.find((r) => r.name === AIF), { perfKey: AIF, perfSrc: "AIF" }); // the live matcher's key (computeModel); the new store's matcher gives its own
    for (const name of [AIF, SHARE]) {
      const want = E.taxClassify(rows.find((r) => r.name === name), REF, new Date(AS_ON * 86400000)).cls;
      const got = [...vm.holdings, ...(vm.unmapped?.rows ?? []).map((x) => ({ name: x.name, cls: null }))].find((x) => x.name === name);
      assert.ok(got, `${name} on the tab`);
      assert.equal(got.cls, want, name);
    }
    assert.notEqual(vm.holdings.find((x) => x.name === SHARE)!.cls, 'Listed Equity Shares', 'the share listed abroad is not taxed as an Indian listed share');
    assert.ok(vm.holdings.find((x) => x.name === AIF)!.split && 'why' in vm.holdings.find((x) => x.name === AIF)!.split, 'the Category III AIF is at fund level');
  });
});
