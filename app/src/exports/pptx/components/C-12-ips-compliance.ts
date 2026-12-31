// C-12 IPS profile compliance (Portfolio overview; parity row E-51; U-17): the live page's "ips" slide (08_exporters.js)
// drawn from section 2's view-model (views/ips-vm.ts), native and editable. CR-0039: ONE slide, one table of the 28 rows (Asset
// Class, Asset Type, Particulars, IPS Range, Portfolio Actual, Status) sized to the page, the asset class and the asset type each
// one merged cell beside their rows, the status in green when within the band and in red beyond it. The title names the profile.
// Every text is the view-model's; nothing here computes a figure. CR-0024: the Single Scheme row's name is shortened at a word to
// stay on one line (views/ips-vm.ts fitParticulars). W-220: a band the analyst changed carries a superscript "a" in its cell, and
// the footnote sentence that explains it comes first.

import type { IpsRowVM, IpsVM } from '../../../views/ips-vm.ts';
import { HYBRID_SPLIT_NOTE, IPS_COLS, IPS_OWN_MARKER, fitParticulars, targetSlideSentence } from '../../../views/ips-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, colour, type Logo, type SizeDeclaration } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addFittedTable, clientFootnote, deckText, fittedCell, NA_NOTE, pageHeights } from '../client-table.ts';
import { DECK_EMPTY } from '../deck-format.ts';
import { CONTENT_AREA, FIT, fitTable } from '../fit.ts';
import { markedRuns, markerNotes, xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C12_ID = 'C-12';
const n = (s: string): string => `${C12_ID} ${s}`;
export const C12_NAMES = { table: n('table') } as const;

export const C12_LAYOUT = {
  /** The live colW (1.6, 1.8, 3.7, 1.5, 1.6, 1.35 in). */
  shares: [1.6, 1.8, 3.7, 1.5, 1.6, 1.35],
  /** Title, footnote, preview marker. */
  textBoxBudget: 3,
} as const;
export const C12_SIZES = { dense: true, roles: {} } as const satisfies SizeDeclaration;
export const C12_RANGE_NOTE = 'IPS range: the least to the most the selected profile allows.';

export type C12Figure = { page: number; row: number; cell: string; text: string };
export type C12Result = { pages: number; overflowNotes: string[]; figures: C12Figure[]; footnotes: string[]; charts: [] };

/** W-220: a band the analyst changed carries the mark IPS_OWN_MARKER, which the footnote explains. */
const ownMarks = (r: IpsRowVM): string[] => (r.own ? [IPS_OWN_MARKER] : []);
export const c12Texts = (r: IpsRowVM): string[] => [r.section, r.sub, r.particulars, `${r.band}${ownMarks(r).join('')}`, r.actual, r.status].map(deckText);

/** The footnote's sentences by their weight: one that does not fit two lines after those before it is left out. CR-0027 (D268 A): the amounts that are
 * on no row, or on another class's, make the rows add up to the portfolio, so only the mark of a changed band, or what else the analyst changed, stands before them. */
export function c12Sentences(vm: IpsVM): string[] {
  const own = vm.rows.some((r) => r.own) ? markerNotes(vm.slide.notes, [IPS_OWN_MARKER]) : [targetSlideSentence(vm.resolved)].filter((x) => x !== null);
  const amounts = [vm.unsplit, vm.unclassed, vm.arbitrage, vm.arbitrageParts ?? null].filter((x): x is string => x !== null).map((x) => x.replace(/\bRs /g, () => '\u20b9'));
  return [
    ...own, ...amounts, vm.governmentNote, vm.hybridSplit ? HYBRID_SPLIT_NOTE : undefined, C12_RANGE_NOTE,
    vm.rows.some((r) => c12Texts(r).includes(DECK_EMPTY.unknown)) ? NA_NOTE : undefined, vm.ratingNote, vm.reitNote,
  ].filter((x): x is string => x !== undefined);
}

/** For each row, how many rows its merged label spans: 0 where the cell above covers it. */
function spans(rows: readonly IpsRowVM[], key: (r: IpsRowVM) => string): number[] {
  const out = rows.map(() => 0);
  let from = 0;
  rows.forEach((r, i) => { if (i > 0 && key(r) !== key(rows[i - 1] as IpsRowVM)) from = i; out[from] = (out[from] as number) + 1; });
  return out;
}

export function renderC12(pptx: PptxPresentation, source: IpsVM, opts: { logo: Logo | null; measure: Measure; previewMarker: string | null }): C12Result {
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const sum = C12_LAYOUT.shares.reduce((a, x) => a + x, 0);
  // CR-0024 round 2: the Single Scheme row names its scheme on one line (the name shortened at a word when it does not fit)
  const box = (CONTENT_AREA.w * (C12_LAYOUT.shares[2] as number)) / sum - FIT.margin[1] - FIT.margin[3] - 2;
  vm.rows = vm.rows.map((r) => (r.scheme ? { ...r, particulars: fitParticulars(r.scheme, (x) => measure.lines(x, FIT.table.denseMin, false, box) === 1) } : r));
  const table = fitTable<IpsRowVM>({
    joined: true, box: CONTENT_AREA, header: IPS_COLS, rows: vm.rows, wrap: [2], shares: C12_LAYOUT.shares, dense: true, onePage: true, measure,
    cells: (r) => ({ texts: c12Texts(r) }), kinds: { isTotal: () => false, isGroupHeader: () => false },
  });
  // The reasons of the empty cells and the evidence lines stay on the screen (the owner's brief, 3.6).
  const footnote = clientFootnote(c12Sentences(vm), measure).text;
  const figures: C12Figure[] = [];
  table.pages.forEach((page, p) => {
    const slide = chromeSlide(pptx, { title: vm.slide.title, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    const sections = spans(page.rows, (r) => r.section);
    const subs = spans(page.rows, (r) => `${r.section}\n${r.sub}`);
    const label = (text: string, span: number, kind: 'category' | 'body'): PptxTableCell[] => {
      if (span === 0) return [];
      const c = fittedCell(table, kind, text);
      return [{ ...c, options: { ...c.options, ...(span > 1 ? { rowspan: span } : {}) } } as PptxTableCell];
    };
    addFittedTable(slide, table, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, name: C12_NAMES.table }, [
      IPS_COLS.map((h) => fittedCell(table, 'header', h)),
      ...page.rows.map((r, i) => {
        const t = c12Texts(r);
        const band = fittedCell(table, 'body', t[3] as string);
        const status = fittedCell(table, 'body', t[5] as string);
        return [
          ...label(t[0] as string, sections[i] as number, 'category'), ...label(t[1] as string, subs[i] as number, 'body'),
          fittedCell(table, 'body', t[2] as string, { name: true }),
          ownMarks(r).length > 0 ? { ...band, text: markedRuns(deckText(r.band), ownMarks(r)) } : band,
          fittedCell(table, 'body', t[4] as string),
          { ...status, options: { ...status.options, bold: r.state !== 'none', color: colour(r.state === 'within' ? 'positive' : r.state === 'breach' ? 'negative' : 'ink') } },
        ];
      }),
    ], pageHeights(page));
    page.rows.forEach((r, k) => c12Texts(r).forEach((text, ci) => figures.push({ page: p + 1, row: vm.rows.indexOf(r), cell: `table:${k + 1}:${ci + 1}`, text })));
  });
  return { pages: table.pages.length, overflowNotes: [], figures, footnotes: table.pages.map(() => footnote), charts: [] };
}

export function c12Renderer(vm: IpsVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C12_ID) throw new Error(`the C-12 renderer cannot draw ${slide.id}`);
    const r = renderC12(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
