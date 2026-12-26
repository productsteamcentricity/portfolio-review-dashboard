// C-45 funds-same-job (CR-0020, decision D239.4 and .5): page 2 of the CIO pages, "Mutual Funds: how many funds do the
// same job", as section 4 shows it (views/cio-pages-vm.ts cioPage2VM): the engine's opening paragraph in an editable text
// box across the slide, then real tables flowing down the two columns of the analytics grid (C-15's flowBlocks): the equity
// funds (fund, category, value, share of the portfolio, the reading in the owner's labels), the categories, the closest
// pairs, the companies held through the most funds with their rupees, and the engine's lines (sub-scale, both plans, cost).
// What does not fit continues on the next slide; no row is dropped and the type is never made smaller. The overlap heat
// map is C-17's native table on its own slide (renderC17 with all the scope's funds; its fills and legend), never a
// picture; when the deck's Overlap Matrix slide already draws every fund, a line points to it instead of a second copy. Every text is the view-model's; nothing is computed here. No Screener rank exists in the view-model (D-026).

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { flowBlocks, type FlowBlock } from '../paginate.ts';
import { addOverflow, C21_LAYOUT, headerCell, measuredRowHeight, noteBoxHeight, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel } from './C-15-analytics-equity.ts';
import { uploadLevels, uploadPageDetails, type UploadItem } from '../../upload-marks.ts';
import { xmlSafe } from '../postprocess.ts';
import { plainReading } from '../deck-notes.ts';
import { c17Capacity, c17Shown, renderC17 } from './C-17-overlap-matrix.ts';
import type { OverlapVM } from '../../../views/overlap-vm.ts';
import { CIO_PAGE2_TITLE, type CioPage2VM } from '../../../views/cio-pages-vm.ts';

export const C45_ID = 'C-45';
export const C45_TITLE = CIO_PAGE2_TITLE;
/** The title of the heat-map slide (a default awaiting the owner). */
export const C45_MATRIX_TITLE = 'Mutual Funds: overlap of the equity funds';
/** The line that stands for the heat map when the deck's Overlap Matrix slide (C-17) already draws every fund (a default
 * awaiting the owner). */
export const C45_ON_C17 = 'The overlap of every pair of these funds is on the Overlap Matrix slide.';
/** The line that points to the Overlap Matrix slide, given the matrix of every fund ticked there: true of what that slide shows. When it
 * is cut, what it shows (C-17's own words); when a fund of this page has no holdings list, no word of its pairs; null when the
 * matrix is not of the equity funds. */
export function c45MatrixLine(matrix: OverlapVM, page: CioPage2VM, measure: Measure): string | null {
  if (!c45Included(page) || page.heatFunds.length < 2) return null;
  const pick = c17Shown(matrix, c17Capacity(measure));
  if (pick.hybrids) return null;
  const shown = pick.vm.funds.length;
  if (shown < pick.of) return `The Overlap Matrix slide shows ${shown} funds, the largest by value${pick.added ? ' and the pair with the highest overlap' : ''}.`;
  return page.heatFunds.length < page.funds.length ? 'The overlap of every pair of these funds with a holdings list is on the Overlap Matrix slide.' : C45_ON_C17;
}
/** The page's sentence on the hybrid funds, for the deck: its matrix has none (CR-0038), while the screen's shows them. */
export const deckHybridLine = (text: string): string => text
  .replace(/Pairs with (.+?), the one hybrid fund that the overlap matrix holds, are left out here, as on page 1; the matrix shows them\./, (_all, name: string) => `Only pairs of equity funds are counted: pairs with ${name}, a hybrid fund, are left out.`)
  .replace(/Pairs with any of the (.+?) hybrid funds that the overlap matrix holds are left out here, as on page 1; the matrix shows them\./, (_all, n: string) => `Only pairs of equity funds are counted: pairs with any of the ${n} hybrid funds are left out.`);
/** Rows of the closest pairs and of the companies on the slide (the screen lists the engine's fifteen). Defaults awaiting the owner. */
export const C45_TOP = 6;
export const C45_LAYOUT = { x: 13, w: 934, lineHeight: 10.8, gap: 10, textBoxBudget: 12 } as const;
export const C45_SIZES = { dense: false, roles: { 'C-45 opening': 'body', 'C-45 lines': 'body' } } as const satisfies SizeDeclaration;

