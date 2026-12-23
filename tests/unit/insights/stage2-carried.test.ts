// covers: CR-0020 D257 CIO-C2 CIO-C3 CIO-D4 CIO-F1 insights stage 2 carried tests
// CIO-C2, C3, D4 and F1 are on the stage-2 list (BUILD-PLAN section 2) but were built in stage 1 (W-199, W-201, W-205) and
// already feed page 1; they are NOT rebuilt or re-registered here (a second copy would count the same finding twice). Their
// known answers are in part2-known-answers.test.ts (book P and Q: each fires with its figures, and C2 not applicable, D4
// silent). This file adds, for each, the cases stage 2 asks for that were not pinned: silent, data limited, and the false
// conclusion FRAMEWORK names for it. Hand arithmetic beside each case; synthetic money.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, line } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { runTests, type InsightFinding, type TestResult } from '../../../app/src/insights/finding.ts';
import type { CioTest } from '../../../app/src/insights/finding.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { CIO_C2, type C2Figures } from '../../../app/src/insights/tests/cio-c2.ts';
import { CIO_C3 } from '../../../app/src/insights/tests/cio-c3.ts';
import { CIO_D4, type D4Figures } from '../../../app/src/insights/tests/cio-d4.ts';
import { CIO_F1, type F1Figures } from '../../../app/src/insights/tests/cio-f1.ts';

const one = (t: CioTest, f: PortfolioFacts): TestResult => runTests([t], f)[0]!;
const found = (t: CioTest, f: PortfolioFacts): InsightFinding[] => {
  const r = one(t, f);
  assert.equal(r.kind, 'fired', `${t.id}: ${JSON.stringify(r)}`);
  return (r as Extract<TestResult, { kind: 'fired' }>).findings;
};
const near = (a: number, b: number, what: string, tol = 1e-6): void => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

// CIO-C2. Fund F 10 Cr (HDFCB 0.2%, INFY 9%); a share of HDFCB held directly, 4 Cr. By hand: the direct book 4 Cr, all in a
// company the fund holds: 100% (>= 50%): fires. But the fund's part is 10 x 0.2% = 0.02 Cr: the rows carry the weight and the
// rupees, so "already held through funds" is never read without its size (FRAMEWORK: "small funds' small weights").
describe('CIO-C2 (carried): small weights, the positive, thin lists', () => {
  const facts = (direct: [string, string], other?: { cr: number }) => withDetail(
    book([{ key: 'F', cr: other ? 2 : 10, companies: [['HDFCB', 0.2], ['INFY', 9]] }, ...(other ? [{ key: 'G', cr: other.cr, companies: null }] : [])], { extra: [line('S1', 4)] }),
    { holdings: { S1: { company: direct } } });
  test('false conclusion guarded: 100% of the direct book "overlaps", and the row shows it is 0.2% of one fund, Rs 2 lakh', () => {
    const [f] = found(CIO_C2, facts(['HDFCB', 'Bank']));
    const x = f!.figures as unknown as C2Figures;
    near(x.shareOfDirect, 1, 'share'); near(x.largest!.viaFundsCr, 0.02, 'via funds');
    assert.deepEqual(f!.rows.companies[0]!.via.find((v) => v.fund === 'F'), { fund: 'F', weightPct: 0.2, valueCr: 0.02 });
  });
  test('positive: a direct share no fund holds (TCS): 0% overlaps', () => {
    const [f] = found(CIO_C2, facts(['TCS', 'IT']));
    assert.equal(f!.severity, 'positive'); near((f!.figures as unknown as C2Figures).shareOfDirect, 0, 'share');
  });
  test('data limited: equity funds 2 + 8 Cr, only 2 Cr with a company list: coverage 0.2', () => {
    const [f] = found(CIO_C2, facts(['HDFCB', 'Bank'], { cr: 8 }));
    assert.equal(f!.evidenceClass, 'data-limited'); near((f!.figures as unknown as C2Figures).fundsCoverage, 0.2, 'coverage');
  });
});

