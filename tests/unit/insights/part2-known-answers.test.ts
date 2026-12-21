// covers: I-34 D-030 CIO-B1 CIO-B3 CIO-B4 CIO-B5 CIO-C2 CIO-C3 CIO-D1P CIO-D4 CIO-D5 CIO-E1 CIO-F1 CIO-H2C CIO-X3 insights part 2
// The shared insight engine, part 2 (app/src/insights): every part-2 test against figures worked by hand from the books
// below, not from the code. Synthetic funds, companies and money. Percent of the whole fund for company weights; TER in
// basis points (Regular, Direct); every holding Regular; the IPS profile Balanced (cost 75 bp, issuer 15%, sector 35%,
// stock 10%).
//
// BOOK P, Rs 50 Cr.
//   F_A   10 Cr Equity MF, house x, HDFCB 10, INFY 8, RIL 6; TER 150/60; returns 1Y 10/12, 3Y 11/13; XIRR 10 v 12, invested 9
//   F_B    8 Cr Equity MF, house x, HDFCB 8, TCS 5; TER 120/50; returns 1Y 13/12, 3Y 14/13; XIRR 15 v 12, invested 6
//   F_C    6 Cr Hybrid MF, house y, HDFCB 5 (whole fund); sleeves equity 60, debt 40; issuers HDFCB 50, Government of India 30,
//          TREPS 20; TER 100/40; XIRR 11 v 10, invested 5
//   F_D   10 Cr Debt MF, house y; issuers ACME 40, HDFCB 20, Government of India 40; TER 50/20; XIRR 22 v 7 (900 days),
//          invested 6; the debt funds' YTM 7.5
//   PMS_P  6 Cr Equity PMS, no holdings statement; XIRR 18 v 14, invested 5
//   S_HDFCB 5 Cr share (HDFCB, Bank) XIRR 9 v 12, invested 4; S_TCS 3 Cr share (TCS, IT) XIRR 14 v 12, invested 1;
//   B_ACME 2 Cr bond, issuer ACME 100, invested 2.
// By hand:
//   B1 HDFCB: direct 5; funds 10 x 10% + 8 x 8% + 6 x 5% = 1 + 0.64 + 0.30 = 1.94; debt 6 x 40% x 50% + 10 x 20% = 1.2 + 2.0
//     = 3.2; total 10.14 Cr = 20.28% of the book, 5 lines, 3 funds; watch (under 25%), materiality 0.2028 x 0.5 x 100 = 10.14.
//     ACME 10 x 40% + 2 = 6.0 (12%, 2 lines, materiality 6); TCS 3 + 8 x 5% = 3.4 (6.8%, 3.4); INFY 0.8 (1.6%): no finding.
//     Equity lines 10 + 8 + 6 + 6 + 5 + 3 = 38 Cr, of it with companies 32 (the PMS is not looked through, 6 Cr): coverage
//     0.8421, class moderate. No positive: HDFCB is above the 10% stock limit.
//   F1 debt 6 x 40% + 10 + 2 = 14.4 Cr; ACME 6.0 = 41.667%, HDFCB 3.2 = 22.222% (both over 15%); sovereign 0.72 + 4.0 = 4.72;
//     TREPS 0.48 apart. Merges: company HDFCB (B1 10.14, C2 8, F1 3.2: parent B1); company ACME (B1 6, F1 6: tie, B1 first).
//   C2 direct 8 Cr, all in companies the funds hold (HDFCB, TCS): 100%; largest HDFCB (5 direct + 1.94 through 3 funds);
//     equity funds 30 Cr, 24 with lists: 0.8, moderate; 8 Cr = 16%: watch, materiality 8.
//   B3 Bank 40% of equity (12.8 of 32 Cr) >= 35%, with 5.2 Cr of bank debt: 18.0 Cr = 36% of the book: attention, 28.8.
//   B4 house x 18 Cr = 52.94% of the MF book (cap 20%): attention 0.36 x 0.8 x 100 = 28.8; y 16 Cr: 25.6; manager M1 runs F_A
//     and F_B, 18 of 18 Cr of equity funds: attention, 28.8.
//   B5 largest line F_A 10 Cr = 20% (F_A before F_D by key), five largest 40 Cr = 80%: watch, 10.
//   C3 F_A (20%) 200 bp behind: Rs 20,00,000 a year; S_HDFCB (10%) 300 bp behind: Rs 15,00,000. D1 F_A lags 1Y and 3Y by 200
//     bp: Rs 20,00,000 (attention, 16). Sleeve Equity merges D1 (16), C3 F_A (10), C3 S_HDFCB (5): parent D1.
//   D5 F_D: 22 against max(7, 7.5) = 1,450 bp above: data limited, to confirm.
//   D4 gains 1 + 2 + 1 + 4 + 1 + 1 + 2 + 0 = 12 Cr; the largest (F_D 4) is 33.3%: silent.
//   E1 labelled equity 10 + 8 + 6 + 5 + 3 = 32 Cr (64%); F_C 6 x 60% = 3.6: effective 71.2%, gap 7.2%: watch, 3.6.
//   H2C priced 34 Cr: 10 x 150 + 8 x 120 + 6 x 100 + 10 x 50 = 3,560 Cr-bp = Rs 35,60,000 a year, 104.706 bp of the priced;
//     29.706 bp above 75: 34 Cr x 29.706 bp = Rs 10,10,000 a year (attention); coverage 34 of 40 (PMS no fee): 0.85.
//
// BOOK Q, Rs 40 Cr: Q_G 4 Cr gold ETF (Commodity, TER 50, XIRR 18 v 6.5 against "CRISIL Liquid Fund Index", invested 2);
//   Q_A 9 Cr (C1 4, C2 3, C3 3; house x), Q_B 9 Cr (C4 4, C5 3), Q_C 8 Cr (C6 4), each TER 80, ahead of its benchmark;
//   Q_D 10 Cr debt (I1, I2, I3 10% each, Government of India 70%), TER 40; high grade 96% of credit; MF book 36 Cr, houses
//   w 10, x 9, y 9, z 8 under a 30% cap.
//   D4 gains 2 + 0.5 + 0.5 + 0.4 + 0.4 = 3.8; the gold ETF gives 52.63%: fires, its benchmark does not fit, and D5 flags it,
//     so D4 is data limited (to confirm). Positives: B1 (largest I1 1.0 Cr = 2.5% < 10%; materiality 26 x 0.4 / 40 x 100 =
//     26), B3 (IT 30% < 35%; 26), B4 (w 27.78% < 30%; 36), F1 (largest issuer 10% < 15%, high grade 96%; 10), H2C (2,680
//     Cr-bp / 40 = 67 bp < 75; 40), D1P (no laggard, 0 of 36 Cr with returns; 36). Page 1 positives (five; the return
//     positive first): H2C, B4, D1P, B1, B3. B5 Q_D 25%: attention, 20.

