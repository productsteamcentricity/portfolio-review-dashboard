// C-26 Current vs Sample (W-179; parity row E-62): the live deck's CVS slide (08_exporters.js), drawn from section 6's
// view-model (views/cvs-vm.ts) and nothing else: no hard-coded fallback rows (N-5). Native and editable: two tables and a
// clustered column chart, Cambria, sizes and colours from the design tokens.
//
// Left: the allocation table as the live slide has it (Particulars, Current and Sample allocation and expected return,
// Delta Alloc), with the screen's group totals and headers in the screen's words "Exp. Return %" (KI-081). Right: the
// projections the screen shows (inflation-adjusted return; nominal and real values after 3, 5 and 10 years; the
// difference), which the live slide left out (KI-081); the Unallocated footnote (KI-067, OD-29) as the slide's statement;
// a chart of the allocation by asset class, current against sample (the group rows of the table). The footnote: the live
// slide's "Illustrative projections ..." line.

import { CVS, unallocatedName, cvsSlideLead, type CvsVM } from '../../../views/cvs-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { CHART } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { clientFootnote, deckSpelling, NA_NOTE } from '../client-table.ts';
import { DECK_EMPTY, deckChange } from '../deck-format.ts';
import { HYBRID_SPLIT_NOTE } from '../../../views/ips-vm.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { headerCell, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { xmlSafe } from '../postprocess.ts';

export const C26_ID = 'C-26';
export const C26_TITLE = CVS.slideTitle;

const n = (s: string): string => `${C26_ID} ${s}`;
export const C26_NAMES = { lead: n('lead'), table: n('allocation table'), projections: n('projections table'), note: n('note'), chart: n('chart') } as const;

export const C26_LAYOUT = {
  lead: { x: 13, y: 72, w: 934, h: 14 },
  table: { x: 13, y: 92, w: 560, colW: [176, 77, 77, 77, 77, 76] },
  proj: { x: 587, y: 92, w: 360, colW: [150, 70, 70, 70] },
  rowH: 14.4,
  /** The note's box under the projections: at most this tall at 8 pt, else 7 pt and the whole note in the slide notes too. */
  noteMaxH: 150,
  gap: 8,
  bottom: 495,
  chartMinH: 120,
  /** Title, footnote, preview marker, lead line and the note. */
  textBoxBudget: 5,
} as const;

export type C26Figure = { table: 'allocation' | 'projections'; row: number; col: number; text: string };
export type C26Result = { pages: 1; figures: C26Figure[]; chart: { categories: string[]; current: number[]; sample: number[] }; notes: string[]; charts: [] };
export type C26Options = { logo: Logo | null; measure: Measure; previewMarker: string | null };

type Present = Extract<CvsVM, { present: true }>;

/** The deck's text rule (D-029: no en or em dash, but a cell that is the missing marker alone): "Debt – AIF" reads "Debt AIF",
 * "Valuation After 3Y — Nominal" reads "Valuation After 3Y, Nominal", "shown as —" reads "shown as NA"; CR-0043: a cell that is the marker alone reads "NA". */
export function c26Text(t: string): string {
  const flat = t.replace(/^[+-](?=0(?:\.0+)?(?:%| Cr| L)?$)/, () => ''); // CR-0043: no change has no sign, so no colour
  return deckSpelling(flat).replace(/shown as —/g, () => 'shown as NA').replace(/ – /g, () => ' ').replace(/ — /g, () => ', ').replace(/^—$/, () => DECK_EMPTY.unknown);
}

/** The allocation table's rows as text, cell for cell what the slide prints (the tests compare it with the view-model). */
export function c26AllocationRows(vm: Present): string[][] {
  const rows: string[][] = [[...CVS.slideHead]];
  for (const g of vm.groups) {
    rows.push([g.label, g.currAlloc, g.currRet, g.propAlloc, g.propRet, '']);
    for (const r of g.rows) rows.push([r.label, `${r.cells[0]!.text}%`, `${r.cells[1]!.text}%`, `${r.cells[2]!.text}%`, `${r.cells[3]!.text}%`, deckChange(r.deltaText)]);
  }
  const u = vm.unalloc;
  if (u) rows.push([unallocatedName(), u.caText, u.cr === null ? '—' : `${u.crText}%`, u.paText, u.pr === null ? '—' : `${u.prText}%`, deckChange(u.deltaText)]);
  rows.push([CVS.grand, vm.grand.currAlloc.replace(' ⚠', () => ''), vm.grand.currRet, vm.grand.propAlloc.replace(' ⚠', () => ''), vm.grand.propRet, '']);
  return rows.map((r) => r.map(c26Text));
}

