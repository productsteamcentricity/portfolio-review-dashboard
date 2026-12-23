// covers: CR-0020 D257 CIO-D3 CIO-H3 CIO-F2 CIO-F3 CIO-I2 CIO-G1 CIO-G3 CIO-X2 CIO-X4 insights stage 2
// The shared insight engine, stage 2 (app/src/insights/tests/stage2.ts): each test against figures worked by hand from the
// books below, not from the code. Synthetic funds and money; scheme names are labels only. For each test: it fires with the
// right figures, stays silent where it should, is data limited (or not evaluated) where an input is missing, and does not
// draw the false conclusion FRAMEWORK names for it. The hand arithmetic is written beside each case.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, line, type FundSpec } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { withStage2Facts, type Stage2Spec } from '../../helpers/insight-stage2.ts';
import { runTests, type InsightFinding, type TestResult } from '../../../app/src/insights/finding.ts';
import type { CioTest } from '../../../app/src/insights/finding.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { STAGE2_TESTS } from '../../../app/src/insights/tests/stage2.ts';
import { CIO_TESTS } from '../../../app/src/insights/tests/index.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { CIO_D3, d3Reading, type D3Figures } from '../../../app/src/insights/tests/cio-d3.ts';

const one = (t: CioTest, f: PortfolioFacts): TestResult => runTests([t], f)[0]!;
const found = (t: CioTest, f: PortfolioFacts): InsightFinding[] => {
  const r = one(t, f);
  assert.equal(r.kind, 'fired', `${t.id}: ${JSON.stringify(r)}`);
  return (r as Extract<TestResult, { kind: 'fired' }>).findings;
};
const near = (a: number, b: number, what: string, tol = 1e-6): void => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