import { describe, test } from 'node:test';
import { breachesLimit } from '../../../app/src/insights/select.ts';
import assert from 'node:assert/strict';
import { book, type FundSpec } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { bookP, bookQ, FA, FB, FC, FD, PMS, QA, QB, QC, QD, QG } from '../../helpers/insight-book-p.ts';
import { runTests, type InsightFinding, type TestResult } from '../../../app/src/insights/finding.ts';
import { ALL_CIO_TESTS, CIO_TESTS, PART1_TESTS, PART2_TESTS } from '../../../app/src/insights/tests/index.ts';
import { selectAll } from '../../../app/src/insights/select.ts';
import { runAllInsights } from '../../../app/src/insights/run-all.ts';
import type { B1Figures, B1PositiveFigures } from '../../../app/src/insights/tests/cio-b1.ts';
import type { B3Figures } from '../../../app/src/insights/tests/cio-b3.ts';
import type { B4HouseFigures, B4ManagerFigures, B4PositiveFigures } from '../../../app/src/insights/tests/cio-b4.ts';
import type { B5Figures } from '../../../app/src/insights/tests/cio-b5.ts';
import type { C2Figures } from '../../../app/src/insights/tests/cio-c2.ts';
import type { C3Figures } from '../../../app/src/insights/tests/cio-c3.ts';
import type { D1PFigures } from '../../../app/src/insights/tests/cio-d1p.ts';
import type { D4Figures } from '../../../app/src/insights/tests/cio-d4.ts';
import type { D5Figures } from '../../../app/src/insights/tests/cio-d5.ts';
import type { E1Figures } from '../../../app/src/insights/tests/cio-e1.ts';
import type { F1Figures, F1PositiveFigures } from '../../../app/src/insights/tests/cio-f1.ts';
import type { H2CFigures } from '../../../app/src/insights/tests/cio-h2c.ts';
import type { X3Figures } from '../../../app/src/insights/tests/cio-x3.ts';

