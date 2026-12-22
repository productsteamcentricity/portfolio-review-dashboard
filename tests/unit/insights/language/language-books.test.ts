// covers: I-34 I-45 CIO-A1 CIO-A2 CIO-A3 CIO-H1 CIO-H2 insights part 3 language layer test portfolios 1 2 7
// The language layer on part 1's three synthetic books (tests/fixtures/insight-books.ts: real scheme names of the committed
// reference data, invented money, through the real look-through engines and the new dashboard's adapter). The same finding
// type reads differently book to book because the evidence differs; every number is traced; every text is lint-clean.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { case1, case2, case7, type InsightCase } from '../../../fixtures/insight-books.ts';
import { bookBytes } from '../../../fixtures/make-books.ts';
import { committedLookthroughContext, committedRatingMap } from '../../../helpers/lookthrough.ts';
import { committedMatchContext } from '../../../helpers/match-blocks.ts';
import { refdataBlock } from '../../../helpers/legacy-engine.ts';
import { loadSheetJS } from '../../../helpers/sheetjs.ts';
import { isLoaded, loadBaseFile } from '../../../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../../../app/src/engine/match/resolve-holdings.ts';
import { lookthroughForReview } from '../../../../app/src/engine/lookthrough/review-lookthrough.ts';
import type { ErTable } from '../../../../app/src/engine/cost.ts';
import { nextFactsOf } from '../../../../app/src/insights/next-adapter.ts';
import { runInsights, type InsightRun } from '../../../../app/src/insights/index.ts';
import type { InsightFinding } from '../../../../app/src/insights/finding.ts';
import { GUARD_AUDIBLE, lintDeck, lintOpeners, lintSentence, neutralLineOf, page1Items, page2Text } from '../../../../app/src/insights/language/index.ts';
import { sentencesOf, withoutNames } from '../../../../app/src/insights/language/lint.ts';
import { everyRendering, findingNumbers, numbersIn, untraced } from '../../../helpers/insight-language.ts';

const xlsx = loadSheetJS();
const ER = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
const RUNS = new Map<string, InsightRun>();
function runOf(c: InsightCase): InsightRun {
  if (!RUNS.has(c.id)) {
    const loaded = loadBaseFile(bookBytes(xlsx, c.book), `${c.id}.xlsx`, xlsx, { now: () => '2026-12-01T00:00:00.000Z' });
    assert.ok(isLoaded(loaded));
    const holdings = resolveHoldings(loaded.base.holdings, committedMatchContext()).holdings;
    const lt = lookthroughForReview({ clients: loaded.base.clients, distributors: loaded.base.distributors, holdings }, committedLookthroughContext(), { ratingMap: committedRatingMap(), amcCapPct: 20 });
    const scope = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
    RUNS.set(c.id, runInsights(nextFactsOf({ scope, holdings, lookthrough: lt.holdings, asOf: '2026-11-30', erTable: ER, noQuantsWhy: 'the books carry no returns files', noReadingsWhy: 'no Screener pack in the books' })));
  }
  return RUNS.get(c.id)!;
}
const CASES = [case1(), case2(), case7()];
const all = (r: InsightRun): InsightFinding[] => [...r.selection.ranked, ...r.selection.supporting, ...r.selection.toConfirm];

