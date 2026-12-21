// covers: E-18 E-39 CIO-B7 CIO-E3 insights stage 3 page texts on the stage 3 fixture books
// W-227: the four stage-3 page texts (pages-stage3.ts) on the stage-3 fixture books (tests/fixtures/stage3-books.ts and book
// AS below; synthetic): lint clean (tests/helpers/stage3-pages-lint.ts); a finding of CIO-B7 or CIO-E3 is the page's item
// under its house heading, with its class marker; what is not a finding is "For information"; page 12 says nothing of the
// client's needs and leaves its defaults to the bucket table's note; page 14's points are questions, or what must be
// confirmed first, never advice; the text is deterministic.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { runStage3Insights } from '../../../app/src/insights/stage3/run.ts';
import { stage3Pages, type Stage3Page } from '../../../app/src/insights/pages-stage3.ts';
import { clausesOf } from '../../../app/src/insights/language/clauses.ts';
import { pageSentences } from '../../../app/src/insights/language/pages-text.ts';
import { POINT_ADVICE, pointPhrasingProblems, POINT_PHRASINGS } from '../../../app/src/insights/language/bank/stage3-points.ts';
import { bookFOF, bookLQ, bookLT, withEquityBlock } from '../../fixtures/stage3-books.ts';
import { book } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { lintMessages, lintStage3Pages } from '../../helpers/stage3-pages-lint.ts';
import { printedGaps } from '../../../app/src/insights/pages-stage3-tables.ts';

// Book AS (as in stage3-review-fixes.test.ts): Parag Parikh 20 Cr (sectors Bank 50, IT 50), Mirae Large Cap 10 Cr (IT 40,
// Bank 30, Other 30), Kotak Short Term 20 Cr of debt. Book 50 Cr; equity 30 Cr: IT 14 (CIO-B3's item), Bank 13 = 43.3% of
// the equity, all through active funds: CIO-B7's finding, 13 Cr.
function bookAS(): PortfolioFacts {
  const PP = 'Parag Parikh Flexi Cap Fund-Reg(G)'; const MI = 'Mirae Asset Large Cap Fund-Reg(G)'; const KS = 'Kotak Short Term Fund(G)';
  const f = book([{ key: PP, cr: 20, cat: 'Flexi Cap Fund', companies: [['HDFC Bank Ltd.', 4]] }, { key: MI, cr: 10, cat: 'Large Cap Fund', companies: [['Infosys Ltd.', 5]] }, { key: KS, cr: 20, cls: 'Debt', cat: 'Short Duration' }]);
  const d = withDetail(f, { funds: { [PP]: { exp: { eq: 100, sectors: [['Bank', 50], ['IT', 50]] } }, [MI]: { exp: { eq: 100, sectors: [['IT', 40], ['Bank', 30], ['Other', 30]] } }, [KS]: { exp: { debt: 100 } } } });
  return withEquityBlock(d, 30, [['IT', 14], ['Bank', 13], ['Other', 3]], [['HDFC Bank Ltd.', 0.8], ['Infosys Ltd.', 0.5]]);
}

function pagesOf(f: PortfolioFacts): Stage3Page[] {
  const run = runStage3Insights(f);
  const results = [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results];
  return stage3Pages({ facts: f, stage3: run, results });
}
const page = (ps: Stage3Page[], id: Stage3Page['id']): Stage3Page => ps.find((p) => p.id === id)!;
const section = (p: Stage3Page, h: string) => p.text.sections.find((s) => s.heading === h);

const BOOKS: Array<[string, () => PortfolioFacts]> = [['AS', bookAS], ['LQ', () => bookLQ()], ['LQ-U', () => bookLQ(1)], ['LQ-S', () => bookLQ(1, false)], ['LT', () => bookLT()], ['FOF', bookFOF]];