const near = (a: number, b: number, tol = 1e-6): void => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

const findingsOf = (rs: readonly TestResult[], id: string): InsightFinding[] => rs.flatMap((r) => (r.kind === 'fired' && r.testId === id ? r.findings : []));
const resultOf = (rs: readonly TestResult[], id: string): TestResult => rs.find((r) => r.testId === id)!;
const P = runTests(PART2_TESTS, bookP());
const Q = runTests(PART2_TESTS, bookQ());

describe('CIO-B1 one company through several wrappers (book P)', () => {
  const fs = findingsOf(P, 'CIO-B1');
  test('HDFCB 10.14 Cr: 5 direct, 1.94 through three funds, 3.2 of its debt; 5 lines; 20.28%; attention (21.7% of equity, above 10%), 16.224; class moderate (0.8421)', () => {
    const x = fs.find((f) => (f.figures as B1Figures).company.key === 'HDFCB')!;
    const fig = x.figures as B1Figures;
    near(fig.totalCr, 10.14); near(fig.directCr, 5); near(fig.viaFundsCr, 1.94); near(fig.viaDebtCr, 3.2);
    assert.equal(fig.lines, 5); assert.equal(fig.fundsHolding, 3); near(fig.shareOfBook, 0.2028); near(fig.notLookedThroughCr, 6);
    // round 2 (was watch, 10.14): its shares are 6.94 of the 32 Cr of equity looked through, 21.7%, above the 10% limit
    near(fig.pctOfEquity, 21.6875, 1e-3); assert.equal(fig.aboveLimit, true);
    assert.equal(x.severity, 'attention'); near(x.materiality, 16.224); assert.equal(x.evidenceClass, 'moderate'); near(x.coverage, 32 / 38);
    assert.equal(x.guards[0]!.code, 'not-looked-through');
  });
  test('ACME 6.0 Cr (12%) and TCS 3.4 Cr (6.8%) too; INFY 0.8 Cr (1.6%) is under 2%; no positive above the stock limit', () => {
    assert.deepEqual(fs.map((f) => [(f.figures as B1Figures).company.key, (f.figures as B1Figures).totalCr]), [['HDFCB', 10.14], ['ACME', 6], ['TCS', 3.4]]);
    assert.ok(fs.every((f) => f.severity !== 'positive'));
  });
  test('without the part-2 detail: not evaluated, naming it (never a zero)', () => {
    const r = runTests(PART2_TESTS, book([FA]));
    for (const id of ['CIO-B1', 'CIO-B3', 'CIO-B4', 'CIO-C2', 'CIO-C3', 'CIO-D4', 'CIO-D5', 'CIO-E1', 'CIO-F1', 'CIO-H2C']) {
      const x = resultOf(r, id);
      assert.equal(x.kind, 'not-evaluated', id);
      assert.match(x.kind === 'not-evaluated' ? x.reason : '', /detail/, id);
    }
  });
});

describe('CIO-F1 one issuer across debt funds and direct bonds (book P)', () => {
  test('debt 14.4 Cr; ACME 41.667% (2 direct + 4 through a fund); HDFCB 22.222%; sovereign 4.72 apart; limit 15', () => {
    const fs = findingsOf(P, 'CIO-F1');
    assert.deepEqual(fs.map((f) => (f.figures as F1Figures).issuer.key), ['ACME', 'HDFCB']);
    const a = fs[0]!.figures as F1Figures;
    near(a.debtCr, 14.4); near(a.pctOfDebt, 41.6666666667); near(a.directCr, 2); near(a.viaFundsCr, 4); near(a.sovereignCr, 4.72); assert.equal(a.limitPct, 15);
    near((fs[1]!.figures as F1Figures).pctOfDebt, 22.2222222222);
  });
});

