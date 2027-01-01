// C-24 fund-irr, contributors and laggards (parity row E-61; CR-0039, the owner's brief of 26 Dec 2026, C8): the current
// dashboard's slide, filled to the page: two tables, the contributors over the laggards, each with its coloured title row and the
// columns Instrument, Market Value, % Allocation, Fund XIRR (%) and the figure the list is ranked by. The figures, the lists and
// their order are the view-model's (views/returns.ts), of one scope: the family, a client or a distributor. A fund is one line across its
// folios, the laggards are all on one basis, and a laggard that is a contributor too says why under its name (CR-0072). The "drags" list and
// the notes on holdings without transactions stay on the screen and in the workbook. The tree page (C-24:tree) is not built.

import type { Figure } from '../../../views/overview-vm.ts';
import type { ReturnsContributionRow, ReturnsList, ReturnsListId, ReturnsScopeVM, ReturnsVM } from '../../../views/returns-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { unnamed, withMark, withoutImplied } from '../../../views/note-mark.ts';
import { NO_CONTRIBUTOR_DECK_TEXT, NO_CONTRIBUTOR_TEXT, REFUSED_JOINS_NOTE, ROWS_NOTE } from '../../../views/returns.ts';
import { absoluteNoteDeck } from '../../../views/holdings.ts';
import type { RowsKind } from '../../../engine/returns/rows-xirr.ts';
import { chromeSlide, colour, type ColourToken, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addFittedTable, clientFootnote, deckText, figureText, fittedCell, headText, NA_NOTE, pageHeights } from '../client-table.ts';
import { deckDifference, deckPct } from '../deck-format.ts';
import { CONTENT_AREA, fitTable } from '../fit.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C24_ID = 'C-24';
export const C24_TITLE = 'Contributors and Laggards';
/** The lists the slide shows, top to bottom. */
export const C24_LISTS: readonly ReturnsListId[] = ['contributors', 'laggards'];

const n = (s: string): string => `${C24_ID} ${s}`;
export const C24_NAMES = { table: (id: ReturnsListId): string => n(`${id} table`) } as const;

const LOOK: Record<string, { word: string; fill: ColourToken; ink: ColourToken; figure: ColourToken }> = {
  contributors: { word: 'Contributors', fill: 'contributorBand', ink: 'contributorInk', figure: 'positive' },
  laggards: { word: 'Laggards', fill: 'negative', ink: 'white', figure: 'negative' },
};

export const C24_LAYOUT = {
  /** The current dashboard's column widths (4.20, 1.90, 1.75, 1.70 and 1.75 in) as shares of the page's width. */
  shares: [4.2, 1.9, 1.75, 1.7, 1.75],
  /** Between the two tables. */
  gap: 14.4,
  /** Title, footnote, preview marker. */
  textBoxBudget: 3,
} as const;

export type C24Figure = { key: string; page: number; cell: string; list: ReturnsListId; text: string };
export type C24Result = { pages: number; overflowNotes: string[]; figures: C24Figure[]; charts: [] };

/** Whether the slide exists: IRR data present, a returns view-model with at least one scope. */
export function c24Included(vm: ReturnsVM | null | undefined): boolean {
  return !!vm && vm.scopes.length > 0;
}

/** CR-0036: a laggard is ranked by its return against its benchmark, which the list's last column shows. */
const against = (r: ReturnsContributionRow, list: ReturnsList): Figure | undefined => (list.id === 'laggards' ? r.against : undefined);
const lastHead = (list: ReturnsList): string => (list.rows.some((r) => against(r, list)) ? headText(list.lastHead) : 'Contribution (%)');

export const c24Headers = (scope: Pick<ReturnsScopeVM, 'unitHeader'>, list: ReturnsList): string[] =>
  ['Instrument', headText(`Market Value ${scope.unitHeader ?? '(Cr.)'}`), '% Allocation', 'Fund XIRR (%)', lastHead(list)];

/** The texts of a row as the deck prints them: a contribution as a percentage, a difference from a benchmark in bps under 1%; under the name of a
 * laggard that is a contributor too, why (CR-0072). */
export function c24Texts(r: ReturnsContributionRow, list: ReturnsList): string[] {
  const gap = against(r, list);
  const last = gap ?? r.contribution;
  const shown = last.shown.kind !== 'value' ? figureText(last.display) : gap ? deckDifference(last.shown.v) : deckPct(last.shown.v);
  return [`${deckText(r.label)}${gap && r.reason ? `\n${deckText(r.reason)}` : ''}`, figureText(r.cmv?.display), figureText(r.allocation.display), withMark(figureText(r.xirr.display), r.xirr.display.marker), shown];
}

