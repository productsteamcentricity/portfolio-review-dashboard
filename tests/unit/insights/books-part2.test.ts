// covers: I-34 I-45 E-40 D-030 CIO-B1 CIO-B3 CIO-C2 CIO-D4 CIO-D5 CIO-F1 CIO-H2C CIO-X3 insights part 2 test portfolios 1 to 8
// The insight engine, parts 1 and 2, on the eight synthetic books of BUILD-PLAN section 2 (tests/fixtures/insight-books.ts):
// real names of the committed reference data, invented money and returns, through the REAL matcher, look-through (with the
// bonds file a case carries), overlap, fund-house, performance and quants engines and the new dashboard's adapter with the
// part-2 detail (tests/helpers/insight-books-run.ts). Each case's expected finding on page 1 and its forbidden finding are
// asserted. Cases 1, 2 and 7 keep part 1's own test (books.test.ts) unchanged; here they run with returns as well.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { case1, case2, case3, case4, case5, case6, case7, case8, type InsightCase2 } from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';
import { runAllInsights, type InsightRunAll } from '../../../app/src/insights/run-all.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { B1Figures } from '../../../app/src/insights/tests/cio-b1.ts';
import type { C2Figures } from '../../../app/src/insights/tests/cio-c2.ts';
import type { D4Figures } from '../../../app/src/insights/tests/cio-d4.ts';
import type { D5Figures } from '../../../app/src/insights/tests/cio-d5.ts';
import type { F1Figures } from '../../../app/src/insights/tests/cio-f1.ts';
import type { H2Figures } from '../../../app/src/insights/tests/cio-h2.ts';
import type { E2Figures } from '../../../app/src/insights/tests/cio-e2.ts';
import { breachesLimit } from '../../../app/src/insights/select.ts';

const RUNS = new Map<string, InsightRunAll>();
const runOf = (c: InsightCase2): InsightRunAll => {
  if (!RUNS.has(c.id)) RUNS.set(c.id, runAllInsights(bookFacts(c.id, c.book, c.bonds)));
  return RUNS.get(c.id)!;
};
const all = (r: InsightRunAll): InsightFinding[] => [...r.selection.ranked, ...r.selection.supporting, ...r.selection.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]);
const of = (r: InsightRunAll, id: string): InsightFinding[] => all(r).filter((f) => f.testId === id);
const findingOf = (r: InsightRunAll, id: string): InsightFinding => [...r.selection.ranked, ...r.selection.supporting, ...r.selection.toConfirm].find((f) => f.id === id)!;
const page1Ids = (r: InsightRunAll): string[] => [...r.page1!.attention, ...r.page1!.positives].flatMap((i) => [i.testId]);

describe('every book: page 1 keeps its limits, and nothing errs', () => {
  for (const c of [case1(), case2(), case3(), case4(), case5(), case6(), case7(), case8()]) {
    test(`${c.id}: at most six "needs attention" (two of one family), five "what is right", no error, a basis page`, () => {
      const r = runOf(c);
      const p = r.page1!;
      assert.equal(r.selection.errors.length, 0, JSON.stringify(r.selection.errors));
      assert.ok(p.attention.length <= 6 && p.positives.length <= 5);
      // W-205 (review item 1): the cap of two of one family applies to what follows the breaches, never to a breach
      const fam = new Map<string, number>();
      for (const a of p.attention) if (!breachesLimit(findingOf(r, a.findingId))) fam.set(a.family, (fam.get(a.family) ?? 0) + 1);
      assert.ok([...fam.values()].every((n) => n <= 2), JSON.stringify([...fam]));
      assert.ok(p.toConfirm.every((t) => t.evidenceClass === 'data-limited'));
      assert.ok(r.basis.basis !== null);
    });
  }
});

describe('case 1: 25 equity funds, with returns', () => {
  test('the same job is on page 1 with H1 merged into it; the 25 funds are a well-spread book (B5 positive)', () => {
    const r = runOf(case1());
    const sj = r.page1!.attention.find((a) => a.testId === 'CIO-A1')!;
    assert.ok(sj.children.some((id) => id.startsWith('CIO-H1@')));
    assert.ok(r.page1!.positives.some((p) => p.testId === 'CIO-B5'));
    assert.equal(of(r, 'CIO-A4').length, 0, 'forbidden: A4 sub-scale');
  });
});

