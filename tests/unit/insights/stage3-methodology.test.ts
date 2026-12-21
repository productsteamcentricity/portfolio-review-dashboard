// covers: E-39 CIO-X3 insights stage 3 data and methodology, priorities
// W-215 (stage 3, pages 15 and 14): the data and methodology record (insights/stage3/methodology.ts) and the discussion
// points (priorities.ts) on the fixture books of tests/fixtures/stage3-books.ts. Methodology: the valuation date, every
// source with its dates (a source with no date named as such), the coverage rows in rupees, the gaps the findings carry,
// each once (a gap named by two tests counts once), heaviest first, and equal to the gaps the findings carry. Priorities:
// the findings merged by subject in select.ts's order, the rupees at stake on the portfolio, what would confirm each; a large
// data-limited item after a smaller well-evidenced one (the ranking rule: "to confirm" only), no advice word, nothing that is
// not a finding.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookLT, bookLQ, PMS_2P2 } from '../../fixtures/stage3-books.ts';
import { runStage3Insights } from '../../../app/src/insights/stage3/run.ts';
import { gapCodesOf, gapsOf, sourcesOf, coverageOf } from '../../../app/src/insights/stage3/methodology.ts';
import { ADVICE_WORDS, prioritiesOf } from '../../../app/src/insights/stage3/priorities.ts';
import { GAP_INPUTS } from '../../../app/src/insights/stage3/defaults.ts';
import { runTests, evidenceClassOf, type CioTest, type CioTestId, type TestResult } from '../../../app/src/insights/finding.ts';
import { draft } from '../../../app/src/insights/draft.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { book } from '../../helpers/insight-facts.ts';
import { carriedGaps, listedGaps } from '../../helpers/stage3-gaps.ts';

