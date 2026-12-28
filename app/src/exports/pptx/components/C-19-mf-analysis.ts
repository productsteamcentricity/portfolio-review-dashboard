// C-19 Mutual fund analysis (parity row E-63; U-30; CR-0039, the owner's brief of 26 Dec 2026, C10): ONE slide, every equity
// mutual fund in one table with its category, and the benchmarks of those categories in a block at the bottom, each once. The
// rows of the category averages are not printed; a figure is green or red against the average of the active funds of its
// fund's own category (CR-0036), which the footnote says; an index fund or ETF is not compared and has no colour. The figures and the colours are the view-model's (views/mfa-vm.ts `slides.c19`); nothing here computes one.

import type { C19Category, C19Row } from '../../../views/mfa-vm.ts';
import { SLIDE_COLS } from '../../../views/mfa-vm.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, colour, type Logo, type SizeDeclaration } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addFittedTable, clientFootnote, deckText, fittedCell, headText, NA_NOTE, pageHeights } from '../client-table.ts';
import { DECK_EMPTY } from '../deck-format.ts';
import { CONTENT_AREA, fitTable } from '../fit.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C19_ID = 'C-19';
export const C19_TITLE = 'Mutual Fund Analysis: Equity Funds';
export const C19_NAMES = { table: `${C19_ID} table` } as const;
export const C19_LAYOUT = {
  /** Fund, category, market value, weight, then the seven ratios. */
  shares: [3.2, 1.7, 1, 1, 0.8, 0.8, 0.8, 0.8, 0.8, 0.85, 0.85],
  /** CR-0049: the rows of a few funds and their benchmarks grow to this height, so that the table uses the page. */
  rowMax: 64,
  /** Title, footnote, preview marker. */
  textBoxBudget: 3,
} as const;
export const C19_SIZES = { dense: true, roles: {} } as const satisfies SizeDeclaration;
export const C19_LEGEND = "Green: better than the average of the active funds of its category; red: worse (for Beta, SD and Down Cap., lower is better).";
/** Printed when the slide has such a fund. */
export const C19_PASSIVE = 'Index funds and ETFs are not compared with active funds and have no colour.';
export const C19_WEIGHT = "Wt %: share of the fund's category.";

/** The screen's sentence on the fund ages with what this slide's cells print for the figures it leaves out: NA. */
export const c19AgeLine = (screen: string | null): string => (screen ?? '').replace(/rolling returns not shown/, () => 'rolling returns NA')
  .replace(/shown blank rather than assumed eligible/, () => 'risk ratios and rolling returns NA').replace(/shown as \u2014/, () => 'shown as NA');

export type C19Figure = { page: number; row: number; cell: string; text: string; tone: string | null };
export type C19Result = { pages: number; overflowNotes: string[]; figures: C19Figure[]; footnotes: string[]; charts: [] };

type Line = { kind: 'fund' | 'benchmark'; texts: string[]; tones: C19Row['cells'][number]['tone'][] };

/** The funds, category by category, then each benchmark once. */
export function c19Lines(cats: readonly C19Category[]): Line[] {
  const line = (r: C19Row, category: string): Line => {
    const texts = r.cells.map((c) => c.text);
    const bench = r.kind === 'benchmark';
    // a benchmark has no value, weight or alpha: nothing to show, not a figure that is missing
    const shown = texts.map((t, i) => (bench && (i === 1 || i === 2 || i === 5) ? DECK_EMPTY.none : deckText(t)));
    return { kind: bench ? 'benchmark' : 'fund', texts: [shown[0] as string, deckText(category), ...shown.slice(1)], tones: [null, null, ...r.cells.slice(1).map((c) => c.tone)] };
  };
  const funds = cats.flatMap((c) => c.pages.flat().filter((r) => r.kind === 'fund').map((r) => line(r, c.category)));
  const marks = cats.flatMap((c) => (c.pages[0] ?? []).filter((r) => r.kind === 'benchmark').map((r) => line(r, 'Benchmark')));
  return [...funds, ...marks.filter((m, i) => marks.findIndex((x) => x.texts.join('\n') === m.texts.join('\n')) === i)];
}

export function renderC19(pptx: PptxPresentation, source: readonly C19Category[], opts: { logo: Logo | null; measure: Measure; previewMarker: string | null; ageLine: string | null }): C19Result {
  const cats = xmlSafeCopy(source);
  const { measure } = opts;
  const lines = c19Lines(cats);
  if (lines.length === 0) return { pages: 0, overflowNotes: [], figures: [], footnotes: [], charts: [] };
  const [, , , ...ratios] = SLIDE_COLS;
  const header = ['Fund', 'Category', headText(`CMV (${cats[0]?.unit ?? ''})`), 'Wt %', ...ratios];
  const table = fitTable<Line>({
    joined: true, box: CONTENT_AREA, header, rows: lines, wrap: [0, 1], shares: C19_LAYOUT.shares, rowMax: C19_LAYOUT.rowMax, dense: true, onePage: true, measure,
    cells: (l) => ({ texts: l.texts }), kinds: { isTotal: () => false, isGroupHeader: () => false },
  });
  const footnote = clientFootnote([
    cats[0]?.dates ?? '', C19_LEGEND, cats.some((c) => c.pages.some((p) => p.some((r) => r.passive))) ? C19_PASSIVE : '', C19_WEIGHT, lines.some((l) => l.texts.includes(DECK_EMPTY.unknown)) ? NA_NOTE : '', c19AgeLine(opts.ageLine),
  ], measure).text;
  const figures: C19Figure[] = [];
  table.pages.forEach((page, p) => {
    const slide = chromeSlide(pptx, { title: C19_TITLE, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    addFittedTable(slide, table, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, name: C19_NAMES.table }, [
      header.map((h) => fittedCell(table, 'header', h)),
      ...page.rows.map((l) => l.texts.map((t, c) => {
        const cell = fittedCell(table, l.kind === 'benchmark' ? 'benchmark' : 'body', t, { name: c <= 1 });
        const tone = l.tones[c];
        return tone ? { ...cell, options: { ...cell.options, color: colour(tone === 'g' ? 'positive' : 'negative') } } : cell;
      })),
    ], pageHeights(page));
    page.rows.forEach((l, i) => l.texts.forEach((text, c) => figures.push({ page: p + 1, row: lines.indexOf(l), cell: `table:${i + 1}:${c + 1}`, text, tone: l.tones[c] ?? null })));
  });
  return { pages: table.pages.length, overflowNotes: [], figures, footnotes: [footnote], charts: [] };
}

/** C-19 as a content renderer of the frame builder. */
export function c19Renderer(cats: readonly C19Category[], ageLine: string | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C19_ID) throw new Error(`the C-19 renderer cannot draw ${slide.id}`);
    const r = renderC19(pptx, cats, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ageLine });
    return { pages: r.pages, charts: r.charts };
  };
}
