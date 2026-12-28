// covers: AC-20
// CR-0052: Portfolio Analytics (C-54) on books no fixture has: 30 and 100 funds, long names, and the wide table with the Screener's score.
// The slide pages its funds and cuts a name as every table of the deck does; it never throws, and every fund is on it once. Made-up funds.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOf } from './sheet-deck.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { layoutFindings, tableHeight } from '../../acceptance/deck-acceptance-checks.ts';
import { checkSlide } from '../../helpers/deck-checks.ts';
import { compositionRows } from '../../../app/src/commentary/rebalancing-analytics.ts';
import { WEIGHTED_METRICS, type AnalyticsFund, type AnalyticsRow, type AnalyticsSide, type FundMove, type WeightedFigures } from '../../../app/src/views/weighted-analytics.ts';
import { renderC55 } from '../../../app/src/exports/pptx/components/C-55-rebalance-why.ts';
import { C54_POST_ID, C54_PRE_ID, c54CategoryHeads, renderC54, type C54Input } from '../../../app/src/exports/pptx/components/C-54-weighted-analytics.ts';

const m = (n: number, score: boolean): WeightedFigures => Object.fromEntries(WEIGHTED_METRICS.map((k, i) => [k, k === 'score' && !score ? null : { v: k === 'score' ? 60.25 + (n % 30) : k === 'beta' || k === 'sharpe' || k === 'sortino' ? 0.75 + (n % 9) / 20 : k === 'alpha' ? (n % 7) - 2.35 : 11.45 + ((n + i) % 13), covered: n % 4 === 0 ? 0.65 : 1 }])) as WeightedFigures;
const CATS = ['Large Cap', 'Large & Mid Cap', 'Mid Cap', 'Small Cap', 'Flexi Cap', 'Multi Cap', 'Focused', 'ELSS', 'Value', 'Sectoral & Thematic', 'Index'];
const MOVES: readonly (FundMove | null)[] = [null, 'exit', null, 'reduced', 'topup', null, 'new'];
function book(n: number, name: (i: number) => string, score = false): AnalyticsSide {
  const pct = 100 / n;
  const funds = Array.from({ length: n }, (_x, i): AnalyticsFund => ({ key: `f${i}`, name: name(i), fund: true, passive: false, asset: 'Equity', category: CATS[i % CATS.length]!, cr: 123.45, pct, m: m(i, score), move: MOVES[i % MOVES.length]! }));
  const line = (level: AnalyticsRow['level'], label: string, count: number, i: number): AnalyticsRow => ({ level, key: `${level}|${label}`, asset: level === 'total' ? null : 'Equity', label, funds: count, cr: 123.45 * count, pct: pct * count, m: m(i, score) });
  const rows = [line('asset', 'Equity', n, 0), ...CATS.map((c, i) => line('category', c, funds.filter((f) => f.category === c).length, i + 1)).filter((r) => r.funds > 0)];
  return { a: { rows, total: line('total', 'Total portfolio', n, 4), funds, hasScore: score, returnDates: [], riskDate: '30 Nov 2026', directRatios: false }, indexOverlap: 55.5, companies: 640 };
}
const paragraphs = [1, 2, 3].map((i) => ({ id: `p${i}`, lead: 'A made-up claim of the usual length.', text: 'It is followed by the evidence, one sentence with two figures or three, and as long as the sentences of the rules are when a category has a long name and two others stand beside it.' }));
const inputOf = (id: string, x: AnalyticsSide): C54Input => ({ id, side: x, before: id === C54_POST_ID ? x : null, unit: 'lakh', paragraphs, asOnText: '30 Sep 2026' });
const draw = (id: string, x: AnalyticsSide, other: AnalyticsSide = x) => deckOf((p) => renderC54(p, { ...inputOf(id, x), pair: inputOf(id === C54_POST_ID ? C54_PRE_ID : C54_POST_ID, other) }, { logo: null, previewMarker: null, measure: cambria }));
const LONG = (i: number): string => `Synthetic Asset Management Company ${i + 1} Emerging Businesses and Special Opportunities ${CATS[i % CATS.length]}`;