describe('stage 2 is registered apart: CIO_TESTS and runAllInsights do not run it', () => {
  test('no stage-2 id in CIO_TESTS; runStage2Insights runs exactly STAGE2_TESTS', () => {
    const ids = new Set(CIO_TESTS.map((t) => t.id));
    for (const t of STAGE2_TESTS) assert.ok(!ids.has(t.id), `${t.id} is not a page test`);
    const f = book([{ key: 'X', cr: 10 }]);
    assert.deepEqual(runStage2Insights(f).map((r) => r.testId), STAGE2_TESTS.map((t) => t.id));
    assert.ok(!runAllInsights(f).results.some((r) => STAGE2_TESTS.some((t) => t.id === r.testId)));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-D3. BOOK D, Rs 100 Cr: Alpha 10 Cr active (alpha -1.5, down capture 104, beta 1.05); Beta 8 Cr active (+2.0, 88);
// Gamma 6 Cr active (+1.0, 99); Index 12 Cr index fund (-0.8, 101); Small 1.5 Cr active (-3.0, 110); Debt 62.5 Cr.
// By hand: eligible (active equity, at least 2% of Rs 100 Cr): Alpha, Beta, Gamma = 24 Cr (Index is passive, Small is 1.5%).
//   (round 2: band 1.0 point; no category average given, so the alpha is read as it stands, caveat noted)
//   Alpha: -1.5 <= -1.0 and 104 >= 100: not paid. Beta: 2.0 >= 1.0 and 88 <= 95: earned. Gamma: 99 > 95: mixed.
//   Not paid 10 Cr = 10/24 = 0.416667 of the money read; rupees 10 x 1e7 x 1.5% = Rs 15,00,000 a year = 15 bp of the book:
//   attention (Rs 10 lakh or 10 bp). Earned 8 (0.333333), mixed 6.
const D_SPECS = (o: { gamma?: number; noAlpha?: boolean } = {}): FundSpec[] => [
  { key: 'Alpha', cr: o.noAlpha ? 0.0001 : 10, cat: 'Flexi Cap' }, { key: 'Beta', cr: 8, cat: 'Large Cap' }, { key: 'Gamma', cr: o.gamma ?? 6, cat: 'Mid Cap' },
  { key: 'Index', cr: 12, cat: 'Index Funds', passive: true }, { key: 'Small', cr: 1.5, cat: 'Small Cap' }, { key: 'Debt', cr: 62.5, cls: 'Debt', cat: 'Corporate Bond' },
];
const D_RISK: Stage2Spec['risk'] = { funds: { Alpha: [-1.5, 104, 1.05], Beta: [2.0, 88], Gamma: [1.0, 99], Index: [-0.8, 101], Small: [-3.0, 110] } };
const bookD = (specs: FundSpec[], risk: Stage2Spec['risk'] = D_RISK): PortfolioFacts => withStage2Facts(book(specs), { risk });

describe('CIO-D3 return earned for the risk (book D)', () => {
  test('fires on Alpha: not paid, Rs 15 lakh a year, 10 of the 24 Cr read', () => {
    const [f] = found(CIO_D3, bookD(D_SPECS()));
    const x = f!.figures as unknown as D3Figures;
    assert.deepEqual(f!.subjects, ['Alpha']);
    near(x.eligibleCr, 24, 'eligible'); near(x.readCr, 24, 'read'); near(x.notPaidCr, 10, 'not paid'); near(x.earnedCr, 8, 'earned'); near(x.mixedCr, 6, 'mixed');
    near(x.notPaidShareOfRead, 10 / 24, 'share of read'); near(x.rupeesPerYear, 1_500_000, 'rupees');
    assert.equal(f!.severity, 'attention'); assert.equal(f!.material, true); assert.equal(f!.evidenceClass, 'high');
    near(f!.affectedShare, 0.1, 'share of the book');
    assert.deepEqual(x.rows.map((r) => [r.fund, r.reading]), [['Alpha', 'not-paid'], ['Beta', 'earned'], ['Gamma', 'mixed']]);
    assert.ok(x.caveats.some((c) => c.code === 'index-not-read' && c.subjects.includes('Index')));
  });
  test('silent: no fund not paid (Alpha mixed at +0.2, 101) and the earned funds under half the money read: 8 of 10 + 8 + 10 = 0.286', () => {
    const specs = D_SPECS({ gamma: 10 });
    const r = one(CIO_D3, bookD(specs, { funds: { Beta: [2.0, 88], Gamma: [1.0, 99], Alpha: [0.2, 101] } }));
    assert.equal(r.kind, 'silent');
  });
  test('positive: earned 8 of 14 Cr ELIGIBLE = 0.5714 >= 0.5, all read (coverage 1 >= 0.9), nothing not paid', () => {
    const r = found(CIO_D3, bookD(D_SPECS({ noAlpha: true }), { funds: { Beta: [2.0, 88], Gamma: [1.0, 99] } }));
    assert.equal(r[0]!.severity, 'positive');
    const x = r[0]!.figures as unknown as D3Figures;
    near(x.earnedShareOfEligible, 8 / 14, 'earned share of eligible'); assert.equal(x.statement, 'positive');
  });
  test('probe P1: earned 5.2 of 12 Cr eligible (43.3%; 52% of the 10 Cr read; C 2 Cr too young): no positive, a neutral statement with its coverage', () => {
    const f = withStage2Facts(book([{ key: 'A', cr: 5.2 }, { key: 'B', cr: 4.8 }, { key: 'C', cr: 2 }, { key: 'Debt', cr: 88, cls: 'Debt' }]),
      { risk: { funds: { A: [1.0, 88], B: [0.3, 94], C: 'the fund is under five years old' } } });
    const [g] = found(CIO_D3, f);
    const x = g!.figures as unknown as D3Figures;
    assert.equal(x.statement, 'neutral'); assert.notEqual(g!.severity, 'positive'); assert.equal(g!.material, false);
    near(x.earnedShareOfEligible, 5.2 / 12, 'of eligible'); near(x.earnedShareOfRead, 0.52, 'of read'); near(x.coverage, 10 / 12, 'coverage');
  });
  test('alpha against the category: 2.78 in a category averaging 3.5 is -0.72, mixed (not earned); sector and international funds are not read', () => {
    assert.equal(d3Reading({ alpha: 2.78, downCapture: 85.6, categoryAlpha: 3.5 }), 'mixed');
    assert.equal(d3Reading({ alpha: 2.78, downCapture: 85.6, categoryAlpha: 1.5 }), 'earned');
    const r = one(CIO_D3, bookD([{ key: 'Bank Fund', cr: 10, cat: 'Sectoral/Thematic' }, { key: 'Global Fund', cr: 10, cat: 'Flexi Cap', satellite: true }, { key: 'Debt', cr: 80, cls: 'Debt' }],
      { funds: { 'Bank Fund': [-3, 110], 'Global Fund': [-3, 110] } }));
    assert.equal(r.kind, 'silent');
  });
  test('data limited: only Alpha has a record (Beta young, Gamma none): 10 of 24 Cr read = 0.4167 < 0.6', () => {
    const [f] = found(CIO_D3, bookD(D_SPECS(), { funds: { Alpha: [-1.5, 104], Beta: 'the fund is under five years old at the risk ratios\' date' } }));
    assert.equal(f!.evidenceClass, 'data-limited');
    near(f!.coverage, 10 / 24, 'coverage');
    assert.deepEqual((f!.figures as unknown as D3Figures).unread.map((u) => u.fund), ['Beta', 'Gamma']);
  });
  test('not evaluated without the risk records', () => {
    assert.equal(one(CIO_D3, book(D_SPECS())).kind, 'not-evaluated');
    assert.equal(one(CIO_D3, bookD(D_SPECS(), null)).kind, 'not-evaluated');
  });
  test('false conclusion: an index fund trailing by its cost is never "risk not paid"; alpha inside the band is no verdict', () => {
    // only the index fund is large: no active fund to read
    const r = one(CIO_D3, bookD([{ key: 'Index', cr: 12, passive: true }, { key: 'Debt', cr: 88, cls: 'Debt' }], { funds: { Index: [-0.8, 101] } }));
    assert.equal(r.kind, 'silent');
    assert.equal(d3Reading({ alpha: -0.3, downCapture: 105 }), 'mixed');
    assert.equal(d3Reading({ alpha: -0.5, downCapture: 100 }), 'mixed');
    assert.equal(d3Reading({ alpha: -1.0, downCapture: 100 }), 'not-paid');
    assert.equal(d3Reading({ alpha: 1.0, downCapture: 95 }), 'earned');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-H3. BOOK H, Rs 50 Cr: FoF_US 3 Cr Regular (TER 60/20); FoF_Gold 1 Cr Direct (TER 25/10); FoF_Tiny 0.3 Cr (0.6%);
// Equity 45.7 Cr. By hand: funds of funds of 1% or more: FoF_US and FoF_Gold, 4 Cr. Own layer 3 x 1e7 x 0.60% = Rs 1,80,000
// plus 1 x 1e7 x 0.10% = Rs 10,000: Rs 1,90,000 a year on 4 Cr = 47.5 bp. The underlying layer is not on file: data limited.
import { CIO_H3, H3_MISSING_FEE, type H3Figures } from '../../../app/src/insights/tests/cio-h3.ts';
import { isFundOfFundsName } from '../../../app/src/engine/lookthrough/index-proxy.ts';
const H_SPECS = (usPlan: 'regular' | null = 'regular'): FundSpec[] => [
  { key: 'FoF_US', cr: 3, cat: 'FoF Overseas', ter: [60, 20], holdings: [{ cr: 3, plan: usPlan }] },
  { key: 'FoF_Gold', cr: 1, cls: 'Commodity', cat: 'FoF Domestic', ter: [25, 10], holdings: [{ cr: 1, plan: 'direct' }] },
  { key: 'FoF_Tiny', cr: 0.3, cat: 'FoF Domestic', ter: [50, 10] },
  { key: 'Equity', cr: 45.7, cat: 'Flexi Cap', ter: [150, 60] },
];
const bookH = (specs: FundSpec[], fof = ['FoF_Gold', 'FoF_Tiny', 'FoF_US']): PortfolioFacts => withStage2Facts(book(specs), { fundOfFunds: fof });

describe('CIO-H3 fund-of-funds fee layering (book H)', () => {
  test('fires: 4 Cr in two funds of funds, own layer Rs 1.9 lakh a year (47.5 bp), the underlying fee named as missing', () => {
    const [f] = found(CIO_H3, bookH(H_SPECS()));
    const x = f!.figures as unknown as H3Figures;
    assert.deepEqual(f!.subjects, ['FoF_US', 'FoF_Gold']);
    near(x.fofCr, 4, 'fof'); near(x.ownLayerRupeesPerYear, 190_000, 'own layer'); near(x.ownLayerBp!, 47.5, 'bp');
    assert.equal(f!.evidenceClass, 'data-limited'); assert.equal(x.missingFee, H3_MISSING_FEE);
    assert.equal(x.addsToDisclosedCost, false);
    near(f!.affectedShare, 0.08, 'share of the book'); assert.equal(f!.material, true, 'Rs 1.9 lakh a year reaches the floor');
  });
  test('nothing priced (both plans not stated): a data-limited note of the 4 Cr held, not material', () => {
    const specs = H_SPECS(null).map((s) => (s.key === 'FoF_Gold' ? { ...s, holdings: [{ cr: 1, plan: null }] } : s));
    const [f] = found(CIO_H3, bookH(specs));
    assert.equal(f!.material, false); assert.equal(f!.evidenceClass, 'data-limited'); near((f!.figures as unknown as H3Figures).fofCr, 4, 'held');
  });
  test('silent: the only fund of funds is 0.6% of the book', () => {
    assert.equal(one(CIO_H3, bookH(H_SPECS(), ['FoF_Tiny'])).kind, 'silent');
  });
  test('partly priced: FoF_US plan not stated: own layer on 1 of 4 Cr only (Rs 10,000), coverage 0.25', () => {
    const [f] = found(CIO_H3, bookH(H_SPECS(null)));
    const x = f!.figures as unknown as H3Figures;
    near(x.ownLayerRupeesPerYear, 10_000, 'own layer'); near(x.ownUnpricedCr, 3, 'unpriced'); near(f!.coverage, 0.25, 'coverage');
    assert.equal(f!.material, false, 'Rs 10,000 a year (0.2 bp of the book) is under the rupee floor');
  });
  test('not evaluated without the stage-2 facts', () => {
    assert.equal(one(CIO_H3, book(H_SPECS())).kind, 'not-evaluated');
  });
  test('false conclusion: an ETF or index fund is no fund of funds; the own layer is never added to the disclosed cost', () => {
    assert.equal(isFundOfFundsName('Nippon India ETF Nifty 50 BeES'), false);
    assert.equal(isFundOfFundsName('UTI Nifty 50 Index Fund-Reg(G)'), false);
    assert.equal(isFundOfFundsName('Motilal Oswal Nasdaq 100 FOF-Reg(G)'), true);
    const [f] = found(CIO_H3, bookH(H_SPECS()));
    assert.ok((f!.figures as unknown as H3Figures).caveats.some((c) => c.code === 'own-layer-in-h2'));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-F2. BOOK F, Rs 40 Cr: a debt fund 16 Cr, an equity fund 24 Cr. Debt look-through 16 Cr: SOV 4 (25%), AAA/A1+ 6
// (37.5%), AA+ 2 (12.5%), AA & Below 2.4 (15%), UNRATED 1.6 (10%). By hand: debt 16/40 = 40% of the book (>= 10%);
// AA & Below 2.4/16 = 15% of the debt (>= 10%): fires; 2.4/40 = 6% of the book: watch; coverage 1, the rating map is a
// default: moderate.
import { CIO_F2, type F2Figures } from '../../../app/src/insights/tests/cio-f2.ts';
const F_SPECS: FundSpec[] = [{ key: 'DebtF', cr: 16, cls: 'Debt', cat: 'Credit Risk' }, { key: 'EqF', cr: 24, cat: 'Flexi Cap' }];
const groupsF = (low: number, unrated: number): Array<[string, number, number]> => [['SOV', 4, 25], ['AAA/A1+', 6, 37.5], ['AA+', 2, 12.5], ['AA & Below', low, (low / 16) * 100], ['UNRATED', unrated, (unrated / 16) * 100]];
const bookF = (dq: Stage2Spec['debtQuality']): PortfolioFacts => withStage2Facts(book(F_SPECS), { debtQuality: dq });

describe('CIO-F2 debt quality (book F)', () => {
  test('fires: AA & Below 2.4 Cr = 15% of the 16 Cr of debt, 6% of the book; unrated 1.6 Cr apart', () => {
    const [f] = found(CIO_F2, bookF({ exposureCr: 16, groups: groupsF(2.4, 1.6) }));
    const x = f!.figures as unknown as F2Figures;
    near(x.lowGradePctOfDebt, 15, 'pct of debt'); near(x.lowGradeShareOfBook, 0.06, 'share of book'); near(x.unratedCr, 1.6, 'unrated');
    near(x.sovereignAndAaaCr, 10, 'sov and AAA'); near(x.debtShareOfBook, 0.4, 'debt share');
    assert.equal(f!.severity, 'watch'); assert.equal(f!.evidenceClass, 'moderate');
  });
  test('silent, and the false conclusion: 17.5% unrated with AA & Below 7.5% is not low grade', () => {
    assert.equal(one(CIO_F2, bookF({ exposureCr: 16, groups: groupsF(1.2, 2.8) })).kind, 'silent');
  });
  test('fires on a default: AA & Below 0.8 Cr (5%) with 0.5 Cr in default: attention on 0.8 Cr', () => {
    const [f] = found(CIO_F2, bookF({ exposureCr: 16, inDefaultCr: 0.5, groups: groupsF(0.8, 3.6) }));
    assert.equal(f!.severity, 'attention'); near(f!.affectedValueCr, 0.8, 'at stake');
  });
  test('a tiny default (0.02 Cr, Rs 2 lakh, 0.05% of the book) with AA & Below at 5% is listed, not led with: watch, not material', () => {
    const [f] = found(CIO_F2, bookF({ exposureCr: 16, inDefaultCr: 0.02, groups: groupsF(0.8, 3.6) }));
    assert.equal(f!.severity, 'watch'); assert.equal(f!.material, false); near((f!.figures as unknown as F2Figures).inDefaultCr, 0.02, 'listed');
  });
  test('silent when the debt looked through is 3 of 40 Cr (7.5% < 10%)', () => {
    assert.equal(one(CIO_F2, bookF({ exposureCr: 3, groups: [['AA & Below', 3, 100]] })).kind, 'silent');
  });
  test('data limited: 10 of the 16 Cr has no rating line: coverage 6/16 = 0.375', () => {
    const [f] = found(CIO_F2, bookF({ exposureCr: 16, notRatedCr: 10, groups: [['AAA/A1+', 3.6, 22.5], ['AA & Below', 2.4, 15]] }));
    assert.equal(f!.evidenceClass, 'data-limited'); near(f!.coverage, 0.375, 'coverage');
  });
  test('not evaluated without the debt look-through', () => {
    assert.equal(one(CIO_F2, withStage2Facts(book(F_SPECS), {})).kind, 'not-evaluated');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-F3. BOOK B, Rs 50 Cr (review 30 Nov 2026): bonds "8.80% Bajaj Finance NCD 2029" 6 Cr, "7.18% GOI 2033" 4 Cr,
// "9.10% Shriram Finance NCD 2029" 3 Cr, "HDFC Bank NCD Series 2024-29" 2 Cr (a range: not dated), "Sovereign Gold Bond
// 2021-22 Series IV" 1 Cr (Commodity: left out); an equity fund 34 Cr. By hand: bonds 15 Cr, dated 13 (2029: 9, 2033: 4);
// 2029 holds 9/13 = 69.23% >= 30%: fires; 9/50 = 18% of the book: watch; coverage 13/15 = 0.8667, name rule: moderate.
import { CIO_F3, maturityYearOf, type F3Figures } from '../../../app/src/insights/tests/cio-f3.ts';
const bond = (name: string, cr: number, cls = 'Debt') => ({ ...line(name, cr, 'BOND', cls) });
const bookB = (bonds: ReturnType<typeof bond>[], eqCr = 34): PortfolioFacts => book([{ key: 'EqB', cr: eqCr }], { extra: bonds });
const B_BONDS = () => [bond('8.80% Bajaj Finance NCD 2029', 6), bond('7.18% GOI 2033', 4), bond('9.10% Shriram Finance NCD 2029', 3), bond('HDFC Bank NCD Series 2024-29', 2), bond('Sovereign Gold Bond 2021-22 Series IV', 1, 'Commodity')];

describe('CIO-F3 maturity wall from bond names (book B)', () => {
  test('fires: 9 of the 13 Cr dated matures in 2029 (69.23%), 18% of the book', () => {
    const [f] = found(CIO_F3, bookB(B_BONDS()));
    const x = f!.figures as unknown as F3Figures;
    near(x.bondsCr, 15, 'bonds'); near(x.datedCr, 13, 'dated'); near(x.top.cr, 9, '2029'); near(x.top.pctOfDated, (9 / 13) * 100, 'pct');
    assert.equal(x.top.year, 2029); assert.equal(x.top.yearsAway, 3);
    assert.deepEqual(x.ladder.map((l) => [l.year, l.cr]), [[2029, 9], [2033, 4]]);
    assert.equal(f!.severity, 'watch'); assert.equal(f!.evidenceClass, 'moderate'); near(f!.coverage, 13 / 15, 'coverage');
    assert.deepEqual(f!.subjects.sort(), ['8.80% Bajaj Finance NCD 2029', '9.10% Shriram Finance NCD 2029']);
  });
  test('silent: four years of 2 Cr each, 25% apiece; and a single 0.3 Cr bond (0.6% of the book)', () => {
    assert.equal(one(CIO_F3, bookB([2027, 2028, 2030, 2031].map((y) => bond(`Acme NCD ${y}`, 2)))).kind, 'silent');
    assert.equal(one(CIO_F3, bookB([bond('Acme NCD 2029', 0.3)], 49.7)).kind, 'silent');
  });
  test('data limited: 2 of 10 Cr dated (a callable Tier II bond of 8 Cr, call 2027): coverage 0.2, the call named as a call', () => {
    const [f] = found(CIO_F3, bookB([bond('Acme NCD 2029', 2), bond('Big Bank Tier II Call 2027', 8)], 40));
    assert.equal(f!.evidenceClass, 'data-limited'); near(f!.coverage, 0.2, 'coverage');
    assert.deepEqual((f!.figures as unknown as F3Figures).calls, [{ id: 'Big Bank Tier II Call 2027', cr: 8, callYear: 2027 }]);
  });
  test('a perpetual bond is its own "no maturity" line, out of the ladder and of the undated list', () => {
    const [f] = found(CIO_F3, bookB([bond('Acme NCD 2029', 2), bond('SBI 7.72% Perp Bond Call 2028', 3)], 45));
    const x = f!.figures as unknown as F3Figures;
    near(x.perpetualCr, 3, 'perpetual'); assert.equal(x.undated.length, 0); assert.deepEqual(x.ladder.map((l) => l.year), [2029]);
  });
  test('not evaluated: no bond; or no bond name gives one year', () => {
    assert.equal(one(CIO_F3, bookB([])).kind, 'not-evaluated');
    assert.equal(one(CIO_F3, bookB([bond('Acme NCD Series 2024-29', 5)])).kind, 'not-evaluated');
  });
  test('false conclusion: an issue series, a range, a perpetual or a past year is never a maturity', () => {
    assert.ok('why' in maturityYearOf('HDFC Bank NCD Series 2024-29', 2026));
    assert.ok('why' in maturityYearOf('9.5% Big Bank Perpetual Bond 2030 call', 2026));
    assert.ok('why' in maturityYearOf('7.26% GOI 2025', 2026));
    assert.ok('why' in maturityYearOf('Acme NCD 2027 2029', 2026));
    assert.deepEqual(maturityYearOf('7.18% GOI 2033', 2026), { year: 2033 });
    // probe P4 (V-195): perpetual, AT-1 and call dates are never maturities
    for (const n of ['SBI 7.72% Perp Bond Call 2028', 'HDFC Bank 8.5% AT-1 2030', 'Big Bank Additional Tier 1 Bond 2031']) assert.equal((maturityYearOf(n, 2026) as { perpetual?: true }).perpetual, true, n);
    assert.deepEqual(maturityYearOf('Axis Bank Tier II Basel III Call 2027', 2026), { why: 'the name gives a call date, not a maturity', callYear: 2027 });
    assert.deepEqual(maturityYearOf('7.38% GOI 15-Mar-2029', 2026), { year: 2029 });
    const x = found(CIO_F3, bookB(B_BONDS()))[0]!.figures as unknown as F3Figures;
    assert.ok(!x.undated.some((u) => /Gold/.test(u.id)), 'the gold bond is left out, not undated');
    assert.ok(x.caveats.some((c) => c.code === 'gold-bond-excluded'));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-I2. BOOK I, Rs 50 Cr: a debt fund 20 Cr, an equity fund 30 Cr; the debt funds' modified duration 5.2 years on a
// 20 Cr base, fully looked through; the IPS row "Interest Rate Risk" band 0-3 (Balanced). By hand: 5.20 > 3: fires; a
// parallel rise of 100 bp cuts about 20 x 5.2 / 100 = 1.04 Cr (5.2% of the debt base), 1.04/50 = 2.08% of the book; the base
// is 20/50 = 40% of the book. Round 2 (D252): graded on the breach: 2.2 years beyond 3 (>= 0.25), loss on the excess
// 20 x 2.2 / 100 = 0.44 Cr = Rs 44 lakh (>= Rs 10 lakh): attention.
import { CIO_I2, type I2Figures } from '../../../app/src/insights/tests/cio-i2.ts';
import { v as present } from '../../helpers/insight-facts.ts';
const bookI = (o: { years?: number; max?: number; band?: string; lt?: number; cov?: number; without?: number; noRow?: boolean; extra?: ReturnType<typeof line>[] } = {}): PortfolioFacts => {
  const f = withDetail(book([{ key: 'DebtI', cr: 20, cls: 'Debt', cat: 'Gilt' }, { key: 'EqI', cr: o.extra ? 25 : 30 }], { extra: o.extra ?? [] }), {});
  const years = o.years ?? 5.2;
  const rows = o.noRow ? [] : [{ key: 'modDur', particulars: 'Modified duration (years)', band: o.band ?? '0-3', min: 0, max: o.max ?? 3, unit: 'yrs' as const, actual: years, why: null, breach: years > (o.max ?? 3), deviation: null }];
  const withIps = { ...f, detail: { ...f.detail!, ips: present({ profile: 'Balanced', rows, cost: null }) } };
  return withStage2Facts(withIps, { duration: { years, baseCr: 20, lookedThrough: o.lt ?? 1, fundsWith: 1, fundsWithout: o.without ?? 0, coverageOfDebtFunds: o.cov ?? 1 } });
};

describe('CIO-I2 rate sensitivity against the profile band (book I)', () => {
  test('fires: 5.2 years above the 0-3 band; +100 bp costs about 1.04 Cr, 2.08% of the book', () => {
    const [f] = found(CIO_I2, bookI());
    const x = f!.figures as unknown as I2Figures;
    near(x.lossCr, 1.04, 'loss'); near(x.lossPctOfBook, 2.08, 'pct of book'); near(x.lossPctOfDebtBase, 5.2, 'pct of base');
    near(x.excessYears, 2.2, 'excess'); near(x.excessLossCr, 0.44, 'excess loss'); near(x.excessLossPctOfBook, 0.88, 'excess pct of book');
    assert.equal(f!.severity, 'attention'); assert.equal(f!.material, true); assert.equal(f!.evidenceClass, 'high');
  });
  test('silent: 4.2 years inside an 0-5 band; 3.004 years prints 3.00, not above 3', () => {
    assert.equal(one(CIO_I2, bookI({ years: 4.2, max: 5, band: '0-5' })).kind, 'silent');
    assert.equal(one(CIO_I2, bookI({ years: 3.004 })).kind, 'silent');
  });
  test('probe P2: 3.01 years against 0-3, debt 40% of the book: watch, not attention (loss on the excess 20 x 0.01% = Rs 20,000)', () => {
    const [f] = found(CIO_I2, bookI({ years: 3.01 }));
    assert.equal(f!.severity, 'watch'); near((f!.figures as unknown as I2Figures).excessLossRupees, 20_000, 'excess loss', 1e-3);
    // round 3 (D255): under the 0.25-year floor the breach is supporting information, not a material finding
    assert.equal(f!.material, false); assert.equal((f!.figures as unknown as I2Figures).supportingOnly, true);
  });
  test('coverage counts the debt funds with no duration: 70% of the debt funds\' exposure has the figure: moderate, and stated', () => {
    const [f] = found(CIO_I2, bookI({ cov: 0.7, without: 1 }));
    assert.equal(f!.evidenceClass, 'moderate'); near((f!.figures as unknown as I2Figures).durationShareOfDebtFunds, 0.7, 'share');
  });
  test('data limited: half the debt base looked through', () => {
    assert.equal(found(CIO_I2, bookI({ lt: 0.5 }))[0]!.evidenceClass, 'data-limited');
  });
  test('not evaluated: no IPS row; no duration figure', () => {
    assert.equal(one(CIO_I2, bookI({ noRow: true })).kind, 'not-evaluated');
    assert.equal(one(CIO_I2, withStage2Facts(book([{ key: 'DebtI', cr: 20, cls: 'Debt' }]), {})).kind, 'not-evaluated');
  });
  test('false conclusion: a bond held directly has no duration figure and is not in the loss (listed apart)', () => {
    const x = found(CIO_I2, bookI({ extra: [line('Acme NCD 2031', 5, 'BOND', 'Debt')] }))[0]!.figures as unknown as I2Figures;
    near(x.directBondsCr, 5, 'direct bonds'); near(x.lossCr, 1.04, 'loss on the fund base only');
    assert.ok(x.caveats.some((c) => c.code === 'direct-bonds-no-duration') && x.caveats.some((c) => c.code === 'parallel-shift'));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-G1. BOOK A, Rs 80 Cr: PMS_A 2.0 Cr (Alpha AMC), PMS_B 0.4 Cr (Beta AMC), AIF_C 3.0 Cr (Gamma), AIF_D 0.8 Cr (no
// house); an equity fund 73.8 Cr. By hand: four lines, 6.2 Cr = 7.75% of the book (>= 5%): fires, watch; average ticket
// 1.55 Cr; three managers named, one not given; under the SEBI ticket: PMS_B (0.4 < 0.5) and AIF_D (0.8 < 1): 1.2 Cr.
import { CIO_G1, type G1Figures } from '../../../app/src/insights/tests/cio-g1.ts';
const A_ALT = (): FundSpec[] => [
  { key: 'PMS_A', cr: 2.0, product: 'PMS', house: 'Alpha AMC' }, { key: 'PMS_B', cr: 0.4, product: 'PMS', house: 'Beta AMC' },
  { key: 'AIF_C', cr: 3.0, product: 'AIF', house: 'Gamma' }, { key: 'AIF_D', cr: 0.8, product: 'AIF' },
];
describe('CIO-G1 alternates fragmentation (book A)', () => {
  test('fires: four lines, Rs 6.2 Cr (7.75%), average 1.55 Cr, 1.2 Cr under the ticket floor', () => {
    const [f] = found(CIO_G1, book([...A_ALT(), { key: 'EqA', cr: 73.8 }]));
    const x = f!.figures as unknown as G1Figures;
    assert.equal(x.count, 4); near(x.totalCr, 6.2, 'total'); near(x.shareOfBook, 0.0775, 'share'); near(x.averageTicketCr, 1.55, 'ticket');
    assert.equal(x.managers, 3); assert.equal(x.managerNotGiven, 1); near(x.underTicketCr, 1.2, 'under ticket'); assert.equal(x.underTicketLines, 2);
    assert.equal(f!.severity, 'watch');
    assert.equal(f!.evidenceClass, 'moderate', 'round 2: kinds and tickets read from names and the regulation, never high');
    assert.ok(x.caveats.some((c) => c.code === 'commitment-not-drawn'));
  });
  test('false conclusion: the same four lines in a Rs 200 Cr book (3.1%) are no finding on the count alone', () => {
    assert.equal(one(CIO_G1, book([...A_ALT(), { key: 'EqA', cr: 193.8 }])).kind, 'silent');
  });
  test('silent with three lines, however large', () => {
    assert.equal(one(CIO_G1, book([...A_ALT().slice(0, 3), { key: 'EqA', cr: 10 }])).kind, 'silent');
  });
  test('not evaluated without the book value', () => {
    const f = book([...A_ALT(), { key: 'EqA', cr: 73.8 }]);
    assert.equal(one(CIO_G1, { ...f, totalValueCr: { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'test' } }).kind, 'not-evaluated');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-G3. BOOK V, Rs 50 Cr (review 30 Nov 2026): AIF_X 2.0 Cr, invested 3.0, bought 15 Jun 2021, XIRR -8.2; AIF_Y 1.5 Cr,
// invested 2.5, bought 1 Mar 2020, XIRR +6.0 (money paid back); AIF_Z 0.9 Cr, invested 1.0, bought 10 Jan 2025 (1.9 years:
// the J-curve), XIRR -5; AIF_W 1.2 Cr, invested 2.0, bought 1 Feb 2022, no XIRR; an equity fund 44.4 Cr. By hand: AIF_X
// 5.46 years, 2.0 against 3.0 paid, XIRR below zero: fires, shortfall 1.0 Cr, 2/50 = 4% of the book (>= 1%: material),
// watch. AIF_W: below cost, distributions not known: a second finding, data limited (shortfall 0.8). AIF_Y and AIF_Z: none.
import { CIO_G3, type G3Figures } from '../../../app/src/insights/tests/cio-g3.ts';
const withPurchase = (f: PortfolioFacts, dates: Record<string, string>): PortfolioFacts => {
  const holdings = { ...f.detail!.holdings };
  for (const [id, iso] of Object.entries(dates)) holdings[id] = { ...holdings[id]!, returns: { ...holdings[id]!.returns, purchaseDate: present(iso) } };
  return { ...f, detail: { ...f.detail!, holdings } };
};
const bookV = (keys = ['AIF_X', 'AIF_Y', 'AIF_Z', 'AIF_W']): PortfolioFacts => {
  const all: Record<string, { cr: number; inv: number; date: string; x?: number }> = {
    AIF_X: { cr: 2.0, inv: 3.0, date: '2021-06-15', x: -8.2 }, AIF_Y: { cr: 1.5, inv: 2.5, date: '2020-03-01', x: 6.0 },
    AIF_Z: { cr: 0.9, inv: 1.0, date: '2025-01-10', x: -5 }, AIF_W: { cr: 1.2, inv: 2.0, date: '2022-02-01' },
  };
  const ks = keys.filter((k) => all[k]);
  const altCr = ks.reduce((t, k) => t + all[k]!.cr, 0);
  const b = book([...ks.map((k): FundSpec => ({ key: k, cr: all[k]!.cr, product: 'AIF', cat: 'AIF Cat II' })), { key: 'EqV', cr: 50 - altCr }]);
  const det = withDetail(b, { holdings: Object.fromEntries(ks.map((k) => [`${k}#1`, { ret: { inv: all[k]!.inv, ...(all[k]!.x === undefined ? {} : { x: all[k]!.x }) } }])) });
  return withPurchase(det, Object.fromEntries(ks.map((k) => [`${k}#1`, all[k]!.date])));
};
describe('CIO-G3 closed funds below cost after years (book V)', () => {
  test('fires on AIF_X (5.46 years, 2.0 against 3.0, XIRR -8.2), and AIF_W apart as data limited', () => {
    const fs = found(CIO_G3, bookV());
    assert.equal(fs.length, 2);
    const x = fs[0]!.figures as unknown as G3Figures;
    assert.deepEqual(fs[0]!.subjects, ['AIF_X#1']); near(x.shortfallCr, 1.0, 'shortfall'); assert.equal(x.lines[0]!.vintage, 2021);
    near(x.lines[0]!.yearsHeld, 1994 / 365.25, 'years'); assert.equal(fs[0]!.material, true); assert.equal(fs[0]!.severity, 'watch');
    assert.deepEqual(fs[1]!.subjects, ['AIF_W#1']); assert.equal(fs[1]!.evidenceClass, 'data-limited'); near((fs[1]!.figures as unknown as G3Figures).shortfallCr, 0.8, 'W');
  });
  test('the no-XIRR finding is capped at watch: AIF_W at 1.2 of 3 Cr (40% of the book) stays watch', () => {
    const b = book([{ key: 'AIF_W', cr: 1.2, product: 'AIF', cat: 'AIF Cat II' }, { key: 'EqV', cr: 1.8 }]);
    const det = withPurchase(withDetail(b, { holdings: { 'AIF_W#1': { ret: { inv: 2.0 } } } }), { 'AIF_W#1': '2022-02-01' });
    const [f] = found(CIO_G3, det);
    assert.equal(f!.evidenceClass, 'data-limited'); assert.equal(f!.severity, 'watch');
  });
  test('false conclusion and silence: AIF_Y below cost but XIRR +6 (money paid back); AIF_Z young (the J-curve)', () => {
    const r = one(CIO_G3, bookV(['AIF_Y', 'AIF_Z']));
    assert.equal(r.kind, 'silent');
    const x = found(CIO_G3, bookV())[0]!.figures as unknown as G3Figures;
    assert.ok(x.caveats.some((c) => c.code === 'distributions-in-xirr' && c.subjects.includes('AIF_Y#1')));
  });
  test('not evaluated: no detail facts; no AIF with a purchase date and an invested value', () => {
    assert.equal(one(CIO_G3, book([{ key: 'AIF_X', cr: 2, product: 'AIF' }, { key: 'EqV', cr: 48 }])).kind, 'not-evaluated');
    assert.equal(one(CIO_G3, withDetail(book([{ key: 'AIF_X', cr: 2, product: 'AIF' }, { key: 'EqV', cr: 48 }]), {})).kind, 'not-evaluated');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-X2. BOOK T, Rs 20 Cr (review 30 Nov 2026): T1 5 Cr, invested 4, bought 1 Jun 2026 (182 days), XIRR 25; T2 3 Cr,
// invested 3, bought 15 Feb 2026 (288 days), no XIRR; T3 8 Cr, invested 6, bought 10 Jan 2022; T4 4 Cr, invested 2, bought
// 5 May 2019. By hand: invested 4 + 3 + 6 + 2 = 15 Cr; under a year 4 + 3 = 7: 7/15 = 46.67% >= 30%: fires (a lower bound);
// the short record T1 (182 days, XIRR 25 quoted as a year's rate); every holding dated: coverage 1, a proxy: moderate.
import { CIO_X2, type X2Figures } from '../../../app/src/insights/tests/cio-x2.ts';
const bookT = (t2Date = '2026-02-15', dated = true): PortfolioFacts => {
  const specs: FundSpec[] = [{ key: 'T1', cr: 5 }, { key: 'T2', cr: 3 }, { key: 'T3', cr: 8 }, { key: 'T4', cr: 4 }];
  const det = withDetail(book(specs), { holdings: { 'T1#1': { ret: { inv: 4, x: 25 } }, 'T2#1': { ret: { inv: 3 } }, 'T3#1': { ret: { inv: 6, x: 12 } }, 'T4#1': { ret: { inv: 2, x: 14 } } } });
  return dated ? withPurchase(det, { 'T1#1': '2026-06-01', 'T2#1': t2Date, 'T3#1': '2022-01-10', 'T4#1': '2019-05-05' }) : det;
};
describe('CIO-X2 recent money (book T)', () => {
  test('fires: at least 7 of 15 Cr invested under a year ago (46.67%), T1 quoted as an annual rate on 182 days', () => {
    const [f] = found(CIO_X2, bookT());
    const x = f!.figures as unknown as X2Figures;
    near(x.baseInvestedCr, 15, 'base'); near(x.recentInvestedCr, 7, 'recent'); near(x.recentShareOfDated, 7 / 15, 'share of dated'); assert.equal(x.shareOfWhole, null);
    assert.equal(x.lowerBound, true); assert.deepEqual(x.shortRecords, [{ id: 'T1#1', days: 182, xirr: 25 }]);
    assert.equal(f!.material, false, 'a qualifier, never a page item'); assert.equal(f!.evidenceClass, 'moderate');
  });
  test('silent with T2 bought in 2024: 4/15 = 26.67%, and no positive is ever made', () => {
    const r = one(CIO_X2, bookT('2024-02-15'));
    assert.equal(r.kind, 'silent');
  });
  test('not evaluated without purchase dates', () => {
    assert.equal(one(CIO_X2, bookT('2026-02-15', false)).kind, 'not-evaluated');
  });
  test('probe P3: 1 Cr dated and recent, 99 Cr undated: "100% of the value dated", data limited, no share of the whole', () => {
    const det = withDetail(book([{ key: 'T1', cr: 1 }, { key: 'T2', cr: 99 }]), { holdings: { 'T1#1': { ret: { inv: 1 } }, 'T2#1': { ret: { inv: 50 } } } });
    const [f] = found(CIO_X2, withPurchase(det, { 'T1#1': '2026-06-01' }));
    const x = f!.figures as unknown as X2Figures;
    assert.equal(f!.evidenceClass, 'data-limited'); near(x.recentShareOfDated, 1, 'of dated'); near(x.datedValueShareOfBook, 0.01, 'dated share'); assert.equal(x.shareOfWhole, null);
  });
  test('false conclusion: a top-up into an older holding is not seen, so the share is a lower bound, said so', () => {
    const x = found(CIO_X2, bookT())[0]!.figures as unknown as X2Figures;
    assert.ok(x.caveats.some((c) => c.code === 'top-ups-unseen'));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// CIO-X4 (round 2, D252). BOOK D (above) with tax lots on Alpha (the fund CIO-D3 calls "risk not paid"), tax year 2026-27
// (rules.ts: cess 4%; surcharge on special-rate gains capped at 15%; highest slab surcharge 37%, old regime; top slab 30%).
// By hand: long-term gain Rs 2 Cr at 12.5%, short-term Rs 50 lakh at 20%. Upper: (2,00,00,000 x 12.5% =
// 25,00,000 and 50,00,000 x 20% = 10,00,000) x 1.15 x 1.04 = 35,00,000 x 1.196 = Rs 41,86,000. Lower (base rates and cess,
// no surcharge): 35,00,000 x 1.04 = Rs 36,40,000. On Rs 10 Cr sold: 4.186%: material (>= Rs 1 lakh and 1%), attention (round 3, D255:
// Rs 10 lakh AND 3% of the value sold; it was watch under 5%).
import { CIO_X4, type X4Figures } from '../../../app/src/insights/tests/cio-x4.ts';
import { taxYearOf, withStage2 } from '../../../app/src/insights/stage2-adapter.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
const bookX = (tax: Stage2Spec['tax'], risk: Stage2Spec['risk'] = D_RISK, taxYear?: Stage2Spec['taxYear']): PortfolioFacts =>
  withStage2Facts(book(D_SPECS()), { risk, tax, ...(taxYear ? { taxYear } : {}) });
const x4 = (f: PortfolioFacts): { f: InsightFinding; x: X4Figures } => { const [g] = found(CIO_X4, f); return { f: g!, x: g!.figures as unknown as X4Figures }; };
describe('CIO-X4 tax cost of acting (book D with lots)', () => {
  test('the year\'s rules from rules.ts: FY 2026-27 cess 4%, special-rate surcharge capped at 15%, highest slab surcharge 37% (old regime)', () => {
    const y = taxYearOf(ymdToDay(2026, 11, 30)!);
    assert.deepEqual(y, { fy: 2026, cess: 0.04, slabSurchargeMax: 0.37, slabSurchargeRegime: 'old', flatSurchargeMax: 0.15, flatSurchargeCapped: true, uncappedSurchargeMax: 0.37, ratesMissing: null });
    assert.ok(taxYearOf(ymdToDay(2024, 5, 1)!).ratesMissing, 'before 23 Jul 2024 the I-21 rates do not apply');
  });
  test('fires: Alpha named by CIO-D3; upper Rs 41,86,000 with surcharge and cess, lower Rs 36,40,000; one-off grading', () => {
    const { f, x } = x4(bookX({ 'Alpha#1': { ltGain: 2e7, stGain: 5e6 } }));
    assert.deepEqual(x.named, [{ testId: 'CIO-D3', subjects: ['Alpha'] }]);
    near(x.upperTax, 4_186_000, 'upper'); near(x.lowerTax, 3_640_000, 'lower'); near(x.upperShareOfValue, 0.04186, 'share of value'); assert.equal(x.fy, 2026);
    assert.equal(f.material, true); assert.equal(f.severity, 'attention'); assert.equal(f.evidenceClass, 'moderate');
  });
  test('attention needs 3% of the value sold: Rs 2 Cr LT gain alone, upper 2 Cr x 12.5% x 1.196 = Rs 29,90,000, 2.99% of Rs 10 Cr: watch', () => {
    const { f, x } = x4(bookX({ 'Alpha#1': { ltGain: 2e7, stGain: 0 } }));
    near(x.upperShareOfValue, 0.0299, 'share'); assert.equal(f.severity, 'watch');
  });
  test('probe P6: Rs 1.2 Cr short-term gain at the slab is priced at the highest slab rate: 1.2 Cr x 30% x 1.37 x 1.04 = Rs 51,29,280, attention', () => {
    const { f, x } = x4(bookX({ 'Alpha#1': { ltGain: 0, stGain: 1.2e7, stRate: null } }));
    near(x.slabGain, 1.2e7, 'slab gain'); near(x.upperTax, 5_129_280, 'upper'); near(x.lowerTax, 0, 'lower');
    assert.equal(f.material, true); assert.equal(f.severity, 'attention');
  });
  test('probe P5: two lot records, each under its own rule: pre-2023 LT 1 Cr at 12.5% (x 1.196) + from-2023 ST 40 lakh at slab (x 0.42744) = Rs 32,04,760', () => {
    const { x } = x4(bookX({ 'Alpha#1': { parts: [
      { splitPart: 'from-2023', taxRule: 'Debt Mutual Funds - Sec. 76', ltGain: 0, stGain: 4e6, ltRate: null, stRate: null },
      { splitPart: 'pre-2023', taxRule: 'Debt MF bought before 1 Apr 2023', ltGain: 1e7, stGain: 0, ltRate: 0.125, stRate: null },
    ] } }));
    near(x.upperTax, 3_204_760, 'upper'); near(x.specialGain, 1e7, 'special'); near(x.slabGain, 4e6, 'slab');
  });
  test('the adapter keeps each lot record with its own rule (probe P5 on withStage2): two parts, not rs[0]', () => {
    const base = book([{ key: 'DebtX', cr: 10, cls: 'Debt' }]);
    const rec = (part: string, rule: string, lt: number, st: number) => ({ holdingId: 'DebtX#1', taxRule: rule, status: 'ok', splitPart: part, cmv: 5e7,
      lt: { cmv: 0, gain: lt }, st: { cmv: 0, gain: st }, unclassified: { cmv: 0, gain: null }, unclassifiedGain: null });
    const nil = { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'x' };
    const taxLots = { asOn: ymdToDay(2026, 11, 30)!, positions: [rec('from-2023', 'no such row', 0, 4e6), rec('pre-2023', 'Equity Mutual Funds', 1e7, 0)], unreconciled: [], unmapped: [] };
    const f = withStage2({ facts: base, holdings: [], scope: { debt: { exposure: nil, modifiedDuration: { value: nil } } } as never, mfa: null, taxLots: taxLots as never });
    const t = f.stage2!.tax;
    assert.equal(t.kind, 'value');
    const h = (t as { v: { holdings: Record<string, { kind: string; v: { parts: Array<{ splitPart: string; ltRate: number | null }> } }> } }).v.holdings['DebtX#1']!.v;
    assert.deepEqual(h.parts.map((p) => [p.splitPart, p.ltRate]), [['from-2023', null], ['pre-2023', 0.125]]);
  });
  test('round 3 (D255, the reviewer\'s crypto case): the 15% cap is for capital-gains rows only: Rs 1 Cr at Crypto\'s 30% bears 37%: 1 Cr x 30% x 1.37 x 1.04 = Rs 42,74,400, not Rs 35,88,000', () => {
    const { x } = x4(bookX({ 'Alpha#1': { taxRule: 'Crypto', ltGain: 1e7, stGain: 0, ltRate: 0.3, stRate: 0.3, capitalGains: false } }));
    near(x.upperTax, 4_274_400, 'upper'); near(x.lowerTax, 3_120_000, 'lower: 30% x 1.04');
    assert.equal(x.headline, 'upperTax'); assert.equal(x.lowerTaxIs, 'base rates plus cess, before exemption and set-off, slab gains not included');
  });
  test('the adapter marks a Crypto row as no capital-gains row and an equity row as one', () => {
    const base = book([{ key: 'C', cr: 10 }]);
    const nil = { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'x' };
    const rec = (id: string, rule: string) => ({ holdingId: id, taxRule: rule, status: 'ok', splitPart: null, cmv: 1, lt: { cmv: 0, gain: 1 }, st: { cmv: 0, gain: 0 }, unclassified: { cmv: 0, gain: null }, unclassifiedGain: null });
    const f = withStage2({ facts: { ...base, holdings: [...base.holdings, { ...base.holdings[0]!, id: 'K#1' }] }, holdings: [], scope: { debt: { exposure: nil, modifiedDuration: { value: nil } } } as never, mfa: null,
      taxLots: { asOn: ymdToDay(2026, 11, 30)!, positions: [rec('C#1', 'Equity Mutual Funds'), rec('K#1', 'Crypto')], unreconciled: [], unmapped: [] } as never });
    const hs = (f.stage2!.tax as { v: { holdings: Record<string, { v: { parts: Array<{ capitalGains: boolean }> } }> } }).v.holdings;
    assert.equal(hs['C#1']!.v.parts[0]!.capitalGains, true); assert.equal(hs['K#1']!.v.parts[0]!.capitalGains, false);
  });
  test('a loss is shown beside it as set-off available, never netted: ST -10 lakh leaves the LT tax 29,90,000', () => {
    const { x } = x4(bookX({ 'Alpha#1': { ltGain: 2e7, stGain: -1e6 } }));
    near(x.lossesAvailable, -1e6, 'loss'); near(x.upperTax, 2_990_000, 'upper');
  });
  test('one-off floors: Rs 50,000 of gain (tax about Rs 7,475, 0.07% of 10 Cr) is not material', () => {
    assert.equal(x4(bookX({ 'Alpha#1': { ltGain: 5e4, stGain: 0 } })).f.material, false);
  });
  test('data limited: the lots do not split Alpha (gains in neither term): coverage 0', () => {
    const { f, x } = x4(bookX({ 'Alpha#1': { ltGain: null, stGain: null, unclassifiedGain: 2.5e7 } }));
    assert.equal(f.evidenceClass, 'data-limited'); near(x.unsplitCr, 10, 'unsplit');
  });
  test('silent when no finding implies a sale; not evaluated without lots or before the rates apply', () => {
    assert.equal(one(CIO_X4, bookX({ 'Alpha#1': { ltGain: 2e7, stGain: 5e6 } }, { funds: { Beta: [2.0, 88] } })).kind, 'silent');
    assert.equal(one(CIO_X4, bookX(null)).kind, 'not-evaluated');
    assert.equal(one(CIO_X4, bookX({ 'Alpha#1': { ltGain: 2e7, stGain: 5e6 } }, D_RISK, { ratesMissing: 'the rates before 23 Jul 2024 are not in the table' })).kind, 'not-evaluated');
  });
});
