// covers: I-34 I-45 E-40 D-030 CIO-A1 CIO-A2 CIO-A3 CIO-A4 CIO-H1 CIO-H2 insights part 1 test portfolios 1 2 7
// The insight engine on the synthetic books of BUILD-PLAN cases 1, 2 and 7 (tests/fixtures/insight-books.ts): real scheme
// names of the committed reference data, invented money, read and resolved as the page does, through the REAL look-through,
// overlap and fund-house engines (engine/lookthrough/review-lookthrough.ts) and the new dashboard's adapter
// (insights/next-adapter.ts) with the committed Expense Ratio file. Each case's expected top finding and forbidden finding
// are asserted; the adapter's copies are checked against the engines' own figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { case1, case2, case7, type InsightCase } from '../../fixtures/insight-books.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { committedLookthroughContext, committedRatingMap } from '../../helpers/lookthrough.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import type { ErTable } from '../../../app/src/engine/cost.ts';
import { nextFactsOf } from '../../../app/src/insights/next-adapter.ts';
import { runInsights, type InsightRun } from '../../../app/src/insights/index.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { A1Figures } from '../../../app/src/insights/tests/cio-a1.ts';
import type { A2Figures } from '../../../app/src/insights/tests/cio-a2.ts';
import type { H2Figures } from '../../../app/src/insights/tests/cio-h2.ts';

const AS_OF = '2026-11-30';
const xlsx = loadSheetJS();
const ER = refdataBlock('MF_ER_TABLE') as unknown as ErTable;

