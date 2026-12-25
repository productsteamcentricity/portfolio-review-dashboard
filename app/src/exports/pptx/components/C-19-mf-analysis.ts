// C-19 Mutual fund analysis by category (parity row E-63; U-30): the live page's per-category "MUTUAL FUND ANALYSIS"
// slides (08_exporters.js) drawn from section 5's view-model (views/mfa-vm.ts `slides.c19`): per category, the line of its
// risk category, universe size and benchmarks; the universe average row, the benchmark rows and at most ten funds a
// slide, each metric cell green or red against the universe average as on the screen; the colour legend and the
// age-gate line in the footnote. Dense (8 pt, deck-design-system.md: C-19 is declared dense). Every text is the
// view-model's; a page whose names wrap past the table's room continues on the next slide with the header again.

import type { C19Category, C19Row } from '../../../views/mfa-vm.ts';
import { LEGEND, NO_BM, NO_BM_NOTE, SLIDE_COLS } from '../../../views/mfa-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, fitFootnote, headerCell, tableBorders, xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C19_ID = 'C-19';
const n = (s: string): string => `${C19_ID} ${s}`;
export const C19_NAMES = { table: n('table'), sub: n('categories line') } as const;

export const C19_LAYOUT = {
  sub: { x: 13, y: 74, w: 934, h: 14 },
  table: { x: 13, y: 92, bottom: 495, width: 934, colW: [302, 72, 62, 62, 70, 62, 66, 62, 70, 66] },
  /** Title, footnote, preview marker and the categories line. */
  textBoxBudget: 4,
  /** 8 pt Cambria at 1.2 em, and the cell's top and bottom margins. */
  lineHeight: 9.6,
} as const;

/** The sizes built (D9): dense, the table at the dense token. */
export const C19_SIZES = { dense: true, roles: { 'C-19 categories line': 'tableCaption' } } as const satisfies SizeDeclaration;

export type C19Figure = { page: number; row: number; cell: string; text: string; tone: string | null };
export type C19Result = { pages: number; overflowNotes: string[]; figures: C19Figure[]; footnotes: string[]; charts: [] };

const margin = C21_LAYOUT.table.margin;
function rowHeight(texts: readonly string[], bold: boolean, measure: Measure): number {
  const lines = texts.reduce((most, t, c) => Math.max(most, measure.lines(t, typeSize('dense'), bold, (C19_LAYOUT.table.colW[c] as number) - (margin[1] as number) - (margin[3] as number))), 1);
  return lines * C19_LAYOUT.lineHeight + (margin[0] as number) + (margin[2] as number);
}

function bodyRow(r: C19Row, i: number): PptxTableCell[] {
  const fill = { color: r.kind === 'universe' ? colour('tan') : r.kind === 'benchmark' ? colour('stone') : i % 2 ? colour('cream') : colour('white') };
  return r.cells.map((c, ci): PptxTableCell => ({
    text: c.text,
    options: {
      valign: 'middle', border: tableBorders(), fill, align: ci === 0 ? 'left' : 'center',
      bold: r.kind === 'universe' || c.tone !== null, italic: r.kind === 'benchmark' && ci === 0,
      color: c.tone === 'g' ? colour('positive') : c.tone === 'r' ? colour('negative') : r.kind === 'universe' ? colour('brown') : colour('ink'),
    },
  }));
}

export function renderC19(pptx: PptxPresentation, source: readonly C19Category[], opts: { logo: Logo | null; measure: Measure; previewMarker: string | null; ageLine: string | null }): C19Result {
  const cats = xmlSafeCopy(source);
  const { measure } = opts;
  const t = C19_LAYOUT.table;
  const headerH = rowHeight(SLIDE_COLS, true, measure);
  // drawn for the family only: the footnote names the family scope first
  const foot = fitFootnote(['Family.', LEGEND, ...(cats.some((c) => c.pages[0]?.some((r) => r.kind === 'benchmark' && r.cells.some((x) => x.text === NO_BM))) ? [NO_BM_NOTE] : []), ...(opts.ageLine ? [opts.ageLine] : [])], measure);
  const figures: C19Figure[] = [];
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  let slides = 0;
  for (const cat of cats) {
    // each page of the view-model, split again only where wrapped names leave no room
    const split = cat.pages.flatMap((rows) => {
      const heights = rows.map((r) => rowHeight(r.cells.map((c) => c.text), r.kind !== 'fund', measure));
      return paginateTable(rows, heights, { top: t.y, bottom: t.bottom }, { top: t.y, bottom: t.bottom }, headerH, { isTotal: () => false, isGroupHeader: () => false })
        .map((p) => ({ rows: p.rows, heights: p.rows.map((r) => heights[rows.indexOf(r)] as number) }));
    });
    split.forEach((page, p) => {
      slides++;
      footnotes.push(foot.text);
      const slide = chromeSlide(pptx, { title: cat.title, page: p + 1, pages: split.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
      addOverflow(slide, foot.overflow, overflowNotes);
      slide.addText(cat.sub, { ...inchBox(C19_LAYOUT.sub), fontFace: FONT, fontSize: typeSize('tableCaption'), italic: true, color: colour('textSub'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: C19_NAMES.sub });
      const rowH = [headerH, ...page.heights];
      slide.addTable([SLIDE_COLS.map(headerCell), ...page.rows.map((r, i) => bodyRow(r, i))], {
        ...inchBox({ x: t.x, y: t.y, w: t.width, h: rowH.reduce((a, x) => a + x, 0) }),
        colW: t.colW.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('dense'),
        margin, autoPage: false, objectName: C19_NAMES.table,
      });
      page.rows.forEach((r, i) => r.cells.forEach((c, ci) => figures.push({ page: slides, row: i + 1, cell: `table:${i + 1}:${ci + 1}`, text: c.text, tone: c.tone })));
    });
  }
  return { pages: slides, overflowNotes, figures, footnotes, charts: [] };
}

export function c19Renderer(cats: readonly C19Category[], ageLine: string | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C19_ID) throw new Error(`the C-19 renderer cannot draw ${slide.id}`);
    const r = renderC19(pptx, cats, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ageLine });
    return { pages: r.pages, charts: r.charts };
  };
}
