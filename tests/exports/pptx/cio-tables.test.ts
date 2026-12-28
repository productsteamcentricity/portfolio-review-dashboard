// covers: AC-20 U-07
// CR-0048: the layout of the additional tables (C-46-cio-tables.ts), on view-models made here with invented names and figures: a chart value is
// the figure its label prints; no page of any mix of tables is half empty or runs past its area, every row is printed once and in order.
// CR-0055: Cost Efficiency has a slide of its own (c47-cost-efficiency.test.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { renderC46 } from '../../../app/src/exports/pptx/components/C-46-cio-reading.ts';
import { barFigure, shareChart } from '../../../app/src/exports/pptx/components/C-46-cio-tables.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { S2ChartVM, S2DeckPage, S2TableVM } from '../../../app/src/views/cio-stage2-vm.ts';
import { layoutFindings } from '../../acceptance/deck-acceptance-checks.ts';
import { deckOf } from './sheet-deck.ts';
import path from 'node:path';
import { creditColour } from '../../../app/src/views/credit-colours.ts';
import { loadTsx } from '../../helpers/render-tsx.ts';
import { REPO } from '../../helpers/sheetjs.ts';

const OPTS = { logo: null, measure: cambria, previewMarker: null, scopeLabel: 'Family', asOnText: '30 Nov 2026' };

test('CR-0054: the rating split of C-48 and of the screen\'s CIO reading: each rating in its category\'s colour, whatever the order, named in a sentence or not', async () => {
  const chart = (labels: string[]): S2ChartVM => ({ id: 'debt.ratings', title: 'Rating split', kind: 'bars', x: 'Rating group', y: 'Share of debt (%)', points: [], source: '', leftOut: null, bars: labels.map((label, i) => ({ label, value: 40 - i * 7, text: `${40 - i * 7}.00%`, named: i === 1 })) });
  const { S2Chart } = await loadTsx(path.join(REPO, 'app/src/ui/components/cio-reading.tsx')) as { S2Chart: (p: { c: S2ChartVM; page: string }) => unknown };
  type V = { type?: unknown; props?: Record<string, unknown> & { children?: unknown } };
  const rects = (v: unknown): V[] => (Array.isArray(v) ? v.flatMap(rects) : v && typeof v === 'object' ? [...((v as V).type === 'rect' ? [v as V] : []), ...rects((v as V).props?.children)] : []);
  for (const labels of [['SOV', 'AAA/A1+', 'AA & Below', 'Non-credit items'], ['Cash & Equivalents', 'UNRATED', 'AA+', 'AAA/A1+', 'SOV']]) {
    const { inv } = await deckOf((p) => renderC46(p, 'C-48', { id: 'debt', title: 'Debt portfolio', setAside: [], pointer: null, sections: [{ kind: 'info' as never, heading: 'Behind the key observation', items: [{ text: 'An invented sentence on the debt.', edited: false }] }], tables: [], charts: [chart(labels)] } as S2DeckPage, OPTS));
    const c = inv.slides[0]!.charts[0]!;
    assert.deepEqual([c.categories, c.pointColours], [labels, labels.map((l) => creditColour(l)!.slice(1))]);
    assert.deepEqual(rects(S2Chart({ c: chart(labels), page: 'debt' })).map((r) => [r.props!.class, r.props!.fill]), labels.map((l) => ['s2-own', creditColour(l)]));
  }
  const other = rects(S2Chart({ c: { ...chart(['SOV', 'AA+']), id: 'debt.ladder' }, page: 'debt' }));
  assert.deepEqual(other.map((r) => [r.props!.class, r.props!.fill]), [['s2-bar', undefined], ['s2-named', undefined]], 'another chart is as it was');
});

test('a bar\'s figure is read from its label, the words beside it kept', () => {
  assert.deepEqual(barFigure('\u20b91,234.50 L, 1.38%'), { value: 1234.5, percent: false, beside: '1.38%' });
  assert.deepEqual(barFigure('8.10%'), { value: 8.1, percent: true, beside: '' });
  assert.deepEqual(barFigure('-\u20b92.00 Cr'), { value: -2, percent: false, beside: '' });
  assert.throws(() => barFigure('none'), /no figure/);
});