// CIO-C3. Book Rs 50 Cr: F 20 Cr (40%) with XIRR -2 against 9 over 200 days (1,100 bp behind; CIO-D5 flags a short period:
// under 365 days and at least 1,000 bp from its benchmark), E 30 Cr. By hand: F is 40% of the book and behind: fires, but on a
// flagged holding: data limited ("XIRR period differs", FRAMEWORK). With F at 4 Cr (8% of 50) and the rest in ten lines of
// 4.6 Cr (9.2% each): no line is 10% of the book: silent.
describe('CIO-C3 (carried): the period guard and the size floor', () => {
  // the rest of the book in ten lines of (50 - F)/10 Cr each: with F at 4 Cr every line is under 10%
  const facts = (cr: number) => withDetail(book([{ key: 'F', cr }, ...Array.from({ length: 10 }, (_, i) => ({ key: `E${i}`, cr: (50 - cr) / 10 }))]), { holdings: { 'F#1': { ret: { x: -2, bm: 9, days: 200 } } } });
  test('data limited: 1,100 bp behind over 200 days is to be confirmed, not a verdict', () => {
    const [f] = found(CIO_C3, facts(20));
    assert.equal(f!.evidenceClass, 'data-limited'); assert.ok(f!.guards.some((g) => g.code === 'return-data-to-confirm'));
  });
  test('silent: the line is 8% of the book', () => {
    assert.equal(one(CIO_C3, facts(4)).kind, 'silent');
  });
});

// CIO-D4. A 10 Cr, invested 5 (gain 5); B 10, invested 9 (1); C 10, invested 9 (1). By hand: gain 7 Cr on 23 invested (30%);
// A gives 5/7 = 71.4% (>= 40%): fires, watch (no benchmark to judge the fit); the rest 2 Cr on 18 invested = 11.1%; the guard
// "contribution is not attribution" is always carried. Spread evenly (each 3 of 9 invested): 33.3%: silent.
describe('CIO-D4 (carried): contribution is not attribution; an even spread is silent', () => {
  const facts = (inv: [number, number, number]) => withDetail(book([{ key: 'A', cr: 10 }, { key: 'B', cr: 10 }, { key: 'C', cr: 10 }]),
    { holdings: { 'A#1': { ret: { inv: inv[0] } }, 'B#1': { ret: { inv: inv[1] } }, 'C#1': { ret: { inv: inv[2] } } } });
  test('fires: A 71.4% of the gain; the rest 2 Cr on 18 Cr; guard noted', () => {
    const [f] = found(CIO_D4, facts([5, 9, 9]));
    const x = f!.figures as unknown as D4Figures;
    near(x.top.gainShare, 5 / 7, 'share'); near(x.restGainCr, 2, 'rest'); near(x.restGainOnInvested!, 2 / 18, 'rest on invested');
    assert.equal(f!.severity, 'watch'); assert.ok(f!.guards.some((g) => g.code === 'contribution-not-attribution'));
  });
  test('silent: three equal gains of 1 Cr on 9 Cr each (33.3% apiece)', () => {
    assert.equal(one(CIO_D4, facts([9, 9, 9])).kind, 'silent');
  });
  test('not evaluated: no invested value on any line', () => {
    assert.equal(one(CIO_D4, withDetail(book([{ key: 'A', cr: 10 }]), {})).kind, 'not-evaluated');
  });
});

// CIO-F1. Debt fund D 10 Cr, issuers ACME 10%, Government of India 60%, TREPS 30%. By hand: issuer debt: ACME 1 Cr of 10 =
// 10% (< 15%): no finding, and no positive without the high-grade figure: silent. The sovereign 6 Cr (60%) is no issuer
// concentration (FRAMEWORK and the IPS row's own rule): never a finding. With ACME 50% and a second debt fund of 20 Cr with
// no issuer list: ACME 5 Cr of the 30 Cr of debt = 16.667% (>= 15%; the debt not looked through stays in the base, so the
// share is never inflated): fires, on a coverage of 10/30 = 0.333: data limited; the sovereign 2 Cr apart.
describe('CIO-F1 (carried): the sovereign, the silent book, thin issuer lists', () => {
  const facts = (acme: number, extra = false) => withDetail(
    book([{ key: 'D', cr: 10, cls: 'Debt' }, ...(extra ? [{ key: 'E', cr: 20, cls: 'Debt' }] : []), { key: 'Q', cr: 20 }]),
    { funds: { D: { exp: { debt: 100, issuers: [['ACME', acme], ['Government of India', 70 - acme], ['TREPS', 30]] } }, ...(extra ? { E: { exp: { debt: 100 } } } : {}) } });
  test('silent, and the false conclusion: Government of India at 60% of the debt is no issuer finding', () => {
    const r = one(CIO_F1, facts(10));
    assert.equal(r.kind, 'silent');
  });
  test('data limited: ACME 5 of 30 Cr of debt (16.667%), 20 Cr of it with no issuer list (coverage 0.333)', () => {
    const [f] = found(CIO_F1, facts(50, true));
    const x = f!.figures as unknown as F1Figures;
    near(x.pctOfDebt, 50 / 3, 'pct'); near(x.coverage, 1 / 3, 'coverage'); assert.equal(f!.evidenceClass, 'data-limited');
    assert.ok(!/government/i.test(x.issuer.label)); near(x.sovereignCr, 2, 'sovereign apart');
  });
});