describe('CIO-C2 direct shares held through funds (book P)', () => {
  test('8 Cr direct, all in fund companies (100%); largest HDFCB 5 direct and 1.94 through 3 funds; coverage 0.8: moderate, watch 8', () => {
    const [f] = findingsOf(P, 'CIO-C2');
    const x = f!.figures as C2Figures;
    near(x.directCr, 8); near(x.overlappedCr, 8); near(x.shareOfDirect, 1); assert.equal(x.largest!.key, 'HDFCB'); near(x.largest!.viaFundsCr, 1.94); assert.equal(x.largest!.funds, 3);
    near(x.fundsCoverage, 0.8); assert.equal(f!.evidenceClass, 'moderate'); assert.equal(f!.severity, 'watch'); near(f!.materiality, 8);
  });
  test('book Q holds no share: not evaluated, not applicable', () => {
    const r = resultOf(Q, 'CIO-C2');
    assert.ok(r.kind === 'not-evaluated' && r.missing[0]!.status === 'NOT APPLICABLE');
  });
});

describe('CIO-B3 sector dependence, debt included', () => {
  test('book P: Bank 40% of equity with 5.2 Cr of bank debt: 18.0 Cr, 36%: attention 28.8, moderate', () => {
    const [f] = findingsOf(P, 'CIO-B3');
    const x = f!.figures as B3Figures;
    assert.equal(x.sector, 'Bank'); near(x.totalCr, 18); near(x.shareOfBook, 0.36); assert.equal(x.limitPct, 35);
    assert.equal(f!.severity, 'attention'); near(f!.materiality, 28.8); assert.equal(f!.evidenceClass, 'moderate');
  });
  test('book Q: IT 30% < 35%: a positive with the figure, 26', () => {
    const [f] = findingsOf(Q, 'CIO-B3');
    assert.equal(f!.severity, 'positive'); assert.equal((f!.figures as B3Figures).pctOfEquity, 30); near(f!.materiality, 26);
  });
});

describe('CIO-B4 fund houses and managers', () => {
  test('book P: houses x (52.94%) and y over the 20% cap, one finding; manager M1 on 18 of 18 Cr of equity funds', () => {
    const fs = findingsOf(P, 'CIO-B4');
    const houses = fs.filter((f) => (f.figures as { kind: string }).kind === 'house');
    // W-223 (D264 a): the two houses above the cap are one finding, x first, on their Rs 34 Cr together (18 + 16)
    assert.deepEqual(houses.map((f) => [(f.figures as B4HouseFigures).over.map((h) => h.house), f.materiality]), [[['x', 'y'], 54.4]]);
    const m = fs.find((f) => (f.figures as { kind: string }).kind === 'manager')!;
    const x = m.figures as B4ManagerFigures;
    assert.equal(x.funds, 2); near(x.shareOfEquityFunds, 1); assert.equal(m.guards[0]!.code, 'manager-not-lead'); near(m.materiality, 28.8);
  });
  // W-205 (review item 4): one cap, the profile's single-AMC row (Balanced 0-25%), never the overlap section's 30% here
  test('book Q: house w 27.78% is above the profile\'s 25% single-AMC limit (the AMC section\'s 30% cap is not read)', () => {
    const [f] = findingsOf(Q, 'CIO-B4');
    const x = f!.figures as B4HouseFigures;
    assert.equal(x.kind, 'house'); assert.equal(x.house, 'w'); assert.equal(x.pctOfMfBook, 27.78); assert.equal(x.capPct, 25);
    assert.notEqual(f!.severity, 'positive');
  });
});

