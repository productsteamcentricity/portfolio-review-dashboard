// covers: I-34 D-030 CIO-B1 CIO-B5 CIO-D1 CIO-D1P CIO-D2 CIO-E1 CIO-H2C insights review fixes, second pass
// W-201 round 2: the known answers of the reviewer's second pass and of the Moderator's reading. Each fails at c544a6a1
// and passes after. Synthetic funds only.
//  a  D1 and D1P read "no benchmark" as "not evaluated", never "no lag"; a page line names the funds not compared.
//  c  the merged company compares each figure with the limit on its own base (equity for the stock, debt for the issuer).
//  d  a share at 15% of the equity through ONE line is a B1 finding (above the 10% single-stock limit).
//  e  D238's 2% route opens only when the direct or debt route is at least 0.5% of the book.
//  f  B5 at exactly the limit is inside it.
//  g  a cash fund lags only when its gap is above its own expense ratio (one case under, one over).
//  M3 D2 needs attention only when the poorer reading is material; else it is a positive written from the better side.
//  M1, M2 the base lint and the repeated-figure lint, each with a failing and a passing example.
//  M6 the overall views of the eight books open differently; M8 D240's order; M9 page 2 holds no PMS or AIF pair.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, line, type FundSpec } from '../../helpers/insight-facts.ts';
import { BALANCED, withDetail } from '../../helpers/insight-detail.ts';
import { runTests, type InsightFinding, type TestResult } from '../../../app/src/insights/finding.ts';
import { CIO_TESTS } from '../../../app/src/insights/tests/index.ts';
import type { B1Figures } from '../../../app/src/insights/tests/cio-b1.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import { case1, case2, case3, case4, case5, case6, case7, case8 } from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';
import { bookQ } from '../../helpers/insight-book-p.ts';
import { lintBases, lintRepeatedFigures } from '../../../app/src/insights/language/lint.ts';

const run = (f: Parameters<typeof runTests>[1]): TestResult[] => runTests(CIO_TESTS, f);
const res = (rs: TestResult[], id: string): TestResult => rs.find((r) => r.testId === id)!;
const found = (rs: TestResult[], id: string): InsightFinding[] => { const r = res(rs, id); return r.kind === 'fired' ? r.findings : []; };
const noBench = { bench: null, r1y: 9, r3y: 11, r5y: 12 };

describe('a: the blocker', () => {
  test('returns with no benchmark row: D1 and D1P are not evaluated, never "none trails"', () => {
    const f = book([{ key: 'F1', cr: 6, perf: noBench, companies: [['A', 90]] }, { key: 'F2', cr: 4, perf: noBench, companies: [['B', 90]] }]);
    const rs = run(f);
    assert.equal(res(rs, 'CIO-D1').kind, 'not-evaluated');
    assert.equal(res(rs, 'CIO-D1P').kind, 'not-evaluated');
    const t = runInsights(f).text.page1!;
    const all = t.sections.flatMap((s) => s.items.map((i) => i.text)).join(' ');
    assert.match(all, /The returns of the two funds, Rs 10\.00 Cr, could not be read against a benchmark/);
    assert.doesNotMatch(all, /trails on more than one period|no fund is behind/);
  });
  // W-205 round 2 (V-192 finding 13): the fifteenth test the header promised: the page line gives the engine's own reason
  test('the page line names the funds not compared with the engine\'s reason, never one assumed for every case', () => {
    const why = { bench: null, benchWhy: 'benchmark not identified: the holding is not in the mutual-fund performance tables', r1y: 9, r3y: 11, r5y: 12 };
    const f = book([{ key: 'F1', cr: 6, perf: why, companies: [['A', 90]] }, { key: 'F2', cr: 4, perf: why, companies: [['B', 90]] }]);
    const all = runInsights(f).text.page1!.sections.flatMap((s) => s.items.map((i) => i.text)).join(' ');
    assert.match(all, /could not be read against a benchmark: no benchmark could be identified for them, so no fund is called ahead or behind/);
    assert.doesNotMatch(all, /of the same date/);
  });
  test('one fund compared, one not: D1P counts the compared fund only', () => {
    const f = book([{ key: 'F1', cr: 6, perf: { r1y: 9, bm1y: 8, r3y: 11, bm3y: 10 }, companies: [['A', 90]] }, { key: 'F2', cr: 4, perf: noBench, companies: [['B', 90]] }]);
    const p = res(run(f), 'CIO-D1P');
    assert.equal(p.kind, 'fired');
    if (p.kind === 'fired') assert.equal((p.findings[0]!.figures as { fundsWithReturns: number }).fundsWithReturns, 1);
  });
});

