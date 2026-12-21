// covers: I-34 D-030 CIO-A2 CIO-A3 CIO-A4 CIO-A7 CIO-B1 CIO-B3 CIO-B4 CIO-B5 CIO-D1 CIO-D1P CIO-D4 CIO-E1 CIO-H2 CIO-H2C insights review fixes
// The fixes of the independent review of the insight engine's calculations (W-201, A0): one known-answer book per item,
// worked by hand here, each failing before the fix and passing after it. Invented names and money; TER in basis points
// (Regular, Direct); company weights percent of the whole fund; the Balanced profile: cost 75 bp, single stock 10%, single
// scheme 10%, single issuer 15%, sector 35%.
//
// 1  H2C. Fund One 10 Cr at 100 bp, a share 10 Cr: Rs 10,00,000 a year on the 20 Cr book (the share at no fund fee) = 50 bp,
//    inside 75: a positive (before: 100 bp of the 10 Cr priced, 25 over, flagged).
// 2  E1. A balanced-advantage fund 10 Cr labelled Equity (equity 70%, hedged 20%) and 10 Cr of debt: labelled equity 0
//    (the fund is a hybrid line), its equity net of hedge 10 x 0.7 x 0.8 = 5.6 Cr: effective 28.0% (before: 78%).
// 3  D1. An index fund 8 Cr 50 bp behind on 1Y, 3Y and 5Y (its cost), a liquid fund 6 Cr 20 bp behind on each against its
//    own TER of 25: no laggard (before: both).
// 4  D1P. Twelve funds of 0.9 Cr (0.9% of the 100 Cr book each), 400 bp behind on 1Y and 3Y, and one fund 9.2 Cr ahead:
//    laggards 10.8 of 20 Cr with returns = 54%: no positive (before: "0% laggards").
// 5  B1 positive. A share 6 Cr in a book with 34 Cr of equity funds: 6 of 40 Cr of equity looked through = 15%, above the
//    10% single-stock row: no positive (before: 6% of the book, a positive).
// 6  B5. Fifteen funds of 2 Cr (6.67% each, under the 10% single-scheme row; five largest 33.3%, all diversified funds,
//    under 50%): a positive (before: watch on the five largest).
// 7  Hedged. An arbitrage fund 6 Cr holding 7% in Bank H fully hedged, and 0.2 Cr of Bank H shares: the fund adds 6 x 7% x
//    (1 - 100/100) = 0, Bank H is 0.2 Cr, 1% of 20 Cr through one line: no B1 finding; the guard says net of the hedge
//    (before: 0.62 Cr, 3.1% through two lines, watch).
// 8  B4. A desk named on two funds of 5 Cr of 20 Cr of equity funds (50%): supporting only (before: attention).
// 9  A merged finding ranks by its members that are no cost finding: book B's same job 56 (A1), not 68 (H1): in
//    known-answers.test.ts.
// 10 Same job without A1. Two Regular large-cap funds of 4 Cr, 70% overlap, cash 2 Cr: A1 silent (6 positions in 4
//    companies, 1.5); A2 is the parent of A2, A3 and H1 (Rs 8,00,000): one item (before: three).
// 11 Counts. Three large-cap funds of 0.1 Cr (0.3% of 100 Cr) and a 0.02 Cr scheme through two distributors: A3 and A7
//    supporting (before: material).
// 12 A4: in known-answers.test.ts (25 lines of 0.4 Cr). D4: a book gain of 0.2 on 19.8 Cr invested (1%) is silent; a 5 Cr
//    gain of 6 Cr (83%) without a benchmark is watch (before: attention). D1 prices each plan at its own gap: book B, in
//    known-answers.test.ts. H2's basis points sit on the book less the value with no fee: Alpha 6 Cr and a PMS 10 Cr:
//    Rs 8,80,000 / 6 Cr = 146.7 bp (before: 55 bp on 16 Cr). The sleeve merge leaves D4 alone. A2: an index fund linking
//    two active pairs is no link: clusters {C, D} and {A, I} (before: one of four). B3: the top sector by value (Bank 16 Cr
//    50%, listed after IT 6 Cr 30%).
// D238 B1 floor: Company Z 3 Cr through two funds only, 3% of 100 Cr: under 5%, silent (before: 2%, watch).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, line, type FundSpec } from '../../helpers/insight-facts.ts';
import { BALANCED, withDetail } from '../../helpers/insight-detail.ts';
import { bookQ } from '../../helpers/insight-book-p.ts';
import { runTests, type InsightFinding, type TestResult } from '../../../app/src/insights/finding.ts';
import { CIO_TESTS } from '../../../app/src/insights/tests/index.ts';
import { mergeKeyOf, selectAll } from '../../../app/src/insights/select.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { H2Figures } from '../../../app/src/insights/tests/cio-h2.ts';
import type { H2CFigures } from '../../../app/src/insights/tests/cio-h2c.ts';
import type { E1Figures } from '../../../app/src/insights/tests/cio-e1.ts';
import type { B1Figures, B1PositiveFigures } from '../../../app/src/insights/tests/cio-b1.ts';
import type { B3Figures } from '../../../app/src/insights/tests/cio-b3.ts';
import type { B5Figures } from '../../../app/src/insights/tests/cio-b5.ts';
import type { D1PFigures } from '../../../app/src/insights/tests/cio-d1p.ts';

