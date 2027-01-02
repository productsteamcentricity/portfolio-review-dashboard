// C-45 funds-same-job (CR-0020; CR-0039, the owner's brief of 26 Dec 2026, C7): "Mutual Funds: How Many Funds Do the Same Job"
// on ONE slide: one table of the equity fund categories (category, number of funds, their names, value, share of the equity
// funds), the most funds first, a category with two funds or more shaded, and one line under it that says what the table shows.
// The closest pairs, the companies in common, the readings, the prose and the second copy of the overlap matrix stay on the
// screen; the deck's Overlap Matrix slide holds the overlap. The figures are the view-model's (views/cio-pages-vm.ts cioPage2VM).

import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, type Logo, type SizeDeclaration } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addFittedTable, clientFootnote, deckText, fittedCell, headText, pageHeights } from '../client-table.ts';
import { deckPct, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, fitTable, stackArea } from '../fit.ts';
import { addInsightLine, insightLineHeight } from '../native-objects.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { observationLead } from './C-13-observations-narrative.ts';
import { c17Capacity, c17Shown } from './C-17-overlap-matrix.ts';
import type { OverlapVM } from '../../../views/overlap-vm.ts';
import { schemeName } from '../../../engine/match/scheme-key.ts';
import { CIO_PAGE2_TITLE, type CioPage2VM } from '../../../views/cio-pages-vm.ts';

export const C45_ID = 'C-45';
export const C45_TITLE = CIO_PAGE2_TITLE;
export const C45_NAMES = { table: `${C45_ID} table`, insight: `${C45_ID} insight` } as const;
/** The line on the Overlap Matrix slide when it holds every fund of this page. */
export const C45_ON_C17 = 'The overlap of every pair of these funds is on the Overlap Matrix slide.';
/** A fund of the engine's list, by its place: its key on this page, its label, whether it is a hybrid fund, and its product. */
export type C45MatrixFund = { key: string; label: string; hybrid: boolean; product: string | null };
/** What the deck's Overlap Matrix slide shows of this slide's funds (D315), given the matrix of the funds ticked there: which of them
 * it holds, and the hybrid funds of the engine's list that are not on it, ticked or not (CR-0036 opens the matrix without them). Null when it is not of the equity funds or holds no pair of this slide's. */
export function c45MatrixLine(matrix: OverlapVM, page: CioPage2VM, measure: Measure, funds: readonly C45MatrixFund[]): string | null {
  if (!c45Included(page)) return null;
  const pick = c17Shown(matrix, c17Capacity(measure));
  if (pick.hybrids) return null;
  const shown = pick.vm.funds.map((f) => funds[f.index] as C45MatrixFund);
  const keys = new Set(shown.map((f) => f.key));
  const here = page.funds.length;
  const on = page.funds.filter((f) => keys.has(f.key)).length;
  if (on < 2) return null;
  const left = funds.filter((f) => f.hybrid && !keys.has(f.key));
  const out = left.length === 0 ? null
    : left.length === 1 ? `airs with ${schemeName((left[0] as C45MatrixFund).label)}, a hybrid fund, are not on it.` : `airs with the ${left.length} hybrid funds are not on it.`;
  if (shown.length < pick.of) {
    const others = ['PMS', 'AIF', 'SIF'].filter((p) => shown.some((f) => f.product === p));
    const kinds = others.length > 0 ? `, ${others.join(', ').replace(/, (?=[^,]*$)/, () => ' and ')} included` : '';
    const which = pick.added ? `${shown.length} equity funds, the largest by value and the pair with the highest overlap${kinds}` : `the ${shown.length} largest equity funds by value${kinds}`;
    return `The Overlap Matrix slide shows ${which}; ${on === here ? `all ${here}` : `${on} of the ${here}`} funds here are on it.${out ? ` P${out}` : ''}`;
  }
  if (on === here && !out) return C45_ON_C17;
  return `The Overlap Matrix slide shows the overlap of these equity funds${on < here ? ' that have a holdings list' : ''}${out ? `; p${out}` : '.'}`;
}
/** Title, footnote, preview marker and the insight line. */
export const C45_LAYOUT = { gap: 7.2, /** CR-0049: the rows of a few categories grow to this height, so that the table uses the page. */ rowMax: 64, textBoxBudget: 4, /** Category, number of funds, fund names, value, share. */ shares: [2, 1.4, 5.8, 1.5, 1.7] } as const;
export const C45_SIZES = { dense: false, roles: {} } as const satisfies SizeDeclaration;

export type C45Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null; /** c45MatrixLine: what the deck's Overlap Matrix slide shows of these funds. */ matrixLine?: string | null };
export type C45Row = { category: string; count: number; names: string[]; value: string; share: string };
export type C45Result = { pages: number; rows: C45Row[]; insight: string; footnotes: string[]; overflowNotes: string[]; charts: [] };

export function c45Included(vm: CioPage2VM | null | undefined): vm is Extract<CioPage2VM, { mode: 'page' }> {
  return !!vm && vm.mode === 'page';
}

/** The page with each category's share at two decimals, as the deck prints a share (C-18): the engine's own figure, formatted here. */
export function c45TwoDecimals(vm: CioPage2VM | null, page: { categories: ReadonlyArray<{ shareOfEquityFundsPct: number }> } | null | undefined): CioPage2VM | null {
  if (!c45Included(vm) || !page) return vm;
  return { ...vm, categories: vm.categories.map((c, i) => { const v = page.categories[i]; return v ? { ...c, share: deckPct(v.shareOfEquityFundsPct) } : c; }) };
}