const near = (a: number | null, b: number, msg?: string): void => assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} against ${b}`);

const allResults = (f: PortfolioFacts): TestResult[] => [...runAllInsights(f).results, ...runStage2Insights(f), ...runStage3Insights(f).results];

describe('data and methodology: known answers', () => {
  test('book LT: valuation date, the source and its date, the coverage rows in rupees', () => {
    const m = runStage3Insights(bookLT()).methodology;
    assert.equal(m.valuationDate, '2026-11-30');
    const test = m.sources.find((s) => s.source === 'TEST')!;
    assert.deepEqual(test.asOfs, ['2026-11-30']); assert.equal(test.noDate, false);
    assert.ok(test.facts.includes('funds.companies') && test.facts.includes('detail.equity'), test.facts.join(', '));
    const eq = m.coverage.find((c) => c.analysis.startsWith('equity look-through'))!;
    near(eq.baseCr, 36); near(eq.coveredCr, 31); near(eq.notCoveredCr, 5); near(eq.share, 31 / 36);
    const cost = m.coverage.find((c) => c.analysis.startsWith('cost'))!;
    // the three mutual funds (PPFAS 20, the BAF 10, the debt fund 14) in Regular plans, none with a ratio on file
    near(cost.baseCr, 44); near(cost.coveredCr, 0);
    const rat = m.coverage.find((c) => c.analysis.startsWith('ratings'))!;
    assert.equal(rat.baseCr, null); assert.equal(rat.why, 'the facts carry no stage-2 debt quality');
  });
  test('a source with no date says so by name', () => {
    const f = bookLT();
    const g = { ...f, totalValueCr: { kind: 'value' as const, v: 50, unit: 'cr' as const, prov: { sources: ['BASE FILE'], method: 'sum' } } };
    const s = sourcesOf(g).find((x) => x.source === 'BASE FILE')!;
    assert.deepEqual([s.noDate, s.asOfs, s.facts], [true, [], ['totalValueCr']]);
  });
  test('book LT (false conclusion): the PMS not looked through is named by CIO-B1 and page 3 (CIO-B7) and counts once, 5 Cr, not 10', () => {
    const rs = allResults(bookLT());
    const gaps = runStage3Insights(bookLT()).methodology.gaps;
    assert.deepEqual(gapsOf(bookLT(), rs).find((g) => g.code === 'not-looked-through')!.tests, ['CIO-B1'], 'without the page, the finding\'s gap alone');
    const nl = gaps.find((g) => g.code === 'not-looked-through')!;
    assert.deepEqual(nl.subjects, [PMS_2P2]);
    near(nl.rupeesUnreadCr, 5);
    assert.ok(nl.tests.includes('CIO-B1') && nl.tests.includes('CIO-B7' as CioTestId), nl.tests.join(' '));
    // one missing fact named by every stage-2 test is one gap with all its tests
    const s2 = gaps.filter((g) => g.code === 'missing' && g.input === 'stage2');
    assert.equal(s2.length, 1);
    assert.ok(s2[0]!.tests.length >= 5);
    // heaviest first: rupees descending, the unvalued last
    const crs = gaps.map((g) => g.rupeesUnreadCr ?? -1);
    assert.deepEqual(crs, [...crs].sort((a, b) => b - a));
  });
  test('the gaps listed equal the gaps the findings carry (books LT and LQ)', () => {
    for (const f of [bookLT(), bookLQ()]) {
      const rs = allResults(f);
      const run = runStage3Insights(f);
      const listed = listedGaps(run.methodology);
      const carried = carriedGaps(rs, { liquidity: run.liquidity, lookThrough: run.lookThrough });
      assert.deepEqual([...listed.keys()].sort(), [...carried.keys()].sort());
      for (const [k, s] of carried) assert.deepEqual([...listed.get(k)!].sort(), [...s].sort(), k);
      // CIO-E3 fires on book LQ: its unplaced holdings are a gap of their own
      if (f.holdings.length > 8) near(runStage3Insights(f).methodology.gaps.find((g) => g.code === 'liquidity-not-placed')!.rupeesUnreadCr, 3);
    }
  });
  test('coverage of liquidity placed (book LQ): 31 of 34 Cr', () => {
    const r = runStage3Insights(bookLQ());
    const row = r.methodology.coverage.find((c) => c.analysis.startsWith('liquidity'))!;
    near(row.baseCr, 34); near(row.coveredCr, 31);
    assert.ok(coverageOf(bookLQ(), null).find((c) => c.analysis.startsWith('liquidity'))!.why);
  });
});

/** A test that fires one finding of the given value and evidence class (for the ranking rule). */
const fake = (id: string, valueCr: number, coverage: number, subject: string): CioTest => ({
  id: id as CioTestId, version: 1, section: 'risk', family: 'concentration',
  evaluate: (facts) => ({ kind: 'findings', findings: [draft({
    subjects: [subject], valueCr, bookCr: 100, severity: 'attention', material: true, cls: evidenceClassOf({ coverage, asOfs: [facts.asOf], reviewAsOf: facts.asOf }), coverage, figures: { caveats: coverage < 0.6 ? [{ code: 'not-looked-through', subjects: ['Big'], effect: 'noted' }] : [] },
    evidence: [{ metric: `t.${id}`, value: valueCr, unit: 'cr', source: 'engine', asOf: facts.asOf }],
  })] }),
});

describe('priorities: known answers', () => {
  test('a large data-limited item (40 Cr, coverage 50%) comes after a smaller well-evidenced one (8 Cr): the rule sends it to "to confirm" only', () => {
    const f = book([{ key: 'Big', cr: 40 }, { key: 'Small', cr: 8 }, { key: 'Rest', cr: 52 }]);
    const rs = runTests([fake('T-BIG', 40, 0.5, 'Big'), fake('T-SMALL', 8, 0.95, 'Small')], f);
    // materiality: 40 Cr = 0.4 of the book x 0.8 (attention's weight) x 100 = 32 against 8 Cr: 6.4; the data-limited one still comes second
    const p = prioritiesOf(f, rs);
    assert.deepEqual(p.points.map((x) => [x.rank, x.tier, x.subject.key, x.evidenceClass]), [[1, 'confirmed', 'Small', 'high'], [2, 'to-confirm', 'Big', 'data-limited']]);
    assert.ok(p.points[1]!.needed.includes(GAP_INPUTS['not-looked-through']!) && p.points[1]!.needed.some((n) => /coverage 0.5 is under 0.6/.test(n)), p.points[1]!.needed.join(' | '));
    assert.deepEqual(p.points[0]!.needed, []);
    near(p.points[0]!.atStake.subjectCr, 8); assert.equal(p.points[0]!.atStake.base, 'the portfolio'); near(p.points[0]!.atStake.shareOfPortfolio, 0.08);
    assert.deepEqual(p.points[0]!.size, { measure: 'value of the subject', perYear: false, cr: 8, base: 'the portfolio', testId: null });
  });
  test('book LT: CIO-B1 and CIO-C2 on HDFC Bank are one point (CIO-B7 adds nothing: W-225); the Bank sector another; every point is a finding; no advice word', () => {
    const f = bookLT();
    const rs = allResults(f);
    const p = runStage3Insights(f).priorities;
    const hdfc = p.points.find((x) => x.subject.key === 'company:HDFC Bank Ltd.')!;
    assert.deepEqual(hdfc.findings.map((x) => [x.testId, x.stage]).sort(), [['CIO-B1', 1], ['CIO-C2', 1]]);
    assert.deepEqual(hdfc.subject.labels, ['HDFC Bank Ltd.']);
    near(hdfc.atStake.subjectCr, 3.2);
    assert.ok(p.points.some((x) => x.subject.key === 'sector:Bank'));
    const ids = new Set(rs.flatMap((r) => (r.kind === 'fired' ? r.findings.map((x) => x.id) : [])));
    for (const pt of p.points) for (const x of pt.findings) assert.ok(ids.has(x.id), `${x.id} is a finding`);
    assert.equal(ADVICE_WORDS.test(JSON.stringify(p)), false);
    // confirmed points first, in page 1's order (select.ts attentionOrder; W-225)
  });
  test('silent where it should be: a book with nothing material gives no discussion point', () => {
    const f = book([{ key: 'Only', cr: 10, cls: 'Debt', cat: 'Liquid' }]);
    const p = prioritiesOf(f, runTests([], f));
    assert.deepEqual(p.points, []);
  });
  test('the advice lint refuses the words it is for', () => {
    for (const w of ['You should exit', 'consider a switch', 'we recommend', 'sell the fund']) assert.equal(ADVICE_WORDS.test(w), true, w);
    assert.equal(ADVICE_WORDS.test('sold on the exchange; a question for the client'), false);
  });
  test('gapCodesOf reads guards and caveats: every code but a reading note (an unknown code is a gap)', () => {
    assert.deepEqual(gapCodesOf({ guards: [{ code: 'hedged-net', subjects: ['x'] }, { code: 'not-looked-through', subjects: ['y'] }], figures: { caveats: [{ code: 'index-return-not-on-file', subjects: ['z'] }, { code: 'nav-not-on-file', subjects: ['w'] }] } }).map((g) => g.code), ['not-looked-through', 'index-return-not-on-file', 'nav-not-on-file']);
  });
});