const near = (a: number, b: number, tol = 1e-6): void => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
const run = (f: PortfolioFacts): TestResult[] => runTests(CIO_TESTS, f);
const res = (rs: TestResult[], id: string): TestResult => rs.find((r) => r.testId === id)!;
const found = (rs: TestResult[], id: string): InsightFinding[] => { const r = res(rs, id); return r.kind === 'fired' ? r.findings : []; };

describe('review item 1: H2C on the IPS row\'s base', () => {
  test('a fund at 100 bp beside an equal value of shares costs 50 bp of the book: inside 75, a positive', () => {
    const f = withDetail(book([{ key: 'Fund One', cr: 10, ter: [100, 40], companies: [['A', 90]] }], { extra: [line('Share X', 10)] }), { profile: BALANCED });
    const [h] = found(run(f), 'CIO-H2C');
    const x = h!.figures as H2CFigures;
    assert.equal(x.rupeesPerYear, 1_000_000); assert.equal(x.baseCr, 20); near(x.bpsOfBook, 50); near(x.overBp, -25);
    assert.equal(h!.severity, 'positive');
  });
});

describe('review item 2: E1 counts a hybrid line once', () => {
  test('a balanced-advantage fund labelled Equity: labelled 50% as the file says, effective 28.0%: below, so silent (round 2)', () => {
    const f = withDetail(book([{ key: 'BAF', cr: 10, cls: 'Equity', hybrid: true, companies: [['A', 50]] }, { key: 'Debt F', cr: 10, cls: 'Debt', companies: null }]),
      { funds: { BAF: { exp: { eq: 70, debt: 30, hedged: 20 } } } });
    assert.equal(res(run(f), 'CIO-E1').kind, 'silent');
  });
  test('the same fund labelled Hybrid beside 10 Cr of equity: labelled 33.3%, effective 52.0%, gap 18.7 points', () => {
    const f = withDetail(book([{ key: 'BAF', cr: 10, cls: 'Hybrid', hybrid: true, companies: [['A', 50]] }, { key: 'Eq F', cr: 10, companies: [['B', 90]] }, { key: 'Debt F', cr: 10, cls: 'Debt', companies: null }]),
      { funds: { BAF: { exp: { eq: 70, debt: 30, hedged: 20 } } } });
    const [e] = found(run(f), 'CIO-E1');
    const x = e!.figures as E1Figures;
    near(x.labelledPct, 33.333, 1e-3); near(x.effectivePct, 52, 1e-3); near(x.gapPct, 18.667, 1e-3);
  });
});

describe('review item 3: D1 leaves index funds out and asks a cash fund to trail by more than its cost', () => {
  test('an index fund behind by its cost and a liquid fund 20 bp behind against a TER of 25: silent', () => {
    const f = book([
      { key: 'Nifty Index', cr: 8, passive: true, cat: 'Index Funds', companies: [['A', 90]], ter: [50, 20], perf: { r1y: 11.5, bm1y: 12, r3y: 13.0, bm3y: 13.5, r5y: 14.5, bm5y: 15 } },
      { key: 'Liquid L', cr: 6, cls: 'Debt', cat: 'Liquid', companies: null, ter: [25, 15], perf: { r1y: 6.8, bm1y: 7.0, r3y: 6.6, bm3y: 6.8, r5y: 5.9, bm5y: 6.1 } },
    ]);
    assert.equal(res(run(f), 'CIO-D1').kind, 'silent');
  });
  // W-223 (W-218's probe): the same book with the liquid fund 60 bp behind on each period, beyond its TER of 25: a laggard
  test('the liquid fund behind by more than its cost: D1 fires on it, never on the index fund', () => {
    const f = book([
      { key: 'Nifty Index', cr: 8, passive: true, cat: 'Index Funds', companies: [['A', 90]], ter: [50, 20], perf: { r1y: 11.5, bm1y: 12, r3y: 13.0, bm3y: 13.5, r5y: 14.5, bm5y: 15 } },
      { key: 'Liquid L', cr: 6, cls: 'Debt', cat: 'Liquid', companies: null, ter: [25, 15], perf: { r1y: 6.4, bm1y: 7.0, r3y: 6.2, bm3y: 6.8, r5y: 5.5, bm5y: 6.1 } },
    ]);
    const [d1] = found(run(f), 'CIO-D1');
    assert.ok(d1, 'D1 fires');
    assert.deepEqual((d1!.figures as { laggards: Array<{ fund: string }> }).laggards.map((l) => l.fund), ['Liquid L']);
  });
});

