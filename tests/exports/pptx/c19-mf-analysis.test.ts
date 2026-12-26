// covers: E-63 U-30 E-12 KI-053
// C-18 and C-19, section 5's MF Analysis on slides (W-181): each slide prints the view-model (views/mfa-vm.ts `slides`) cell
// for cell, green and red as on the screen; a long name wraps and is never cut; many funds page ten to a slide with the
// universe and benchmark rows on each; the age-gate line is in C-19's footnote; a book with no equity fund has no view.
// Figures hand-worked from an invented risk table (names invented):
//   Flexi Cap universe of four funds: beta (0.9 + 1.1 + 1.0 + 0.8) / 4 = 0.95; SD (12 + 14 + 13 + 11) / 4 = 12.50;
//   alpha (2 + 0 + 1 + 3) / 4 = 1.50; Sortino (1.5 + 1.0 + 1.2 + 2.0) / 4 = 1.425 -> 1.43; Sharpe (1.0 + 0.6 + 0.8 + 1.2) / 4 = 0.90; down capture
//   (85 + 105 + 95 + 80) / 4 = 91.25; 3Y rolling (0.15 + 0.11 + 0.20) / 3 = 0.1533 -> 15.33% (Mu has none).
//   Held: Kappa 0.6 Cr, Lambda 0.4 Cr, Nu 0.2 Cr (launched 2023: under five years at 30 Nov 2026, blanked and counted).
//   Kappa beats six of the seven averages (its 3Y rolling 15.00% is under 15.33%: 6 of 7, "strong overall profile");
//   Lambda none (0 of 7: "weak ...").
//   Weights on the slide are of the category: Kappa 0.6 / 1.2 = 50.00%, Lambda 33.33%, Nu 16.67%.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { mfAnalysis, type MfRiskTable } from '../../../app/src/engine/mf-analysis.ts';
import { buildMfaVM, LEGEND, SLIDE_COLS, type MfaVM } from '../../../app/src/views/mfa-vm.ts';
import { C18_NAMES, renderC18 } from '../../../app/src/exports/pptx/components/C-18-mf-overview.ts';
import { C19_NAMES, renderC19 } from '../../../app/src/exports/pptx/components/C-19-mf-analysis.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { colour } from '../../../app/src/exports/pptx/chrome.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf } from './sheet-deck.ts';

let n = 0;
function h(name: string, cmv: number, o: { cat?: string; key?: string } = {}): Holding {
  n++;
  return {
    id: `h${n}` as HoldingId, instrumentName: name, categoryLabel: o.cat ?? 'Flexi Cap Fund', assetClass: 'Equity', productLabel: 'Mutual Funds', product: 'Mutual Funds',
    inclusion: { status: 'included' }, cmv: { kind: 'value', v: cmv, unit: 'crore' },
    instrument: { productClass: 'MF', nameKey: name, vendorKey: o.key ?? name, resolution: { method: 'name-match', confidence: 'exact' } },
  } as unknown as Holding;
}
const RISK: MfRiskTable = {
  'Kappa Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 0.9, sd: 12, alpha: 2, sortino: 1.5, sharpe: 1.0, corr: 0.95, ir: 0.5, dc: 85, r3y: 0.15 },
  'Lambda Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 1.1, sd: 14, alpha: 0, sortino: 1.0, sharpe: 0.6, corr: 0.92, ir: 0.1, dc: 105, r3y: 0.11 },
  'Mu Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 1.0, sd: 13, alpha: 1, sortino: 1.2, sharpe: 0.8, corr: 0.9, ir: null, dc: 95, r3y: null },
  'Nu Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', beta: 0.8, sd: 11, alpha: 3, sortino: 2.0, sharpe: 1.2, corr: 0.88, ir: 0.9, dc: 80, r3y: 0.20 },
};
const INCEPTION = { 'Kappa Flexi Cap Fund-Reg(G)': { inception: '2015-01-01' }, 'Lambda Flexi Cap Fund-Reg(G)': { inception: '2016-01-01' }, 'Nu Flexi Cap Fund-Reg(G)': { inception: '2023-06-01' } };
const BENCH = { 'Nifty 500 - TRI': { sd: 14.47, sortino: 0.74, sharpe: 0.59, r3y: 0.160727 } };
const vmOf = (hs: Holding[]): MfaVM => buildMfaVM(mfAnalysis({ holdings: hs, risk: RISK, benchmarks: BENCH, inception: INCEPTION, riskDate: '30 Nov 2026' }), { unit: 'crore', asOn: '30 Sep 2026' });
const present = (vm: MfaVM) => { assert.ok(vm.present); return vm; };
const BOOK = (): Holding[] => [h('Kappa Flexi Cap Fund-Reg(G)', 0.6), h('Lambda Flexi Cap Fund-Reg(G)', 0.4), h('Nu Flexi Cap Fund-Reg(G)', 0.2)];
const table = (s: Slide, name: string) => s.tables.find((t) => t.name === name)!;
const texts = (s: Slide, name: string): string[][] => table(s, name).rows.map((r) => r.cells.map((c) => c.text));
const opts = { logo: null, measure: cambria, previewMarker: null };

