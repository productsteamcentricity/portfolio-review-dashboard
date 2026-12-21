// C-46 to C-49 cio-reading (CR-0020 stage 2, W-211; D255, D257): the four supporting CIO pages, one slide each, placed with
// the section each concerns: C-46 Fund quality and risk and C-49 PMS and AIF after Performance (C-22), C-48 Debt portfolio
// after Debt analytics (C-16), C-47 Cost efficiency after Cost analysis (C-25). Each slide prints, from
// views/cio-stage2-vm.ts s2DeckPage (the items ticked "in the deck", the analyst's edit where it stands), in one column
// across the slide: the page's sentences under their part labels in an editable text box, the page's chart drawn as native
// shapes (bars or points, labelled axes, a bar or point a sentence names in gold and labelled; the source and date line
// under it), then its tables as real tables with the screen's seven columns. What does not fit continues on the next slide
// ("(n/N)" in the title, a table's label "(continued)"); the type is never made smaller. A page whose only line is "Nothing
// to report" makes no slide. Nothing is computed or re-worded here; no rank or score exists in the view-model (D-026).

import type { PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { flowBlocks, type FlowBlock } from '../paginate.ts';
import { addOverflow, C21_LAYOUT, headerCell, measuredRowHeight, noteBoxHeight, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel } from './C-15-analytics-equity.ts';
import { observationLead } from './C-13-observations-narrative.ts';
import { uploadLevels, uploadPageDetails, type UploadItem } from '../../upload-marks.ts';
import { deckSetAsideSentences } from '../deck-reasons.ts';
import type { Stage2PageId } from '../../../insights/pages-stage2.ts';
import type { S2ChartVM, S2DeckPage, S2TableVM } from '../../../views/cio-stage2-vm.ts';

/** The slide of each page, and the page of each slide. */
export const C46_IDS: Readonly<Record<Stage2PageId, string>> = { quality: 'C-46', cost: 'C-47', debt: 'C-48', alternates: 'C-49' };
export const C46_PAGE_OF: Readonly<Record<string, Stage2PageId>> = { 'C-46': 'quality', 'C-47': 'cost', 'C-48': 'debt', 'C-49': 'alternates' };
export const C46_LAYOUT = { x: 13, w: 934, lineHeight: 10.8, partGap: 6, chartH: 170, chartRow: 13, chartLeft: 210, chartRight: 120, gap: 10 } as const;
/** The declared sizes of one of the four slides (its shape names carry its own id). */
export const c46Sizes = (id: string): SizeDeclaration => ({ dense: false, roles: { [`${id} text`]: 'body', [`${id} chart label`]: 'chartLabel', [`${id} chart source`]: 'footnote' } });

export type C46Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null;
  /** W-74c: the scope's holdings read from an uploaded statement (the pages read the look-through, as C-44 and C-45). */
  upload?: readonly UploadItem[] };
export type C46Result = { pages: number; tables: string[]; charts: []; drawn: string[]; footnotes: string[]; overflowNotes: string[] };

/** W-232: what one of these slides prints, a stage-2 page (S2DeckPage) or a stage-3 page (views/cio-stage3-vm.ts S3DeckPage,
 * C-50 to C-53): a discussion point carries its number on the page (`n`), printed before it. */
export type CioDeckPageLike = {
  id: string; title: string;
  sections: ReadonlyArray<{ kind: string; heading: string; items: ReadonlyArray<{ text: string; edited: boolean; n?: number }> }>;
  setAside: S2DeckPage['setAside']; pointer: string | null; tables: S2TableVM[]; charts: S2ChartVM[];
};

export const c46Included = <P extends CioDeckPageLike>(page: P | null | undefined): page is P => !!page && (page.sections.some((s) => s.items.length > 0) || page.tables.length > 0);

type Row = { cells: string[]; total: boolean; num: boolean[] };
/** A table cell on the slide: its text, or a "not read" cell's reason code alone, "[a]". */
export const s2SlideCell = (c: { text: string; code?: string }): string => (c.code ? `[${c.code}]` : c.text);

