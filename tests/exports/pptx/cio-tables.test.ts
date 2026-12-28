// covers: AC-20 U-07
// CR-0048: the layout of the four additional tables (C-46-cio-tables.ts) and the one unit of C-47 (commentary/fund-quality.ts
// deckCost), on view-models made here with invented names and figures. Known answers by hand: a value of 3.25 Crore is 325.00 Lakh, a
// fee of 1,23,456 rupees is 1.23 Lakh; a chart value is the figure its label prints; no page of any mix of tables is half empty or runs past
// its area, every row is printed once and in order.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckCost } from '../../../app/src/commentary/fund-quality.ts';
import { deckWords } from '../../../app/src/commentary/observations.ts';
import { renderC46 } from '../../../app/src/exports/pptx/components/C-46-cio-reading.ts';
import { barFigure, shareChart } from '../../../app/src/exports/pptx/components/C-46-cio-tables.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { S2ChartVM, S2DeckPage, S2PageVM, S2TableVM } from '../../../app/src/views/cio-stage2-vm.ts';
import { layoutFindings } from '../../acceptance/deck-acceptance-checks.ts';
import { deckOf } from './sheet-deck.ts';

const OPTS = { logo: null, measure: cambria, previewMarker: null, scopeLabel: 'Family', asOnText: '30 Nov 2026' };

const COST: S2DeckPage = {
  id: 'cost', title: 'Cost efficiency', setAside: [], pointer: null, sections: [{ kind: 'info' as never, heading: 'Behind the key observation', items: [{ text: 'An invented sentence on the cost.', edited: false }] }],
  tables: [{
    id: 'cost.lines', title: 'Cost by holding', visible: 4, bases: '', link: null, notes: [{ code: 'a', text: 'Left out' }],
    head: ['Holding', 'Value (Rs Cr)', 'Fee a year (Rs a year)', 'Direct plan\'s ratio (basis points a year)'], keys: ['line', 'value', 'rupees', 'direct'],
    rows: [
      { kind: 'row', cells: [{ text: 'Sample One', num: false }, { text: '3.25', num: true }, { text: 'Rs 1,23,456', num: true }, { text: '37', num: true }] },
      { kind: 'row', cells: [{ text: 'Sample Two', num: false }, { text: '1.10', num: true }, { text: 'Rs 2,75,000 (assumed)', num: true }, { text: '', num: false }] },
      { kind: 'row', cells: [{ text: 'Sample Three', num: false }, { text: '0.90', num: true }, { text: '\u2014', num: false, code: 'a' }, { text: '', num: false }] },
      { kind: 'total', cells: [{ text: 'Portfolio cost', num: false }, { text: '4.35', num: true }, { text: 'Rs 3,98,456', num: true }, { text: '', num: false }] },
    ],
  }],
  charts: [{ id: 'cost.fees', title: 'Annual fee by fund', kind: 'bars', x: 'Fund', y: 'Fee a year (Rs); its expense ratio in basis points', points: [], source: 'Source: invented.', leftOut: null,
    bars: [{ label: 'Sample One', value: 123456, text: 'Rs 1,23,456, 138 basis points', named: false }, { label: 'Sample Four', value: 45600, text: 'Rs 45,600, 57 basis points', named: false }, { label: 'Sample Five', value: 700, text: 'Rs 700, 9 basis points', named: false }] }],
};
const n = (v: number) => ({ n: v, text: '' });
const FULL = [{ id: 'cost.lines', rows: [
  { cells: { value: n(3.25), rupees: n(123456), direct: n(37) } }, { cells: { value: n(1.1), rupees: n(275000) } }, { cells: { value: n(0.9), rupees: { gap: 'left out' } } }, { cells: { value: n(4.35), rupees: n(398456) } },
] }] as unknown as S2PageVM['fullTables'];

describe('C-47 in one unit', () => {
  test('values, fees and bars in Lakh from the unrounded figure; the header names the unit; everything else as it was', () => {
    const page = deckWords(deckCost(COST, FULL));
    const t = page.tables[0]!;
    assert.deepEqual(t.head, ['Holding', 'Value (\u20b9 Lakh)', 'Fee a year (\u20b9 Lakh)', 'Direct plan\'s ratio (bps a year)']);
    assert.deepEqual(t.rows.map((r) => r.cells.map((c) => c.text)), [
      ['Sample One', '325.00', '1.23', '37'], ['Sample Two', '110.00', '2.75 (assumed)', ''], ['Sample Three', '90.00', '\u2014', ''], ['Portfolio cost', '435.00', '3.98', ''],
    ]);
    assert.equal(page.charts[0]!.y, 'Fee a year (\u20b9 Lakh); its expense ratio');
    assert.deepEqual(page.charts[0]!.bars.map((b) => b.text), ['\u20b91.23 L, 1.38%', '\u20b90.46 L, 57 bps', '\u20b90.01 L, 9 bps']);
    assert.deepEqual(page.sections, COST.sections);
    // the one switch
    assert.deepEqual(deckCost(COST, FULL, 'crore').tables[0]!.rows[0]!.cells.map((c) => c.text), ['Sample One', '3.25', '0.01', '37']);
  });

  test('the slide: one native chart whose values are its labels, the ratio beside the name, no other unit', async () => {
    const { inv } = await deckOf((p) => renderC46(p, 'C-47', deckWords(deckCost(COST, FULL)), OPTS));
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    assert.deepEqual(layoutFindings(s, 'C-47'), []);
    assert.deepEqual(s.charts.map((c) => [c.type, c.categories, c.values]), [['barChart', ['Sample One, 1.38%', 'Sample Four, 57 bps', 'Sample Five, 9 bps'], [1.23, 0.46, 0.01]]]);
    assert.equal(s.shapes.find((x) => x.name === 'C-47 panel')!.text, 'Annual fee by fund, fee a year (\u20b9 Lakh); its expense ratio');
    assert.ok(s.shapes.filter((x) => x.layer !== 'layout').length <= 8);
  });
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
const page = (tables: S2TableVM[], charts: S2ChartVM[]): S2DeckPage => ({ ...COST, id: 'quality', title: 'Fund quality and risk', tables, charts });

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