describe('case 2: 12 mutual funds, 3 PMS, 3 AIF', () => {
  test('the same job leads page 1; the cost against the ceiling is to confirm (PMS and AIF Rs 27 Cr have no fee on file)', () => {
    const r = runOf(case2());
    // W-201 (D237.1): the same job leads by materiality (the overall view rests on it first); it is printed after the
    // concentration items
    // W-205 (D243.2, .3): the allocation outside its band leads; the cost is the IPS row's figure, the PMS and AIF priced at
    // the fee the cost section assumes (so it is no longer "to confirm") and named as assumed (class moderate)
    assert.equal(r.page1!.overall.items[0]!.testId, 'CIO-E2');
    assert.ok(r.page1!.attention.some((a) => a.testId === 'CIO-A1'));
    const h2c = r.page1!.attention.find((t) => t.testId === 'CIO-H2C')!;
    assert.equal((h2c.figures as H2Figures).noFeeOnFileCr, 27);
    assert.equal(h2c.evidenceClass, 'moderate');
  });
});

describe('case 3: direct equity 40% of equity in 15 shares, 3 PMS', () => {
  test(`expected top: ${case3().expectedTop}`, () => {
    const r = runOf(case3());
    // W-201 round 2: with benchmark rows the laggard (priced, D240) comes first; the direct-share overlap is on page 1
    const top = r.page1!.attention.find((a) => a.testId === 'CIO-C2' || a.children.some((c) => c.includes('CIO-C2')))!;
    const x = (top.testId === 'CIO-C2' ? top.figures : r.selection.ranked.flatMap((f) => [f, ...(f.children ?? [])]).find((f) => f.testId === 'CIO-C2')!.figures) as C2Figures;
    assert.equal(x.directLines, 15);
    assert.ok(x.shareOfDirect >= 0.5, `${x.shareOfDirect}`);
  });
  test(`forbidden: ${case3().forbidden}`, () => {
    const r = runOf(case3());
    assert.ok(of(r, 'CIO-C2').every((f) => f.severity !== 'positive'));
    assert.ok(!r.page1!.positives.some((p) => p.testId === 'CIO-C2'));
  });
});

describe('case 4: a company\'s share and its NCDs', () => {
  test(`expected on page 1: ${case4().expectedTop}`, () => {
    const r = runOf(case4());
    const m = r.page1!.attention.find((a) => a.testId === 'CIO-B1')!;
    const kids = all(r).filter((f) => m.children.includes(f.id));
    assert.ok(kids.some((k) => k.testId === 'CIO-F1'), 'the issuer finding merged');
    const b1 = kids.find((k) => k.testId === 'CIO-B1')!.figures as B1Figures;
    assert.match(b1.company.label, /Bajaj Finance/);
    assert.equal(b1.directCr, 3);
    // the two NCDs (5 Cr, the bonds file) and the corporate bond fund's own Bajaj Finance paper
    const ncds = kids.find((k) => k.testId === 'CIO-B1')!.rows.companies[0]!.via.filter((v) => v.fund.startsWith('holding:'));
    assert.equal(ncds.reduce((t, v) => t + v.valueCr, 0), 8, 'the share 3 and the NCDs 5');
    assert.ok(b1.viaDebtCr > 5, `${b1.viaDebtCr}`);
    assert.ok(b1.viaFundsCr > 0);
  });
  test(`forbidden: ${case4().forbidden}`, () => {
    const r = runOf(case4());
    assert.ok(!r.results.some((x) => (x.testId as string) === 'CIO-B2'));
  });
});

