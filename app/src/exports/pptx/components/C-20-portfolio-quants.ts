// C-20 Portfolio quants, current (C-20b; parity row E-132; ticket C-20a/C-20b "THE DECK"): the figures section 5's
// Portfolio quants block shows, from the SAME view-model (views/quants-vm.ts), and nothing more (D131, D134, D135, D164,
// D202: the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them): the tiles (funds, the
// 3Y and 5Y weighted average return of current holdings), the table by category with its Total, and the block's sentences
// in the footnote. No score, rank or risk ratio; no engine reason (D102: the screen keeps its technical lines). Every text
// is the view-model's; nothing here computes a figure.
//
// Pages: the tiles on the first page only; the table paginated with its header on every page and the Total once, on the
// last page; a continuation page's table starts where the tiles were. On each page the dash and p sentences only where that
// page prints a dash or a p, protected with the date sentence and D202's sentence; the others may move to the slide notes.

import type { CellDisplay } from '../../../views/format.ts';
import { DASH_NO_VALUE_SENTENCE, DASH_SENTENCE, P_SENTENCE, type QuantsTableRow, type QuantsVM } from '../../../views/quants-vm.ts';
import { STATUS } from '../../../model/status.ts';
import { MISSING_MARKER, PARTIAL_MARKER } from '../../../config/formats.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { addChrome, colour, FONT, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { KPI, kpiTile, sectionLabel } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, CONTINUED, displayText, fitFootnote, headerCell, markedRuns, measuredRowHeight, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C20_ID = 'C-20';
export const C20_SLIDE = 'C-20:current';
export const C20_TITLE = 'Portfolio quants';
/** The section label, the screen table's caption. */
export const C20_LABEL = 'Portfolio quants by category';

const n = (s: string): string => `${C20_ID} ${s}`;
export const C20_NAMES = { sectionLabel: n('section label'), table: n('table'), kpi: (id: string): string => n(`kpi ${id}`) } as const;

export const C20_LAYOUT = {
  sectionLabel: { x: 13, y: 76, textW: 900 },
  kpis: { x: 13, step: 156, y: 101.5 },
  table: {
    x: 13, y: 157, continuedY: 101.5, bottom: 495, width: 934,
    /** Funds, Share of book (%), then each return; Category takes the rest (604). Defaults awaiting the owner. */
    fundsW: 60, shareW: 90, tenorW: 60,
  },
  /** Title, footnote, preview marker, section label, three KPI values and three KPI labels. */
  textBoxBudget: 10,
} as const;

/** The sizes built (D9): not dense; the tiles at the KPI tokens (blocks.ts kpiTile), the table at the table token. */
export const C20_SIZES = { dense: false, roles: {} } as const satisfies SizeDeclaration;

export type C20Figure = { page: number; row: number; cell: string; text: string };
export type C20Result = { pages: number; overflowNotes: string[]; figures: C20Figure[]; footnotes: string[]; charts: [] };
export type C20Options = { logo: Logo | null; measure: Measure; previewMarker: string | null };

const isDash = (d: CellDisplay, status: string): boolean => d.text === MISSING_MARKER && d.footnoteStatus === status;

/** The footnote of a page: the view-model's sentences in its order, the mark sentences only where the page prints the mark. */
function footOf(vm: Extract<QuantsVM, { present: true }>, cells: readonly CellDisplay[], measure: Measure) {
  const has = {
    S5: cells.some((d) => isDash(d, STATUS.NOT_AVAILABLE)),
    'S5-no-value': cells.some((d) => isDash(d, STATUS.NOT_APPLICABLE)),
    S6: cells.some((d) => d.marker === PARTIAL_MARKER),
  } as Record<string, boolean>;
  const sentences = vm.sentences.filter((s) => !(s.id in has) || has[s.id]).map((s) => s.text);
  const marks = [DASH_SENTENCE, DASH_NO_VALUE_SENTENCE, P_SENTENCE].filter((s) => sentences.includes(s));
  const protectedOnes = vm.sentences.filter((s) => s.id === 'S1' || s.id === 'negative').map((s) => s.text);
  return fitFootnote(sentences, measure, [...protectedOnes, ...marks]);
}