type Row = string[];
const BLOCKS = {
  funds: { label: 'Equity funds', head: ['Fund', 'Category', 'Value', 'Share', 'View'], w: [0.31, 0.2, 0.15, 0.1, 0.24] },
  categories: { label: 'Categories', head: ['Category', 'Funds', 'Value', 'Share of equity funds'], w: [0.42, 0.13, 0.2, 0.25] },
  pairs: { label: 'Closest pairs', head: ['Fund', 'Fund', 'Overlap', 'Companies in common'], w: [0.33, 0.33, 0.14, 0.2] },
  companies: { label: 'Companies held through the most funds', head: ['Company', 'Funds', 'Exposure'], w: [0.55, 0.15, 0.3] },
  lines: { label: 'What the tables show', head: [] as string[], w: [1] },
} as const;
type BlockId = keyof typeof BLOCKS;

export type C45Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null;
  /** W-205 round 3 (W-74c): the scope's holdings read from an uploaded statement (upload-marks.ts scopeUploadItems). */
  upload?: readonly UploadItem[] };
export type C45Result = { pages: number; matrixPages: number; tables: string[]; footnotes: string[]; overflowNotes: string[]; charts: [] };

export function c45Included(vm: CioPage2VM | null | undefined): vm is Extract<CioPage2VM, { mode: 'page' }> {
  return !!vm && vm.mode === 'page';
}