describe('CIO-B5 single-line and top-N concentration', () => {
  test('book P: F_A 20% (before F_D by key), five largest 80%: watch on the 10 Cr line, 10', () => {
    const [f] = findingsOf(P, 'CIO-B5');
    const x = f!.figures as B5Figures;
    near(x.top1Pct, 20); near(x.top5Pct, 80); assert.equal(x.largest.key, 'F_A'); assert.deepEqual(f!.subjects, ['F_A']); near(f!.materiality, 10);
  });
  test('20 equal lines: 5% and 25%: a positive; a liquid fund at the top is noted and not read as a risk', () => {
    const specs: FundSpec[] = Array.from({ length: 20 }, (_, i) => ({ key: `E${String(i).padStart(2, '0')}`, cr: 1 }));
    const [pos] = findingsOf(runTests(PART2_TESTS, book(specs)), 'CIO-B5');
    assert.equal(pos!.severity, 'positive'); near((pos!.figures as B5Figures).top5Pct, 25);
    const liquid: FundSpec = { key: 'L Liquid', cr: 8, cls: 'Debt', cat: 'Liquid Fund' };
    const [f] = findingsOf(runTests(PART2_TESTS, book([liquid, ...specs.slice(0, 16)])), 'CIO-B5');
    const x = f!.figures as B5Figures;
    assert.equal(x.liquidAtTop, true); near(x.top1Pct, 33.3333333333); assert.equal(f!.guards[0]!.code, 'liquid-at-top');
    // without the liquid line the five largest are 5 of 24 Cr = 20.83%: under both floors, so a positive
    assert.equal(f!.severity, 'positive');
  });
});

describe('CIO-C3, CIO-D1 and the sleeve merge (book P)', () => {
  test('F_A 200 bp behind: Rs 20,00,000 a year; S_HDFCB 300 bp: Rs 15,00,000; F_D (ahead) is not called behind', () => {
    const fs = findingsOf(P, 'CIO-C3');
    assert.deepEqual(fs.map((f) => [(f.figures as C3Figures).line.key, (f.figures as C3Figures).minGapBp, (f.figures as C3Figures).rupeesPerYear]),
      [['F_A', 200, 2_000_000], ['holding:S_HDFCB', 300, 1_500_000]]);
  });
  // W-205 (sentences): a share held directly (S_HDFCB) is no fund of the sleeve: its C3 stands alone, never in a fund item
  test('the Equity sleeve: D1 (16) and C3 F_A (10) become one finding with D1 as parent, attention; C3 S_HDFCB (5) stands alone', () => {
    const sel = selectAll(runTests(ALL_CIO_TESTS, bookP()));
    const m = sel.ranked.find((f) => f.testId === 'CIO-D1' && f.children)!;
    assert.deepEqual(m.children!.map((c) => [c.testId, c.materiality]), [['CIO-D1', 16], ['CIO-C3', 10]]);
    assert.ok([...sel.ranked, ...sel.supporting].some((f) => f.testId === 'CIO-C3' && f.subjects.includes('holding:S_HDFCB') && !f.children));
    assert.equal(m.severity, 'attention'); assert.equal(m.materiality, 16);
  });
});

describe('CIO-D5 return data, and the downgrade it makes', () => {
  test('book P: F_D 22% against max(7, 7.5): 1,450 bp above, data limited, to confirm', () => {
    const [f] = findingsOf(P, 'CIO-D5');
    const x = f!.figures as D5Figures;
    assert.equal(x.code, 'debt-above-yield'); assert.equal(x.issues[0]!.excessBp, 1450); assert.equal(x.issues[0]!.referencePct, 7.5);
    assert.equal(f!.evidenceClass, 'data-limited');
    assert.ok(selectAll(P).toConfirm.some((t) => t.testId === 'CIO-D5'));
  });
  test('book Q: the gold ETF against a liquid index is a mismatch; D4 resting on it is data limited', () => {
    const [d5] = findingsOf(Q, 'CIO-D5');
    assert.equal((d5!.figures as D5Figures).code, 'benchmark-mismatch'); assert.deepEqual(d5!.subjects, ['Q_G#1']);
    const [d4] = findingsOf(Q, 'CIO-D4');
    const x = d4!.figures as D4Figures;
    near(x.totalGainCr, 3.8); near(x.top.gainShare, 2 / 3.8); assert.equal(x.top.key, 'Q_G'); assert.equal(x.benchmarkFit, 'mismatch');
    near(x.restGainCr, 1.8); near(x.restInvestedCr, 34.2); near(x.restGainOnInvested!, 1.8 / 34.2);
    assert.equal(d4!.evidenceClass, 'data-limited'); assert.equal(d4!.guards.at(-1)!.code, 'return-data-to-confirm');
  });
  test('book P: the largest gain is 33.3% of 12 Cr: D4 silent', () => {
    assert.equal(resultOf(P, 'CIO-D4').kind, 'silent');
  });
});

