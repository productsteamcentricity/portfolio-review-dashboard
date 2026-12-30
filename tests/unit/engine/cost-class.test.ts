// covers: E-60 OD-9
// CR-0068 (item 1): Portfolio Cost lists a holding under its own class whether its fee is known or not, so the value of a class
// there is the one its products have in the allocation; the fee of such a holding reads "Not given", and the total says how much of the
// value the cost covers. No cost figure depends on the class: the figures below are those of the build before the change on the
// same made-up books (engine/cost.ts of both builds agreed on every figure of 49 books, 520 runs). Invented names and amounts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import { costClassOf, portfolioCost, type CostResult, type ErTable } from '../../../app/src/engine/cost.ts';
import { buildCostVM, coverageSentence } from '../../../app/src/views/cost-vm.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { familyBook, largeBook, smallBook, type DeckBook } from '../../fixtures/deck-books.ts';

const TABLE = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
const holdingsOf = (b: DeckBook): Holding[] => {
  const xlsx = loadSheetJS();
  const r = loadBaseFile(bookBytes(xlsx, b.book), `${b.id}.xlsx`, xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(r), b.id);
  return resolveHoldings(r.base.holdings, committedMatchContext()).holdings;
};
const costOf = (hs: readonly Holding[], distributor: string | null = null): CostResult => portfolioCost(hs, { plan: 'regular', distributor, overrides: {} }, TABLE);
const values = (r: CostResult): Record<string, string> => Object.fromEntries(r.groups.map((g) => [g.key, g.cmv.toFixed(2)]));
/** Product -> value, as the allocation adds it up. */
const products = (hs: readonly Holding[]): Record<string, string> => {
  const out: Record<string, number> = {};
  for (const h of hs) out[h.product] = (out[h.product] ?? 0) + (h.cmv.kind === 'value' ? h.cmv.v : 0);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.toFixed(2)]));
};

describe('CR-0068: the class of a line of Portfolio Cost is the holding\'s own', () => {
  test('the large book: five PMS without a fee stand under PMS; every class has the value of its products', () => {
    const hs = holdingsOf(largeBook()), r = costOf(hs);
    assert.deepEqual(products(hs), { 'Mutual Funds': '93.00', PMS: '51.00', AIF: '24.00', 'Direct Equity': '18.00', NCD: '20.00' });
    assert.deepEqual(values(r), { MF: '93.00', PMS: '51.00', AIF: '24.00', Other: '38.00' }, 'shares 18.00 and debentures 20.00 are the rest');
    const pms = r.groups.find((g) => g.key === 'PMS')!.schemes;
    assert.deepEqual([pms.filter((s) => s.er === null).length, pms.filter((s) => s.er === null).reduce((t, s) => t + s.cmv, 0)], [5, 38]);
    // the cost itself, as before: 110.99 bps on 168.00 of 206.00 Cr
    assert.deepEqual([(r.wtdSum * 1e4).toFixed(9), r.covCmv.toFixed(2), r.totalCmv.toFixed(2), r.blanks], ['110.988095238', '168.00', '206.00', 5]);
  });

  test('the small and the family book: the same cost as before, an ETF with the mutual funds, a PMS under PMS', () => {
    const small = costOf(holdingsOf(smallBook()));
    assert.deepEqual([values(small), (small.wtdSum * 1e4).toFixed(9), small.blanks], [{ MF: '0.60' }, '104.200000000', 0]);
    const hs = holdingsOf(familyBook()), family = costOf(hs);
    assert.deepEqual([products(hs)['Mutual Funds'], products(hs)['ETF'], products(hs)['PMS']], ['4.27', '0.14', '0.55']);
    assert.deepEqual(values(family), { MF: '4.41', PMS: '0.55' });
    assert.deepEqual([(family.wtdSum * 1e4).toFixed(9), family.covCmv.toFixed(2), family.totalCmv.toFixed(2), family.blanks], ['120.852300242', '4.13', '4.96', 2]);
  });

  test('the class moves no figure: only a line no rule prices is listed elsewhere, and the classes add up to the totals, for the book and each distributor', () => {
    for (const b of [largeBook(), familyBook()]) {
      const hs = holdingsOf(b);
      for (const d of [null, ...new Set(hs.map((h) => h.distributorLabel ?? ''))]) {
        const r = costOf(hs, d), at = `${b.id}, ${d}`;
        for (const s of r.schemes) if (s.cls !== s.group) assert.equal(s.group, 'Other', `${at}: ${s.name}`);
        assert.ok(Math.abs(r.groups.reduce((t, g) => t + g.cmv, 0) - r.totalCmv) < 1e-9 && Math.abs(r.groups.reduce((t, g) => t + g.contrib, 0) - r.wtdSum) < 1e-12, at);
        assert.equal(r.groups.reduce((t, g) => t + g.schemes.length, 0), r.schemes.length, at);
      }
    }
  });

  test('costClassOf: the class matched, else the product; shares, bonds and what names none are Other', () => {
    const h = (product: string, productClass: string | null, name = 'Vela Invented Holding', cat = ''): Holding =>
      ({ instrumentName: name, categoryLabel: cat, product, productLabel: product, instrument: productClass ? { productClass, resolution: { method: 'name-match', confidence: 'unmatched' } } : null }) as unknown as Holding;
    const cases: Array<[string, string | null, string]> = [
      ['PMS', null, 'PMS'], ['Portfolio Management Services', null, 'PMS'], ['PMS', 'PMS', 'PMS'], ['AIF', null, 'AIF'], ['Alternative Investment Fund', null, 'AIF'], ['Others', 'AIF', 'AIF'],
      ['SIF', null, 'SIF'], ['Specialised Investment Fund', null, 'SIF'], ['Mutual Funds', null, 'MF'], ['ETF', null, 'MF'],
      ['Direct Equity', 'EQUITY', 'Other'], ['Bonds', 'BOND', 'Other'], ['Fixed Deposit', null, 'Other'],
    ];
    for (const [product, cls, want] of cases) assert.equal(costClassOf(h(product, cls)), want, `${product} (${cls})`);
  });
});