describe('review item 4: D1P counts every lagging fund', () => {
  test('twelve small laggards (each under 1% of the book) are 54% of the fund money with returns: no positive', () => {
    const small: FundSpec[] = Array.from({ length: 12 }, (_, i) => ({ key: `Lag ${String(i).padStart(2, '0')}`, cr: 0.9, cat: `C${i}`, companies: [[`O${i}`, 90]], perf: { r1y: 8, bm1y: 12, r3y: 9, bm3y: 13 } }));
    const f = book([...small, { key: 'Winner', cr: 9.2, cat: 'X', companies: [['W', 90]], perf: { r1y: 14, bm1y: 12, r3y: 15, bm3y: 13 } }], { totalCr: 100, extra: [line('Bonds', 80, 'BOND', 'Debt')] });
    const rs = run(f);
    assert.equal(res(rs, 'CIO-D1').kind, 'silent', 'each laggard is under 1% of the book');
    assert.equal(res(rs, 'CIO-D1P').kind, 'silent');
    // the share the positive reads: 10.8 of 20 Cr
    const ahead = book([{ key: 'Lag 00', cr: 0.9, companies: [['O', 90]], perf: { r1y: 8, bm1y: 12, r3y: 9, bm3y: 13 } }, { key: 'Winner', cr: 19.1, companies: [['W', 90]], perf: { r1y: 14, bm1y: 12, r3y: 15, bm3y: 13 } }], { totalCr: 100, extra: [line('Bonds', 80, 'BOND', 'Debt')] });
    const [p] = found(run(ahead), 'CIO-D1P');
    near((p!.figures as D1PFigures).laggardsCr, 0.9); near((p!.figures as D1PFigures).shareOfFunds, 0.045);
  });
});

describe('review item 5: B1\'s positive on the equity looked through', () => {
  test('a share of 6 Cr is 15% of 40 Cr of equity: no positive', () => {
    const f = withDetail(book([{ key: 'Debt Fund', cr: 60, cls: 'Debt', companies: null }, { key: 'Flexi', cr: 34, companies: [['B', 5]] }], { extra: [line('S_A', 6)] }),
      { holdings: { S_A: { company: ['A', 'Bank'] } }, funds: { 'Debt Fund': { exp: { debt: 100, issuers: [['Government of India', 100]] } } }, profile: BALANCED });
    assert.ok(!found(run(f), 'CIO-B1').some((x) => x.severity === 'positive'));
  });
});

describe('review item 6: B5 against the single-scheme row; the five largest only over single-issuer lines or at 50%', () => {
  test('fifteen diversified funds of 2 Cr: a positive (was watch)', () => {
    const fifteen: FundSpec[] = Array.from({ length: 15 }, (_, i) => ({ key: `F${String(i).padStart(2, '0')}`, cr: 2, cat: `Cat${i}`, companies: [[`Own${i}`, 90]] }));
    const [b] = found(run(withDetail(book(fifteen), { profile: BALANCED })), 'CIO-B5');
    const x = b!.figures as B5Figures;
    assert.equal(b!.severity, 'positive'); near(x.top5Pct, 100 / 3, 1e-6); assert.equal(x.limitPct, 10); assert.equal(x.singleIssuerLines, 0); assert.equal(x.rule, null);
  });
  test('five shares of 8 Cr each in 100 Cr (40%) fire on the single-issuer rule', () => {
    const shares = Array.from({ length: 5 }, (_, i) => line(`Share ${i}`, 8));
    const [b] = found(run(book([{ key: 'Big Fund', cr: 60, companies: [['Z', 90]] }], { extra: shares })), 'CIO-B5');
    assert.equal((b!.figures as B5Figures).rule, 'line', 'the 60 Cr fund is above 10% first');
    const [c] = found(run(book(Array.from({ length: 12 }, (_, i): FundSpec => ({ key: `G${String(i).padStart(2, '0')}`, cr: 5, companies: [[`X${i}`, 90]] })), { extra: shares })), 'CIO-B5');
    assert.equal((c!.figures as B5Figures).rule, 'single-issuer'); near((c!.figures as B5Figures).top5SingleIssuerPct, 40);
  });
});

