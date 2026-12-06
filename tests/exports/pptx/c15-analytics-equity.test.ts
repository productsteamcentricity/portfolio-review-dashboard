// covers: E-58 DA-15 BR-6.2
// C-15 equity analytics (A33, plan M4c) on the synthetic look-through of tests/exports/xlsx/analytics-sample.ts, answers by
// hand: equity looked through 100 Cr; market cap Large 42 + 20 = 62.00%, Mid 18.00%, Small 20.00%; Infosys 0.6 x 40 + 0.4 x 20
// = 32.00%. Every figure printed is the view-model's text, in the content area, every slide marked; equity never folded under 2%.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../xlsx/analytics-sample.ts';
import { equityVM } from '../../../app/src/views/lookthrough.ts';
import type { EquityVM } from '../../../app/src/views/lookthrough-vm.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { c15Included, renderC15, C15_TITLE } from '../../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const s = sample();
const family = s.lt.scopes.find((x) => x.basis.key === 'family')!;
const vmOf = (): EquityVM => equityVM(family, { unit: 'crore', holdingLabel: s.label });
const draw = (vm: EquityVM) => deckOf((pptx) => renderC15(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
const cells = (inv: Awaited<ReturnType<typeof draw>>['inv']): string[] => inv.slides.flatMap((sl) => sl.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))));

describe('C-15 equity analytics', () => {
  test('market cap 62.00 / 18.00 / 20.00 with bars; every printed figure is the view-model text', async () => {
    const vm = vmOf();
    assert.ok(c15Included(vm));
    assert.deepEqual(vm.marketCap.rows.map((r) => r.pct.display.text), ['62.00%', '18.00%', '20.00%']);
    const { inv, result } = await draw(vm);
    const all = cells(inv);
    // The coverage is partial (100 of 105 Cr: the gold ETF has no analytics), so each share carries the p mark.
    for (const t of ['62.00%p', '18.00%p', '20.00%p']) assert.ok(all.includes(t), t);
    // Every figure the slide records is printed where it says, with the view-model's text.
    const byKey = new Map<string, string>();
    const add = (f: { key: string; display: { text: string; marker: string | null } }) => byKey.set(f.key, f.display.text + (f.display.marker ?? ''));
    for (const t of [vm.marketCap, vm.sectors, vm.companies]) [...t.rows, ...(t.total ? [t.total] : [])].forEach((r) => { add(r.cr); add(r.pct); });
    [vm.positions.total, vm.positions.unique, vm.topThreeSectors].forEach(add);
    for (const f of result.figures) assert.equal(f.text, byKey.get(f.key), f.key);
    assert.ok(result.figures.length >= 3 * 2 + 3);
    // Bars for the market-cap rows (not for the total), never for the companies table.
    const bars = inv.slides.flatMap((sl) => sl.shapes.filter((o) => / bar \d+$/.test(o.name)).map((o) => o.name));
    assert.ok(bars.filter((n) => n.includes('marketCap')).length === 3, bars.join(' | '));
    assert.ok(!bars.some((n) => n.includes('companies')));
  });

  test('every slide: marker, title, content area, text rules; the scope, date, coverage and basis on the slide', async () => {
    const vm = vmOf();
    const { inv, result } = await draw(vm);
    assert.equal(inv.slides.length, result.pages);
    for (const sl of inv.slides) {
      assert.ok(sl.xml.includes(MARKER), `slide ${sl.index} marked`);
      assert.ok(sl.shapes.some((o) => o.name === 'chrome title' && o.text.toUpperCase().startsWith(C15_TITLE.toUpperCase())));
      assertContentArea(sl);
      assertLint(sl);
      const onSlide = sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-15 notes').map((o) => o.text).join(' ');
      for (const t of ['Family.', `${vm.asOn}.`, `Coverage: ${vm.coverage.text}.`, vm.mix.text]) assert.ok(onSlide.includes(t), `${t} on slide ${sl.index}`);
    }
  });

  test('equity is never folded under 2%: a sector of 1.50% stays a line (AC-07 "equity untouched")', async () => {
    const vm = vmOf();
    const small = { ...vm.sectors.rows[0]!, key: 'lt.equity.sectors.tiny', label: 'Tiny sector' };
    const pct = { ...small.pct, display: { ...small.pct.display, text: '1.50%' } };
    const v2: EquityVM = { ...vm, sectors: { ...vm.sectors, rows: [...vm.sectors.rows, { ...small, pct, bar: 1.5 }] } };
    const { inv } = await draw(v2);
    const all = cells(inv);
    assert.ok(all.includes('Tiny sector') && all.includes('1.50%p'));
    assert.ok(!all.some((t) => /under 2%/.test(t)));
  });

  test('W-62c (c): forced overflow: scope, date, coverage, basis, bar scale and every note of a printed figure stay on the slide; no overlap', async () => {
    const vm = vmOf();
    const extra = Array.from({ length: 14 }, (_x, k) => ({ id: `long-${k}`, text: `Synthetic note ${k} of a market-cap figure: it must stay on the slide whatever its length, as the rule says, never only in the notes.` }));
    const r0 = vm.marketCap.rows[0]!;
    const v2: EquityVM = { ...vm, companiesNotRanked: 'A long general sentence. '.repeat(30).trim(), notes: [...vm.notes, ...extra],
      marketCap: { ...vm.marketCap, rows: [{ ...r0, pct: { ...r0.pct, notes: [...r0.pct.notes, ...extra.map((e) => e.id)] } }, ...vm.marketCap.rows.slice(1)] } };
    const { inv } = await draw(v2);
    const page = inv.slides.find((s) => s.tables.some((t) => t.name === 'C-15 marketCap table'))!;
    const t = page.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-15 notes').map((o) => o.text).join(' ');
    for (const x of ['Family.', `${vm.asOn}`, `Coverage: ${vm.coverage.text}.`, vm.mix.text, 'Each bar runs from 0 to 100%', ...extra.map((e) => e.text)]) assert.ok(t.includes(x), x.slice(0, 50));
    for (const s of inv.slides) {
      assertContentArea(s);
      const box = s.shapes.find((o) => o.name === 'C-15 notes');
      if (box) for (const tb of s.tables) assert.ok(tb.y + tb.h <= box.y + 0.05, `slide ${s.index}: ${tb.name} overlaps the notes box`);
    }
  });

  test('no equity look-through: no slide (the renderer refuses, the inclusion rule is false)', () => {
    const vm = vmOf();
    const none: EquityVM = { ...vm, marketCap: { ...vm.marketCap, rows: [], total: null }, sectors: { ...vm.sectors, rows: [], total: null }, companies: { ...vm.companies, rows: [], total: null } };
    assert.equal(c15Included(none), false);
    assert.equal(c15Included(null), false);
    return assert.rejects(draw(none), /no equity look-through/);
  });
});
