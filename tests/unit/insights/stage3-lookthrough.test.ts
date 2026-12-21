// covers: E-34 E-35 E-39 E-134 CIO-B1 CIO-B3 CIO-B7 insights stage 3 economic look-through
// W-215 (stage 3, page 3): the economic look-through across wrappers (insights/stage3/lookthrough.ts) and CIO-B7 on the
// fixture books of tests/fixtures/stage3-books.ts, whose note works out every figure checked here: the right figures, a
// company the client holds mostly directly that is no finding, a book whose PMS is not looked through (data limited, its
// value stated and never spread), and the same company through a fund of funds and its ETF counted once per product.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookFOF, bookLT, HDFC_BAF, NASDAQ_ETF, NASDAQ_FOF, PMS_2P2, withEquityBlock } from '../../fixtures/stage3-books.ts';
import { CIO_B7, lookThrough, type LookThroughData } from '../../../app/src/insights/stage3/lookthrough.ts';
import { runTests, type InsightFinding } from '../../../app/src/insights/finding.ts';
import { CIO_B1 } from '../../../app/src/insights/tests/cio-b1.ts';
import { CIO_B3 } from '../../../app/src/insights/tests/cio-b3.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';

const near = (a: number, b: number, msg?: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} against ${b}`);
const dataOf = (f: PortfolioFacts): LookThroughData => { const r = lookThrough(f); assert.ok('data' in r); return r.data; };
const b7 = (f: PortfolioFacts): InsightFinding[] => { const [r] = runTests([CIO_B7], f); return r!.kind === 'fired' ? r!.findings : []; };

describe('economic look-through: known answers', () => {
  test('book LT: HDFC Bank 3.2 Cr through three products, by wrapper; the PMS stated as not looked through', () => {
    const x = dataOf(bookLT());
    const hdfc = x.companies.find((c) => c.key === 'HDFC Bank Ltd.')!;
    near(hdfc.netCr, 3.2); near(hdfc.grossCr, 3.2); near(hdfc.byWrapper.direct, 1); near(hdfc.byWrapper.MF, 2.2);
    assert.equal(hdfc.products, 3);
    near(hdfc.managedShare, 0.6875); near(hdfc.pctOfPortfolio, 6.4);
    assert.equal(x.equityBase.name, 'the look-through section\'s equity exposure');
    near(x.equityBase.cr, 27); near(hdfc.pctOfEquity, (3.2 / 27) * 100);
    near(x.companies.find((c) => c.key === 'ITC Ltd.')!.netCr, 1);
    near(x.equity.eligibleCr, 36); near(x.equity.coveredCr, 31); near(x.equity.coverage, 0.861111111);
    assert.deepEqual(x.equity.notLooked.map((n) => [n.line, n.valueCr]), [[PMS_2P2, 5]]);
    const bank = x.sectors.find((s) => s.key === 'Bank')!;
    near(bank.cr, 12); near(bank.byWrapper.direct, 1); near(bank.byWrapper.MF, 11); assert.equal(bank.products, 3);
    assert.deepEqual(x.sectors.map((s) => [s.key, Math.round(s.cr * 1e6) / 1e6]), [['Bank', 12], ['FMCG', 6], ['IT', 6], ['Energy', 3]]);
    assert.deepEqual(x.wrappers.map((w) => [w.wrapper, Math.round(w.grossCr * 1e9) / 1e9, w.notLookedCr]), [['direct', 1, 0], ['MF', 26, 0], ['PMS', 0, 5]]);
    // every total reconciles to the look-through section's own figures
    for (const r of x.reconcile) assert.deepEqual(r.differs, [], r.what);
    assert.deepEqual(x.reconcile.map((r) => r.what), ['equity exposure', 'companies (gross)', 'sectors (gross)']);
  });
  test('book LT (W-225, V-206 item 8): CIO-B1 already makes HDFC Bank an item and CIO-B3 the Bank sector: CIO-B7 is silent and the page is its table', () => {
    const f = bookLT();
    const [b1, b3, r7] = runTests([CIO_B1, CIO_B3, CIO_B7], f);
    assert.ok(b1!.kind === 'fired' && b1!.findings.some((x) => x.subjects[0] === 'company:HDFC Bank Ltd.'));
    assert.ok(b3!.kind === 'fired' && b3!.findings.some((x) => x.subjects[0] === 'sector:Bank'));
    assert.equal(r7!.kind, 'silent');
    // the table keeps the figures: HDFC Bank 3.2 Cr (6.4%), 2.2 Cr through the two active funds; Bank 12 Cr, 44.4% of equity
    const x = dataOf(f);
    const hdfc = x.companies.find((c) => c.key === 'HDFC Bank Ltd.')!;
    near(hdfc.activeCr, 2.2); near(hdfc.activeShare, 0.6875); near(hdfc.indexRouteCr, 0);
    const bank = x.sectors.find((s) => s.key === 'Bank')!;
    near(bank.netCr, 12); near(bank.netPctOfEquity, (12 / 27) * 100); near(bank.activeNetCr, 11);
  });
  test('book LT-D: HDFC Bank is 10% of the portfolio but held mostly directly: no hidden concentration (silent where it should be)', () => {
    const f = bookLT(3);
    const x = dataOf(f);
    const hdfc = x.companies.find((c) => c.key === 'HDFC Bank Ltd.')!;
    near(hdfc.netCr, 5.2); near(hdfc.managedShare, 2.2 / 5.2);
    // the Bank sector is CIO-B3's item: B7 adds nothing
    assert.deepEqual(b7(f).map((g) => g.subjects[0]), []);
    near(x.sectors[0]!.cr, 14); near(x.sectors[0]!.managedShare, 11 / 14);
  });
  test('book LT-P: a 40 Cr PMS without a statement: data limited, its value stated, never spread pro rata over the companies', () => {
    const f = bookLT(1, 40);
    const x = dataOf(f);
    near(x.equity.coverage, 31 / 71); near(x.equity.notLookedCr, 40);
    near(x.companies.find((c) => c.key === 'HDFC Bank Ltd.')!.netCr, 3.2, 'not scaled up for the PMS');
    assert.deepEqual(b7(f).map((g) => g.subjects[0]), [], 'the Bank sector is CIO-B3\'s item');
  });
  test('book FOF (false conclusion): Apple through the Nasdaq 100 FoF and its ETF is 0.98 Cr through two products, never counted twice', () => {
    const x = dataOf(bookFOF());
    const apple = x.companies.find((c) => c.key === 'Apple Inc')!;
    near(apple.netCr, 0.98); assert.equal(apple.products, 2);
    assert.deepEqual(apple.via.map((v) => [v.line, v.wrapper, Math.round(v.netCr * 1e9) / 1e9]), [[NASDAQ_ETF, 'ETF', 0.6], [NASDAQ_FOF, 'MF', 0.38]]);
    near(x.companies.find((c) => c.key === 'Microsoft Corp')!.netCr, 0.784);
    // the whole equity is 10 Cr: the companies and the sectors add up to it once, and reconcile
    near(x.sectors[0]!.cr, 10);
    for (const r of x.reconcile) assert.deepEqual(r.differs, [], r.what);
    // W-225 (V-206 item 8): an index's weights are no hidden exposure: the ETF is passive and the FoF's passive flag unknown,
    // so the 0.98 Cr is the index route and B7 is silent
    near(apple.activeCr, 0); near(apple.indexRouteCr, 0.98);
    assert.deepEqual(b7(bookFOF()), []);
  });
  test('a difference from the look-through section is reported, never absorbed', () => {
    const f = withEquityBlock(bookLT(), 27, [['Bank', 12], ['FMCG', 6], ['IT', 6], ['Energy', 3]], [['HDFC Bank Ltd.', 3.0], ['ITC Ltd.', 1]]);
    const r = dataOf(f).reconcile.find((x) => x.what === 'companies (gross)')!;
    assert.deepEqual(r.differs.map((d) => [d.key, Math.round(d.diff * 1e9) / 1e9]), [['HDFC Bank Ltd.', 0.2]]);
  });
  test('a hedged (arbitrage) leg: net of the hedge as CIO-B1 counts it, the gross reconciles', () => {
    const base = bookLT();
    const funds = { ...base.detail!.funds, [HDFC_BAF]: { ...base.detail!.funds[HDFC_BAF]!, exposure: { ...base.detail!.funds[HDFC_BAF]!.exposure, sleeves: { kind: 'value' as const, v: { equityPct: 60, debtPct: 40, hedgedPct: 50 }, unit: 'pct' as const, prov: { sources: ['TEST'], method: 'hand-built' } } } } };
    const x = dataOf({ ...base, detail: { ...base.detail!, funds } });
    const hdfc = x.companies.find((c) => c.key === 'HDFC Bank Ltd.')!;
    // 10 x 6% = 0.6 Cr through the hybrid, half of it hedged: net 1 + 1.6 + 0.3 = 2.9, hedged 0.3, gross 3.2
    near(hdfc.netCr, 2.9); near(hdfc.hedgedCr, 0.3); near(hdfc.grossCr, 3.2);
    assert.deepEqual(x.reconcile.find((r) => r.what === 'companies (gross)')!.differs, []);
  });
});