describe('CR-0068: the words of Portfolio Cost', () => {
  test('the fee of a line without one is "Not given", its contribution NA; the total\'s label says what the cost covers', () => {
    const r = costOf(holdingsOf(largeBook())), vm = buildCostVM(r);
    const at = vm.slide.rows.findIndex((x) => x.kind === 'group' && x.label === 'PMS'), end = vm.slide.rows.findIndex((x, i) => i > at && x.kind === 'subtotal');
    const pms = vm.slide.rows.slice(at + 1, end).flatMap((x) => (x.kind === 'scheme' ? [x.cells] : []));
    assert.deepEqual(pms.slice(-5).map((c) => c.slice(3)), Array(5).fill(['Not given', 'NA']), 'last in their own class');
    assert.deepEqual([vm.slide.rows[end]!.kind === 'subtotal' && (vm.slide.rows[end] as { cells: string[] }).cells.slice(0, 3)], [['PMS Subtotal', '51.00', '24.76%']]);
    assert.deepEqual((vm.slide.rows.at(-1) as { cells: string[] }).cells, ['TOTAL WEIGHTED AVG COST (COVERS 81.6% OF THE VALUE)', '206.00', '100.00%', '', '111 bps']);
    const total = vm.rows.at(-1)!;
    assert.deepEqual(total.kind === 'total' && [total.label, total.cmv, total.contribution], ['PORTFOLIO WEIGHTED AVG COST (COVERS 81.6% OF THE VALUE)', '206.00', '110.99 bps']);
    assert.ok(vm.notes.includes('5 instruments have no fee on record: their ratio is "Not given", their contribution NA, and they are left out of the cost and the coverage.'));
    assert.ok(vm.slide.notes.includes('5 instruments have no fee on record: Not given, left out of the cost (contribution NA).'));
    // the fee of a PMS or an AIF is said of the ones the data knows (CR-0043), in the same words on the screen and the slide
    for (const notes of [vm.notes, vm.slide.notes]) assert.ok(notes.some((x) => x.includes('A PMS in the reference data is taken at 150 bps, an AIF at 250 bps.')) && !notes.some((x) => /default =/.test(x)));
  });

  test('a book whose every fee is known: no share in the label', () => {
    const r = costOf(holdingsOf(smallBook())), vm = buildCostVM(r);
    assert.equal(coverageSentence(r), null);
    assert.equal((vm.slide.rows.at(-1) as { cells: string[] }).cells[0], 'TOTAL WEIGHTED AVG COST');
    assert.equal(vm.rows.at(-1)!.kind === 'total' && (vm.rows.at(-1) as { label: string }).label, 'PORTFOLIO WEIGHTED AVG COST');
  });
});