/** The title row of a list: "TOP 5 CONTRIBUTORS (By Weighted Contribution Since Purchase)". CR-0058 (D424): it names the basis, since the
 * Snapshot and the Observations speak of fixed periods and one fund may be ahead on one and behind on the other. */
export function c24Band(list: ReturnsList): string {
  const word = (LOOK[list.id]?.word ?? list.title).toUpperCase();
  const by = !list.rows.some((r) => against(r, list)) ? 'By Weighted Contribution Since Purchase' : list.basis === '3Y' ? 'By 3Y Return Against Category Benchmark' : 'By Return Since Purchase Against Benchmark';
  return list.rows.length === 0 ? word : `TOP ${list.rows.length} ${list.rows.length === 1 ? word.replace(/S$/, () => '') : word} (${by})`;
}

/** No laggard: a line with no benchmark XIRR is not compared on it, so the sentence speaks of those that are. */
export const C24_NO_LAGGARD = 'No line compared with its benchmark since purchase (XIRR) is behind it.';
export const C24_NO_LAGGARD_3Y = 'No line compared with its category benchmark over 3 years is behind it.';
/** The sentence for a list with no line, with its basis. */
export const c24EmptyText = (list: ReturnsList): string => deckText(list.emptyText === NO_CONTRIBUTOR_TEXT ? NO_CONTRIBUTOR_DECK_TEXT : /behind its benchmark/.test(list.emptyText) ? (list.basis === '3Y' ? C24_NO_LAGGARD_3Y : C24_NO_LAGGARD) : list.emptyText);

export const C24_METHOD = 'Contribution = % allocation x XIRR: an approximation, not an attribution.';
/** CR-0072: the one basis of the laggards, and what a row of a fund with no one XIRR is. */
export const C24_BASIS: Readonly<Record<NonNullable<ReturnsList['basis']>, string>> = { xirr: 'Every laggard: XIRR less benchmark XIRR, both since purchase.', '3Y': "Every laggard: 3Y return less its category benchmark's." };
export const C24_FOLIOS = 'Where a row shows several XIRRs, its folios are weighted by market value.';
/** Where each row has one XIRR and one of them brings a fund's folios together. */
export const C24_ONE_ROW = 'A fund in several folios is one row.';
const SEVERAL = /\d% (?:\/|to) -?\d/;
export const C24_SOURCE_IRR = 'XIRR: computed from the transactions file.';
export const C24_SOURCE_BASE = 'XIRR: as given in the portfolio file.';
export const C24_SOURCE_MIXED = 'XIRR: computed from the transactions file; as given in the portfolio file for holdings without transactions.';
/** The same where the scope has a holding whose join to the transactions file was refused (W-152). */
export const C24_SOURCE_MIXED_REFUSED = 'XIRR: computed from the transactions file; as given in the portfolio file for holdings without transactions or not matched to them.';

/** CR-0056, CR-0086: what the marked XIRRs of the slide are, in the deck's words: every one of one kind, or the shorter list by name and the rest
 * as the other marked figures. CR-0072: as on C-21, the second note points at the first for the rows and the date. */
function rowsNotes(scope: ReturnsScopeVM, rows: readonly ReturnsContributionRow[]): string[] {
  const of = (k: RowsKind): string[] => [...new Set(rows.filter((r) => r.xirr.display.marker === k).map((r) => deckText(r.label)))];
  const kinds = (['annual', 'absolute'] as const).filter((k) => of(k).length > 0);
  const long = kinds.length > 1 && of('absolute').length > of('annual').length ? 'absolute' : kinds[0];
  return kinds.flatMap((k, i) => scope.notes.filter((n) => n.id === `${ROWS_NOTE}-${k}`).map((n) => {
    const text = i > 0 ? absoluteNoteDeck('') : deckText(n.text.replaceAll('base file', () => 'portfolio file'));
    return k === long ? unnamed(text, 'figures', kinds.length > 1) : `${text.slice(0, text.indexOf(': '))}: ${of(k).join(', ')}.`;
  }));
}