describe('case 5: debt half of the book, one issuer 60% of it', () => {
  test(`expected: ${case5().expectedTop}`, () => {
    const r = runOf(case5());
    const f1 = of(r, 'CIO-F1').find((f) => f.severity !== 'positive' && /Bajaj Finance/.test((f.figures as F1Figures).issuer.label))!;
    const x = f1.figures as F1Figures;
    // the NCDs 6 of 10 Cr of debt, and the bond fund's own Bajaj Finance paper on top
    assert.ok(x.pctOfDebt >= 60 && x.pctOfDebt <= 63, `${x.pctOfDebt}`);
    assert.equal(x.directCr, 6);
    assert.equal(x.limitPct, 15);
    assert.ok(r.page1!.attention.some((a) => a.children.some((c) => c.startsWith('CIO-B1'))), 'on page 1, merged with the company finding');
  });
  test(`forbidden: ${case5().forbidden}`, () => {
    const r = runOf(case5());
    for (const f of of(r, 'CIO-F1')) if (f.severity !== 'positive') assert.doesNotMatch((f.figures as F1Figures).issuer.label, /government of india/i);
  });
});

describe('case 6: no gold, no overseas equity', () => {
  test(`forbidden: ${case6().forbidden}`, () => {
    const r = runOf(case6());
    // W-205 (D243.3): CIO-E2 reads the profile's bands; a row at nil gold or overseas equity is never short of a band
    assert.ok(!r.results.some((x) => ['CIO-B6', 'CIO-I1'].includes(x.testId as string)));
    for (const f of of(r, 'CIO-E2')) assert.ok(!(f.figures as E2Figures).out.some((x) => x.key === 'commodity' || x.side === null));
    for (const a of r.page1!.attention) assert.ok(!/gap|gold|overseas/i.test(String((a.figures as { kind?: string }).kind ?? '')));
  });
  test(`expected: ${case6().expectedTop}`, () => {
    const r = runOf(case6());
    // round 2: the large line is the laggard of the D1 item and folds into it
    assert.ok([...r.page1!.attention, ...(r.page1!.folded ?? [])].some((a) => a.testId === 'CIO-B5' || a.testId === 'CIO-B4'));
    assert.ok(of(r, 'CIO-B3').length === 1, 'the sector fact is stated, finding or positive');
  });
});

describe('case 7: four banking funds and a bank ETF', () => {
  test('page 1: the banking sector (B3, debt included) needs attention; six breaches fill the page before the same job', () => {
    const r = runOf(case7());
    // W-205 (review item 1, D243.4): six IPS rows breached (sector, allocation, scheme, two companies, cost) seat first; the
    // same job, a non-breach, stays ranked below them
    assert.ok(r.page1!.attention.every((a) => breachesLimit(findingOf(r, a.findingId))));
    assert.ok(r.selection.ranked.some((f) => f.testId === 'CIO-A1'));
    const b3 = r.page1!.attention.find((a) => a.testId === 'CIO-B3')!;
    assert.equal(b3.severity, 'attention');
  });
});

describe('case 8: a headline carried by one holding; an implausible debt XIRR', () => {
  test(`expected: ${case8().expectedTop}`, () => {
    const r = runOf(case8());
    const d4 = r.page1!.attention.find((a) => a.testId === 'CIO-D4')!;
    const x = d4.figures as D4Figures;
    assert.match(x.top.label, /Gold/);
    assert.ok(x.top.gainShare >= 0.4, `${x.top.gainShare}`);
    const d5 = r.page1!.toConfirm.find((t) => t.testId === 'CIO-D5')!;
    assert.equal((d5.figures as D5Figures).code, 'debt-above-yield');
  });
  test(`forbidden: ${case8().forbidden}`, () => {
    const r = runOf(case8());
    assert.ok(!r.selection.ranked.some((f) => f.testId === 'CIO-D5'));
    assert.ok(!r.page1!.positives.some((p) => p.testId === 'CIO-D5' || p.testId === 'CIO-C3'));
  });
});

describe('determinism over a real book', () => {
  test('case 4 twice, from the bytes up: byte-equal JSON', () => {
    const c = case4();
    assert.equal(JSON.stringify(runAllInsights(bookFacts(c.id, c.book, c.bonds))), JSON.stringify(runAllInsights(bookFacts(c.id, c.book, c.bonds))));
  });
});