describe('review item 7: a hedged long is no company exposure', () => {
  test('an arbitrage fund fully hedged adds nothing to Bank H: no B1 finding, and the guard says net of the hedge', () => {
    const f = withDetail(book([{ key: 'Arb Fund', cr: 6, cls: 'Hybrid', hybrid: true, cat: 'Arbitrage', companies: [['Bank H', 7]] }], { totalCr: 20, extra: [line('S_H', 0.2), line('Other', 13.8, 'OTHER', 'Debt')] }),
      { holdings: { S_H: { company: ['Bank H', 'Bank'] } }, funds: { 'Arb Fund': { exp: { eq: 70, debt: 30, hedged: 100 } } }, profile: BALANCED });
    const fs = found(run(f), 'CIO-B1');
    assert.ok(!fs.some((x) => x.severity !== 'positive'));
    const pos = fs.find((x) => x.severity === 'positive')!;
    assert.equal((pos.figures as B1PositiveFigures).largest!.totalCr, 0.2);
    assert.ok(pos.guards.some((g) => g.code === 'hedged-net'));
  });
});

describe('review item 8: B4\'s manager branch is supporting only', () => {
  test('a desk on two funds (50% of the equity funds) is never "needs attention"', () => {
    const f = withDetail(book([{ key: 'F1', cr: 5, companies: [['A', 90]] }, { key: 'F2', cr: 5, companies: [['B', 90]] }, { key: 'F3', cr: 10, companies: [['C', 90]] }]),
      { funds: { F1: { managers: ['Lead One', 'Desk X'] }, F2: { managers: ['Lead Two', 'Desk X'] }, F3: { managers: ['Lead Three'] } }, fundHouses: { capPct: 25, bookCr: 20, houses: [['h3', 10, 50, true]] } });
    const rs = run(f);
    const m = found(rs, 'CIO-B4').find((x) => (x.figures as { kind: string }).kind === 'manager')!;
    assert.equal(m.material, false);
    assert.ok(!selectAll(rs).ranked.some((x) => x.testId === 'CIO-B4' && (x.figures as { kind: string }).kind === 'manager'));
  });
});

describe('review item 10: the same job without A1', () => {
  test('two overlapping Regular large-cap funds: A2 is the parent of A2, A3 and H1, one item', () => {
    const a: FundSpec = { key: 'LC1', cr: 4, cat: 'Large Cap', companies: [['A', 40], ['B', 30], ['C', 30]], ter: [180, 80] };
    const b: FundSpec = { key: 'LC2', cr: 4, cat: 'Large Cap', companies: [['A', 40], ['B', 30], ['D', 30]], ter: [170, 70] };
    const rs = run(book([a, b], { pairs: [{ a: 'LC1', b: 'LC2', pct: 70, commonCompanies: 2 }], extra: [line('Cash', 2, 'OTHER', 'Debt')] }));
    assert.equal(res(rs, 'CIO-A1').kind, 'silent');
    const sel = selectAll(rs);
    const same = sel.ranked.filter((f) => ['CIO-A2', 'CIO-A3', 'CIO-H1'].includes(f.testId));
    assert.equal(same.length, 1);
    assert.deepEqual(same[0]!.children!.map((c) => c.testId), ['CIO-A2', 'CIO-A3', 'CIO-H1']);
    assert.match(same[0]!.id, /^CIO-A2@1\+same-job:/);
  });
});

describe('review item 11: a finding on a count alone needs 1% of the book', () => {
  test('three large-cap funds of 0.3% and a 0.02 Cr scheme through two distributors are supporting', () => {
    const tiny = (k: string): FundSpec => ({ key: k, cr: 0.1, cat: 'Large Cap', companies: [['Z' + k, 90]] });
    const f = book([tiny('T1'), tiny('T2'), tiny('T3'), { key: 'Sm', cr: 0.02, cat: 'Mid Cap', companies: [['M', 90]], holdings: [{ cr: 0.01, plan: 'regular', dist: 'North' }, { cr: 0.01, plan: 'regular', dist: 'South' }] }], { totalCr: 100, extra: [line('Bonds', 99.68, 'BOND', 'Debt')] });
    const rs = run(f);
    assert.equal(found(rs, 'CIO-A3')[0]!.material, false);
    assert.equal(found(rs, 'CIO-A7')[0]!.material, false);
  });
});