function factsOf(c: InsightCase): { facts: PortfolioFacts; scope: ReturnType<typeof lookthroughForReview>['scopes'][number] } {
  const loaded = loadBaseFile(bookBytes(xlsx, c.book), `${c.id}.xlsx`, xlsx, { now: () => '2026-12-01T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  const holdings = resolveHoldings(loaded.base.holdings, committedMatchContext()).holdings;
  const lt = lookthroughForReview({ clients: loaded.base.clients, distributors: loaded.base.distributors, holdings }, committedLookthroughContext(), { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const scope = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
  const facts = nextFactsOf({ scope, holdings, lookthrough: lt.holdings, asOf: AS_OF, erTable: ER, noQuantsWhy: 'the books carry no returns files', noReadingsWhy: 'no Screener pack in the books' });
  return { facts, scope };
}

const RUNS = new Map<string, { facts: PortfolioFacts; run: InsightRun; scope: ReturnType<typeof factsOf>['scope'] }>();
const runOf = (c: InsightCase) => {
  if (!RUNS.has(c.id)) { const { facts, scope } = factsOf(c); RUNS.set(c.id, { facts, scope, run: runInsights(facts) }); }
  return RUNS.get(c.id)!;
};
const tests = (r: InsightRun, id: string) => [...r.selection.ranked, ...r.selection.supporting, ...r.selection.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]).filter((f) => f.testId === id);

describe('the adapter copies the engines\' figures', () => {
  test('case 1: the book value, every holding, the overlap pairs and the company lists are the engines\' own', () => {
    const { facts, scope } = runOf(case1());
    assert.deepEqual(facts.totalValueCr, scope.basis.cmv);
    assert.equal(facts.holdings.length, 25);
    assert.equal(facts.overlap.kind, 'value');
    assert.equal(facts.overlap.kind === 'value' && facts.overlap.v.length, scope.overlap.pairs.length);
    const fundsWithList = facts.funds.filter((f) => f.companies.kind === 'value').length;
    assert.equal(fundsWithList, scope.overlap.funds.length, 'a fund has a company list exactly when it is in the matrix');
    // every holding resolves to a Regular plan by its name, and each fund has both base ratios of the Expense Ratio file
    assert.ok(facts.holdings.every((h) => h.plan.kind === 'value' && h.plan.v === 'regular'));
    const axis = facts.funds.find((f) => f.label === 'Axis Large Cap Fund-Reg(G)')!;
    assert.deepEqual([axis.ter.regular.kind === 'value' && axis.ter.regular.v, axis.ter.direct.kind === 'value' && axis.ter.direct.v], [132, 61], 'MF_ER_TABLE r 0.0132, d 0.0061');
    assert.equal(axis.perf.kind, 'missing');
    assert.match(axis.perf.kind === 'missing' ? axis.perf.reason : '', /no returns files/);
  });
});

describe('case 1: 25 equity funds, heavy large-cap overlap', () => {
  test(`expected top: ${case1().expectedTop}`, () => {
    const { run } = runOf(case1());
    const top = run.selection.ranked[0]!;
    assert.equal(top.testId, 'CIO-A1');
    assert.deepEqual([...new Set(top.children!.map((c) => c.testId))].sort(), ['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-H1']);
    const a1 = top.children!.find((c) => c.testId === 'CIO-A1')!.figures as A1Figures;
    assert.ok(a1.perCompany >= 2, `positions per company ${a1.perCompany}`);
    assert.equal(a1.equityFunds, 25);
  });
  test(`forbidden: ${case1().forbidden}`, () => {
    const { run } = runOf(case1());
    assert.equal(tests(run, 'CIO-A4').length, 0);
    assert.equal(run.results.find((r) => r.testId === 'CIO-A4')!.kind, 'silent');
    // W-223 (W-218's probe): silent for its own reading of the book (every line is large), not for want of the rule
    assert.match((run.results.find((r) => r.testId === 'CIO-A4') as { reason: string }).reason, /^sub-scale lines hold 0 of the book, under /);
  });
  test('returns are not supplied: D1, D2 and X1 are not evaluated with the reason, never a zero', () => {
    const { run } = runOf(case1());
    for (const id of ['CIO-D1', 'CIO-D2', 'CIO-X1']) {
      const r = run.selection.notEvaluated.find((x) => x.testId === id);
      assert.ok(r, id);
    }
  });
  test('page 2 is a page, with the bands and the common companies', () => {
    const p = runOf(case1()).run.page2!;
    assert.equal(p.mode, 'page');
    assert.equal(p.equityFunds.count, 25, 'the index fund is an equity fund too');
    assert.deepEqual(p.pairBands.map((b) => b.bandPct), [30, 40, 50]);
    assert.ok(p.commonCompanies.length > 0 && p.commonCompanies[0]!.via.length >= 2);
  });
});

describe('case 2: 12 mutual funds, 3 PMS, 3 AIF', () => {
  test(`expected top: ${case2().expectedTop}`, () => {
    const { run } = runOf(case2());
    assert.equal(run.selection.ranked[0]!.testId, 'CIO-A1');
  });
  test(`forbidden: ${case2().forbidden}`, () => {
    const { run, facts } = runOf(case2());
    const [h2] = tests(run, 'CIO-H2');
    const x = h2!.figures as H2Figures;
    const pmsAif = facts.holdings.filter((h) => h.product.kind === 'value' && (h.product.v === 'PMS' || h.product.v === 'AIF'));
    assert.equal(pmsAif.length, 6);
    assert.equal(x.noFeeOnFileCr, 27, 'PMS 6 + 5 + 5 and AIF 4 + 4 + 3');
    assert.equal(h2!.material, false);
  });
});

describe('case 7: four banking funds and a bank ETF', () => {
  test(`expected top: ${case7().expectedTop}`, () => {
    const { run } = runOf(case7());
    const top = run.selection.ranked[0]!;
    assert.equal(top.testId, 'CIO-A1', JSON.stringify(run.selection.ranked.map((f) => [f.testId, f.materiality])));
    const a2 = top.children!.find((c) => c.testId === 'CIO-A2')!;
    // W-201 (review item 12): the bank ETF meets the four active funds only through index-to-active pairs, the same market,
    // never a link: the cluster is the four active banking funds (was all five)
    assert.equal((a2.figures as A2Figures).funds, 4);
  });
  test(`forbidden: ${case7().forbidden}`, () => {
    const { run } = runOf(case7());
    assert.equal(tests(run, 'CIO-A4').length, 0);
  });
});

describe('determinism over a real book', () => {
  test('case 1 twice, from the bytes up: byte-equal JSON', () => {
    const a = runInsights(factsOf(case1()).facts);
    const b = runInsights(factsOf(case1()).facts);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
  });
});