const amountOf = (r: C45Row): number => Number(r.value.replace(/,/g, () => ''));

/** The categories with their funds' names, the most funds first, then the larger value. */
export function c45Rows(vm: Extract<CioPage2VM, { mode: 'page' }>): C45Row[] {
  // The view-model lists the funds category by category, in the categories' order.
  let at = 0;
  return vm.categories.map((c) => {
    const count = Number(c.funds.replace(/,/g, () => ''));
    const names = vm.funds.slice(at, at + count).map((f) => f.label);
    at += count;
    return { category: c.category, count, names, value: c.value.replace(/^Rs | Cr$/g, () => ''), share: c.share };
  }).sort((a, b) => b.count - a.count || amountOf(b) - amountOf(a));
}

/** The one line under the table; the share it had is in the table and may be said on Portfolio Observations (CR-0043). */
export function c45Insight(rows: readonly C45Row[]): string {
  const many = rows.filter((r) => r.count >= 2);
  if (many.length === 0) return 'No category holds more than one equity fund.';
  const top = many[0] as C45Row;
  const lead = many.length === rows.length
    ? rows.length === 1 ? 'The only category holds' : `All ${rows.length} categories hold`
    : `${many.length} of the ${rows.length} categories ${many.length === 1 ? 'holds' : 'hold'}`;
  return `${lead} two or more equity funds that do the same job; ${top.category} has the most, ${top.count} funds.`;
}

/** A category's fund names; past `most`, how many more there are (its number of funds is the column beside). */
export function c45Names(names: readonly string[], most = Infinity): string {
  return names.length <= most ? names.map(deckText).join(', ') : `${names.slice(0, most).map(deckText).join(', ')} and ${names.length - most} more`;
}

export function renderC45(pptx: PptxPresentation, source: CioPage2VM, opts: C45Options): C45Result {
  if (!c45Included(source)) throw new Error('C-45: the portfolio has too few equity funds for the page');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const rows = c45Rows(vm);
  const insight = deckText(c45Insight(rows));
  const [area, line] = stackArea(CONTENT_AREA, [null, insightLineHeight(insight, CONTENT_AREA.w, measure)], C45_LAYOUT.gap) as [typeof CONTENT_AREA, typeof CONTENT_AREA];
  const header = ['Category', 'Number of Funds', 'Fund Names', headText(`Value (${deckUnitName('crore')})`), 'Share of Equity Funds'];
  const texts = (r: C45Row, most: number): string[] => [deckText(r.category), String(r.count), c45Names(r.names, most), r.value, r.share];
  const tableOf = (most: number) => fitTable<C45Row>({
    joined: true, box: area, header, rows, wrap: [2, 0], dense: true, onePage: true, shares: C45_LAYOUT.shares, rowMax: C45_LAYOUT.rowMax, measure,
    cells: (r) => ({ texts: texts(r, most), bold: r.count >= 2 }), kinds: { isTotal: () => false, isGroupHeader: () => false },
  });
  // One category can hold more names than a slide has room for (a book of 150 funds): it then names as many as fit.
  let most = Infinity;
  let table = tableOf(most);
  if (!table.fits) {
    let lo = 1;
    let hi = Math.max(...rows.map((r) => r.count));
    while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (tableOf(mid).fits) lo = mid; else hi = mid; }
    most = lo;
    table = tableOf(most);
  }
  // the family needs no scope label (the brief, 3.6); a client's or a distributor's deck names it
  const lead = observationLead(opts.scopeLabel, opts.asOnText).filter((s) => s !== 'Family.');
  // what the Overlap Matrix slide holds comes before the note on the shading when room is short; without that slide, no word of pairs (D315)
  const footnote = clientFootnote([...lead, opts.matrixLine ?? '', rows.some((r) => r.count >= 2) ? 'Categories with two or more funds are shaded.' : ''], measure).text;
  table.pages.forEach((page, p) => {
    const slide = chromeSlide(pptx, { title: C45_TITLE, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    const rowH = pageHeights(page);
    addFittedTable(slide, table, { x: area.x, y: area.y, name: C45_NAMES.table }, [
      header.map((h) => fittedCell(table, 'header', h)),
      ...page.rows.map((r) => texts(r, most).map((t, c) => fittedCell(table, r.count >= 2 ? 'band' : 'body', t, { name: c === 0 || c === 2 }))
        .map((cell, c) => (c < 2 && r.count >= 2 ? { ...cell, options: { ...cell.options, bold: true } } : cell))),
    ], rowH);
    if (p === table.pages.length - 1) addInsightLine(slide, { ...line, y: Math.min(line.y, area.y + rowH.reduce((a, h) => a + h, 0) + C45_LAYOUT.gap) }, insight, C45_ID);
  });
  return { pages: table.pages.length, rows, insight, footnotes: [footnote], overflowNotes: [], charts: [] };
}

/** C-45 for one scope's page 2, as a content renderer of the frame builder. `matrixLine`: c45MatrixLine, null when the deck has no
 * Overlap Matrix slide of every fund. */
export function c45Renderer(vm: CioPage2VM, scopeLabel: string, asOnText: string | null, measure: Measure, matrixLine: string | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C45_ID) throw new Error(`the C-45 renderer cannot draw ${slide.id}`);
    const r = renderC45(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, matrixLine });
    return { pages: r.pages, charts: r.charts };
  };
}