export type C24Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null;
  /** W-56c N1: say where the slide's XIRR figures come from (each line's xirrSource); the screen's deck sets it. */
  sourceSentence?: boolean;
  /** The review's as-on date, the footnote's first sentence. */
  asOnText?: string | null;
};

/** CR-0059 (D446): the marked figures are worked out from the file's rows, so the source says them apart. */
function sourceOf(rows: readonly ReturnsContributionRow[], refused: boolean): string {
  if (rows.length === 0 || rows.some((r) => r.xirrSource === undefined)) return '';
  if (rows.every((r) => r.xirrSource === 'irr')) return C24_SOURCE_IRR;
  const given = rows.every((r) => r.xirrSource === 'base') ? C24_SOURCE_BASE : refused ? C24_SOURCE_MIXED_REFUSED : C24_SOURCE_MIXED;
  return rows.every((r) => r.xirr.display.marker === null) ? given : given.replace(/\.$/, () => '; the marked figures are computed from its purchase rows.');
}

type Line = { list: ReturnsList } & ({ kind: 'band' | 'head' | 'empty' } | { kind: 'row'; row: ReturnsContributionRow });

export function renderC24(pptx: PptxPresentation, source: ReturnsScopeVM, opts: C24Options): C24Result {
  const scope = xmlSafeCopy(source);
  const { measure } = opts;
  const lists = C24_LISTS.map((id) => scope.lists.find((l) => l.id === id)).filter((l): l is ReturnsList => l !== undefined);
  // Both tables are sized as one, so their columns, type and rows agree; the first list's column heads are the fitted header.
  const lines: Line[] = lists.flatMap((list, i): Line[] => [
    { list, kind: 'band' },
    ...(list.rows.length === 0 ? [{ list, kind: 'empty' } as Line] : [...(i === 0 ? [] : [{ list, kind: 'head' } as Line]), ...list.rows.map((row): Line => ({ list, kind: 'row', row }))]),
  ]);
  const blank = ['', '', '', '', ''];
  // CR-0072: the fit knows one weight for a row. A name and the figure its list is ranked by print bold, so a row is measured bold; the reason under a name prints regular
  const reasons = new Set(lists.flatMap((l) => l.rows.flatMap((r) => (r.reason ? [deckText(r.reason)] : []))));
  const asPrinted: Measure = {
    width: (t, size, bold) => measure.width(t, size, bold && !reasons.has(t)),
    lines: (t, size, bold, w) => t.split('\n').reduce((all, part) => all + measure.lines(part, size, bold && !reasons.has(part), w), 0),
  };
  const table = fitTable<Line>({
    joined: true, box: { ...CONTENT_AREA, h: CONTENT_AREA.h - C24_LAYOUT.gap }, header: c24Headers(scope, lists[0] as ReturnsList), rows: lines,
    cells: (l) => (l.kind === 'row' ? { texts: c24Texts(l.row, l.list), bold: true } : l.kind === 'head' ? { texts: c24Headers(scope, l.list), bold: true } : { texts: blank }),
    wrap: [0], shares: C24_LAYOUT.shares, kinds: { isTotal: () => false, isGroupHeader: (l) => l.kind === 'band' || l.kind === 'head' }, measure: asPrinted,
  });
  const rows = lists.flatMap((l) => l.rows);
  const texts = lists.flatMap((l) => l.rows.flatMap((r) => c24Texts(r, l)));
  const several = texts.some((t) => SEVERAL.test(t));
  // What a printed figure needs, and the caveat (KI-490), find room whatever the rest; a count, the one row or the source may not
  const marked = rowsNotes(scope, rows);
  const footOf = (own: readonly string[]): ReturnType<typeof clientFootnote> => clientFootnote([
    opts.asOnText ? `Portfolio as on ${opts.asOnText}.` : '', scope.kind === 'family' ? '' : `${scope.pickerLabel}.`, ...own,
    ...lists.map((l) => (l.basis && l.rows.length > 0 ? C24_BASIS[l.basis] : '')), several ? C24_FOLIOS : '', lists.some((l) => l.id === 'contributors' && l.rows.length > 0) ? C24_METHOD : '',
    scope.notRankedText ?? '', scope.laggardsNotRankedText ?? '', !several && rows.some((r) => (r.holdings ?? 1) > 1) ? C24_ONE_ROW : '', opts.sourceSentence ? sourceOf(rows, scope.notes.some((x) => x.id === REFUSED_JOINS_NOTE)) : '', texts.includes('NA') ? NA_NOTE : '',
  ], measure);
  // CR-0086: a fund's name in the note takes room: what the date is implied by gives way before the caveat does (the screen and the sheet have it)
  const whole = footOf(marked);
  const footnote = (marked.length > 0 && !whole.kept.includes(C24_METHOD) ? footOf(marked.map(withoutImplied)) : whole).text;
  const figures: C24Figure[] = [];
  const spanned = (text: string, fill: ColourToken, ink: ColourToken, bold: boolean): PptxTableCell[] => {
    const c = fittedCell(table, 'body', text, { colspan: 5 });
    return [{ ...c, options: { ...c.options, bold, color: colour(ink), fill: { color: colour(fill) } } }];
  };
  const heads = (list: ReturnsList): PptxTableCell[] => c24Headers(scope, list).map((h) => {
    const c = fittedCell(table, 'header', h);
    return { ...c, options: { ...c.options, fill: { color: colour('grey50') } } };
  });
  table.pages.forEach((page, p) => {
    const slide = chromeSlide(pptx, { title: C24_TITLE, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    const [headerH, ...rowH] = pageHeights(page) as [number, ...number[]];
    let y = CONTENT_AREA.y;
    for (const list of lists) {
      const mine = page.rows.map((l, i) => ({ l, h: rowH[i] as number })).filter((x) => x.l.list === list);
      if (mine.length === 0) continue;
      const cells: PptxTableCell[][] = [];
      const heights: number[] = [];
      const look = LOOK[list.id]!;
      const put = (row: PptxTableCell[], h: number): void => { cells.push(row); heights.push(h); };
      // The fitted header is this list's when the page has no head row of its own for it.
      const headed = mine.some((x) => x.l.kind === 'head' || x.l.kind === 'empty');
      if (!headed && mine[0]!.l.kind !== 'band') put(heads(list), headerH);
      for (const { l, h } of mine) {
        if (l.kind === 'band') { put(spanned(c24Band(list), look.fill, look.ink, true), h); if (!headed) put(heads(list), headerH); } else if (l.kind === 'head') put(heads(list), h);
        else if (l.kind === 'empty') put(spanned(c24EmptyText(list), 'white', 'ink', false), h);
        else if (l.kind === 'row') {
          put(c24Texts(l.row, list).map((t, c) => {
            const negative = c === 3 ? l.row.xirr.display.negative : false;
            const cell = fittedCell(table, 'body', t, { name: c === 0, negative });
            const [name, why] = t.split('\n');
            // the name alone is bold, by its own run: a run in a bold cell prints bold whatever it says, and the reason is measured in regular
            return c === 0 ? why === undefined ? { ...cell, options: { ...cell.options, bold: true } } : { ...cell, text: [{ text: name!, options: { bold: true, breakLine: true } }, { text: why, options: { color: colour('noteGrey') } }] }
              : c === 4 ? { ...cell, options: { ...cell.options, bold: true, color: colour(look.figure) } } : cell;
          }), h);
          const at = cells.length - 1;
          [l.row.cmv, l.row.allocation, l.row.xirr, against(l.row, list) ?? l.row.contribution].forEach((f, c) => {
            if (f) figures.push({ key: f.key, page: p + 1, cell: `${list.id}:${at}:${c + 1}`, list: list.id, text: c24Texts(l.row, list)[c + 1] as string });
          });
        }
      }
      addFittedTable(slide, table, { x: CONTENT_AREA.x, y, name: C24_NAMES.table(list.id) }, cells, heights);
      y += heights.reduce((a, h) => a + h, 0) + C24_LAYOUT.gap;
    }
  });
  return { pages: table.pages.length, overflowNotes: [], figures, charts: [] };
}

/** C-24 for one scope (by its key) as a content renderer of the frame builder; the tree page is refused. */
export function c24Renderer(vm: ReturnsVM, scopeKey: string, measure: Measure, extra: Pick<C24Options, 'sourceSentence' | 'asOnText'> = {}): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C24_ID) throw new Error(`the C-24 renderer cannot draw ${slide.id}: the Fund IRR tree page is not built`);
    const scope = vm.scopes.find((s) => s.key === scopeKey);
    if (!scope) throw new Error(`the returns view-model has no scope ${scopeKey}`);
    const r = renderC24(pptx, scope, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ...extra });
    return { pages: r.pages, charts: r.charts };
  };
}