describe('C-18 and C-19: the MF Analysis slides', () => {
  test('hand-worked figures, cell for cell the view-model, green and red as on the screen', async () => {
    const vm = present(vmOf(BOOK()));
    const cat = vm.slides.c19[0]!;
    assert.equal(vm.slides.c19.length, 1);
    assert.deepEqual(cat.pages[0]!.map((r) => r.cells.map((c) => c.text)), [
      ['Universe Avg (4 active Flexi Cap funds; Info Ratio: 3; 3Y Rolling: 3)', '—', '—', '0.95', '12.50', '1.50', '1.43', '0.90', '91.25', '15.33%'],
      ['Nifty 500 - TRI', '—', '—', '1.00', '14.47', '—', '0.74', '0.59', '100.00', '16.07%'],
      ['Kappa Flexi Cap Fund-Reg(G)', '0.60', '50.00%', '0.90', '12.00', '2.00', '1.50', '1.00', '85.00', '15.00%'],
      ['Lambda Flexi Cap Fund-Reg(G)', '0.40', '33.33%', '1.10', '14.00', '0.00', '1.00', '0.60', '105.00', '11.00%'],
      ['Nu Flexi Cap Fund-Reg(G)', '0.20', '16.67%', '—', '—', '—', '—', '—', '—', '—'],
    ]);
    assert.equal(cat.sub, 'RR Category: Flexi Cap · Averaged: 4 active Flexi Cap funds; Info Ratio: 3; 3Y Rolling: 3 · Benchmarks: Nifty 500 - TRI');
    assert.deepEqual(vm.age, '1 fund launched less than 5 years ago: risk ratios and rolling returns not shown.');
    const kappa = vm.categories[0]!.funds[0]!;
    assert.deepEqual([kappa.fund.verdict.label, kappa.fund.verdict.above, kappa.fund.verdict.below], ['strong overall profile', 6, 1]);
    assert.equal(vm.categories[0]!.funds[1]!.fund.verdict.label, 'weak relative profile requiring close monitoring');
    // the screen's weight is of the whole equity MF book: 0.6 / 1.2
    assert.equal(kappa.cells[1]!.text, '50.00%');
    const { inv, result } = await deckOf((pptx) => renderC19(pptx, vm.slides.c19, { ...opts, ageLine: vm.age }));
    assert.equal(result.pages, 1);
    const s = inv.slides[0]!;
    assertContentArea(s);
    assertLint(s);
    const t = texts(s, C19_NAMES.table);
    assert.deepEqual(t[0], [...SLIDE_COLS]);
    assert.deepEqual(t.slice(1), cat.pages[0]!.map((r) => r.cells.map((c) => c.text)));
    const tbl = table(s, C19_NAMES.table);
    cat.pages[0]!.forEach((r, i) => r.cells.forEach((c, ci) => {
      if (c.tone) assert.equal(tbl.rows[i + 1]!.cells[ci]!.runs[0]!.colour, c.tone === 'g' ? colour('positive') : colour('negative'), `row ${i + 1} cell ${ci + 1}`);
    }));
    assert.equal(tbl.rows[3]!.cells[3]!.runs[0]!.colour, colour('positive'), 'Kappa beta is green');
    assert.equal(tbl.rows[4]!.cells[3]!.runs[0]!.colour, colour('negative'), 'Lambda beta is red');
    assert.equal(s.shapes.find((x) => x.name === 'chrome title')!.text, 'MUTUAL FUND ANALYSIS: FLEXI CAP FUND');
    const foot = s.shapes.find((x) => x.name === 'chrome footnote')!.text;
    assert.ok(foot.includes(LEGEND) && foot.includes(vm.age!), foot);
    assert.equal(s.shapes.find((x) => x.name === C19_NAMES.sub)!.text, cat.sub);
  });

  test('C-18: tiles, the category table largest first with the total, one bar per category', async () => {
    const vm = present(vmOf([...BOOK(), h('Omicron Large Cap Fund-Reg(G)', 2, { cat: 'Large Cap Fund' })]));
    const c18 = vm.slides.c18;
    assert.deepEqual(c18.rows, [['Large Cap Fund', '1', '2.00', '62.50%'], ['Flexi Cap Fund', '3', '1.20', '37.50%']]);
    assert.deepEqual(c18.total, ['Total', '4', '₹3.20 Cr', '100.00%']);
    const { inv, result } = await deckOf((pptx) => renderC18(pptx, c18, opts));
    assert.equal(result.pages, 1);
    const s = inv.slides[0]!;
    assertContentArea(s);
    assertLint(s);
    assert.deepEqual(texts(s, C18_NAMES.table), [c18.cols.map((c) => c.replace('(Cr.)', '(\u20B9\u00A0Crore)')), ...c18.rows, c18.total]);
    // CR-0038: the KPIs one row of a table; the categories one native chart in a black-bordered panel, in the table's unit, labelled.
    const strip = s.tables.find((x) => x.name === 'C-18 kpi strip')!;
    assert.deepEqual(strip.rows.map((r) => r.cells.filter((c) => c.text !== '').map((c) => c.runs[0]!.text)), [c18.kpis.map((k) => k.text)]);
    assert.deepEqual(c18.chart, { unit: 'Cr', labels: ['Large Cap Fund', 'Flexi Cap Fund'], values: [2, 1.2] });
    const c = s.charts[0]!;
    assert.deepEqual([s.charts.length, c.type, c.categories, c.values], [1, 'barChart', ['Large Cap Fund', 'Flexi Cap Fund'], [2, 1.2]]);
    assert.match(c.xml, /formatCode="#,##0\.00"/);
    const panel = s.shapes.find((x) => x.name === C18_NAMES.panel)!;
    assert.deepEqual([panel.text, panel.line], ['CMV by category (\u20B9 Crore)', { width: 1, colour: '000000' }]);
    const foot = s.shapes.find((x) => x.name === 'chrome footnote')!.text;
    assert.equal(foot, 'Equity Mutual Funds only. CMV in \u20B9 Crore. As on 30 Sep 2026.');
  });

  test('many funds and long names: ten funds a slide, the universe and benchmark rows on each, a wrapped name never cut', async () => {
    const long = 'Kappa Flexi Cap Fund of the Very Long Invented Name Series With Many Words For Wrapping Across Several Lines In Its Cell-Reg(G)';
    const hs = [h(long, 1), ...Array.from({ length: 24 }, (_, i) => h(`Invented Flexi Cap Fund Series${101 + i}-Reg(G)`, 0.1 + i / 100))];
    const vm = present(vmOf(hs));
    const cat = vm.slides.c19[0]!;
    assert.equal(cat.pages.length, 3);
    const { inv, result } = await deckOf((pptx) => renderC19(pptx, vm.slides.c19, { ...opts, ageLine: vm.age }));
    assert.ok(result.pages >= 3, `${result.pages} slides`);
    const funds = inv.slides.flatMap((s) => texts(s, C19_NAMES.table).slice(1).filter((r) => r[0] !== cat.pages[0]![0]!.cells[0]!.text && r[0] !== 'Nifty 500 - TRI').map((r) => r[0]));
    assert.deepEqual(funds, hs.map((x) => x.instrumentName), 'every fund once, in order');
    inv.slides.forEach((s, i) => {
      assertContentArea(s);
      assertLint(s);
      const t = texts(s, C19_NAMES.table);
      assert.deepEqual(t[0], [...SLIDE_COLS]);
      assert.ok(t.filter((r) => /^Universe Avg/.test(r[0]!)).length <= 1 && t.length - 1 <= 12, `slide ${i + 1}: ${t.length - 1} rows`);
    });
    const first = table(inv.slides[0]!, C19_NAMES.table);
    const longRow = first.rows.find((r) => r.cells[0]!.text === long)!;
    assert.ok(longRow.h > first.rows[1]!.h * 1.5, 'the long name takes more than one line');
  });

  test('no equity mutual fund: no view (the plan lists C-18 and C-19 as absent); no category: no C-19 slide', async () => {
    const vm = vmOf([{ ...h('Kappa Liquid Fund-Reg(G)', 1, { cat: 'Liquid Fund' }) }]);
    assert.equal(vm.present, false);
    assert.ok(!vm.present && vm.lines[0] === 'No Equity Mutual Fund rows found.');
    const { result } = await deckOf((pptx) => renderC19(pptx, [], { ...opts, ageLine: null }));
    assert.equal(result.pages, 0);
    const noRisk = buildMfaVM(mfAnalysis({ holdings: BOOK(), risk: null, benchmarks: null, inception: null, riskDate: '30 Nov 2026' }), { unit: 'crore', asOn: '30 Sep 2026' });
    assert.ok(noRisk.present && noRisk.notes[0] === 'The risk ratios (MF_RISK) are not in this page, so every ratio and rolling return is a dash.');
    assert.ok(noRisk.present && noRisk.slides.c19[0]!.pages[0]!.filter((r) => r.kind === 'fund').every((r) => r.cells.slice(3).every((c) => c.text === '—')));
  });
});