/** The chart, as native shapes, inside the box (x, y, w, h); returns nothing. */
function drawChart(slide: PptxSlide, id: string, c: S2ChartVM, box: { x: number; y: number; w: number; h: number }): void {
  const L = C46_LAYOUT;
  const label = (text: string, x: number, y: number, w: number, align: 'left' | 'right' | 'center', name: string, bold = false): void => {
    slide.addText(xmlSafe(text), { ...inchBox({ x, y, w, h: 10 }), fontFace: FONT, fontSize: typeSize('chartLabel'), bold, color: colour('textBody'), align, valign: 'middle', margin: NO_MARGIN, objectName: name });
  };
  label(c.title, box.x, box.y, box.w, 'left', `${id} chart label`, true);
  const top = box.y + 14;
  const srcH = 10;
  const bottom = box.y + box.h - srcH - 2;
  const rule = (x: number, y: number, w: number, h: number): void => { slide.addShape(SHAPE.rect, { ...inchBox({ x, y, w, h }), fill: { color: colour('grey75') }, line: { type: 'none' }, objectName: `${id} chart axis` }); };
  if (c.kind === 'bars') {
    const n = c.bars.length;
    const row = Math.min(L.chartRow, (bottom - top - 12) / Math.max(n, 1));
    const left = box.x + L.chartLeft; const span = box.w - L.chartLeft - L.chartRight;
    const max = Math.max(...c.bars.map((b) => Math.abs(b.value)), 1e-9);
    c.bars.forEach((b, i) => {
      const y = top + i * row;
      const w = Math.max(0.75, (Math.abs(b.value) / max) * span);
      label(b.label, box.x, y, L.chartLeft - 6, 'right', `${id} chart label`);
      slide.addShape(SHAPE.rect, { ...inchBox({ x: left, y: y + 1.5, w, h: row - 3 }), fill: { color: colour(b.value < 0 ? 'negative' : b.named ? 'gold' : 'tan') }, line: { type: 'none' }, objectName: `${id} chart bar` });
      label(b.text, left + w + 4, y, L.chartRight - 4, 'left', `${id} chart label`);
    });
    rule(left, top, 0.75, n * row);
    label(c.y, left, top + n * row + 1, span, 'left', `${id} chart label`);
  } else {
    const l = box.x + 40; const r = box.x + box.w - 10; const t = top; const b = bottom - 14;
    const xs = c.points.map((p) => p.x); const ys = c.points.map((p) => p.y);
    const pad = (lo: number, hi: number): [number, number] => { const d = hi - lo || Math.abs(hi) || 1; return [lo - d * 0.08, hi + d * 0.08]; };
    const [x0, x1] = pad(Math.min(...xs), Math.max(...xs)); const [y0, y1] = pad(Math.min(...ys, 0), Math.max(...ys));
    const X = (v: number): number => l + ((v - x0) / (x1 - x0)) * (r - l);
    const Y = (v: number): number => t + (1 - (v - y0) / (y1 - y0)) * (b - t);
    rule(l, b, r - l, 0.75); rule(l, t, 0.75, b - t);
    label(`${x0.toFixed(1)}`, l - 15, b + 1, 30, 'center', `${id} chart label`); label(`${x1.toFixed(1)}`, r - 30, b + 1, 30, 'right', `${id} chart label`);
    label(`${y1.toFixed(1)}`, box.x, t - 5, 36, 'right', `${id} chart label`); label(`${y0.toFixed(1)}`, box.x, b - 5, 36, 'right', `${id} chart label`);
    for (const p of c.points) {
      const d = p.named ? 7 : 5;
      slide.addShape(SHAPE.ellipse, { ...inchBox({ x: X(p.x) - d / 2, y: Y(p.y) - d / 2, w: d, h: d }), fill: { color: colour(p.named ? 'gold' : 'tan') }, line: { type: 'none' }, objectName: `${id} chart point` });
      if (p.named) { const w = 160; const right = X(p.x) + 5 + w <= box.x + box.w; label(p.label, right ? X(p.x) + 5 : X(p.x) - 5 - w, Y(p.y) - 5, w, right ? 'left' : 'right', `${id} chart label`); }
    }
    label(c.x, l, b + 1, r - l, 'center', `${id} chart label`);
    label(c.y, l + 4, t, 220, 'left', `${id} chart label`);
  }
  slide.addText(xmlSafe(`${c.source}${c.leftOut ? ` Left out: ${c.leftOut}.` : ''}`), {
    ...inchBox({ x: box.x, y: box.y + box.h - srcH, w: box.w, h: srcH }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true, color: colour('textFootnote'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: `${id} chart source`,
  });
}

export function renderC46(pptx: PptxPresentation, id: string, source: CioDeckPageLike, opts: C46Options): C46Result {
  if (!c46Included(source)) throw new Error(`${id}: the page has nothing to say`);
  const page = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C46_LAYOUT;
  const margin = C21_LAYOUT.table.margin[3] as number;
  const notes = [...observationLead(opts.scopeLabel, opts.asOnText), ...deckSetAsideSentences(page.setAside)];
  // W-74c, as C-45: the line of an uploaded statement whenever the scope has such a holding (DEFAULT AWAITING THE OWNER)
  const levels = uploadLevels(opts.upload && opts.upload.length > 0 ? uploadPageDetails('observations', opts.upload) : []);
  let foot = placeLevel(notes, [], levels[0]!, [], measure, MAX_NOTE_BOX);
  for (const next of levels.slice(1)) {
    if (noteBoxHeight(foot.box, measure) <= MAX_NOTE_BOX + 1e-9) break;
    foot = placeLevel(notes, [], next, [], measure, MAX_NOTE_BOX);
  }
  const reserve = noteBoxHeight(foot.box, measure);
  const bottom = FLOW_LAYOUT.bottom - reserve;
  // the sentences: one text box, a part's heading in bold before its items
  type Run = { text: string; options: { bold?: boolean; italic?: boolean; breakLine: boolean; paraSpaceBefore?: number } };
  const runs: Run[] = page.sections.flatMap((s, si): Run[] => [
    { text: s.heading, options: { bold: true, breakLine: true, ...(si > 0 ? { paraSpaceBefore: L.partGap } : {}) } },
    ...s.items.map((it, i) => ({ text: `${it.n !== undefined ? `${it.n}. ` : s.kind === 'attention' ? `${i + 1}. ` : ''}${it.text}`, options: { breakLine: true } })),
  ]);
  // W-226 (V-201 follow-up): the pointer to the tracking table, under the sentences, when an index-fund reading is left out
  if (page.pointer && runs.length > 0) runs.push({ text: page.pointer, options: { breakLine: true, italic: true, paraSpaceBefore: L.partGap } });
  const textLines = runs.reduce((t, r) => t + measure.lines(r.text, typeSize('body'), Boolean((r.options as { bold?: boolean }).bold), L.w), 0);
  const textH = runs.length > 0 ? textLines * L.lineHeight + (page.sections.length - 1 + (page.pointer ? 1 : 0)) * L.partGap + 4 : 0;
  const chart = page.charts[0] ?? null;
  const chartH = chart ? (chart.kind === 'bars' ? Math.min(L.chartH, 14 + chart.bars.length * L.chartRow + 26) : L.chartH) : 0;
  // the tables, the screen's columns (the first seven)
  const tables: S2TableVM[] = page.tables;
  const colsOf = (t: S2TableVM): number[] => Array.from({ length: t.visible }, (_, i) => i);
  const widthsOf = (t: S2TableVM): number[] => {
    const n = t.visible;
    const first = n <= 4 ? 0.34 : 0.26;
    return colsOf(t).map((i) => (i === 0 ? first : (1 - first) / (n - 1)) * L.w);
  };
  // a "not read" cell prints its reason's code alone (D-029: a dash stands alone in its cell; the code says why), the reasons
  // once under the table
  const rowsOf = (t: S2TableVM): Row[] => t.rows.map((r) => ({ cells: colsOf(t).map((i) => s2SlideCell(r.cells[i]!)), total: r.kind === 'total', num: colsOf(t).map((i) => r.cells[i]!.num) }));
  const notesOf = (t: S2TableVM): string => (t.notes.length > 0 ? `Not read: ${t.notes.map((x) => `[${x.code}] ${x.text}`).join('; ')}.` : '');
  const height = (t: S2TableVM, cells: readonly string[], bold: boolean): number => { const w = widthsOf(t); return measuredRowHeight(cells, w, w.map(() => margin), bold, measure); };
  const blocks: Array<FlowBlock<Row>> = tables.map((t) => {
    const rows = rowsOf(t);
    const note = notesOf(t);
    const noteRow: Row[] = note ? [{ cells: [note], total: false, num: [false] }] : [];
    return {
      id: t.id, labelH: FLOW_LAYOUT.labelH, headerH: height(t, colsOf(t).map((i) => t.head[i]!), true),
      rows: [...rows, ...noteRow], heights: [...rows.map((r) => height(t, r.cells, r.total)), ...noteRow.map((r) => measure.lines(r.cells[0]!, typeSize('footnote'), false, L.w) * 9 + 4)],
    };
  });
  const firstTop = FLOW_LAYOUT.top + (textH > 0 ? textH + L.gap : 0) + (chartH > 0 ? chartH + L.gap : 0);
  const col = (top: number) => [{ x: L.x, top, bottom }];
  const pages = blocks.length > 0 ? flowBlocks(blocks, col(firstTop), col(FLOW_LAYOUT.top), L.gap) : [[]];
  const m = C21_LAYOUT.table.margin;
  const base = { valign: 'middle' as const, border: tableBorders(), margin: [m[0], m[1], m[2], m[3]] as [number, number, number, number] };
  const out: C46Result = { pages: pages.length, tables: [], charts: [], drawn: [], footnotes: [], overflowNotes: [] };
  pages.forEach((pieces, p) => {
    const slide = pptx.addSlide();
    addChrome(slide, { title: page.title, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, out.overflowNotes);
    out.footnotes.push(foot.text);
    if (foot.box.length > 0) {
      const h = reserve - C21_LAYOUT.noteBoxGap;
      slide.addText(foot.box.join(' '), {
        ...inchBox({ x: CHROME.footnote.x, y: FLOW_LAYOUT.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
        color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${id} notes`,
      });
    }
    if (p === 0) {
      if (textH > 0) {
        slide.addText(runs, {
          ...inchBox({ x: L.x, y: FLOW_LAYOUT.top, w: L.w, h: textH }), fontFace: FONT, fontSize: typeSize('body'), color: colour('textBody'),
          align: 'left', valign: 'top', margin: NO_MARGIN, objectName: `${id} text`,
        });
      }
      if (chart) { drawChart(slide, id, chart, { x: L.x, y: FLOW_LAYOUT.top + (textH > 0 ? textH + L.gap : 0), w: L.w, h: chartH }); out.drawn.push(chart.id); }
    }
    for (const piece of pieces) {
      const t = tables.find((x) => x.id === piece.block)!;
      sectionLabel(slide, L.x, piece.y, L.w - 13, { text: piece.continued ? `${t.title} (continued)` : t.title, name: `${id} ${t.id} label` });
      const y = piece.y + FLOW_LAYOUT.labelH;
      const body = piece.rows.filter((r) => r.cells.length > 1 || t.visible === 1);
      const note = piece.rows.find((r) => r.cells.length === 1 && t.visible > 1);
      const w = widthsOf(t);
      const headH = height(t, colsOf(t).map((i) => t.head[i]!), true);
      const rowH = [headH, ...body.map((r) => height(t, r.cells, r.total))];
      const cells: PptxTableCell[][] = [
        colsOf(t).map((i) => headerCell(t.head[i]!)),
        ...body.map((r) => r.cells.map((text, c): PptxTableCell => ({ text, options: { ...base, bold: r.total, color: colour('textBody'), fill: { color: colour(r.total ? 'cream' : 'white') }, align: r.num[c] ? 'right' as const : 'left' as const } }))),
      ];
      const tableH = rowH.reduce((a, b) => a + b, 0);
      slide.addTable(cells, {
        ...inchBox({ x: L.x, y, w: L.w, h: tableH }), colW: w.map((x) => x / 72), rowH: rowH.map((x) => x / 72),
        fontFace: FONT, fontSize: typeSize('table'), margin: C21_LAYOUT.table.margin, autoPage: false, objectName: `${id} ${t.id} table`,
      });
      out.tables.push(t.id);
      if (note) {
        const nh = measure.lines(note.cells[0]!, typeSize('footnote'), false, L.w) * 9 + 4;
        slide.addText(note.cells[0]!, { ...inchBox({ x: L.x, y: y + tableH + 2, w: L.w, h: nh }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true, color: colour('textFootnote'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: `${id} ${t.id} reasons` });
      }
    }
  });
  return out;
}

/** One of C-46 to C-49 for one scope's page, as a content renderer of the frame builder. */
export function c46Renderer(page: S2DeckPage, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: readonly UploadItem[]): ContentRenderer {
  return (pptx, slide, ctx) => {
    const id = slide.id.split(':')[0]!;
    if (C46_PAGE_OF[id] !== page.id) throw new Error(`the ${C46_IDS[page.id]} renderer cannot draw ${slide.id}`);
    const r = renderC46(pptx, id, page, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