describe('CIO-E1 effective equity (book P)', () => {
  test('labelled 32 Cr (64%) + 6 x 60% = 3.6: 71.2%, gap 7.2%: watch 3.6, high; book Q has no hybrid: silent', () => {
    const [f] = findingsOf(P, 'CIO-E1');
    const x = f!.figures as E1Figures;
    near(x.labelledCr, 32); near(x.hybridEquityNetCr, 3.6); near(x.effectivePct, 71.2); near(x.gapPct, 7.2);
    assert.equal(f!.severity, 'watch'); near(f!.materiality, 3.6); assert.equal(f!.evidenceClass, 'high');
    assert.equal(resultOf(Q, 'CIO-E1').kind, 'silent');
  });
});

describe('CIO-H2C cost against the profile ceiling', () => {
  // W-201 (review item 1): on the IPS row's base, the book (50 Cr) less the PMS with no fee on file (6 Cr) = 44 Cr, the
  // shares and the bond at no fund fee: 3,560 Cr-bp / 44 = 80.909 bp, 5.909 above 75, 44 Cr x 5.909 bp = Rs 2,60,000 a year
  // (3,560,000 - 44 Cr x 75 bp = 3,560,000 - 3,300,000); under Rs 10 lakh and 10 bp of the book: watch (was 29.706 bp,
  // Rs 10,10,000, attention)
  test('book P: 80.909 bp on the 44 Cr base (50 less 6 no fee), 5.909 above 75: Rs 2,60,000 a year, watch, moderate (0.85)', () => {
    const [f] = findingsOf(P, 'CIO-H2C');
    const x = f!.figures as H2CFigures;
    near(x.rupeesPerYear, 3_560_000); near(x.bpsOfPriced, 3560 / 34); assert.equal(x.baseCr, 44); assert.equal(x.noFeeOnFileCr, 6);
    near(x.bpsOfBook, 3560 / 44); near(x.overBp, 3560 / 44 - 75); near(x.rupeesOverPerYear, 260_000, 1e-3);
    // W-205 (review item 12): under Rs 10 lakh and 10 bp of the book it is supporting, never under Needs attention
    assert.equal(f!.severity, 'watch'); assert.equal(f!.material, false); assert.equal(f!.evidenceClass, 'moderate'); near(f!.coverage, 0.85);
  });
  test('book Q: 67 bp inside 75: a positive; no profile: not evaluated', () => {
    const [f] = findingsOf(Q, 'CIO-H2C');
    assert.equal(f!.severity, 'positive'); near((f!.figures as H2CFigures).bpsOfPriced, 67);
    const noProfile = withDetail(book([QA]), { profile: null });
    assert.equal(resultOf(runTests(PART2_TESTS, noProfile), 'CIO-H2C').kind, 'not-evaluated');
  });
});