describe('the fund table of Portfolio Analytics', () => {
  for (const n of [30, 100]) for (const [kind, name] of [['short', (i: number) => `Synthetic ${i + 1} Flexi`], ['long', LONG], ['one very long word', (i: number) => `${i + 1}${'Synthetic'.repeat(30)}`]] as const) for (const id of [C54_PRE_ID, C54_POST_ID]) {
    test(`${n} funds, ${kind} names, ${id}: every fund once, nothing off its page`, async () => {
      const { inv, result } = await draw(id, book(n, name));
      assert.equal(inv.slides.length, result.pages);
      const rows = inv.slides.flatMap((s) => s.tables.filter((t) => /funds table/.test(t.name)).flatMap((t) => t.rows.slice(1)));
      assert.equal(rows.length, n + 1);
      assert.equal(rows.at(-1)!.cells[0]!.text, 'Total');
      if (kind !== 'one very long word') assert.equal(new Set(rows.map((r) => r.cells[0]!.text)).size, n + 1, 'two funds are told apart');
      inv.slides.forEach((s) => assert.deepEqual([...layoutFindings(s, id), ...checkSlide(s, id, 14)].map((f) => JSON.stringify(f)), []));
    });
  }
  test('one slide up to sixteen funds, two up to thirty; the two slides of a plan always have as many and one arrangement', async () => {
    const short = (i: number): string => `Synthetic ${i + 1} Flexi Cap`;
    for (const score of [false, true]) for (const [now, then, most] of [[4, 2, 1], [16, 12, 1], [16, 7, 1], [28, 21, 2], [30, 16, 2], [70, 20, 3], [100, 30, 4]] as const) {
      const a = (await draw(C54_PRE_ID, book(now, short, score), book(then, short, score))).result, b = (await draw(C54_POST_ID, book(then, short, score), book(now, short, score))).result;
      assert.deepEqual([a.pages, a.layout], [b.pages, b.layout], `${now} to ${then} funds`);
      assert.ok(a.pages <= most, `${now} to ${then} funds${score ? ' with scores' : ''}: ${a.pages} slides`);
      for (const r of [a, b]) assert.ok(Math.min(r.sizes.categories, r.sizes.funds) >= 9 && r.sizes.text >= 11, JSON.stringify(r.sizes));
    }
  });
  test('Rebalance and Why says the money a plan puts in no fund, beside everything else its footnote has', async () => {
    const money = '\u20B91.25 Cr not placed in a fund is outside the figures after the plan.';
    const { result } = await deckOf((p) => renderC55(p, { rows: compositionRows(book(14, LONG), book(12, LONG)), paragraphs, unit: 'crore', asOnText: '30 Sep 2026', extra: [money] }, { logo: null, previewMarker: null, measure: cambria }));
    assert.ok(result.footnote.includes(money) && /none held/.test(result.footnote) && /hundredths of 1%/.test(result.footnote), result.footnote);
  });
  test('the check of a card measures each line at its own type, and still finds a small line that wraps', async () => {
    const s = (await draw(C54_POST_ID, book(14, (i) => `Synthetic ${i + 1} Flexi Cap`, true))).inv.slides[0]!, strip = s.tables.find((t) => /kpi strip/.test(t.name))!;
    const h = tableHeight(strip), t = structuredClone(strip), c = t.rows[0]!.cells[2]!, r = c.runs.at(-1)!;
    assert.ok(h <= strip.h + 1, String(h));
    const long = `${r.text} ${r.text} ${r.text}`;
    c.text = c.text.replace(r.text, long); r.text = long;
    assert.ok(tableHeight(t) > h + 5);
  });
  test('with the Screener\'s score: fifteen columns, no header or figure broken inside a word', async () => {
    for (const n of [14, 34]) for (const id of [C54_PRE_ID, C54_POST_ID]) {
      const { inv } = await draw(id, book(n, (i) => `Synthetic ${i + 1} Flexi Cap`, true));
      const t = inv.slides[0]!.tables.find((x) => /categories table/.test(x.name))!;
      assert.equal(t.rows[0]!.cells.length, c54CategoryHeads(true, 'lakh').length);
      assert.equal(t.rows[0]!.cells.length, 15);
      assert.ok(t.rows[0]!.cells.some((c) => c.text === 'Score %'));
      // of the fund tables the figures: a long name may take two lines
      const all = inv.slides.flatMap((s) => s.tables.filter((x) => /categories table|funds table/.test(x.name)));
      for (const t of all) t.rows.forEach((r) => r.cells.forEach((c, i) => {
        const size = c.runs[0]!.size!, bold = c.runs.some((x) => x.bold);
        for (const w of c.text.split(/\s+/)) assert.ok(cambria.width(w, size, bold) <= t.colW[i]! - 4 + 0.01, `${id} ${n}: "${w}" at ${size} pt in ${t.colW[i]}`);
      }));
      inv.slides.forEach((s) => assert.deepEqual([...layoutFindings(s, id), ...checkSlide(s, id, 14)].map((f) => JSON.stringify(f)), []));
    }
  });
});
