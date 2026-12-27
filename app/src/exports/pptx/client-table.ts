// CR-0039: what the table slides of the client deck share (C-12, C-19 to C-22, C-24, C-25, C-45): the deck's wording of a
// view-model's cell, the footnote of two lines, and a fitted table (fit.ts) written with the one table style (table-style.ts).
// Nothing here computes or rounds a figure.

import type { CellDisplay } from '../../views/format.ts';
import { MISSING_MARKER } from '../../config/formats.ts';
import type { PptxSlide, PptxTableCell } from './pptxgen-types.ts';
import { CHROME, FONT, FOOTNOTE_LINES, typeSize } from './chrome.ts';
import { DECK_EMPTY } from './deck-format.ts';
import { CONTENT_AREA, type FitTable, type FitTablePage } from './fit.ts';
import type { Measure } from './measure.ts';
import { KPI_STRIP_LAYOUT } from './native-objects.ts';
import { tableCell, type TableCellOptions, type TableRowKind } from './table-style.ts';
import { inchBox } from './units.ts';

/** The sentence that explains "NA", once, on a slide that prints it. */
export const NA_NOTE = 'NA: not available.';

/** CR-0043: a label the engine spells wrong, and a category the data writes "Small cap Fund" among "Mid Cap Fund" and "Large Cap Fund". */
export const deckSpelling = (t: string): string => t.replace(/\bInvestements\b/g, () => 'Investments').replace(/\b(Large|Mid|Small|Multi|Flexi) cap (?=Funds?\b)/g, (_all, size: string) => `${size} Cap `);

/** A text as the client deck prints it: a dash alone is "NA", a long dash inside a text a hyphen. */
export function deckText(text: string): string {
  return text === MISSING_MARKER ? DECK_EMPTY.unknown : deckSpelling(text.replace(/[\u2013\u2014]/g, () => '-'));
}

/** A figure's text without its marker: the deck prints none beside a figure. */
export const figureText = (d: CellDisplay | null | undefined): string => (d ? deckText(d.text) : '');

/** The view-model's unit in a column head, with the rupee sign, "(Cr.)" as "(₹ Cr)", never broken over two lines (a no-break space). */
export const headText = (head: string): string => deckText(head).replace(/\((Cr|L)\.?\)/, (_all, unit: string) => `(\u20b9 ${unit})`).replace(/\u20b9 /g, () => '\u20b9\u00a0');

/** Whether a footnote takes at most the two lines of its box. */
export const footnoteFits = (text: string, measure: Measure): boolean => measure.lines(text, typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES;

/**
 * A client slide's footnote: the sentences in their order while they fit two lines. One that does not fit is left out, never sent
 * to the slide notes (the owner's brief, 3.6); the screen and the workbook keep every note. `kept`: the sentences printed.
 */
export function clientFootnote(sentences: readonly string[], measure: Measure): { text: string; kept: string[] } {
  const kept: string[] = [];
  for (const s of sentences.map(deckText)) if (s !== '' && !kept.includes(s) && footnoteFits([...kept, s].join(' '), measure)) kept.push(s);
  return { text: kept.join(' '), kept };
}

type Written = Pick<FitTable<unknown>, 'size' | 'widths' | 'margin'>;

/** A cell with the margins its table was measured with; `left` is the cell's own left margin (an indented name). */
export function fittedCell(table: Written, kind: TableRowKind, text: string, o: Omit<TableCellOptions, 'margin' | 'indent'> & { left?: number } = {}): PptxTableCell {
  const { left, ...rest } = o;
  return tableCell(kind, text, { ...rest, margin: table.margin, ...(left !== undefined ? { indent: left - table.margin[3] } : {}) });
}

/** Writes rows (the header among them) of these heights as one native table at (x, y). */
export function addFittedTable(slide: PptxSlide, table: Written, at: { x: number; y: number; name: string }, rows: PptxTableCell[][], rowH: readonly number[]): void {
  slide.addTable(rows, {
    ...inchBox({ x: at.x, y: at.y, w: table.widths.reduce((a, w) => a + w, 0), h: rowH.reduce((a, h) => a + h, 0) }),
    colW: table.widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: table.size,
    margin: table.margin, autoPage: false, objectName: at.name,
  });
}

/** The heights of a page's rows, its header first. */
export const pageHeights = (page: Pick<FitTablePage<unknown>, 'headerH' | 'rowH'>): number[] => [page.headerH, ...page.rowH];

/** The gap between a KPI strip and the table under it. */
const STRIP_GAP = 7.2;
/** A table under a KPI strip on its first slide: the room its first page keeps for the strip (FitTableSpec.reserve). */
export const underStrip = <T>(rows: readonly T[]) => (page: readonly T[]): number => (rows.length > 0 && page.includes(rows[0] as T) ? KPI_STRIP_LAYOUT.h + STRIP_GAP : 0);
/** Where that table starts on a slide. */
export const stripTop = (first: boolean): number => CONTENT_AREA.y + (first ? KPI_STRIP_LAYOUT.h + STRIP_GAP : 0);