/** A fund table of `k` funds and their total, or a small table of another id. */
const table = (id: string, k: number, share = '1.25%'): S2TableVM => ({
  id, title: `The table ${id}`, visible: 3, bases: '', link: null, notes: [], head: ['Fund', 'Value (\u20b9 Crore)', 'Share of portfolio (%)'], keys: ['fund', 'value', 'share'],
  rows: [...Array.from({ length: k }, (_x, i) => ({ kind: 'row' as const, cells: [{ text: `Sample Fund ${i + 1}`, num: false }, { text: '1.50', num: true }, { text: share, num: true }] })),
    { kind: 'total' as const, cells: [{ text: 'All equity funds', num: false }, { text: '30.00', num: true }, { text: '25.00%', num: true }] }],
});
const scatter = (k: number): S2ChartVM => ({ id: 'quality.riskReturn', title: 'Risk against return', kind: 'scatter', x: 'Risk (%)', y: 'Return (% a year)', bars: [], source: 'Source: invented.', leftOut: null,
  points: Array.from({ length: k }, (_x, i) => ({ label: `Sample Fund ${i + 1}`, x: 12 + ((i * 7) % 11) * 0.3, y: 6 + ((i * 5) % 13) * 0.6, named: i === 0 })) });
const page = (tables: S2TableVM[], charts: S2ChartVM[]): S2DeckPage => ({ id: 'quality', title: 'Fund quality and risk', setAside: [], pointer: null, sections: [{ kind: 'info' as never, heading: 'Behind the key observation', items: [{ text: 'An invented sentence on the funds.', edited: false }] }], tables, charts });

describe('the arrangement', () => {
  test('every mix of tables: no page blank in its lower third, none past its area, nothing over another; every row once, in order', async () => {
    const mixes: number[][] = [[1], [2], [5], [12, 2], [13, 6, 3, 5], [24, 1], [30], [47], [60, 4]];
    const found: string[] = [];
    for (const mix of mixes) for (const points of [0, 3, 12, 13, 22]) {
      const tables = mix.map((k, i) => table(i === 0 ? 'quality.funds' : `quality.t${i}`, k));
      const at = `${mix.join('+')} rows, ${points} points`;
      const { inv, result } = await deckOf((p) => renderC46(p, 'C-46', page(tables, points > 0 ? [scatter(points)] : []), OPTS));
      assert.equal(inv.slides.length, result.pages, at);
      for (const s of inv.slides) found.push(...layoutFindings(s, 'C-46').map((f) => `${at}, page ${f.page}: ${f.check} ${f.detail}`));
      for (const t of tables) {
        const body = inv.slides.flatMap((s) => s.tables.filter((x) => x.name === `C-46 ${t.id} table`).flatMap((x) => x.rows.slice(1).map((r) => r.cells.map((c) => c.text))));
        assert.deepEqual(body, t.rows.map((r) => r.cells.map((c) => c.text)), at);
      }
      if (points > 0) {
        const key = inv.slides[0]!.tables.find((t) => t.name === 'C-46 key')!;
        const pairs = key.rows.slice(1).flatMap((r) => [r.cells.slice(0, 2), r.cells.slice(2)]).filter((c) => c.length === 2 && c[0]!.text !== '').map((c) => [Number(c[0]!.text), c[1]!.text] as const).sort((a, b) => a[0] - b[0]);
        assert.deepEqual(pairs, scatter(points).points.map((p, i) => [i + 1, p.label]), `${at}: the key names every number`);
        assert.equal(inv.slides[0]!.charts[0]!.labels.length, points);
      }
    }
    // one fund and no chart: a strip and a table of one line are all there is to print
    assert.deepEqual(found.map((f) => f.replace(/ of the content area.*/, '')), ['1 rows, 0 points, page 1: blank 48%']);
  });

  test('a book too small for the risk and return chart: the strip and the shares are the table\'s own figures; one fund has no chart', async () => {
    const { inv } = await deckOf((p) => renderC46(p, 'C-46', page([table('quality.funds', 2, '12.50%')], []), OPTS));
    const s = inv.slides[0]!;
    assert.deepEqual(s.charts.map((c) => [c.categories, c.values]), [[['Sample Fund 1', 'Sample Fund 2'], [12.5, 12.5]]]);
    assert.deepEqual(s.tables.find((t) => /kpi strip/.test(t.name))!.rows[0]!.cells.map((c) => c.text).filter((x) => x !== ''), ['\u20b930.00 Cr\nAll equity funds, value', '25.00%\nAll equity funds, share of portfolio']);
    assert.equal(shareChart(table('quality.funds', 1)), null);
    assert.equal(shareChart(undefined), null);
  });

  test('sentences longer than a page run on to further slides, none cut', async () => {
    const items = Array.from({ length: 40 }, (_x, i) => ({ text: `Sentence ${i + 1}, ${'some invented words that take room '.repeat(6).trim()}.`, edited: true }));
    const { inv } = await deckOf((p) => renderC46(p, 'C-46', { ...page([table('quality.funds', 5)], []), sections: [{ kind: 'info' as never, heading: 'Behind the key observation', items }] }, OPTS));
    const said = inv.slides.map((s) => s.shapes.find((x) => x.name === 'C-46 text')?.text ?? '').join('\n');
    assert.deepEqual(items.filter((i) => said.split(i.text).length !== 2), []);
  });
});
