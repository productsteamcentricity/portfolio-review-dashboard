// C-20 Portfolio quants, current (C-20b; parity row E-132; ticket C-20a/C-20b "THE DECK"): the figures section 5's
// Portfolio quants block shows, from the SAME view-model (views/quants-vm.ts), and nothing more (D131, D134, D135, D164,
// D202: the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them): the tiles (funds, the
// 3Y and 5Y weighted average return of current holdings), the table by category with its Total, and the block's sentences
// in the footnote. No score, rank or risk ratio; no engine reason (D102: the screen keeps its technical lines). Every text
// is the view-model's; nothing here computes a figure.
//
// Pages (CR-0039): the tiles as one native strip on the first page; the table sized to the page, its header on every page and the
// Total once, on the last. A figure is printed without a mark; a figure that is not known is "NA".

import type { CellDisplay } from '../../../views/format.ts';
import { type QuantsTableRow, type QuantsVM } from '../../../views/quants-vm.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, type Logo, type SizeDeclaration } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addFittedTable, clientFootnote, deckText, figureText, fittedCell, NA_NOTE, pageHeights, stripTop, underStrip } from '../client-table.ts';
import { DECK_EMPTY } from '../deck-format.ts';
import { CONTENT_AREA, fitTable } from '../fit.ts';
import { addKpiStrip, KPI_STRIP_LAYOUT } from '../native-objects.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C20_ID = 'C-20';
export const C20_SLIDE = 'C-20:current';
export const C20_TITLE = 'Portfolio quants';

const n = (s: string): string => `${C20_ID} ${s}`;
export const C20_NAMES = { table: n('table'), kpis: n('kpis') } as const;

export const C20_LAYOUT = {
  /** Category, funds, share of book, then each return. */
  shares: [3.2, 1, 1.5, 1, 1, 1],
  /** CR-0049: the rows of a few categories grow to this height, so that the table uses the page. */
  rowMax: 64,
  /** Title, footnote, preview marker. */
  textBoxBudget: 3,
} as const;
export const C20_SIZES = { dense: true, roles: {} } as const satisfies SizeDeclaration;

export type C20Figure = { page: number; row: number; cell: string; text: string };
export type C20Result = { pages: number; overflowNotes: string[]; figures: C20Figure[]; footnotes: string[]; charts: [] };
export type C20Options = { logo: Logo | null; measure: Measure; previewMarker: string | null };

/** The view-model's sentences on a mark or a dash: the deck prints neither. */
const MARK_SENTENCES: ReadonlySet<string> = new Set(['S5', 'S5-no-value', 'S6']);

export function renderC20(pptx: PptxPresentation, source: QuantsVM, opts: C20Options): C20Result {
  if (!source.present) throw new Error(`${C20_ID}: ${source.reason}`);
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const texts = (r: QuantsTableRow): string[] => [deckText(r.name), ...r.cells.map((d: CellDisplay) => figureText(d))];
  const header = vm.cols.map(deckText);
  const table = fitTable<QuantsTableRow>({
    joined: true, box: CONTENT_AREA, header, rows: vm.rows, wrap: [0], shares: C20_LAYOUT.shares, rowMax: C20_LAYOUT.rowMax, dense: true, measure,
    cells: (r) => ({ texts: texts(r), bold: r.kind === 'total' }),
    kinds: { isTotal: (r) => r.kind === 'total', isGroupHeader: () => false, totalOnce: true }, reserve: underStrip(vm.rows),
  });
  const na = vm.rows.some((r) => texts(r).includes(DECK_EMPTY.unknown)) || vm.tiles.some((k) => figureText(k.display) === DECK_EMPTY.unknown);
  const footnote = clientFootnote([...vm.sentences.filter((s) => !MARK_SENTENCES.has(s.id) && s.text !== 'Family.').map((s) => s.text), na ? NA_NOTE : ''], measure).text;
  const figures: C20Figure[] = vm.tiles.map((k) => ({ page: 1, row: -1, cell: `kpi:${k.id}`, text: figureText(k.display) }));
  table.pages.forEach((page, p) => {
    const first = p === 0;
    const slide = chromeSlide(pptx, { title: C20_TITLE, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    if (first) addKpiStrip(slide, { ...CONTENT_AREA, h: KPI_STRIP_LAYOUT.h }, vm.tiles.map((k) => ({ value: figureText(k.display), label: k.label, negative: k.display.negative })), C20_NAMES.kpis, true);
    addFittedTable(slide, table, { x: CONTENT_AREA.x, y: stripTop(first), name: C20_NAMES.table }, [
      header.map((h) => fittedCell(table, 'header', h)),
      ...page.rows.map((r) => texts(r).map((t, c) => fittedCell(table, r.kind === 'total' ? 'grandTotal' : 'body', t, { name: c === 0, negative: c > 0 && r.cells[c - 1]!.negative }))),
    ], pageHeights(page));
    page.rows.forEach((r, i) => r.cells.forEach((d, ci) => figures.push({ page: p + 1, row: vm.rows.indexOf(r), cell: `table:${i + 1}:${ci + 1}`, text: figureText(d) })));
  });
  return { pages: table.pages.length, overflowNotes: [], figures, footnotes: table.pages.map(() => footnote), charts: [] };
}

/** C-20 as a content renderer of the frame builder: the current variant only (C-20:proposed is not built). */
export function c20Renderer(vm: QuantsVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C20_SLIDE) throw new Error(`the C-20 renderer cannot draw ${slide.id}: the proposed variant is not built`);
    const r = renderC20(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