export function renderC45(pptx: PptxPresentation, source: CioPage2VM, opts: C45Options, matrix?: OverlapVM | null, matrixLine: string | null = null): C45Result {
  if (!c45Included(source)) throw new Error('C-45: the portfolio has too few equity funds for the page');
  const whole = xmlSafeCopy(source);
  const vm = { ...whole, opening: plainReading(whole.opening) };
  const { measure } = opts;
  const L = C45_LAYOUT;
  const margin = C21_LAYOUT.table.margin[3] as number;
  const colW = Math.min(...FLOW_LAYOUT.columns.map((c) => c.w));
  const widths = (id: BlockId, w: number): number[] => BLOCKS[id].w.map((f) => f * w);
  const rowsOf: Record<BlockId, Row[]> = {
    funds: vm.funds.map((f) => [f.label, f.category, f.value, f.share, plainReading(f.reading)]),
    categories: vm.categories.map((c) => [c.category, c.funds, c.value, c.share]),
    pairs: vm.pairs.slice(0, C45_TOP).map((p) => [p.a, p.b, p.overlap, p.common]),
    companies: vm.companies.slice(0, C45_TOP).map((c) => [c.label, c.funds, c.value]),
    lines: [...vm.lines.map((l) => [plainReading(deckHybridLine(l.text))]), ...(matrixLine ? [[matrixLine]] : [])],
  };
  const height = (id: BlockId, row: Row, bold: boolean): number => {
    const w = widths(id, colW);
    return id === 'lines' ? measure.lines(row[0]!, typeSize('body'), false, colW) * L.lineHeight + 4 : measuredRowHeight(row, w, w.map(() => margin), bold, measure);
  };
  const blocks: Array<FlowBlock<Row>> = (Object.keys(BLOCKS) as BlockId[]).filter((id) => rowsOf[id].length > 0).map((id) => ({
    id, labelH: FLOW_LAYOUT.labelH, headerH: BLOCKS[id].head.length > 0 ? height(id, [...BLOCKS[id].head], true) : 0,
    rows: rowsOf[id], heights: rowsOf[id].map((r) => height(id, r, false)),
  }));
  const notes = opts.asOnText ? [`Portfolio as on ${xmlSafe(opts.asOnText)}.`] : [];
  // W-205 round 3 (W-74c): a slide that prints a figure read from an uploaded statement carries the line on the slide itself;
  // the CIO pages read the look-through throughout, so the line prints whenever the scope has such a holding (DEFAULT AWAITING
  // THE OWNER). The forms of uploadLevels in order, the first whose box fits the notes' room.
  const levels = uploadLevels(opts.upload && opts.upload.length > 0 ? uploadPageDetails('observations', opts.upload) : []);
  let foot = placeLevel(notes, [], levels[0]!, [], measure, MAX_NOTE_BOX);
  for (const next of levels.slice(1)) {
    if (noteBoxHeight(foot.box, measure) <= MAX_NOTE_BOX + 1e-9) break;
    foot = placeLevel(notes, [], next, [], measure, MAX_NOTE_BOX);
  }
  const reserve = noteBoxHeight(foot.box, measure);
  const bottom = FLOW_LAYOUT.bottom - reserve;
  const openingH = vm.opening ? measure.lines(vm.opening, typeSize('body'), false, L.w) * L.lineHeight : 0;
  const firstTop = FLOW_LAYOUT.top + (openingH > 0 ? openingH + L.gap : 0);
  const cols = (top: number) => FLOW_LAYOUT.columns.map((c) => ({ x: c.x, top, bottom }));
  const pages = flowBlocks(blocks, cols(firstTop), cols(FLOW_LAYOUT.top), L.gap);
  const footnotes: string[] = [];
  const overflowNotes: string[] = [];
  const tables: string[] = [];
  const m = C21_LAYOUT.table.margin;
  const base = { valign: 'middle' as const, border: tableBorders(), margin: [m[0], m[1], m[2], m[3]] as [number, number, number, number] };
  pages.forEach((pieces, p) => {
    const slide = chromeSlide(pptx, { title: C45_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    footnotes.push(foot.text);
    if (foot.box.length > 0) {
      const h = reserve - C21_LAYOUT.noteBoxGap;
      slide.addText(foot.box.join(' '), {
        ...inchBox({ x: CHROME.footnote.x, y: FLOW_LAYOUT.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
        color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${C45_ID} notes`,
      });
    }
    if (p === 0 && openingH > 0) {
      slide.addText(vm.opening, {
        ...inchBox({ x: L.x, y: FLOW_LAYOUT.top, w: L.w, h: openingH }), fontFace: FONT, fontSize: typeSize('body'), color: colour('textBody'),
        align: 'left', valign: 'top', margin: NO_MARGIN, objectName: `${C45_ID} opening`,
      });
    }
    for (const piece of pieces) {
      const id = piece.block as BlockId;
      const col = FLOW_LAYOUT.columns[piece.column]!;
      const def = BLOCKS[id];
      sectionLabel(slide, col.x, piece.y, col.w - 13, { text: piece.continued ? `${def.label} (continued)` : def.label, name: `${C45_ID} ${id} label` });
      const y = piece.y + FLOW_LAYOUT.labelH;
      if (id === 'lines') {
        const h = piece.rows.reduce((a, r) => a + height(id, r, false), 0);
        slide.addText(piece.rows.map((r, i) => ({ text: r[0]!, options: i < piece.rows.length - 1 ? { breakLine: true } : {} })), {
          ...inchBox({ x: col.x, y, w: col.w, h }), fontFace: FONT, fontSize: typeSize('body'), color: colour('textBody'),
          align: 'left', valign: 'top', paraSpaceAfter: 4, margin: NO_MARGIN, objectName: `${C45_ID} lines`,
        });
        continue;
      }
      const w = widths(id, col.w);
      const headH = height(id, [...def.head], true);
      const rowH = [headH, ...piece.rows.map((r) => height(id, r, false))];
      const cells: PptxTableCell[][] = [
        def.head.map(headerCell),
        ...piece.rows.map((r) => r.map((t, c): PptxTableCell => ({ text: t, options: { ...base, color: colour('textBody'), fill: { color: colour('white') }, align: c === 0 || (id === 'pairs' && c === 1) || (id === 'funds' && (c === 1 || c === 4)) ? 'left' as const : 'right' as const } }))),
      ];
      slide.addTable(cells, {
        ...inchBox({ x: col.x, y, w: col.w, h: rowH.reduce((a, b) => a + b, 0) }), colW: w.map((x) => x / 72), rowH: rowH.map((x) => x / 72),
        fontFace: FONT, fontSize: typeSize('table'), margin: C21_LAYOUT.table.margin, autoPage: false, objectName: `${C45_ID} ${id} table`,
      });
      tables.push(id);
    }
  });
  // The heat map: C-17's matrix on its own slide(s), on all the scope's funds with a company list (the engine's chart spec).
  const matrixPages = matrix && matrix.unavailable === null && matrix.matrix.fundIndexes.length >= 2
    ? renderC17(pptx, matrix, { logo: opts.logo, previewMarker: opts.previewMarker, measure, scopeLabel: opts.scopeLabel, post: { title: C45_MATRIX_TITLE, lead: [] } }).pages
    : 0;
  return { pages: pages.length + matrixPages, matrixPages, tables, footnotes, overflowNotes, charts: [] };
}

/** C-45 for one scope's page 2 and the overlap view-model of all its funds, as a content renderer of the frame builder. */
export function c45Renderer(vm: CioPage2VM, matrix: OverlapVM | null, scopeLabel: string, asOnText: string | null, measure: Measure, matrixLine: string | null = null, upload?: readonly UploadItem[]): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C45_ID) throw new Error(`the C-45 renderer cannot draw ${slide.id}`);
    const r = renderC45(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}) }, matrix, matrixLine);
    return { pages: r.pages, charts: r.charts };
  };
}