describe('the three books', () => {
  test('the "same job" paragraph differs book to book: three different claims and three different page-2 openings', () => {
    const items = CASES.map((c) => { const r = runOf(c); return { p1: page1Items(r.selection, r.page2, neutralLineOf), p2: page2Text(r.page2!, r.scopeKey) }; });
    const same = items.map((x) => x.p1.attention.find((o) => o.testId === 'CIO-A1')!);
    assert.equal(same.length, 3);
    // W-223 (W-218's probe): the paragraph is the merged same-job finding, and A2, A3 and H1 each have a part in it
    for (const t of ['CIO-A2', 'CIO-A3', 'CIO-H1']) assert.ok(same.some((o) => o.findingIds.some((id) => id.startsWith(`${t}@`))), `${t} is merged into a same-job paragraph`);
    const shape = (s: string, names: readonly string[]): string => withoutNames(s, names).replace(/[\d.,%]+/g, '#');
    const claims = same.map((o) => shape(o.sentences[0]!.text, o.names));
    assert.equal(new Set(claims).size, 3, claims.join(' | '));
    assert.equal(new Set(same.map((o) => o.paragraphs[0])).size, 3);
    assert.equal(new Set(items.map((x) => x.p2.opening)).size, 3);
  });
  test('every number traced; every sentence lint-clean; openers distinct; no sentence repeated across pages 1 and 2', () => {
    for (const c of CASES) {
      const r = runOf(c);
      const p1 = page1Items(r.selection, r.page2, neutralLineOf);
      const obs = [...p1.attention, ...p1.positives, ...p1.toConfirm];
      for (const o of obs) {
        const figs = all(r).filter((f) => o.findingIds.includes(f.id)).flatMap(findingNumbers);
        for (const s of o.sentences) {
          assert.deepEqual(untraced(s.text, o.names, figs), [], `${c.id}: ${s.text}`);
          assert.deepEqual(lintSentence(s.text, { names: o.names }), [], `${c.id}: ${s.text}`);
        }
        for (const f of all(r).filter((x) => o.findingIds.includes(x.id)).flatMap((x) => x.children ?? [x])) {
          if (o.voiced.includes(f.id)) for (const g of f.guards) assert.match(o.paragraphs[0]!, GUARD_AUDIBLE[g.code], `${c.id} ${f.testId} ${g.code}`);
        }
      }
      assert.deepEqual(lintOpeners(obs.map((o) => o.paragraphs[0]!)), [], c.id);
      const t = page2Text(r.page2!, r.scopeKey);
      const p2 = [t.opening, ...Object.values(t.lines).flat()].filter((x): x is string => typeof x === 'string');
      for (const s of p2.flatMap(sentencesOf)) {
        assert.deepEqual(untraced(s, t.names, numbersIn(r.page2)), [], `${c.id}: ${s}`);
        assert.deepEqual(lintSentence(s, { names: t.names }), [], `${c.id}: ${s}`);
      }
      for (const s of p1.neutral) assert.deepEqual(lintSentence(s, { names: t.names }), [], s);
      assert.deepEqual(lintDeck([...obs.map((o) => o.paragraphs[0]!), ...p1.neutral, ...p2]), [], c.id);
      assert.deepEqual(p1.unwritten, []);
    }
  });
  test('every phrasing of the bank rendered on every finding of the three books: lint-clean', () => {
    for (const c of CASES) {
      for (const f of all(runOf(c)).flatMap((x) => [x, ...(x.children ?? [])])) {
        const names = page1Items({ ranked: [f], supporting: [], toConfirm: [], notEvaluated: [], silent: [], errors: [] }).attention[0]?.names ?? [];
        for (const s of everyRendering(f)) assert.deepEqual(lintSentence(s, { names }).map((x) => x.rule), [], `${c.id}: ${s}`);
      }
    }
  });
  test('case 2: the data-limited cost says "to be confirmed" and names the PMS and AIF money with no fee on file', () => {
    const r = runOf(case2());
    const p1 = page1Items(r.selection, r.page2, neutralLineOf);
    const h2 = p1.toConfirm.find((o) => o.testId === 'CIO-H2')!;
    assert.match(h2.paragraphs[0]!, /Rs 27\.00 Cr of PMS and AIF has no fee on file/);
    assert.match(h2.paragraphs[0]!, /to be confirmed/);
  });
  test('the books carry no returns: the quality family is quiet and page 1 prints its neutral line from page 2', () => {
    for (const c of CASES) {
      const r = runOf(c);
      const p1 = page1Items(r.selection, r.page2, neutralLineOf);
      assert.deepEqual(p1.quietFamilies, ['quality']);
      assert.match(p1.neutral[0]!, /^(?:None of the (?:\d+|three|four|five|six|seven|eight|nine)|Neither of the two) equity funds can be read against peers yet/);
    }
  });
});
