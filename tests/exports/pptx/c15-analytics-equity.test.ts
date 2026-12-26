// covers: E-58 DA-15 BR-6.2
// C-15 equity analytics on one slide (CR-0038), on the synthetic look-through of tests/exports/xlsx/analytics-sample.ts, answers by
// hand: equity looked through 100 Cr; market cap Large 42 + 20 = 62.00%, Mid 18.00%, Small 20.00%; Infosys 0.6 x 40 + 0.4 x 20
// = 32.00%. Two counts, two native charts, the largest companies, at most twenty; every figure is the view-model's text.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../xlsx/analytics-sample.ts';
import { equityVM } from '../../../app/src/views/lookthrough.ts';
import type { EquityVM } from '../../../app/src/views/lookthrough-vm.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { c15Included, c15Renderer, renderC15, TOP_LINES } from '../../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { chartDetail } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const s = sample();
const family = s.lt.scopes.find((x) => x.basis.key === 'family')!;
const vmOf = (): EquityVM => equityVM(family, { unit: 'crore', holdingLabel: s.label });
const draw = (vm: EquityVM) => deckOf((pptx) => renderC15(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
const footOf = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')!.text;
const texts = (sl: Slide, name: string): string[][] => sl.tables.find((t) => t.name === name)!.rows.map((r) => r.cells.map((c) => c.text));

describe('C-15 equity analytics', () => {
  test('one slide: the two counts, market cap 62.00 / 18.00 / 20.00 as columns, the sectors as bars, the companies as a table', async () => {
    const vm = vmOf();
    assert.ok(c15Included(vm));
    const { inv, result } = await draw(vm);
    assert.deepEqual([result.pages, inv.slides.length], [1, 1]);
    const sl = inv.slides[0]!;
    assert.equal(sl.shapes.find((o) => o.name === 'chrome title')!.text, 'EQUITY ANALYTICS');
    const kpis = sl.tables.find((t) => t.name === 'C-15 kpi strip')!.rows[0]!.cells.filter((c) => c.text !== '');
    assert.deepEqual(kpis.map((c) => c.runs[0]!.text), [vm.positions.total.display.text, vm.positions.unique.display.text]);
    const cap = sl.charts.find((c) => /marketCap|market-cap|cap/.test(c.name))!;
    const sec = sl.charts.find((c) => /sector/.test(c.name))!;
    assert.deepEqual([cap.type, chartDetail(cap.xml).bar!.dir, cap.values], ['barChart', 'col', [62, 18, 20]]);
    assert.deepEqual([sec.type, chartDetail(sec.xml).bar!.dir], ['barChart', 'bar']);
    assert.ok(vm.sectors.rows.every((r) => sec.categories.includes(r.label)), 'every sector named');
    for (const c of [cap, sec]) {
      assert.match(c.xml, /<c:tickLblSkip val="1"\/>/, 'no label left out');
      assert.equal(chartDetail(c.xml).catAxis!.rotation, 0);
    }
    const t = texts(sl, 'C-15 companies table');
    assert.deepEqual(t[0], [`Top ${t.length - 1} Underlying Stocks`, '% of equity']);
    assert.match(t[1]!.join(' '), /^Infosys.* 32\.00%$/);
    assertContentArea(sl);
    assertLint(sl);
    assert.ok(sl.xml.includes(MARKER));
    assert.equal(sl.notes, '');
    assert.ok(!/Coverage|\bp marks|Family\./.test(footOf(sl)), footOf(sl));
    // Every figure the slide records carries the view-model's text, without a marker.
    const byKey = new Map([vm.marketCap, vm.sectors, vm.companies].flatMap((x) => x.rows.map((r) => [r.pct.key, r.pct.display.text] as const)).concat([vm.positions.total, vm.positions.unique].map((f) => [f.key, f.display.text] as const)));
    for (const f of result.figures) assert.equal(f.text, byKey.get(f.key), f.key);
    assert.ok(result.figures.length >= 3 + 2 + 2);
  });

  test('the twenty largest companies, never a fold line; a sector of 1.50% is still drawn (equity is not folded under 2%)', async () => {
    const vm = vmOf();
    const c0 = vm.companies.rows.find((r) => r.kind === 'component')!;
    const many = Array.from({ length: 30 }, (_x, i) => ({ ...c0, key: `lt.equity.companies.m${i}`, label: `Made Up Company ${i + 1} Ltd.`, pct: { ...c0.pct, key: `lt.equity.companies.m${i}.pct`, value: { ...c0.pct.value, v: 3 - i * 0.01 } as never, shown: { ...c0.pct.shown, v: 3 - i * 0.01 } as never, display: { ...c0.pct.display, text: `${(3 - i * 0.01).toFixed(2)}%` } } }));
    const s0 = vm.sectors.rows[0]!;
    const tiny = { ...s0, key: 'lt.equity.sectors.tiny', label: 'Tiny sector', pct: { ...s0.pct, key: 'lt.equity.sectors.tiny.pct', shown: { ...s0.pct.shown, v: 1.5 } as never, value: { ...s0.pct.value, v: 1.5 } as never, display: { ...s0.pct.display, text: '1.50%' } } };
    const { inv } = await draw({ ...vm, companies: { ...vm.companies, rows: many }, sectors: { ...vm.sectors, rows: [...vm.sectors.rows, tiny] } });
    const t = texts(inv.slides[0]!, 'C-15 companies table');
    assert.equal(TOP_LINES, 20);
    assert.deepEqual([t.length, t[0]![0], t[1]![0], t.at(-1)![0]], [21, 'Top 20 Underlying Stocks', 'Made Up Company 1 Ltd.', 'Made Up Company 20 Ltd.']);
    assert.ok(inv.slides[0]!.charts.some((c) => c.categories.includes('Tiny sector') && c.values.includes(1.5)));
    assertContentArea(inv.slides[0]!);
  });

  test('long notes and long names: still one slide, a footnote of two lines, the rest reported', async () => {
    const vm = vmOf();
    const extra = Array.from({ length: 14 }, (_x, k) => ({ id: `long-${k}`, text: `Synthetic note ${k} of a market-cap figure in one long plain sentence that takes its room on the line whatever its length.` }));
    const r0 = vm.marketCap.rows[0]!;
    const { inv, result } = await draw({ ...vm, notes: [...vm.notes, ...extra],
      companies: { ...vm.companies, rows: vm.companies.rows.map((r) => ({ ...r, label: `${r.label} ${'With A Very Long Synthetic Name '.repeat(4)}`.trim() })) },
      marketCap: { ...vm.marketCap, rows: [{ ...r0, pct: { ...r0.pct, notes: [...r0.pct.notes, ...extra.map((e) => e.id)] } }, ...vm.marketCap.rows.slice(1)] } });
    assert.equal(result.pages, 1);
    assert.ok(cambria.lines(footOf(inv.slides[0]!), 8, false, 931) <= 2);
    assert.ok(texts(inv.slides[0]!, 'C-15 companies table')[1]![0]!.endsWith('...'), 'a long name is cut with an ellipsis');
    assertContentArea(inv.slides[0]!);
  });

  test('the proposed portfolio: the same slide, "(PROPOSED)" in the title, chart names of its own, no insight', async () => {
    const lead = ['Synthetic lead sentence of the proposed portfolio.'];
    const { inv } = await deckOf((pptx) => c15Renderer(vmOf(), 'Family', cambria, { title: '', lead } as never)(pptx, { id: 'C-15:post' } as never, { logo: null, previewMarker: MARKER } as never));
    const sl = inv.slides[0]!;
    assert.deepEqual([inv.slides.length, sl.shapes.find((o) => o.name === 'chrome title')!.text], [1, 'EQUITY ANALYTICS (PROPOSED)']);
    assert.ok(sl.charts.length === 2 && sl.charts.every((c) => c.name.endsWith(' proposed')), sl.charts.map((c) => c.name).join());
    assert.ok(footOf(sl).startsWith(lead[0]!), footOf(sl));
  });

  test('no equity look-through: no slide (the renderer refuses, the inclusion rule is false)', () => {
    const vm = vmOf();
    const none: EquityVM = { ...vm, marketCap: { ...vm.marketCap, rows: [], total: null }, sectors: { ...vm.sectors, rows: [], total: null }, companies: { ...vm.companies, rows: [], total: null } };
    assert.equal(c15Included(none), false);
    assert.equal(c15Included(null), false);
    return assert.rejects(draw(none), /no equity look-through/);
  });
});