describe('W-227: the stage-3 pages on the fixture books', () => {
  test('the clauses of CIO-B7 and CIO-E3 are registered; every point phrasing passes its checks', () => {
    assert.ok(clausesOf('CIO-B7'), 'CIO-B7 has clauses');
    assert.ok(clausesOf('CIO-E3'), 'CIO-E3 has clauses');
    assert.deepEqual(pointPhrasingProblems(), []);
    for (const w of ['should', 'consider', 'recommend', 'buy', 'sell', 'switch', 'trim', 'consolidate', 'Consolidating', 'selling']) assert.ok(POINT_ADVICE.test(`Is it time to ${w} it?`), w);
    for (const x of POINT_PHRASINGS) assert.ok(!POINT_ADVICE.test(x.sentence), x.id);
  });
  for (const [id, mk] of BOOKS) {
    test(`book ${id}: four pages, lint clean, at most four sentences each, deterministic`, () => {
      const ps = pagesOf(mk());
      assert.deepEqual(ps.map((p) => p.text.title), ['Economic look-through', 'Liquidity and cash flow', 'Discussion points', 'Data and methodology']);
      assert.deepEqual(lintMessages(lintStage3Pages(ps)), []);
      for (const p of ps) assert.ok(pageSentences(p.text).length <= 4, `${p.text.title}: ${pageSentences(p.text).length}`);
      assert.equal(JSON.stringify(pagesOf(mk())), JSON.stringify(ps));
      const liq = page(ps, 'liquidity');
      const words = pageSentences(liq.text).join(' ');
      assert.doesNotMatch(words, /\bneeds?\b|\bgoals?\b|\brequire|\bsufficient\b|\benough\b|\bdefault\b|within a month/i, 'page 12: no word on the client\'s needs, and no default in a sentence');
      const bt = liq.evidence.tables.find((t) => t.id === 'liquidity.buckets');
      if (bt) for (const r of bt.rows) { const b = (r.cells.bucket as { t: string } | undefined)?.t ?? ''; if (/Within a month/.test(b)) assert.match((r.cells.note as { t: string }).t, /^a default: a PMS/); }
      for (const x of page(ps, 'points').points ?? []) assert.ok(x.tier === 'confirmed' ? /\?/.test(x.text) : /^To be confirmed first/.test(x.text), x.text);
    });
  }
  test('book AS: page 3 prints the CIO-B7 finding on Bank under "Needs attention" (Rs 13.00 Cr, 43.3% of the equity net of hedges)', () => {
    const p = page(pagesOf(bookAS()), 'lookthrough');
    const att = section(p, 'Needs attention');
    assert.ok(att && att.items.length === 1, JSON.stringify(p.text));
    assert.match(att.items[0]!.text, /Rs 13\.00 Cr/);
    assert.match(att.items[0]!.text, /43\.3% of the equity net of hedges/);
    assert.match(att.items[0]!.findingIds[0]!, /^CIO-B7/);
    // the largest sector of the information lines would be Bank again: not said twice
    assert.equal((p.text.sections.flatMap((s) => s.items).map((i) => i.text).join(' ').match(/\bBank\b/g) ?? []).length, 1);
  });
  test('book LQ: page 12 prints CIO-E3 (Rs 9.00 Cr, 26.5% of the portfolio, past 30 Nov 2029) under "Needs attention"; no word of the client\'s needs', () => {
    const p = page(pagesOf(bookLQ()), 'liquidity');
    const att = section(p, 'Needs attention');
    assert.ok(att && att.items.length === 1, JSON.stringify(p.text));
    assert.match(att.items[0]!.text, /Rs 9\.00 Cr/);
    assert.match(att.items[0]!.text, /26\.5% of the portfolio/);
    assert.match(att.items[0]!.text, /30 Nov 2029/);
  });
  test('book LQ-U: CIO-E3 not evaluated: page 12 says under "To confirm" that the locked share is to be confirmed, with the money not placed', () => {
    const p = page(pagesOf(bookLQ(1)), 'liquidity');
    const tc = section(p, 'To confirm');
    assert.ok(tc && /to be confirmed/.test(tc.items[0]!.text) && /Rs 3\.00 Cr/.test(tc.items[0]!.text), JSON.stringify(p.text));
    assert.equal(section(p, 'Needs attention'), undefined);
  });
  test('the buckets reconcile to the portfolio; the look-through tables to the section\'s exposure; page 15 lists the record\'s gaps', () => {
    for (const [id, mk] of BOOKS) {
      const f = mk();
      const ps = pagesOf(f);
      const book = f.totalValueCr.kind === 'value' ? f.totalValueCr.v : NaN;
      const bt = page(ps, 'liquidity').evidence.tables.find((t) => t.id === 'liquidity.buckets')!;
      const tot = bt.rows.find((r) => r.kind === 'total')!.cells.value as { n: number };
      assert.ok(Math.abs(tot.n - book) < 1e-6, `${id}: buckets ${tot.n} against ${book}`);
      const st = page(ps, 'lookthrough').evidence.tables.find((t) => t.id === 'lookthrough.sectors');
      const eq = f.detail?.equity;
      if (st && eq && eq.kind === 'value') assert.ok(Math.abs((st.rows.find((r) => r.kind === 'total')!.cells.gross as { n: number }).n - eq.v.sectors.reduce((t, s) => t + s.cr, 0)) < 1e-6, `${id}: sectors`);
      const gt = page(ps, 'methodology').evidence.tables.find((t) => t.id === 'methodology.gaps')!;
      const m = runStage3Insights(f).methodology;
      assert.equal(gt.rows.length, printedGaps(m).length, id);
      for (const g of m.gaps) assert.equal(printedGaps(m).filter((r) => r.from.includes(g)).length, 1, `${id}: ${g.code} ${g.input}`);
    }
  });
});