describe('positives: the same evidence, never a default', () => {
  test('book Q: B1 (largest I1 2.5% < 10%), F1 (high grade 96%, largest 10%), D1P (no laggard of 36 Cr)', () => {
    const b1 = findingsOf(Q, 'CIO-B1')[0]!;
    // W-201 (review item 5): read on the equity looked through (26 Cr): the largest company's shares are C1, 4% of Q_A's 9 Cr
    // = 0.36 Cr (C4 ties at 0.36 and sorts after), 1.385% of the equity (was I1, a debt issuer, 2.5% of the book)
    assert.equal(b1.severity, 'positive'); assert.equal((b1.figures as B1PositiveFigures).largest!.key, 'C1'); near((b1.figures as B1PositiveFigures).largest!.pctOfEquity, 1.384615385, 1e-6);
    assert.equal((b1.figures as B1PositiveFigures).equityCr, 26);
    const f1 = findingsOf(Q, 'CIO-F1')[0]!;
    assert.equal(f1.severity, 'positive'); near((f1.figures as F1PositiveFigures).largest!.pctOfDebt, 10); near(f1.materiality, 10);
    const d1p = findingsOf(Q, 'CIO-D1P')[0]!;
    assert.deepEqual([(d1p.figures as D1PFigures).laggardsCr, (d1p.figures as D1PFigures).fundsWithReturnsCr], [0, 36]); near(d1p.materiality, 36);
  });
  test('book P: laggards are 100% of the fund money with returns: no D1P positive; no returns: not evaluated', () => {
    assert.equal(resultOf(P, 'CIO-D1P').kind, 'silent');
    assert.equal(resultOf(runTests(PART2_TESTS, book([FC])), 'CIO-D1P').kind, 'not-evaluated');
  });
});

describe('CIO-X3 the basis (book P)', () => {
  test('PMS 6 Cr not looked through; no fee on file 6; no XIRR 2 (the bond); equity coverage 0.8421; supporting only', () => {
    const [f] = findingsOf(P, 'CIO-X3');
    const x = f!.figures as X3Figures;
    assert.equal(x.notLookedThroughCr, 6); assert.equal(x.noFeeOnFileCr, 6); assert.equal(x.unpricedCr, 0); assert.equal(x.noXirrCr, 2); near(x.equityCoverage!, 32 / 38);
    assert.equal(f!.material, false);
    assert.deepEqual(x.notGiven.map((g) => g.fact), ['detail.sleeveReturns']);
  });
});