function bodyRow(r: QuantsTableRow): PptxTableCell[] {
  const total = r.kind === 'total';
  const fill = { color: total ? colour('grey85') : colour('white') };
  const base = { bold: total, color: colour('ink'), fill, valign: 'middle' as const, border: tableBorders() };
  return [
    { text: r.name, options: { ...base, align: 'left' } },
    ...r.cells.map((d): PptxTableCell => ({ text: markedRuns(d.text, d.marker ? [d.marker] : []), options: { ...base, color: d.negative ? colour('negative') : colour('ink'), align: 'center' } })),
  ];
}

export function renderC20(pptx: PptxPresentation, source: QuantsVM, opts: C20Options): C20Result {
  if (!source.present) throw new Error(`${C20_ID}: ${source.reason}`);
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const t = C20_LAYOUT.table;
  const widths = [t.width - t.fundsW - t.shareW - 3 * t.tenorW, t.fundsW, t.shareW, t.tenorW, t.tenorW, t.tenorW];
  const lefts = widths.map(() => C21_LAYOUT.table.margin[3] as number);
  const headerH = measuredRowHeight([...vm.cols], widths, lefts, true, measure);
  const heights = vm.rows.map((r) => measuredRowHeight([r.name, ...r.cells.map(displayText)], widths, lefts, r.kind === 'total', measure));
  const tileCells = vm.tiles.map((k) => k.display);
  const rowCells = (rows: readonly QuantsTableRow[]): CellDisplay[] => rows.flatMap((r) => r.cells);
  const pages = paginateTable(vm.rows, heights, { top: t.y, bottom: t.bottom }, { top: t.continuedY, bottom: t.bottom }, headerH, {
    isTotal: (r) => r.kind === 'total', isGroupHeader: () => false, totalOnce: true,
    // the tiles' marks count on the first page only; a page whose protected sentences do not fit takes fewer rows
    fits: (rows) => footOf(vm, rowCells(rows), measure).fits,
  });
  const figures: C20Figure[] = [];
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  const kpiLabelW = KPI.w - 2 * KPI.pad;
  pages.forEach((page, p) => {
    const first = p === 0;
    const foot = footOf(vm, [...(first ? tileCells : []), ...rowCells(page.rows)], measure);
    footnotes.push(foot.text);
    const slide = pptx.addSlide();
    addChrome(slide, { title: C20_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    sectionLabel(slide, C20_LAYOUT.sectionLabel.x, C20_LAYOUT.sectionLabel.y, C20_LAYOUT.sectionLabel.textW, { text: page.continued ? `${C20_LABEL}${CONTINUED}` : C20_LABEL, name: C20_NAMES.sectionLabel });
    if (first) {
      vm.tiles.forEach((k, i) => {
        const labelLines = measure.lines(k.label, typeSize('kpiLabel'), false, kpiLabelW) > 1 ? 2 : 1;
        kpiTile(slide, C20_LAYOUT.kpis.x + i * C20_LAYOUT.kpis.step, C20_LAYOUT.kpis.y, { display: k.display, label: k.label, name: C20_NAMES.kpi(k.id), labelLines });
        figures.push({ page: p + 1, row: -1, cell: `kpi:${k.id}`, text: displayText(k.display) });
      });
    }
    const y = first ? t.y : t.continuedY;
    const rows: PptxTableCell[][] = [vm.cols.map(headerCell), ...page.rows.map(bodyRow)];
    const rowH = [headerH, ...page.rows.map((r) => heights[vm.rows.indexOf(r)] as number)];
    slide.addTable(rows, {
      ...inchBox({ x: t.x, y, w: t.width, h: rowH.reduce((a, x) => a + x, 0) }),
      colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
      margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C20_NAMES.table,
    });
    page.rows.forEach((r, i) => r.cells.forEach((d, ci) => figures.push({ page: p + 1, row: vm.rows.indexOf(r), cell: `table:${i + 1}:${ci + 1}`, text: displayText(d) })));
  });
  return { pages: pages.length, overflowNotes, figures, footnotes, charts: [] };
}

/** C-20 as a content renderer of the frame builder: the current variant only (C-20:proposed is not built). */
export function c20Renderer(vm: QuantsVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C20_SLIDE) throw new Error(`the C-20 renderer cannot draw ${slide.id}: the proposed variant is not built`);
    const r = renderC20(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
