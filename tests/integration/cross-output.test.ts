// covers: BR-2.1 BR-14.3 U-18 U-19 U-20 U-52 E-123 OD-21 D-039 M1.4
// One figure, one text, in every output (BR-2.1, BR-14.3). The outputs are joined by the view-model's registry key
// (Figure.key): renderC08 records where each figure prints on the slide, and the workbook's _manifest lists the
// '<sheet>!<cell>' of each figure it writes. For every key present in two or more outputs, the screen text (the
// figure's display), the slide text read back from the pptx, and the sheet value (evaluated independently, then put
// through tests/helpers/excel-text.ts in the number format written to that cell, which shows it as Excel does and is
// written apart from the app's formatter) are equal after display rounding (D-039). A missing figure is the marker
// alone on screen and slide, and a blank cell in the workbook. syn-big-return holds an absolute return of 1,900.00%
// (N9: the percent format groups thousands as the screen does) and syn-six-classes the six classes of slide C-08's
// pie (N13).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Figure, OverviewVM } from '../../app/src/views/overview-vm.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import { fixtureById, nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory, textAt } from '../helpers/slide-inventory.ts';
import { readWorkbookForEval, evaluateAll, closeTo } from '../helpers/formula-eval.ts';
import { numberFormatAt, readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { excelFormatText, withoutZeroSign } from '../helpers/excel-text.ts';
import { plainFigure } from '../../app/src/exports/pptx/deck-notes.ts';
import { holdingText, renderC09, renderC10 } from '../../app/src/exports/pptx/components/C-09-client-allocation.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { postprocessDeck } from '../../app/src/exports/pptx/postprocess.ts';
import type { PptxPresentation } from '../../app/src/exports/pptx/pptxgen-types.ts';

const { JSZip, PptxGenJS } = loadPptxGenJS();

/** Every figure of the view-model by key (the pies and the matrices' totals repeat figures by identity). */
function figuresByKey(vm: OverviewVM): Map<string, Figure> {
  const out = new Map<string, Figure>();
  const add = (f: Figure): void => {
    const was = out.get(f.key);
    assert.ok(!was || was === f || JSON.stringify(was.display) === JSON.stringify(f.display), `key ${f.key} names two different figures`);
    out.set(f.key, f);
  };
  for (const k of vm.kpis) add(k.figure);
  for (const r of [...vm.allocation.rows, ...vm.liquidity.rows]) [r.invested, r.cmv, r.pct, r.gain, r.absReturn, r.investedCoverage].forEach(add);
  for (const m of [vm.matrices.client, vm.matrices.distributor]) {
    for (const c of m.columns) { add(c.cmv); add(c.share); }
    for (const r of m.rows) { r.cells.forEach(add); add(r.total); }
  }
  for (const p of [vm.charts.asset, vm.charts.liquidity]) for (const s of p.slices) add(s.pct);
  return out;
}

const FIXTURES = ['syn-standard', 'syn-lakh', 'syn-blank-invested', 'syn-na-cmv', 'syn-all-classes', 'syn-money-columns', 'syn-single-entity', 'syn-zero-cmv',
  'syn-dash-labels', 'syn-case-variants', 'family-a', 'family-a-dash-labels', 'syn-big-return', 'syn-six-classes'];

/** CR-0042: where a part of the chart is too thin for its label, the cell of an asset class prints its share after the amount, in
 *  brackets: the amount is what the screen and the sheet share, and the share is asserted here against the chart's own rule. */
const amountOf = (t: string | null, f: Figure, vm: OverviewVM): string | null => {
  const m = /^(.*\S) \((<?\d+\.\d\d%)\)$/.exec(t ?? '');
  if (!m) return t;
  for (const x of [vm.matrices.client, vm.matrices.distributor]) for (const r of x.rows) {
    const c = r.cells.indexOf(f);
    if (c < 0) continue;
    const all = x.rows.filter((y) => y.kind === 'asset').map((y) => y.cells[c]!.value);
    const sum = all.reduce((n, v) => n + (v.kind === 'value' ? v.v : 0), 0);
    assert.equal(r.kind, 'asset', f.key);
    assert.ok(f.value.kind === 'value');
    const pct = (f.value.v / sum) * 100;
    assert.ok(m[2] === '<0.01%' ? pct < 0.005 : Math.abs(pct - Number(m[2]!.slice(0, -1))) <= 0.00501, `${f.key}: ${t} is ${pct}`);
    return m[1]!;
  }
  return assert.fail(`${f.key}: a share in brackets outside the allocation tables: ${t}`);
};

for (const id of FIXTURES) {
  describe(id, () => {
    const w = nodeWiring();
    const { review, vm } = reviewOf(w, fixtureById(id));
    const figures = figuresByKey(vm);

    test('screen, slide and sheet show the same text for every figure they share', async () => {
      await w.exportDeck(review, vm, null);
      await w.exportWorkbook(review, vm);
      const deck = w.last.pptx!;
      const inv = await slideInventory(deck.bytes, JSZip);
      const slideText = new Map<string, string | null>();
      for (const loc of deck.deck!.components[0]!.result.figures) {
        if (loc.cell.startsWith('pie:')) continue; // a pie label is the slice label, checked below
        slideText.set(loc.key, textAt(inv.slides[loc.page - 1]!, loc.cell));
      }
      const bytes = w.last.xlsx!.bytes;
      const evaluated = evaluateAll(readWorkbookForEval(bytes));
      const wb = readXlsx(bytes);
      const sheetCell = new Map<string, string>();
      for (const row of sheetTable(sheetByName(wb, '_manifest'))) {
        if (typeof row[0] === 'string' && row[0].startsWith('figure ')) sheetCell.set(row[0].slice('figure '.length), String(row[1]));
      }
      // W-117a (ticket check 10, amendment 10): slide C-09 records where each Client Allocation figure prints, as renderC08
      // does; its cells join the screen and the Client Allocation sheet by the same keys (clients.*).
      let c09Joined = 0;
      if (vm.matrices.client.shown) {
        const pptx = new PptxGenJS() as PptxPresentation;
        pptx.layout = 'LAYOUT_WIDE';
        const r = renderC09(pptx, vm, { withoutClient: review.totals.counts.withoutClient, logo: null, measure: cambria, previewMarker: null });
        const c09 = await slideInventory(await postprocessDeck((await pptx.write({ outputType: 'uint8array' })) as Uint8Array, { now: '2026-10-24T00:00:00.000Z', charts: r.charts }, JSZip as never), JSZip);
        assert.ok(r.figures.length > 0);
        for (const loc of r.figures) {
          assert.ok(loc.key.startsWith('clients.'), loc.key);
          const f = figures.get(loc.key)!;
          const t = amountOf(textAt(c09.slides[loc.page - 1]!, loc.cell), f, vm);
          assert.equal(t, holdingText(f), `C-09 ${loc.key} page ${loc.page}`);
          slideText.set(loc.key, t);
          if (sheetCell.has(loc.key)) c09Joined += 1;
        }
        assert.ok(c09Joined > 0, 'C-09 cells are joined to the Client Allocation sheet');
      }
      // W-117b: slide C-10 the same way, by the Distributor Allocation's keys (distributors.*).
      let c10Joined = 0;
      if (vm.matrices.distributor.shown) {
        const pptx = new PptxGenJS() as PptxPresentation;
        pptx.layout = 'LAYOUT_WIDE';
        const r = renderC10(pptx, vm, { withoutDistributor: review.totals.counts.withoutDistributor, logo: null, measure: cambria, previewMarker: null });
        const c10 = await slideInventory(await postprocessDeck((await pptx.write({ outputType: 'uint8array' })) as Uint8Array, { now: '2026-10-24T00:00:00.000Z', charts: r.charts }, JSZip as never), JSZip);
        assert.ok(r.figures.length > 0);
        for (const loc of r.figures) {
          assert.ok(loc.key.startsWith('distributors.'), loc.key);
          const f = figures.get(loc.key)!;
          const t = amountOf(textAt(c10.slides[loc.page - 1]!, loc.cell), f, vm);
          assert.equal(t, holdingText(f), `C-10 ${loc.key} page ${loc.page}`);
          slideText.set(loc.key, t);
          if (sheetCell.has(loc.key)) c10Joined += 1;
        }
        assert.ok(c10Joined > 0, 'C-10 cells are joined to the Distributor Allocation sheet');
      }
      const sheetValue = (at: string): number | string | boolean | null => {
        if (evaluated.has(at)) return evaluated.get(at) as number;
        const [sheet, cell] = at.split('!') as [string, string];
        return sheetByName(wb, sheet).cells.get(cell)?.v ?? null;
      };

      let shared = 0;
      let bigReturns = 0;
      for (const [key, f] of figures) {
        const outputs: string[] = ['screen'];
        const text = f.display.text;
        if (slideText.has(key)) {
          outputs.push('slide');
          // CR-0038: the deck prints no marker, NA for a missing figure, and a dash where a client or distributor holds nothing
          assert.equal(slideText.get(key), /^(clients|distributors)\./.test(key) ? holdingText(f) : plainFigure(f), `${key}: slide text`);
        }
        const at = sheetCell.get(key);
        if (at) {
          outputs.push('sheet');
          const v = sheetValue(at);
          if (f.shown.kind === 'missing') {
            assert.equal(text, MISSING_MARKER, `${key}: a missing figure shows the marker alone`);
            assert.ok(v === null || v === '', `${key}: a missing figure is a blank cell at ${at}, not ${String(v)}`);
          } else {
            assert.equal(typeof v, 'number', `${key}: ${at} holds a number`);
            assert.ok(closeTo(v as number, f.shown.v), `${key}: ${at} = ${String(v)}, the figure is ${f.shown.v}`);
            const [sheet, cell] = at.split('!') as [string, string];
            const excel = withoutZeroSign(excelFormatText(v as number, numberFormatAt(wb, sheet, cell)));
            assert.equal(excel, text, `${key}: ${at} reads as the screen text in its own number format`);
            if (text === '1,900.00%') bigReturns += 1;
          }
        }
        if (outputs.length >= 2) shared += 1;
      }
      assert.ok(shared >= 10, `${shared} figures are shared by two or more outputs`);
      // syn-big-return: Commodity's row and its product row, (0.2 - 0.01) / 0.01 x 100 = 1,900.00% in all three.
      if (id === 'syn-big-return') assert.equal(bigReturns, 2, 'two sheet cells read 1,900.00%');
      // CR-0038: every slice of a pie carries its label, the category and the share as the screen's table prints it.
      const pieLocs = deck.deck!.components[0]!.result.figures.filter((l) => l.cell.startsWith('pie:'));
      const slices = [...vm.charts.asset.slices, ...vm.charts.liquidity.slices].filter((x) => x.pct.shown.kind === 'value');
      assert.equal(pieLocs.length, slices.length);
      for (const loc of pieLocs) {
        const slice = slices.find((x) => x.pct.key === loc.key)!;
        assert.equal(textAt(inv.slides[loc.page - 1]!, loc.cell), `${slice.category} ${slice.pct.display.text}`, `${loc.cell}`);
      }
    });

    test('OD-21: a matrix the screen hides is a sheet the workbook leaves out, and the Read Me says why', async () => {
      await w.exportWorkbook(review, vm);
      const wb = readXlsx(w.last.xlsx!.bytes);
      const names = wb.sheets.map((s) => s.name);
      for (const [m, sheet] of [[vm.matrices.client, 'Client Allocation'], [vm.matrices.distributor, 'Distributor Allocation']] as const) {
        assert.equal(names.includes(sheet), m.shown, `${sheet} written exactly when the screen shows the matrix`);
        if (!m.shown) {
          const readMe = sheetTable(sheetByName(wb, 'Read Me and Controls')).map((r) => r.join(' ')).join('\n');
          assert.ok(readMe.includes(sheet), `the Read Me names ${sheet} as left out`);
        }
      }
    });
  });
}