/** The projections table's rows as text. */
export function c26ProjectionRows(vm: Present): string[][] {
  const rows: string[][] = [[...CVS.slideProjHead], [vm.comp.inflLabel, vm.comp.cadj, vm.comp.padj, '']];
  for (const y of vm.comp.years) {
    rows.push([y.label, y.cn, y.pn, y.dn]);
    rows.push([CVS.real, y.cr, y.pr, '']);
  }
  return rows.map((r) => r.map(c26Text));
}

const negOrPos = (t: string): string => (t.startsWith('+') ? colour('positive') : t.startsWith('-') ? colour('negative') : colour('ink'));

export function renderC26(pptx: PptxPresentation, source: CvsVM, opts: C26Options): C26Result {
  if (!source.present) throw new Error(`${C26_ID}: ${source.reason}`);
  const vm = xmlSafeCopy(source);
  const slideNote = vm.slideNote === null ? null : c26Text(vm.slideNote);
  const L = C26_LAYOUT;
  const size = typeSize('dense');
  const slide = chromeSlide(pptx, { title: C26_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker,
    footnote: clientFootnote([CVS.slideIllustrative, vm.hybridSplit ? HYBRID_SPLIT_NOTE : '', vm.arbitrageAsDebt ?? '', [...c26AllocationRows(vm), ...c26ProjectionRows(vm)].flat().includes(DECK_EMPTY.unknown) ? NA_NOTE : ''], opts.measure).text });
  slide.addText(cvsSlideLead(vm), { ...inchBox(L.lead), fontFace: FONT, fontSize: size, color: colour('textLabel'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: C26_NAMES.lead });

  const figures: C26Figure[] = [];
  const border = tableBorders();
  const body = (text: string, o: { bold?: boolean; fill: string; align: 'left' | 'center'; color?: string; italic?: boolean }): PptxTableCell =>
    ({ text, options: { bold: !!o.bold, italic: !!o.italic, color: o.color ?? colour('ink'), fill: { color: o.fill }, align: o.align, valign: 'middle', border } });

  const alloc = c26AllocationRows(vm);
  let k = 0;
  const kinds: Array<'head' | 'group' | 'row' | 'un' | 'grand'> = ['head'];
  for (const g of vm.groups) { kinds.push('group'); for (const _r of g.rows) kinds.push('row'); }
  if (vm.unalloc) kinds.push('un');
  kinds.push('grand');
  // each row as tall as its text needs (a heading or a long label takes two lines), so nothing is drawn over the table's end
  const heightsOf = (rows: readonly (readonly string[])[], colW: readonly number[], bold: (r: number) => boolean): number[] => rows.map((row, r) => {
    const lines = Math.max(1, ...row.map((text, c) => opts.measure.lines(text, size, bold(r), (colW[c] as number) - 8)));
    return Math.max(L.rowH, lines * size * 1.2 + 4);
  });
  const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
  const allocH = heightsOf(alloc, L.table.colW, (r) => kinds[r] !== 'row');
  const allocCells: PptxTableCell[][] = alloc.map((row, i) => {
    const kind = kinds[i]!;
    if (kind === 'head') return row.map(headerCell);
    if (kind === 'row') k++;
    return row.map((t, c) => {
      const align = c === 0 ? 'left' as const : 'center' as const;
      if (kind === 'group') return body(t, { bold: true, fill: colour('tan'), align });
      if (kind === 'grand') return body(t, { bold: true, fill: colour('ink'), color: colour('white'), align });
      if (kind === 'un') return body(t, { bold: c === 0, fill: colour('honey'), align, ...(c === 5 ? { color: negOrPos(t) } : {}) });
      const cell = body(t, { fill: k % 2 === 1 ? colour('white') : colour('cream'), align, ...(c === 5 ? { color: negOrPos(t) } : {}) });
      // a row under its group: indented by its left margin, as the screen's product rows
      return c === 0 ? { ...cell, options: { ...cell.options, margin: [2, 4, 2, 14] } } : cell;
    });
  });
  alloc.forEach((row, r) => row.forEach((text, c) => figures.push({ table: 'allocation', row: r, col: c, text })));
  slide.addTable(allocCells, {
    ...inchBox({ x: L.table.x, y: L.table.y, w: L.table.w, h: sum(allocH) }),
    colW: L.table.colW.map((w) => w / 72), rowH: allocH.map((h) => h / 72), fontFace: FONT, fontSize: size,
    margin: [2, 4, 2, 4], autoPage: false, objectName: C26_NAMES.table,
  });

  const proj = c26ProjectionRows(vm);
  const projCells: PptxTableCell[][] = proj.map((row, i) => (i === 0 ? row.map(headerCell) : row.map((t, c) => body(t, {
    fill: i % 2 === 1 ? colour('panel') : colour('white'), align: c === 0 ? 'left' : 'center', italic: c === 0 && row[0] === CVS.real,
    ...(c === 3 ? { color: negOrPos(t), bold: true } : {}),
  }))));
  proj.forEach((row, r) => row.forEach((text, c) => figures.push({ table: 'projections', row: r, col: c, text })));
  const projHs = heightsOf(proj, L.proj.colW, (r) => r === 0);
  const projH = sum(projHs);
  slide.addTable(projCells, {
    ...inchBox({ x: L.proj.x, y: L.proj.y, w: L.proj.w, h: projH }),
    colW: L.proj.colW.map((w) => w / 72), rowH: projHs.map((h) => h / 72), fontFace: FONT, fontSize: size,
    margin: [2, 4, 2, 4], autoPage: false, objectName: C26_NAMES.projections,
  });

  let y = L.proj.y + projH + L.gap;
  const notes: string[] = [];
  if (slideNote) {
    const at = (pt: number): number => opts.measure.lines(slideNote, pt, false, L.proj.w) * pt * 1.2;
    let pt = 8;
    if (at(pt) > L.noteMaxH) { pt = 7; notes.push(slideNote); slide.addNotes(slideNote); }
    const h = Math.min(L.noteMaxH, at(pt));
    slide.addText(slideNote, { ...inchBox({ x: L.proj.x, y, w: L.proj.w, h }), fontFace: FONT, fontSize: pt, italic: true, color: colour('textFootnote'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: C26_NAMES.note });
    y += h + L.gap;
  }

  const categories = [...vm.groups.map((g) => g.label), ...(vm.unalloc ? [unallocatedName()] : [])].map(c26Text);
  const r2 = (v: number): number => Math.round(v * 100) / 100;
  const current = [...vm.groups.map((g) => r2(g.ca)), ...(vm.unalloc ? [vm.unalloc.ca] : [])];
  const sample = [...vm.groups.map((g) => r2(g.pa)), ...(vm.unalloc ? [vm.unalloc.pa] : [])];
  const chartH = Math.max(L.chartMinH, L.bottom - y);
  const text = colour('textBody');
  slide.addChart(CHART.bar, [
    { name: CVS.current, labels: categories.map(xmlSafe), values: current },
    { name: CVS.sample, labels: categories.map(xmlSafe), values: sample },
  ], {
    ...inchBox({ x: L.proj.x, y: L.bottom - chartH, w: L.proj.w, h: chartH }),
    barDir: 'col', barGrouping: 'clustered', chartColors: [colour('grey75'), colour('gold')],
    showValue: true, dataLabelFormatCode: '0.00"%"', dataLabelFontFace: FONT, dataLabelFontSize: 7, dataLabelColor: text,
    showLegend: true, legendPos: 'b', legendFontFace: FONT, legendFontSize: typeSize('legend'), legendColor: text,
    showTitle: true, title: CVS.chartTitle, titleFontFace: FONT, titleFontSize: typeSize('panelHeading'), titleColor: colour('ink'),
    valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
    catAxisLabelFontFace: FONT, catAxisLabelFontSize: 7, catAxisLabelColor: text,
    altText: xmlSafe(`${CVS.chartTitle}: ${CVS.current} against ${CVS.sample}`), objectName: C26_NAMES.chart,
  });
  return { pages: 1, figures, chart: { categories, current, sample }, notes, charts: [] };
}

/** C-26 as a content renderer of the frame builder. */
export function c26Renderer(vm: CvsVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C26_ID) throw new Error(`the C-26 renderer cannot draw ${slide.id}`);
    const r = renderC26(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
