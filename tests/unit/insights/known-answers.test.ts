// covers: I-34 D-030 CIO-A1 CIO-A2 CIO-A3 CIO-A4 CIO-A5 CIO-A7 CIO-D1 CIO-D2 CIO-H1 CIO-H2 CIO-X1 insights part 1
// The shared insight engine, part 1 (app/src/insights): every CIO test against figures worked by hand from the book below,
// not from the code. Synthetic funds and money.
//
// BOOK B, Rs 20 Cr (the scope's value). Company weights are percent of the whole fund; TER in basis points (Regular, Direct).
//   Alpha Large Cap   6 Cr (Regular 4, Direct 2)  Large Cap  A 40, B 30, C 30   TER 180 / 80  house H1  rank 2 of 20
//   Beta Large Cap    4 Cr (North 3, South 1)     Large Cap  A 50, B 50         TER 170 / 70  house H2  rank 15 of 20
//   Gamma Large Cap   2 Cr                        Large Cap  A 60, C 40         TER 160 / 60  house H1
//   Delta Flexi Cap   2 Cr                        Flexi Cap  A 50, B 50         TER 200 / 100
//   Omega Liquid      5 Cr  Debt                  Liquid     no company list    TER 30 / 20
//   Kappa Ltd         1 Cr  a listed share
// Overlap by hand (sum of the smaller weights): Alpha-Beta 40+30 = 70 (2 common), Alpha-Gamma 40+30 = 70 (2),
//   Alpha-Delta 40+30 = 70 (2), Beta-Gamma 50 (1), Beta-Delta 50+50 = 100 (2), Gamma-Delta 50 (1).
// Returns (fund / benchmark): Alpha 1Y 10 / 12, 3Y 12 / 13.5, 5Y 14 / 13; Beta 1Y 15 / 12, 3Y 16 / 13.5; Gamma 1Y 11.95 /
//   12, 3Y 13.45 / 13.5; Omega 1Y 6.5 / 7.0, 3Y 6.8 / 7.1, 5Y 6.9 / 7.0; Delta none.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { allPairs, book, line, type FundSpec } from '../../helpers/insight-facts.ts';
import { runTests } from '../../../app/src/insights/finding.ts';
import type { InsightFinding, TestResult } from '../../../app/src/insights/finding.ts';
import { CIO_TESTS } from '../../../app/src/insights/tests/index.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import type { A1Figures } from '../../../app/src/insights/tests/cio-a1.ts';
import type { A2Figures } from '../../../app/src/insights/tests/cio-a2.ts';
import type { A3Figures } from '../../../app/src/insights/tests/cio-a3.ts';
import type { A4Figures } from '../../../app/src/insights/tests/cio-a4.ts';
import type { A5Figures } from '../../../app/src/insights/tests/cio-a5.ts';
import type { A7Figures } from '../../../app/src/insights/tests/cio-a7.ts';
import type { D1Figures } from '../../../app/src/insights/tests/cio-d1.ts';
import type { D2Figures } from '../../../app/src/insights/tests/cio-d2.ts';
import type { H1Figures } from '../../../app/src/insights/tests/cio-h1.ts';
import type { H2Figures } from '../../../app/src/insights/tests/cio-h2.ts';
import type { X1Figures } from '../../../app/src/insights/tests/cio-x1.ts';

const ALPHA: FundSpec = { key: 'Alpha Large Cap', cr: 6, cat: 'Large Cap', house: 'H1', companies: [['A', 40], ['B', 30], ['C', 30]], ter: [180, 80], rank: [2, 20],
  holdings: [{ cr: 4, plan: 'regular' }, { cr: 2, plan: 'direct' }], perf: { r1y: 10, bm1y: 12, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 13 } };
const BETA: FundSpec = { key: 'Beta Large Cap', cr: 4, cat: 'Large Cap', house: 'H2', companies: [['A', 50], ['B', 50]], ter: [170, 70], rank: [15, 20],
  holdings: [{ cr: 3, plan: 'regular', dist: 'North' }, { cr: 1, plan: 'regular', dist: 'South' }], perf: { r1y: 15, bm1y: 12, r3y: 16, bm3y: 13.5 } };