describe('review item 12: the minor items', () => {
  test('D4: a book gain of 1% of invested is silent; a 5 Cr gain of 6 Cr with no benchmark is watch', () => {
    const two = (invX: number, invY: number) => withDetail(book([{ key: 'F_X', cr: 10, companies: [['A', 90]] }, { key: 'F_Y', cr: 10, companies: [['B', 90]] }]),
      { holdings: { 'F_X#1': { ret: { inv: invX } }, 'F_Y#1': { ret: { inv: invY } } } });
    assert.equal(res(run(two(9.9, 9.9)), 'CIO-D4').kind, 'silent');
    const [d] = found(run(two(5, 9)), 'CIO-D4');
    assert.equal(d!.severity, 'watch');
  });
  test('D4 stands alone: no sleeve merge key', () => {
    const d4 = found(runTests(CIO_TESTS, bookQ()), 'CIO-D4')[0]!;
    assert.equal(mergeKeyOf(d4), null);
  });
  test('H2: basis points on the book less the value with no fee on file: Rs 8,80,000 / 6 Cr = 146.7 bp (was 55 bp of 16 Cr)', () => {
    const alpha: FundSpec = { key: 'Alpha', cr: 6, companies: [['A', 90]], ter: [180, 80], holdings: [{ cr: 4, plan: 'regular' }, { cr: 2, plan: 'direct' }] };
    const [h] = found(run(book([alpha, { key: 'Sample PMS', cr: 10, product: 'PMS', companies: [['A', 90]] }])), 'CIO-H2');
    const x = h!.figures as H2Figures;
    assert.equal(x.rupeesPerYear, 880_000); assert.equal(x.baseCr, 6); near(x.bpsOfBook, 880_000 / 6e7 * 1e4);
  });
  test('A2: an index fund between two active pairs links nothing: clusters {C, D} and {A, I}', () => {
    const specs: FundSpec[] = [
      { key: 'Active A', cr: 5, companies: [['P', 90]] }, { key: 'Index I', cr: 5, passive: true, companies: [['P', 90]] },
      { key: 'Active C', cr: 5, companies: [['Q', 90]] }, { key: 'Active D', cr: 5, companies: [['Q', 90]] },
    ];
    const pairs = [{ a: 'Active A', b: 'Index I', pct: 80, commonCompanies: 1 }, { a: 'Index I', b: 'Active C', pct: 60, commonCompanies: 1 }, { a: 'Active C', b: 'Active D', pct: 70, commonCompanies: 1 }];
    const fs = found(run(book(specs, { pairs })), 'CIO-A2');
    assert.deepEqual(fs.map((f) => [...f.subjects].sort()).sort(), [['Active A', 'Index I'], ['Active C', 'Active D']]);
  });
  test('B3: the top sector by value, not by its place in the list', () => {
    const f = withDetail(book([{ key: 'Flexi', cr: 32, companies: [['A', 90]] }]), { equity: { exposureCr: 32, coverage: 1, sectors: [['IT', 6, 30], ['Bank', 16, 50], ['Auto', 10, 20]] }, profile: BALANCED });
    const [b] = found(run(f), 'CIO-B3');
    assert.equal((b!.figures as B3Figures).sector, 'Bank');
  });
});

describe('D238: B1 counts a company reached through funds only from 5% of the book', () => {
  test('Company Z through two funds, 3% of the book: silent; with a direct share among its lines, 2% suffices', () => {
    // round 2: a third fund keeps Z inside the 10% single-stock limit on the equity base (3 of 40 Cr), so only the floor decides
    const funds: FundSpec[] = [{ key: 'F1', cr: 10, companies: [['Z', 15]] }, { key: 'F2', cr: 10, companies: [['Z', 15]] }, { key: 'F3', cr: 20, companies: [['Y', 5]] }];
    const only = withDetail(book(funds, { totalCr: 100, extra: [line('Other', 60, 'OTHER', 'Debt')] }), { profile: BALANCED });
    assert.ok(!found(run(only), 'CIO-B1').some((x) => x.severity !== 'positive'));
    const withShare = withDetail(book(funds, { totalCr: 100, extra: [line('S_Z', 0.5), line('Other', 59.5, 'OTHER', 'Debt')] }), { holdings: { S_Z: { company: ['Z', 'Bank'] } }, profile: BALANCED });
    const z = found(run(withShare), 'CIO-B1').find((x) => x.severity !== 'positive')!;
    near((z.figures as B1Figures).totalCr, 3.5);
  });
});