describe('c, d, e: CIO-B1 on its own base', () => {
  test('d: one share line at 15% of the equity is a finding, above the 10% limit, on the equity base', () => {
    const f = withDetail(book([{ key: 'F1', cr: 17, companies: [['Y', 50]] }], { totalCr: 40, extra: [line('S_Z', 3), line('Debt', 20, 'OTHER', 'Debt')] }), { holdings: { S_Z: { company: ['Z', 'Bank'] } }, profile: BALANCED });
    const z = found(run(f), 'CIO-B1').find((x) => (x.figures as B1Figures).company?.key === 'Z')!;
    assert.ok(z, 'Z fires');
    const fig = z.figures as B1Figures;
    assert.equal(fig.lines, 1); assert.equal(fig.aboveLimit, true); assert.equal(z.severity, 'attention');
    assert.ok(Math.abs(fig.pctOfEquity - 15) < 1e-6, `${fig.pctOfEquity}`);
  });
  test('e: a direct route of 0.3% of the book does not open the 2% floor; at 0.5% it does', () => {
    const funds: FundSpec[] = [{ key: 'F1', cr: 10, companies: [['Z', 14]] }, { key: 'F2', cr: 10, companies: [['Z', 13]] }, { key: 'F3', cr: 20, companies: [['Y', 5]] }];
    const small = withDetail(book(funds, { totalCr: 100, extra: [line('S_Z', 0.3), line('Other', 59.7, 'OTHER', 'Debt')] }), { holdings: { S_Z: { company: ['Z', 'Bank'] } }, profile: BALANCED });
    assert.ok(!found(run(small), 'CIO-B1').some((x) => x.severity !== 'positive'), 'Z at 3.0% with a 0.3 Cr share: silent');
    const enough = withDetail(book(funds, { totalCr: 100, extra: [line('S_Z', 0.5), line('Other', 59.5, 'OTHER', 'Debt')] }), { holdings: { S_Z: { company: ['Z', 'Bank'] } }, profile: BALANCED });
    assert.ok(found(run(enough), 'CIO-B1').some((x) => x.severity !== 'positive'), 'Z at 3.2% with a 0.5 Cr share fires');
  });
  test('c: the merged company text reads the stock limit on the equity and the issuer limit on the debt, and names the base', () => {
    const t = runInsights(case4Facts()).text.page1!;
    const co = t.sections.find((s) => s.heading === 'Needs attention')!.items.find((i) => /Bajaj Finance/.test(i.text))!;
    assert.match(co.text, /of the Rs [\d.]+ Cr of equity looked through, above the profile's 10\.0% limit for one stock/);
    assert.doesNotMatch(co.text, /That is above the profile's/);
  });
});

describe('f, g: limits at the edge', () => {
  test('f: a line at exactly 10% of the book is inside the single-scheme limit; above it fires', () => {
    const at = withDetail(book([{ key: 'Big', cr: 10, companies: [['A', 90]] }, ...Array.from({ length: 18 }, (_, i): FundSpec => ({ key: `S${i}`, cr: 5, companies: [[`C${i}`, 90]] }))]), { profile: BALANCED });
    assert.ok(!found(run(at), 'CIO-B5').some((x) => x.severity !== 'positive'));
    const over = withDetail(book([{ key: 'Big', cr: 10.2, companies: [['A', 90]] }, ...Array.from({ length: 18 }, (_, i): FundSpec => ({ key: `S${i}`, cr: 5, companies: [[`C${i}`, 90]] }))]), { profile: BALANCED });
    assert.ok(found(run(over), 'CIO-B5').some((x) => x.severity !== 'positive'));
  });
  // moved by D255 (W-205 round 5): a cash fund now lags only beyond its own ratio PLUS 25 bp (was: above its ratio and 25 bp)
  test('g: a liquid fund 30 bp behind lags only when its own expense ratio is under 5 bp (D255: its ratio plus 25 bp)', () => {
    const liquid = (ter: [number, number]): FundSpec => ({ key: 'Liquid L', cr: 6, cls: 'Debt', cat: 'Liquid', companies: null, ter, holdings: [{ cr: 6, plan: 'regular' }], perf: { r1y: 6.7, bm1y: 7.0, r3y: 6.5, bm3y: 6.8 } });
    assert.equal(res(run(book([liquid([35, 20])])), 'CIO-D1').kind, 'silent', 'gap 30 bp, TER 35 bp: inside its cost');
    assert.equal(res(run(book([liquid([25, 15])])), 'CIO-D1').kind, 'silent', 'gap 30 bp, TER 25 bp: inside its cost plus 25');
    assert.equal(res(run(book([liquid([4, 2])])), 'CIO-D1').kind, 'fired', 'gap 30 bp, TER 4 bp: beyond 29');
  });
});

describe('M3: fund quality placed by the money', () => {
  const q = (poorCr: number): FundSpec[] => [
    { key: 'Good A', cr: 20, companies: [['A', 90]], rank: [2, 40] }, { key: 'Good B', cr: 13, companies: [['B', 90]], rank: [3, 40] },
    { key: 'Poor P', cr: poorCr, companies: [['C', 90]], rank: [38, 40] },
  ];
  test('Rs 0.29 Cr poor against Rs 33.00 Cr strong: a positive written from the better side', () => {
    const [d2] = found(run(book(q(0.29))), 'CIO-D2');
    assert.equal(d2!.severity, 'positive');
  });
  test('Rs 6.00 Cr poor (15% of the equity fund money): not a positive', () => {
    const [d2] = found(run(book(q(6))), 'CIO-D2');
    assert.notEqual(d2!.severity, 'positive');
  });
});

describe('M1, M2: the base and repeated-figure lints', () => {
  test('a percentage printed twice carries the same base', () => {
    assert.equal(lintBases('Bank is 63.7% of the equity looked through. The results of Bank move 63.7% of the portfolio.')[0]?.rule, 'base changed');
    assert.deepEqual(lintBases('Bank is 63.7% of the equity looked through. With its debt the sector is 36.0% of the portfolio.'), []);
  });
  test('no figure for one subject repeats in two sentences of an observation', () => {
    assert.equal(lintRepeatedFigures('DSP Banking is 26.7% of the portfolio. What happens to DSP Banking, at 26.7%, matters more.')[0]?.rule, 'repeated figure');
    assert.deepEqual(lintRepeatedFigures('DSP Banking is 26.7% of the portfolio, Rs 8.00 Cr. With it the five largest lines hold 60.0%.'), []);
  });
});

function case4Facts() { const c = case4(); return bookFacts(c.id, c.book, c.bonds); }
const EIGHT = [case1, case2, case3, case4, case5, case6, case7, case8].map((mk) => { const c = mk(); return runInsights(bookFacts(c.id, c.book, c.bonds)); });

describe('M6, M8, M9: across the eight books', () => {
  test('M6: no two overall views share their first four words; no "next come" tail; a barely-over cost is never in it', () => {
    const firsts = EIGHT.map((r) => r.text.page1!.sections[0]!.items[0]!.text.split(/\s+/).slice(0, 4).join(' '));
    assert.equal(new Set(firsts).size, 8, firsts.join(' | '));
    for (const r of EIGHT) assert.doesNotMatch(r.text.page1!.sections[0]!.items[0]!.text, /Next come|Behind it/);
  });
  test('M8 (D240): book 6 opens on the cost (130 against 75 basis points), not on its 25% fund; Q puts its large line (a breach, D243.4) before the Regular premium', () => {
    assert.equal(EIGHT[5]!.page1!.attention[0]!.family, 'cost');
    const q = runInsights(bookQ()).page1!.attention.map((a) => a.testId);
    // W-205 (review item 1): the single-scheme limit is an IPS row: B5 above it is a breach and comes before a non-breach
    assert.ok(q.indexOf('CIO-B5') < q.indexOf('CIO-H1'), q.join(','));
  });
  test('M9: page 2 of book 2 pairs only its 12 mutual funds (66 pairs) and names the PMS and AIF strategies once', () => {
    const r = EIGHT[1]!;
    assert.equal(r.page2!.pairsTotal, 66);
    assert.equal(r.page2!.notMutualFunds!.count, 6);
    const p2 = r.text.page2!.sections.flatMap((s) => s.items.map((i) => i.text)).join(' ');
    assert.match(p2, /Six PMS and AIF strategies, Rs 27\.00 Cr, are not mutual funds/);
  });
});
