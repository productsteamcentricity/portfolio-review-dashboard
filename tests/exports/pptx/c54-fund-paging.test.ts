// covers: AC-20
// CR-0052: Portfolio Analytics (C-54) on books no fixture has: 30 and 100 funds, long names, and the wide table with the Screener's score.
// The slide pages its funds and cuts a name as every table of the deck does; it never throws, and every fund is on it once. Made-up funds.
// CR-0065 (fewer slides): one slide wherever the tables hold at the deck's least type (9 pt, rows of 12.8 pt): the funds beside the
// categories under the tiles, or down the whole slide with the tiles over the categories; with more funds the first slide holds as many
// as fit and a further slide only the rows left, never fewer than eight lines. Each slide of a plan takes the slides its own funds need.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOf } from './sheet-deck.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { layoutFindings, tableHeight } from '../../acceptance/deck-acceptance-checks.ts';
import { checkSlide } from '../../helpers/deck-checks.ts';
import { compositionRows } from '../../../app/src/commentary/rebalancing-analytics.ts';
import { WEIGHTED_METRICS, type AnalyticsFund, type AnalyticsRow, type AnalyticsSide, type FundMove, type WeightedFigures } from '../../../app/src/views/weighted-analytics.ts';
import { renderC55 } from '../../../app/src/exports/pptx/components/C-55-rebalance-why.ts';
import { C54_LAYOUT, C54_POST_ID, C54_PRE_ID, c54CategoryHeads, renderC54, textNeed, type C54Input } from '../../../app/src/exports/pptx/components/C-54-weighted-analytics.ts';
import { CONTENT_AREA, FIT } from '../../../app/src/exports/pptx/fit.ts';
import type { Slide, Table } from '../../helpers/slide-inventory.ts';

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
  const short = (i: number): string => `Synthetic ${i + 1} Flexi Cap`;
  const named = (s: Slide, re: RegExp): Table[] => s.tables.filter((t) => re.test(t.name));
  const lines = (s: Slide): number => named(s, /funds table/).reduce((n, t) => n + t.rows.length - 1, 0);
  const titleOf = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome title')!.text;
  test('CR-0065: one slide up to twenty-eight funds; more: a first slide with funds and only the rows left after it; the two slides of a plan have one arrangement, each the slides its own funds need', async () => {
    for (const score of [false, true]) for (const [now, then, pagesNow, pagesThen] of [[4, 2, 1, 1], [16, 12, 1, 1], [16, 7, 1, 1], [28, 21, 1, 1], [30, 16, 2, 1], [70, 20, 2, 1], [100, 30, 2, 2]] as const) {
      const what = `${now} to ${then} funds${score ? ' with scores' : ''}`;
      const a = await draw(C54_PRE_ID, book(now, short, score), book(then, short, score)), b = await draw(C54_POST_ID, book(then, short, score), book(now, short, score));
      assert.equal(a.result.layout, b.result.layout, `${what}: one arrangement`);
      assert.notEqual(a.result.layout, 'apart', `${what}: the first slide holds funds`);
      assert.deepEqual([a.result.pages, b.result.pages], [pagesNow, pagesThen], `${what}: each side the slides its own funds need`);
      for (const d of [a, b]) {
        const r = d.result, [first, ...rest] = d.inv.slides as [Slide, ...Slide[]];
        assert.ok(Math.min(r.sizes.categories, r.sizes.funds) >= FIT.table.denseMin && r.sizes.text >= Math.min(...C54_LAYOUT.textSizes), `${what}: ${JSON.stringify(r.sizes)}`);
        // the first slide: the tiles, the categories, funds, the paragraphs; a further slide: funds alone, never fewer than eight lines
        assert.deepEqual([named(first, /kpi strip/).length, named(first, /categories table/).length, named(first, /funds table/).length, first.shapes.filter((o) => / text$/.test(o.name)).length], [1, 1, 1, 1], what);
        for (const s of rest) {
          assert.deepEqual([named(s, /kpi strip/).length, named(s, /categories table/).length, s.shapes.filter((o) => / text$/.test(o.name)).length], [0, 0, 0], what);
          assert.ok(lines(s) >= C54_LAYOUT.restLeast, `${what}: ${lines(s)} lines on a further slide`);
        }
        assert.deepEqual(d.inv.slides.map((s) => /\((\d+\/\d+)\)$/.exec(titleOf(s))?.[1] ?? null), r.pages === 1 ? [null] : d.inv.slides.map((_s, i) => `${i + 1}/${r.pages}`), `${what}: the count in the title`);
      }
    }
    assert.deepEqual([C54_LAYOUT.restLeast, Math.min(...C54_LAYOUT.textSizes), FIT.table.denseMin], [8, 9, 9]);
  });
  test('CR-0065: the three arrangements of one slide, by the number of funds, and the split of thirty and forty funds', async () => {
    const one = async (n: number, score = false) => { const d = await draw(C54_PRE_ID, book(n, short, score)); return { ...d, s: d.inv.slides[0]! }; };
    const box = (s: Slide, name: RegExp) => s.shapes.find((o) => name.test(o.name))!;
    const top = CONTENT_AREA.y, wide = CONTENT_AREA.w;
    // up to sixteen funds: the tiles across the slide, the two tables side by side, the paragraphs under both
    const few = await one(12);
    assert.deepEqual([few.result.layout, few.result.pages], ['beside', 1]);
    assert.ok(Math.abs(named(few.s, /kpi strip/)[0]!.w - wide) < 1 && Math.abs(box(few.s, / text$/).w - wide) < 1, 'tiles and paragraphs across the slide');
    // more: the fund table takes the whole height of its column, the paragraphs stand under the categories
    const more = await one(22);
    assert.deepEqual([more.result.layout, more.result.pages, lines(more.s)], ['column', 1, 23]);
    const left = named(more.s, /categories table/)[0]!.w;
    assert.ok((C54_LAYOUT.left as readonly number[]).some((w) => Math.abs(w - left) < 1), `the categories ${left} pt wide`);
    assert.ok(Math.abs(named(more.s, /kpi strip/)[0]!.w - wide) < 1 && Math.abs(box(more.s, / text$/).w - left) < 1, 'tiles across the slide, paragraphs under the categories');
    assert.ok(box(more.s, /funds heading$/).y > top + 40, 'the funds start under the tiles');
    // more again: the funds run down the whole slide, the tiles stand over the categories only
    for (const [n, score] of [[26, false], [29, false], [28, true]] as const) {
      const tall = await one(n, score);
      assert.deepEqual([tall.result.layout, tall.result.pages, lines(tall.s)], ['tall', 1, n + 1], `${n} funds${score ? ' with scores' : ''}`);
      const cats = named(tall.s, /categories table/)[0]!.w;
      assert.ok(Math.abs(named(tall.s, /kpi strip/)[0]!.w - cats) < 1 && Math.abs(box(tall.s, / text$/).w - cats) < 1, 'tiles and paragraphs over and under the categories');
      assert.ok(Math.abs(box(tall.s, /funds heading$/).y - top) < 0.6, 'the funds start at the top of the slide');
      const funds = named(tall.s, /funds table/)[0]!;
      assert.ok(funds.rows.every((r) => r.h >= FIT.table.denseMin * FIT.leading + 2 - 0.01) && funds.y + funds.rows.reduce((a, r) => a + r.h, 0) <= top + CONTENT_AREA.h + 0.05, 'no row under the floor, the table within the slide');
      tall.inv.slides.forEach((s) => assert.deepEqual([...layoutFindings(s, C54_PRE_ID), ...checkSlide(s, C54_PRE_ID, 14)].map((f) => JSON.stringify(f)), []));
    }
    // one fund more than a slide holds: the first slide keeps the tiles across it and takes all but eight lines; forty: all its column holds
    for (const [n, score, split] of [[30, false, [23, 8]], [29, true, [22, 8]], [40, false, [26, 15]]] as const) {
      const two = await draw(C54_PRE_ID, book(n, short, score));
      assert.deepEqual([two.result.layout, two.result.pages, two.inv.slides.map(lines)], ['column', 2, [...split]], `${n} funds${score ? ' with scores' : ''}`);
      assert.equal(named(two.inv.slides[1]!, /funds table/).flatMap((t) => t.rows).at(-1)!.cells[0]!.text, 'Total', 'the total ends the last slide');
      two.inv.slides.forEach((s) => assert.deepEqual([...layoutFindings(s, C54_PRE_ID), ...checkSlide(s, C54_PRE_ID, 14)].map((f) => JSON.stringify(f)), []));
    }
  });
  test('CR-0065: the headings of two columns stand apart: a table takes the wider cell margins whenever they hold it in the same type', async () => {
    for (const [n, score] of [[22, false], [27, false], [22, true], [27, true]] as const) {
      const s = (await draw(C54_PRE_ID, book(n, short, score))).inv.slides[0]!;
      const t = named(s, /categories table/)[0]!;
      assert.equal(t.rows[0]!.cells.length, score ? 15 : 14);
      // between the widest word of a heading and the edges of its column: the cell's margins on both sides. Fourteen columns have the
      // wider margins (4 pt or 5 pt a side) on these books; fifteen may need the narrow ones (2 pt a side), and never less
      const side = score ? C54_LAYOUT.side : Math.min(...C54_LAYOUT.sides);
      t.rows[0]!.cells.forEach((c, i) => {
        const size = c.runs[0]!.size!, need = Math.max(...c.text.split(/\s+/).map((w) => cambria.width(w, size, true)));
        assert.ok(t.colW[i]! - need >= 2 * side - 0.01, `${n} funds${score ? ' with scores' : ''}: "${c.text}" ${need.toFixed(1)} pt in ${t.colW[i]!.toFixed(1)} pt`);
      });
    }
    assert.deepEqual([[...C54_LAYOUT.sides], C54_LAYOUT.side], [[5, 4], 2]);
  });
  test('CR-0065: one paragraph has the room its lines take: under a fund list as long as the slide holds it stands whole over the footnote', async () => {
    const one = [paragraphs[0]!];
    // the measure: a single paragraph takes its lines; two take the same twice and the least gap between them (0.35 of the type)
    for (const [w, size] of [[300, 9], [600, 11], [945, 13]] as const) {
      const h1 = textNeed(one, w, size, cambria), h2 = textNeed([one[0]!, one[0]!], w, size, cambria), line = size * FIT.leading, n = Math.round(h1 / line);
      assert.ok(n >= 1 && Math.abs(h1 - n * line) < 0.05, `${w} pt wide at ${size} pt: ${h1} pt for ${n} lines of ${line} pt`);
      assert.ok(Math.abs(h2 - (2 * h1 + size * 0.35)) < 0.1, `two paragraphs: ${h2} pt for twice ${h1} pt and the gap`);
    }
    assert.ok(textNeed(one, 300, 9, cambria) >= 3 * 9 * FIT.leading - 0.05 && textNeed(one, 300, 9, cambria) > textNeed(one, 945, 9, cambria), 'several lines in a narrow box, fewer in a wide one');
    assert.ok(textNeed([], 600, 11, cambria) < 0.05, 'no paragraph, no room (as before)');
    // the slide, in each arrangement, with as many funds as it holds
    const seen = new Set<string>();
    for (const n of [16, 22, 25, 29]) {
      const d = await deckOf((p) => renderC54(p, { ...inputOf(C54_PRE_ID, book(n, short)), paragraphs: one }, { logo: null, previewMarker: null, measure: cambria }));
      assert.equal(d.result.pages, 1, `${n} funds`);
      seen.add(d.result.layout);
      const s = d.inv.slides[0]!, box = s.shapes.find((o) => o.name === `${C54_PRE_ID} text`)!, size = box.runs[0]!.size!, need = textNeed(one, box.w, size, cambria);
      assert.ok(box.h >= need - 0.1, `${n} funds: the paragraph's box is ${box.h.toFixed(1)} pt high and its lines take ${need.toFixed(1)} pt at ${size} pt`);
      assert.ok(box.y + box.h <= CONTENT_AREA.y + CONTENT_AREA.h + 0.05, `${n} funds: it ends over the footnote`);
      assert.deepEqual([...layoutFindings(s, C54_PRE_ID), ...checkSlide(s, C54_PRE_ID, 14)].map((f) => JSON.stringify(f)), []);
    }
    assert.deepEqual([...seen].sort(), ['beside', 'column', 'tall'], 'in each of the three arrangements');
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