describe('page 1 (FRAMEWORK b.7)', () => {
  test('book P: the company merges (HDFCB: B1, C2, F1; ACME: B1, F1) and at most two of one family', () => {
    const run = runAllInsights(bookP());
    const sel = run.selection;
    const hd = sel.ranked.find((f) => f.id.includes('+company:HDFCB'))!;
    assert.deepEqual(hd.children!.map((c) => c.testId), ['CIO-B1', 'CIO-C2', 'CIO-F1']);
    const ac = sel.ranked.find((f) => f.id.includes('+company:ACME'))!;
    assert.deepEqual(ac.children!.map((c) => c.testId), ['CIO-B1', 'CIO-F1']);
    const p1 = run.page1!;
    // W-205 (review item 1): the family cap applies after the breaches are seated
    const fam = new Map<string, number>();
    for (const a of p1.attention) if (!breachesLimit(sel.ranked.find((f) => f.id === a.findingId)!)) fam.set(a.family, (fam.get(a.family) ?? 0) + 1);
    assert.ok([...fam.values()].every((n) => n <= 2));
    assert.ok(p1.attention.length <= 6);
    // ranked: H1 54.4 and H2C merge (one cost observation, both cost: it ranks by them, 54.4), B3 28.8, B4 house x 28.8,
    // B4 house y 25.6 (a third concentration item: left out), D1 merged with the two C3 lines 16, X1 16, the HDFCB company
    // 10.14 (a third concentration item: left out), D2 10. W-201: the B4 manager finding is supporting only (D237.2; it was
    // the third item at 28.8); the items are chosen by materiality and printed by group (D237.1): risk and concentration,
    // then return, then cost last
    // W-201 round 2: X1 and D2 speak of F_A, the laggard of the D1 item, and fold into it (sentence 11; their places go to
    // the next finding, E1); D240 puts the priced cost (Rs 21.2 lakh a year) before the priced D1 (Rs 20.0 lakh)
    // W-205 (review item 1, D243.4): six breached rows seat first (sector, two houses above the profile's 25%, the HDFCB and
    // ACME companies, F_A above the single-scheme limit); the cost (Rs 2.6 lakh over, under the D236.4 floor) is supporting
    // and D1 (a non-breach) stays ranked below them
    // W-205 round 2 (D246 N2): by the rupees beyond each limit: house x Rs 9.5 Cr, house y Rs 7.5 Cr, F_A Rs 5.0 Cr, the
    // companies, the sector (was B3, B4, B4, B1, B5, B1)
    // W-223 (D264 a): the two houses are one item (Rs 9.5 Cr + Rs 7.5 Cr beyond the cap); the place it frees goes to the
    // TCS company (above the single-stock limit)
    assert.deepEqual(p1.attention.map((a) => a.testId), ['CIO-B4', 'CIO-B5', 'CIO-B1', 'CIO-B1', 'CIO-B3', 'CIO-B1']);
    assert.ok(p1.attention.every((a) => breachesLimit(sel.ranked.find((f) => f.id === a.findingId)!)));
    assert.equal((p1.attention[0]!.figures as { kind: string }).kind, 'house');
    assert.ok(run.selection.supporting.some((f) => f.testId === 'CIO-B4' && (f.figures as { kind: string }).kind === 'manager'));
    assert.ok(sel.ranked.some((f) => f.testId === 'CIO-D1' && f.children?.length === 2), 'the merged Equity sleeve: D1 and the F_A C3 line');
    // the overall view opens on the first attention item (the sector above its limit), then the next that needs attention:
    // the fund house; the cost, 6 bp above its ceiling, is barely above it and stays out (D240, the Moderator's 6)
    // W-223 (D264 a): the houses are item 1; the next item whose severity is attention is the HDFCB company (F_A and ACME
    // before it are of a lower severity)
    const sevOf = (id: string): string => sel.ranked.find((f) => f.id === id)!.severity;
    assert.deepEqual(p1.overall.restsOn, [p1.attention[0]!, p1.attention.find((a, i) => i > 0 && sevOf(a.findingId) === 'attention')!].map((a) => a.findingId));
    assert.match(p1.overall.restsOn[1]!, /\+company:HDFCB:/);
    assert.ok(p1.toConfirm.some((t) => t.testId === 'CIO-D5'));
    assert.ok(p1.neutral.some((n) => n.family === 'same-job'));
  });
  test('book Q: five positives, the return positive among them: H2C, B4, D1P, B1, B3 (F1 sixth, dropped)', () => {
    const p1 = runAllInsights(bookQ()).page1!;
    // W-205 (review item 4): house w (27.78%) is above the profile's 25% limit, so B4 is no positive; D2 takes its place
    assert.deepEqual(p1.positives.map((p) => p.testId), ['CIO-H2C', 'CIO-D1P', 'CIO-B1', 'CIO-B3', 'CIO-D2']);
    assert.deepEqual(p1.toConfirm.map((t) => t.testId), ['CIO-D4', 'CIO-D5']);
    assert.ok(p1.attention.some((a) => a.testId === 'CIO-B5'));
    assert.ok(p1.attention.every((a) => a.severity !== 'positive'));
  });
  test('the basis page: X3\'s figures, what is to confirm and what could not be evaluated', () => {
    const b = runAllInsights(bookQ()).basis;
    assert.equal(b.basis!.notLookedThroughCr, 4);
    assert.deepEqual(b.toConfirm.map((t) => t.testId), ['CIO-D4', 'CIO-D5']);
    assert.ok(b.notEvaluated.some((n) => n.testId === 'CIO-C2'));
  });
});

describe('determinism and part 1', () => {
  test('the same book twice: byte-equal JSON', () => {
    assert.equal(JSON.stringify(runAllInsights(bookP())), JSON.stringify(runAllInsights(bookP())));
  });
  // W-201 (A): CIO_TESTS is the one list of every test; part 1's own list is PART1_TESTS
  test('part 1\'s list is unchanged as PART1_TESTS; CIO_TESTS holds parts 1 and 2', () => {
    assert.deepEqual(PART1_TESTS.map((t) => t.id), ['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4', 'CIO-A5', 'CIO-A7', 'CIO-D1', 'CIO-D2', 'CIO-H1', 'CIO-H2', 'CIO-X1']);
    assert.deepEqual(CIO_TESTS.map((t) => t.id), [...PART1_TESTS, ...PART2_TESTS].map((t) => t.id));
  });
});
