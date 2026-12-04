// covers: E-10 E-36 KI-039 Q-80 M2.3
// KI-039 (Q-80 c default "one issuer table, with the top-30 truncation reported as coverage"): the share of a debt scheme's
// debt that its top-30 issuer list covers, and its value-weighted figure over a scope. The total is the scheme's debt as
// its record states it (the rating mix, which the source gives over every paper, cash included). Worked out by hand:
//   - Kilo: 31 issuers, one at 10% and 30 at 3% (total 100); the list keeps the top 30: 10 + 29 x 3 = 97 -> 97.00%;
//   - Lima: 25 issuers at 4% (100): fewer than 30 adding to the total -> 100%;
//   - Mike: 2 issuers, 40 + 30 = 70 of 100: the list is not assumed complete -> 70%;
//   - November: issuers 60 + 50 = 110 of 100 -> not available, "issuer shares exceed the scheme's debt", never capped;
//   - Oscar: no rating mix (no stated total) -> not available, never 100%;
//   - scope Kilo 1 Cr + Mike 3 Cr + Oscar 1 Cr (all debt): (97 x 1 + 70 x 3) / 4 = 307 / 4 = 76.75%, coverage 4 / 5 = 0.8;
//     Oscar named.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, type Block } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { computeDebt, ISSUER_SHARES_EXCEED_TEXT, issuerCoverageOf } from '../../../app/src/engine/lookthrough/debt.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const issuers = (n: number, pct: number, prefix: string) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefix} Issuer ${String(i + 1).padStart(2, '0')} Ltd.`, pct]));
/* Kilo as the source cuts it: the 10% issuer and the first 29 of the 3% ones */
const KILO_TOP30 = { 'Kilo Big Issuer Ltd.': 10, ...issuers(29, 3, 'Kilo') };
const DEBT: Block = {
  'Kilo Corporate Bond Fund-Reg(G)': { sector: { Finance: 100 }, rating: { AAA: 90, 'Cash & Equivalent': 10 }, issuer: KILO_TOP30 },
  'Lima Banking and PSU Fund-Reg(G)': { sector: { Finance: 100 }, rating: { AAA: 100 }, issuer: issuers(25, 4, 'Lima') },
  'Mike Short Duration Fund-Reg(G)': { sector: { Finance: 100 }, rating: { AAA: 60, 'AA+': 40 }, issuer: { 'Mike One Ltd.': 40, 'Mike Two Ltd.': 30 } },
  'November Credit Risk Fund-Reg(G)': { sector: { Finance: 100 }, rating: { AA: 100 }, issuer: { 'November One Ltd.': 60, 'November Two Ltd.': 50 } },
  'Oscar Gilt Fund-Reg(G)': { sector: { 'G-Sec': 100 }, rating: {}, issuer: { 'Government of India': 100 } },
};
const MF_PERF: Block = Object.fromEntries(Object.keys(DEBT).map((k) => [k, {}]));
const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET: {}, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const ctx = buildLookthroughContext({ EQUITY_ANALYTICS: {}, HYBRID_ANALYTICS: {}, DEBT_ANALYTICS: DEBT, STOCK_INFO: {}, STOCK_RET: {}, MF_PERF, asOn: {} }, match);
let folio = 0;
const debt = (name: string, cr: number): BookRow => bookRow({ name, asset: 'Debt', cat: 'Corporate Bond Fund', mv: cr * CR, folio: `I${++folio}` });
function scope(book: readonly BookRow[]) {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  const hs = resolveHoldings(loaded.base.holdings, match).holdings.filter((h) => h.inclusion.status === 'included');
  const lts = new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const));
  return { hs, lts, d: computeDebt(itemsOf(hs, lts), committedRatingMap(), MF_PERF) };
}
const sleeve = (name: string) => {
  const { hs, lts } = scope([debt(name, 1)]);
  return lts.get(hs[0]!.id)!.debt!;
};
const val = (x: { kind: string }): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const close = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is not ${b}`);

describe('KI-039: the issuer coverage of one debt scheme', () => {
  test('known answers: top 30 of 31 issuers 97.00%; 25 issuers 100%; 2 issuers adding to 70 of 100: 70%', () => {
    close(val(issuerCoverageOf(sleeve('Kilo Corporate Bond Fund-Reg(G)'))), 97);
    assert.equal(val(issuerCoverageOf(sleeve('Lima Banking and PSU Fund-Reg(G)'))), 100);
    close(val(issuerCoverageOf(sleeve('Mike Short Duration Fund-Reg(G)'))), 70);
  });

  test('shares above the total beyond the tolerance: not available, never capped; within it: 100%', () => {
    const over = issuerCoverageOf(sleeve('November Credit Risk Fund-Reg(G)'));
    assert.deepEqual([over.kind, over.kind === 'missing' ? over.reason : ''], ['missing', ISSUER_SHARES_EXCEED_TEXT]);
    assert.equal(val(issuerCoverageOf({ ratings: [{ label: 'AAA', pct: 100 }], issuers: [{ label: 'A', pct: 60 }, { label: 'B', pct: 40.01 }] })), 100);
    assert.equal(issuerCoverageOf({ ratings: [{ label: 'AAA', pct: 100 }], issuers: [{ label: 'A', pct: 60 }, { label: 'B', pct: 40.03 }] }).kind, 'missing');
  });

  test('no stated total, or a total of zero: not available, never 100%', () => {
    const none = issuerCoverageOf(sleeve('Oscar Gilt Fund-Reg(G)'));
    assert.equal(none.kind, 'missing');
    assert.equal(issuerCoverageOf({ ratings: [{ label: 'AAA', pct: 0 }], issuers: [{ label: 'A', pct: 0 }] }).kind, 'missing');
    assert.equal(issuerCoverageOf({ ratings: [], issuers: [] }).kind, 'missing');
  });
});

describe('KI-039: the issuer coverage of a scope', () => {
  test('value-weighted over the schemes with a figure, with its coverage; the others named', () => {
    const { hs, d } = scope([debt('Kilo Corporate Bond Fund-Reg(G)', 1), debt('Mike Short Duration Fund-Reg(G)', 3), debt('Oscar Gilt Fund-Reg(G)', 1)]);
    const c = d.issuerCoverage;
    close(val(c.pct), 76.75);
    close((c.pct as { coverage?: number }).coverage!, 0.8);
    assert.equal(c.pct.kind === 'value' ? c.pct.unit : '', 'pct');
    assert.deepEqual(c.schemes.map((s) => [s.sourceKey, s.pct.kind]), [
      ['Kilo Corporate Bond Fund-Reg(G)', 'value'], ['Mike Short Duration Fund-Reg(G)', 'value'], ['Oscar Gilt Fund-Reg(G)', 'missing'],
    ]);
    assert.deepEqual(c.without, [hs[2]!.id]);
  });

  test('every scheme with a figure: complete (no coverage below 1); none with one: not available', () => {
    const all = scope([debt('Kilo Corporate Bond Fund-Reg(G)', 1), debt('Lima Banking and PSU Fund-Reg(G)', 1)]).d.issuerCoverage.pct;
    close(val(all), 98.5);
    assert.equal((all as { coverage?: number }).coverage, undefined);
    const none = scope([debt('Oscar Gilt Fund-Reg(G)', 1)]).d.issuerCoverage;
    assert.deepEqual([none.pct.kind, none.without.length], ['missing', 1]);
    const empty = scope([bookRow({ name: 'Unknown Equity Fund', asset: 'Equity', mv: CR, folio: 'E1' })]).d.issuerCoverage;
    assert.deepEqual([empty.pct.kind, empty.schemes, empty.without], ['missing', [], []]);
  });
});