const GAMMA: FundSpec = { key: 'Gamma Large Cap', cr: 2, cat: 'Large Cap', house: 'H1', companies: [['A', 60], ['C', 40]], ter: [160, 60], perf: { r1y: 11.95, bm1y: 12, r3y: 13.45, bm3y: 13.5 } };
const DELTA: FundSpec = { key: 'Delta Flexi Cap', cr: 2, cat: 'Flexi Cap', companies: [['A', 50], ['B', 50]], ter: [200, 100] };
const OMEGA: FundSpec = { key: 'Omega Liquid', cr: 5, cls: 'Debt', cat: 'Liquid', companies: null, ter: [30, 20], perf: { r1y: 6.5, bm1y: 7.0, r3y: 6.8, bm3y: 7.1, r5y: 6.9, bm5y: 7.0 } };
const EQ = [ALPHA, BETA, GAMMA, DELTA];
const BOOK_B = () => book([...EQ, OMEGA], { pairs: allPairs(EQ), extra: [line('Kappa Ltd', 1)] });

const results = (b = BOOK_B()): TestResult[] => runTests(CIO_TESTS, b);
const fired = (rs: TestResult[], id: string): InsightFinding[] => {
  const r = rs.find((x) => x.testId === id)!;
  assert.equal(r.kind, 'fired', `${id}: ${JSON.stringify(r).slice(0, 300)}`);
  return r.kind === 'fired' ? r.findings : [];
};
const kindOf = (rs: TestResult[], id: string): string => rs.find((x) => x.testId === id)!.kind;
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} against ${b}`);

describe('book B: the hand-worked overlap is the one the tests read', () => {
  test('pairs by hand', () => {
    assert.deepEqual(allPairs(EQ).map((p) => [p.a.split(' ')[0], p.b.split(' ')[0], p.pct, p.commonCompanies]), [
      ['Alpha', 'Beta', 70, 2], ['Alpha', 'Gamma', 70, 2], ['Alpha', 'Delta', 70, 2], ['Beta', 'Gamma', 50, 1], ['Beta', 'Delta', 100, 2], ['Gamma', 'Delta', 50, 1],
    ]);
  });
});

describe('CIO-A1 many funds, few companies', () => {
  test('positions 3+2+2+2 = 9 in 3 companies (A, B, C): 3.0 each; effective number 196/60; 14 of 20 Cr', () => {
    const [f] = fired(results(), 'CIO-A1');
    const x = f!.figures as A1Figures;
    assert.equal(x.positions, 9);
    assert.equal(x.distinctCompanies, 3);
    assert.equal(x.perCompany, 3);
    near(x.effectiveFunds, 196 / 60, 'effective funds = 1 / ((6/14)^2 + (4/14)^2 + (2/14)^2 + (2/14)^2)');
    assert.equal(x.equityFundsCr, 14);
    assert.equal(f!.affectedShare, 0.7);
    assert.equal(f!.severity, 'attention', '3.0 is at or above the D-030 headline 2.5');
    assert.equal(f!.materiality, 56, '0.7 x 0.8 x 100');
    assert.equal(f!.evidenceClass, 'high');
    // the shared companies, each fund's rupees = value x weight: A 2.4 + 2 + 1.2 + 1, B 1.8 + 2 + 1, C 1.8 + 0.8
    assert.deepEqual(f!.rows.companies.map((c) => [c.key, c.via.length, c.totalCr]), [['A', 4, 6.6], ['B', 3, 4.8], ['C', 2, 2.6]]);
  });
  test('a count alone fires nothing: 25 funds with no company in common give 1.0 position per company', () => {
    const many = Array.from({ length: 25 }, (_, i): FundSpec => ({ key: `Fund ${String(i).padStart(2, '0')}`, cr: 1, cat: `Cat ${i}`, companies: [[`Own ${i}`, 90]] }));
    const rs = results(book(many, { pairs: allPairs(many) }));
    assert.equal(kindOf(rs, 'CIO-A1'), 'silent');
    assert.equal(kindOf(rs, 'CIO-A2'), 'silent');
    assert.equal(kindOf(rs, 'CIO-A3'), 'silent');
  });
  test('index funds inflate positions: when the ratio without them is under 2 the finding is downgraded to watch', () => {
    const idx = (k: string): FundSpec => ({ key: k, cr: 3, cat: 'Index Funds', passive: true, companies: [['A', 50], ['B', 50]] });
    const act: FundSpec = { key: 'Active One', cr: 3, cat: 'Flexi Cap', companies: [['A', 30], ['Z', 70]] };
    const specs = [idx('Index One'), idx('Index Two'), act];
    const [f] = fired(results(book(specs, { pairs: allPairs(specs) })), 'CIO-A1');
    assert.equal((f!.figures as A1Figures).perCompany, 2, '6 positions in A, B, Z');
    assert.equal((f!.figures as A1Figures).perCompanyActive, 1);
    assert.equal(f!.severity, 'watch');
    assert.deepEqual(f!.guards.map((g) => [g.code, g.effect]), [['index-inflates', 'downgraded']]);
  });
  test('missing company lists: not evaluated with the reason, never a zero', () => {
    const r = results(book([{ ...ALPHA, companies: null }, { ...BETA, companies: null }])).find((x) => x.testId === 'CIO-A1')!;
    assert.equal(r.kind, 'not-evaluated');
    assert.match(r.kind === 'not-evaluated' ? r.reason : '', /no equity fund has a company list \(no company list\)/);
  });
});

describe('CIO-A2 overlap clusters with a hub', () => {
  test('all six pairs are at 35% or more: one cluster of four funds (never one finding per pair); hub Beta', () => {
    const fs = fired(results(), 'CIO-A2');
    assert.equal(fs.length, 1);
    const x = fs[0]!.figures as A2Figures;
    assert.equal(x.funds, 4);
    assert.equal(x.pairsAtBand, 6);
    assert.equal(x.maxPairPct, 100);
    // mean overlap: Alpha 70, Beta (70+50+100)/3, Gamma (70+50+50)/3, Delta (70+100+50)/3; Beta and Delta tie, Beta holds more
    assert.equal(x.hub, 'Beta Large Cap');
    near(x.hubMeanPct, 220 / 3, 'hub mean');
    assert.equal(x.clusterCr, 14);
    assert.equal(fs[0]!.severity, 'attention', 'a pair at 50% or more');
    assert.deepEqual(fs[0]!.rows.pairs.map((p) => p.pct), [100, 70, 70, 70, 50, 50]);
    assert.equal(fs[0]!.rows.pairs.find((p) => p.a === 'Alpha Large Cap' && p.b === 'Gamma Large Cap')!.sameHouse, true);
  });
  test('two clusters stay two findings; a cluster of index-active pairs only is downgraded (same market)', () => {
    const a: FundSpec = { key: 'Active A', cr: 5, companies: [['P', 50], ['Q', 50]] };
    const i: FundSpec = { key: 'Index I', cr: 5, passive: true, companies: [['P', 50], ['Q', 50]] };
    const c: FundSpec = { key: 'Active C', cr: 5, companies: [['X', 50], ['Y', 50]] };
    const d: FundSpec = { key: 'Active D', cr: 5, companies: [['X', 40], ['Y', 60]] };
    const specs = [a, i, c, d];
    const fs = fired(results(book(specs, { pairs: allPairs(specs) })), 'CIO-A2');
    assert.equal(fs.length, 2);
    const ai = fs.find((f) => f.subjects.includes('Index I'))!;
    assert.equal(ai.severity, 'watch');
    assert.deepEqual(ai.guards.map((g) => [g.code, g.effect]), [['index-active-pair', 'downgraded']]);
    const cd = fs.find((f) => f.subjects.includes('Active C'))!;
    assert.equal((cd.figures as A2Figures).maxPairPct, 90, 'X 40 + Y 50');
  });
  test('no matrix: not evaluated with the reason', () => {
    const r = results(book(EQ, { pairs: null })).find((x) => x.testId === 'CIO-A2')!;
    assert.equal(r.kind, 'not-evaluated');
  });
});

describe('CIO-A3 category stacking', () => {
  test('Large Cap holds three funds, 12 Cr, 12/14 of the equity funds; A, B, C each held by two or more of them', () => {
    const fs = fired(results(), 'CIO-A3');
    assert.equal(fs.length, 1);
    const x = fs[0]!.figures as A3Figures;
    assert.deepEqual([x.category, x.funds, x.categoryCr, x.sharedCompanies], ['Large Cap', 3, 12, 3]);
    near(x.shareOfEquityFunds, 12 / 14, 'share of equity funds');
    assert.equal(fs[0]!.severity, 'attention', '12 of 20 Cr is a quarter of the book or more');
  });
});

describe('CIO-A4 sub-scale positions; the size of the book changes the result', () => {
  const twenty = (cr: number, n = 20): FundSpec[] => Array.from({ length: n }, (_, i) => ({ key: `F${String(i).padStart(2, '0')}`, cr, cat: `Cat ${i % 4}`, companies: [[`Own ${i}`, 90]] }));
  // W-201 (review item 12): the Rs 1 Cr ticket floor applies only to a line under 5% of the book
  test('small book: 25 funds of Rs 0.4 Cr (10 Cr) are each 4% of the book and under the Rs 1 Cr ticket floor: 100% sub-scale', () => {
    const [f] = fired(results(book(twenty(0.4, 25))), 'CIO-A4');
    const x = f!.figures as A4Figures;
    assert.deepEqual([x.lines, x.linesCr, x.shareOfBook], [25, 10, 1]);
  });
  test('small book: 20 funds of Rs 0.5 Cr (10 Cr) are 5% each: under Rs 1 Cr but not under 5%, so not sub-scale (was 100%)', () => {
    assert.equal(kindOf(results(book(twenty(0.5))), 'CIO-A4'), 'silent');
  });
  test('large book: 20 funds of Rs 20 Cr (400 Cr) are 5% each: nothing is sub-scale', () => {
    assert.equal(kindOf(results(book(twenty(20))), 'CIO-A4'), 'silent');
  });
  test('book B: no line under 1.5% or under Rs 1 Cr (Kappa is exactly 1 Cr): silent', () => {
    assert.equal(kindOf(results(), 'CIO-A4'), 'silent');
  });
  test('a gold fund under the floors is a satellite, not clutter; the only line of its role is never sub-scale', () => {
    const big: FundSpec = { key: 'Big Flexi', cr: 97, cat: 'Flexi Cap', companies: [['A', 90]] };
    const s1: FundSpec = { key: 'Small Flexi', cr: 1.5, cat: 'Flexi Cap', companies: [['A', 90]] };
    const g1: FundSpec = { key: 'Gold One', cr: 0.75, cls: 'Commodity', cat: 'Gold', satellite: true, companies: null };
    const g2: FundSpec = { key: 'Gold Two', cr: 0.75, cls: 'Commodity', cat: 'Gold', satellite: true, companies: null };
    const lone: FundSpec = { key: 'Lone Midcap', cr: 1.2, cat: 'Mid Cap', companies: [['M', 90]] };
    const rs = results(book([big, s1, g1, g2, lone], { totalCr: 101.2 }));
    // Small Flexi 1.5/101.2 = 1.48% < 1.5% but 1.48% of the book alone is under the 3% gate: silent
    assert.equal(kindOf(rs, 'CIO-A4'), 'silent');
  });
});

describe('CIO-A5 one scheme in two plans; CIO-A7 one scheme through two distributors', () => {
  test('Alpha: Regular 4 Cr and Direct 2 Cr', () => {
    const fs = fired(results(), 'CIO-A5');
    assert.equal(fs.length, 1);
    const x = fs[0]!.figures as A5Figures;
    assert.deepEqual([x.regularCr, x.directCr], [4, 2]);
    assert.equal(fs[0]!.evidenceClass, 'moderate', 'the plan is read from the name, a proxy');
  });
  test('Beta: through North (3 Cr) and South (1 Cr)', () => {
    const fs = fired(results(), 'CIO-A7');
    assert.equal(fs.length, 1);
    assert.deepEqual([(fs[0]!.figures as A7Figures).distributors, (fs[0]!.figures as A7Figures).schemeCr], [2, 4]);
  });
});

describe('CIO-H1 Regular-plan cost; CIO-H2 total disclosed cost (rupees and basis points a year)', () => {
  test('H1: Alpha 4 Cr x 100 bp + Beta 4 x 100 + Gamma 2 x 100 + Delta 2 x 100 + Omega 5 x 10 = Rs 12,50,000 a year', () => {
    const [f] = fired(results(), 'CIO-H1');
    const x = f!.figures as H1Figures;
    assert.equal(x.rupeesPerYear, 1_250_000);
    assert.equal(x.regularCr, 17);
    near(x.bpsOnRegular, (1_250_000 / 17e7) * 1e4, 'bps on the Regular money');
    assert.equal(x.bpsOfBook, 62.5, '12.5 lakh on 20 Cr');
    assert.equal(f!.severity, 'attention', 'Rs 10 lakh a year or more');
  });
  test('H2: each holding at its own plan: 4x180 + 2x80 + 4x170 + 2x160 + 2x200 + 5x30, x Rs 1,000 = Rs 24,30,000 a year', () => {
    const [f] = fired(results(), 'CIO-H2');
    const x = f!.figures as H2Figures;
    assert.equal(x.rupeesPerYear, 2_430_000);
    assert.equal(x.pricedCr, 19);
    assert.equal(x.bpsOfBook, 121.5);
    near(x.bpsOfPriced, (2_430_000 / 19e7) * 1e4, 'bps of the priced funds');
    assert.equal(x.noFundFeeCr, 1, 'the listed share');
  });
  test('H2: PMS and AIF enter at no fee, listed as "no fee on file" with their value (decision 7a)', () => {
    const pms: FundSpec = { key: 'Sample PMS', cr: 10, product: 'PMS', companies: [['A', 90]] };
    const [f] = fired(results(book([ALPHA, pms])), 'CIO-H2');
    const x = f!.figures as H2Figures;
    assert.equal(x.noFeeOnFileCr, 10);
    assert.equal(x.rupeesPerYear, 4 * 180 * 1000 + 2 * 80 * 1000, 'Alpha alone');
    assert.deepEqual(f!.guards.map((g) => g.code), ['no-fee-on-file']);
  });
  test('H1 under Rs 1 lakh a year is silent; without ratios it is not evaluated', () => {
    const tiny: FundSpec = { key: 'Tiny', cr: 0.5, companies: [['A', 90]], ter: [150, 50] };
    assert.equal(kindOf(results(book([tiny])), 'CIO-H1'), 'silent', '0.5 Cr x 100 bp = Rs 50,000');
    assert.equal(kindOf(results(book([{ ...tiny, ter: [null, null] }])), 'CIO-H1'), 'not-evaluated');
  });
});

describe('CIO-D1 persistent laggards by value; CIO-D2 readings; CIO-X1 weight against quality', () => {
  // W-201 (review items 3 and 12): each plan at its own gap; a liquid fund lags only above its own TER and from 25 bp
  test('D1: Alpha lags 1Y by 200 and 3Y by 150 bp: Regular 4 Cr x 150 + Direct 2 Cr x (150 - 100) = Rs 7,00,000 (was 9,00,000); Omega Liquid is no laggard', () => {
    const fs = fired(results(), 'CIO-D1');
    assert.deepEqual(fs.map((f) => (f.figures as D1Figures).sleeve), ['Equity']);
    const eq = fs[0]!.figures as D1Figures;
    assert.deepEqual(eq.laggards.map((l) => [l.fund, l.lagging, l.gapsBps, l.rupeeTenor, l.rupeesPerYear]), [['Alpha Large Cap', ['1Y', '3Y'], { '1Y': 200, '3Y': 150 }, '3Y', 700_000]]);
    // Omega Liquid: 50, 30 and 10 bp behind against its own TER of 30: only the 1Y gap (50) passes, one tenor, no laggard
    assert.ok(!fs.some((f) => f.subjects.includes('Omega Liquid')));
    // Gamma is 5 bp behind on 1Y and 3Y: in line (under 10 hundredths), not a laggard
    assert.ok(!fs.some((f) => f.subjects.includes('Gamma Large Cap')));
  });
  // D238: Persistent underperformer from the bottom quarter (rank/of above 0.75): Beta at 15 of 20 (0.75) is In line
  test('D2: Alpha earns its place (rank 2 of 20), Beta average (15 of 20 is 0.75, not above it; was review), Gamma average (in line), Delta unscored; by value 6 / 0 / 6 / 2', () => {
    const [f] = fired(results(), 'CIO-D2');
    const x = f!.figures as D2Figures;
    assert.deepEqual(x.readings.map((r) => [r.fund, r.reading, r.tags]), [
      ['Alpha Large Cap', 'earns-its-place', []], ['Beta Large Cap', 'average', ['duplicate']],
      ['Delta Flexi Cap', 'unscored', ['duplicate']], ['Gamma Large Cap', 'average', ['duplicate']],
    ]);
    assert.deepEqual([x.byReading['earns-its-place'].cr, x.byReading.review.cr, x.byReading.average.cr, x.byReading.unscored.cr], [6, 0, 6, 2]);
    assert.equal(f!.severity, 'positive', 'no money reads Persistent underperformer (was watch)');
    near(f!.coverage, 12 / 14, 'scored share');
    assert.equal(f!.evidenceClass, 'moderate');
    assert.ok(!JSON.stringify(f!.evidence).includes('rank'), 'a rank is never printable evidence (D-026)');
    assert.deepEqual(f!.guards.map((g) => g.code), ['unscored-not-weak', 'rank-date']);
  });
  test('D2 with nothing to read is not evaluated (unscored money is never a split)', () => {
    const r = results(book([{ ...DELTA }, { ...GAMMA, perf: null }])).find((x) => x.testId === 'CIO-D2')!;
    assert.equal(r.kind, 'not-evaluated');
  });
  test('X1: the largest fund needs review (rank 18 of 20) -> attention; book B is silent (median 3 Cr, Alpha 6 Cr earns)', () => {
    assert.equal(kindOf(results(), 'CIO-X1'), 'silent');
    const big: FundSpec = { key: 'Big Fund', cr: 8, companies: [['A', 90]], rank: [18, 20] };
    const small: FundSpec = { key: 'Small Fund', cr: 2, companies: [['B', 90]], rank: [1, 20] };
    const [f] = fired(results(book([big, small])), 'CIO-X1');
    assert.equal((f!.figures as X1Figures).pattern, 'largest-is-review');
    assert.equal(f!.severity, 'attention');
  });
});

describe('selection, determinism and page 2', () => {
  test('A1, A2, A3 and H1 on the same funds become one "same job" finding that keeps every child; ranked by materiality', () => {
    const run = runInsights(BOOK_B());
    const ranked = run.selection.ranked;
    const same = ranked.find((f) => f.children !== undefined)!;
    assert.deepEqual(same.children!.map((c) => c.testId), ['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-H1']);
    // W-201 (addendum item 9): a merge ranks by its members that are no cost finding: A1 0.7 x 0.8 x 100 = 56 (was 68, H1's)
    assert.equal(same.materiality, 56, 'A1: 14/20 x 0.8 x 100; H1 (68) is a cost member');
    // same job 56; B5 24 (Alpha 6 of 20 Cr = 30% against the 10% single-scheme default: attention, 0.3 x 0.8 x 100; part 2
    // now runs in the one entry); D1 equity 24 (Rs 7 lakh is 35 bp of the book: attention); D2 24 (a positive: no money reads
    // Persistent underperformer); A5 15; A7 10. Omega's D1 (12.5) is gone (review item 3).
    assert.deepEqual(ranked.map((f) => [f.testId, f.materiality]), [
      ['CIO-A1', 56], ['CIO-B5', 24], ['CIO-D1', 24], ['CIO-D2', 24], ['CIO-A5', 15], ['CIO-A7', 10],
    ]);
    // the part-2 tests that need the look-through, returns or profile detail are not evaluated on a part-1 book
    // (W-205: CIO-E2, the allocation against the profile's bands, needs the detail too)
    assert.deepEqual(run.selection.notEvaluated.map((n) => n.testId), ['CIO-B1', 'CIO-B3', 'CIO-B4', 'CIO-C2', 'CIO-C3', 'CIO-D4', 'CIO-D5', 'CIO-E1', 'CIO-E2', 'CIO-F1', 'CIO-H2C']);
  });
  test('the same book twice gives byte-equal JSON', () => {
    assert.equal(JSON.stringify(runInsights(BOOK_B())), JSON.stringify(runInsights(BOOK_B())));
  });
  test('page 2: four equity funds (a page), bands, top pairs, common companies, effective number, cost of the structure', () => {
    const p = runInsights(BOOK_B()).page2!;
    assert.equal(p.mode, 'page');
    assert.deepEqual([p.equityFunds.count, p.equityFunds.valueCr, p.equityFunds.shareOfBookPct], [4, 14, 70]);
    assert.deepEqual(p.pairBands, [{ bandPct: 30, pairs: 6 }, { bandPct: 40, pairs: 6 }, { bandPct: 50, pairs: 6 }]);
    assert.equal(p.topPairs[0]!.pct, 100);
    assert.deepEqual(p.categories.map((c) => [c.category, c.funds.length, c.valueCr]), [['Large Cap', 3, 12], ['Flexi Cap', 1, 2]]);
    assert.deepEqual(p.positions, { positions: 9, distinct: 3 });
    near(p.effectiveFunds!, 196 / 60, 'effective funds');
    assert.equal(p.cost.regularGap!.rupeesPerYear, 1_250_000);
    assert.equal(p.cost.disclosed!.rupeesPerYear, 2_430_000);
    assert.equal(p.duplicates.twoPlans.length, 1);
    assert.equal(p.charts.heatmap!.cells.length, 6);
    assert.deepEqual(p.charts.heatmap!.bandsPct, [30, 35, 40, 50]);
  });
  test('a missing book value: every test is not evaluated, no figure', () => {
    const b = BOOK_B();
    b.totalValueCr = { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'no value' };
    const run = runInsights(b);
    assert.equal(run.selection.ranked.length, 0);
    assert.equal(run.selection.notEvaluated.length, CIO_TESTS.length);
    assert.equal(run.page2, null);
  });
});
