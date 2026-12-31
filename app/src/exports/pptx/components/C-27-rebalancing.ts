// W-177: the slides of the With Rebalancing deck that are not variants of an existing component, ported from the live
// deck (08_exporters.js __rebalSlides, __rebalHoldSlides, __rbImpactSlides): C-27 Portfolio Actions (the plan table), C-28 the
// Rebalancing Holding Sheet, C-29 the impact (current vs post). Native editable tables in Cambria with the design system's
// tokens (deck-design-system.md sections 2 and 4); every cell is the view-model's text (views/rebalancing-after.ts and
// views/worksheet-vm.ts), nothing is computed here. A table runs over as many pages as its rows need (paginateTable on
// measured heights), the header on every page, the group rows of the sheet repeated above a continued page.
//
// Defaults awaiting the owner (listed in the W-177 report): the column widths; the legend of the sheet as words in the
// footnote (the live slide draws swatches).

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, colour, FONT, type ColourToken, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import { inchBox } from '../units.ts';
import { typeSize } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { proseCopy } from '../prose.ts';
import { MORE_NOTES } from './C-08-asset-allocation.ts';
import { addOverflow, C21_LAYOUT, fitFootnote, headerCell, measuredRowHeight, tableBorders } from './C-21-holdings-sheet.ts';
import type { HoldingId } from '../../../model/ids.ts';
import type { AppliedOutcome, HoldSheetVM, ImpactRowVM, ImpactVM, SheetRowVM } from '../../../views/rebalancing-after.ts';
import { RB, RB_ROW_TOKEN } from '../../../views/rebalancing-after.ts';
import { REST_COMPANIES_ARBITRAGE, REST_COMPANIES_ARBITRAGE_SHORT } from '../../../engine/lookthrough/equity.ts'; // CR-0076
import type { WorksheetVM } from '../../../views/worksheet-vm.ts';
import { WS } from '../../../views/worksheet-vm.ts';
import { MISSING_MARKER } from '../../../config/formats.ts';
import { formatIndian } from '../../../views/format.ts';
import { addFittedTable, clientFootnote, deckText, fittedCell, headText, NA_NOTE, pageHeights } from '../client-table.ts';
import { DECK_EMPTY, deckChange, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, FIT, fitTable, type FitTable } from '../fit.ts';
import type { TableRowKind } from '../table-style.ts';
import { LINED_TABLES } from '../postprocess.ts';

export const C27_ID = 'C-27';
export const C28_ID = 'C-28';
export const C29_ID = 'C-29';
/** CR-0043: the client deck's title (the owner's brief, C12). */
export const C27_TITLE = 'Portfolio Actions';
export const C28_TITLE = RB.sheetTitle;
export const C29_TITLE = RB.impactTitle;

// ---------------------------------------------------------------------------------------------------------------
// One wide table over pages

export type WideCell = { text: string; fill?: ColourToken; color?: ColourToken; bold?: boolean; align?: 'left' | 'center' };
export type WideRow = { key: string; cells: WideCell[]; total?: boolean; group?: number | null };
export type WideSpec = {
  id: string; title: string; label: string; heads: readonly string[]; colW: readonly number[]; rows: readonly WideRow[];
  /** The footnote's sentences that stay on the slide, then the rest (to the slide notes when they do not fit). */
  lead: readonly string[]; general: readonly string[];
  logo: Logo | null; measure: Measure; previewMarker: string | null;
  /** CR-0047: the table is sized to the page (fit.ts): its type and its rows grow, the rows to at most this height. Absent: the least rows. */
  rowMax?: number;
};
/** Where each cell is printed, for the tests: page (1-based), the view-model row, the column and the text. */
export type WideFigure = { page: number; row: string; col: number; text: string };
export type WideResult = { pages: number; overflowNotes: string[]; figures: WideFigure[]; charts: [] };

const T = C21_LAYOUT.table;

function cellOf(c: WideCell, total: boolean): PptxTableCell {
  const fill = total ? colour('ink') : colour(c.fill ?? 'white');
  const color = total ? colour('white') : colour(c.color ?? 'textBody');
  return { text: xmlSafe(c.text), options: { bold: total || c.bold === true, color, fill: { color: fill }, align: c.align ?? 'center', valign: 'middle', border: tableBorders() } };
}

export function renderWide(pptx: PptxPresentation, input: WideSpec): WideResult {
  // measured and printed in the slide's words (prose.ts)
  const spec: WideSpec = { ...input, label: proseCopy(input.label), heads: proseCopy(input.heads), rows: proseCopy(input.rows), lead: proseCopy(input.lead), general: proseCopy(input.general) };
  const kinds = { isTotal: (r: WideRow) => r.total === true, isGroupHeader: (r: WideRow) => r.group !== undefined && r.group !== null, groupDepth: (r: WideRow) => r.group ?? 0 };
  const sized = spec.rowMax === undefined || spec.rows.length === 0 ? null : fitTable<WideRow>({
    box: { x: T.x, y: T.y, w: T.width, h: T.bottom - T.y }, header: spec.heads, rows: spec.rows, cells: (r) => ({ texts: r.cells.map((c) => c.text), bold: r.total === true || r.cells.some((c) => c.bold) }),
    wrap: spec.heads.map((_h, i) => i).filter((i) => spec.rows.some((r) => r.cells[i]?.align === 'left')), shares: spec.colW, rowMax: spec.rowMax, kinds, measure: spec.measure,
  });
  const fit = sized?.fits ? sized : null;
  const widths = fit ? fit.widths : [...spec.colW];
  const lefts = widths.map(() => T.margin[3] as number);
  const headerH = fit ? fit.pages[0]!.headerH : measuredRowHeight(spec.heads, widths, lefts, true, spec.measure);
  const heights = spec.rows.map((r) => measuredRowHeight(r.cells.map((c) => c.text), widths, lefts, r.total === true || r.cells.some((c) => c.bold), spec.measure));
  const foot = (): ReturnType<typeof fitFootnote> => fitFootnote([...spec.lead, ...spec.general], spec.measure, [...spec.lead], MORE_NOTES);
  const room = { top: T.y, bottom: T.bottom };
  const pages = spec.rows.length === 0
    ? [{ rows: [] as WideRow[], continued: false, repeated: 0 }]
    : fit ? fit.pages : paginateTable(spec.rows, heights, room, room, headerH, kinds);
  const heightOf = new Map(fit ? fit.pages.flatMap((p) => p.rows.map((r, i) => [r, p.rowH[i] as number] as const)) : spec.rows.map((r, i) => [r, heights[i] as number] as const));
  const figures: WideFigure[] = [];
  const overflowNotes: string[] = [];
  pages.forEach((page, p) => {
    const f = foot();
    const slide = chromeSlide(pptx, { title: spec.title, page: p + 1, pages: pages.length, logo: spec.logo, previewMarker: spec.previewMarker, footnote: f.text });
    addOverflow(slide, f.overflow, overflowNotes);
    sectionLabel(slide, 13, 76, 900, { text: page.continued ? `${spec.label} (continued)` : spec.label, name: `${spec.id} section label` });
    if (page.rows.length > 0) {
      const rows: PptxTableCell[][] = [spec.heads.map((h) => headerCell(xmlSafe(h))), ...page.rows.map((r) => r.cells.map((c) => cellOf(c, r.total === true)))];
      const rowH = [headerH, ...page.rows.map((r) => heightOf.get(r) as number)];
      slide.addTable(rows, {
        ...inchBox({ x: T.x, y: T.y, w: T.width, h: rowH.reduce((a, x) => a + x, 0) }),
        colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: fit ? fit.size : typeSize('table'),
        margin: fit ? fit.margin : T.margin, autoPage: false, objectName: `${spec.id} table`,
      });
    }
    for (const r of page.rows) r.cells.forEach((c, col) => figures.push({ page: p + 1, row: r.key, col, text: c.text }));
  });
  return { pages: pages.length, overflowNotes, figures, charts: [] };
}

// ---------------------------------------------------------------------------------------------------------------
// C-27 Portfolio Actions (CR-0043, CR-0052): one row per holding the plan sells, with a short reason and each of its proposed funds in
// a line of its own beside its amount; money added without a sale stands in the proposed funds alone. Sized to the page. The full
// rationale of a row is in the workbook's Portfolio Rebalancing sheet.

const RUPEE_UNIT = (vm: ProposalVM): string => `(${deckUnitName(vm.unit).replace(' ', () => '\u00a0')})`;
export const c27Heads = (vm: ProposalVM): string[] => ['Client', 'Instrument', `Amount ${RUPEE_UNIT(vm)}`, 'Actionables', 'Proposed Funds', `Amount ${RUPEE_UNIT(vm)} / %`];
export const C27_LAYOUT = {
  /** The holding's column: a name takes two or three words to a line. */
  holding: 140,
  /** The reason's column: three to five words on one or two lines. */
  reason: 120,
  /** A plan of a few rows fills the slide: its rows grow to at most this height. */
  rowMax: 124,
  /** The room such a table leaves free over the footnote. */
  under: 18,
  /** The cells of a row that are about the holding sold: an exit's are tinted. */
  sold: 3,
  /** Title, footnote, preview marker. */
  textBoxBudget: 3,
} as const;
/** An amount as the slide prints it: the live slide's two decimals, rounded and grouped as its totals are (CR-0070: the money of the units has
 * every digit, fullText). */
const twoDp = (text: string): string => (/^-?\d+\.\d{3,}$/.test(text) ? formatIndian(Number(text)) : text);

export type ProposalVM = Extract<WorksheetVM, { kind: 'review' }>;
/** The short reason of each row of the plan, by the row's id (commentary/short-reasons.ts). */
export type Reasons = ReadonlyMap<string, string>;
/** A row of the slide; `exit`: nothing of the holding is left after the plan. */
export type ActionRow = { key: string; cells: string[]; exit: boolean; total: boolean; /** Each proposed fund with its amount, in the order of the cells' lines. */ funds: Array<[name: string, amount: string]> };

/** The rows of the proposal slide, from the worksheet's own rows and strip (the screen's view-model). `sold`: the holdings of which nothing
 * is left after the plan (soldWhole), so that a row is tinted as C-22 tints it, whatever its action is called; absent: the exits. */
export function c27Rows(vm: ProposalVM, sold?: ReadonlySet<HoldingId>, reasons?: Reasons): ActionRow[] {
  const none = DECK_EMPTY.none;
  const planRow = new Map(vm.plan.rows.map((r) => [r.id as string, r]));
  const gone = (rowId: string, action: string): boolean => {
    const r = planRow.get(rowId);
    return sold && r ? (r.action === 'Exit' || r.action === 'Partial Rebalance') && r.holdingIds.length > 0 && r.holdingIds.every((id) => sold.has(id)) : action === 'Exit';
  };
  const rows: ActionRow[] = vm.rows.map((r) => {
    const sub = [r.asset, r.product, r.category].filter((x) => x !== '').join(' \u00b7 ');
    const own = sub ? `${r.name}\n${sub}` : r.name;
    const amount = twoDp(r.amount.kind === 'exit' ? r.amount.text : r.worked); // CR-0070: the money of the units, so that the rows add up to the total
    const sells = r.action === 'Exit' || r.action === 'Partial Rebalance', buys = r.action === 'Top-Up' || r.action === 'New Addition';
    const funds: Array<[string, string]> = buys ? [[deckText(r.name), deckText(`${amount || none} / ${none}`)]]
      : (r.dests ?? []).map((d) => [deckText(d.name), deckText(`${twoDp(d.worked)} / ${d.share === '' ? none : `${d.share}%`}`)]);
    return {
      key: r.key, exit: gone(r.rowId, r.action), total: false, funds,
      cells: [
        r.clientText || none,
        buys ? none : own,
        !sells || amount === '' ? none : r.action === 'Partial Rebalance' && r.ofText ? `${amount}\n${r.ofText}` : amount,
        reasons?.get(r.rowId) ?? r.action,
        funds.map((x) => x[0]).join('\n') || none,
        funds.map((x) => x[1]).join('\n') || none,
      ].map(deckText),
    };
  });
  const strip = (id: string): string => vm.strip.find((s) => s.id === id)?.text ?? '';
  rows.push({
    key: 'grand', exit: false, total: true, funds: [],
    cells: ['Grand Total', 'Amount Being Rebalanced', strip('ws-strip-released'), `${vm.strip[4]!.label}: ${strip('ws-strip-unallocated')}`, 'Proposed for Redeployment', strip('ws-strip-deployed')].map(deckText),
  });
  return rows;
}

/** The holdings of which nothing is left after the plan, for the performance sheet's tint (C-22): the plan's own keys, never a printed name. */
export const soldWhole = (outcome: Pick<AppliedOutcome, 'changes'>): Set<HoldingId> => new Set(outcome.changes.filter((c) => c.before > 0 && c.after === 0).map((c) => c.holdingId));

export const C27_EXIT_NOTE = 'Shaded: the whole holding is sold.';
/** Without a word on the plan's tax from the caller (CR-0063: views/plan-tax-vm.ts gives the sentence, with the figure or with what is missing). */
export const C27_TAX_NOTE = 'Tax and exit load: not assessed.';
export const C27_RATIONALE_NOTE = 'The full rationale of each row is in the workbook.';
export function c27Lead(vm: ProposalVM, asOnText: string | null, sold?: ReadonlySet<HoldingId>, taxNote: string | readonly string[] = C27_TAX_NOTE): string[] {
  return [
    ...(asOnText ? [`Holdings as on ${asOnText}.`] : []), ...(c27Rows(vm, sold).some((r) => r.exit) ? [C27_EXIT_NOTE] : []), ...(typeof taxNote === 'string' ? [taxNote] : taxNote),
    ...(vm.line ? [vm.line] : []), WS.adviser, ...(vm.rows.some((r) => r.rationale !== '') ? [C27_RATIONALE_NOTE] : []), `${WS.w3}; ${WS.w8}`,
  ];
}

/**
 * CR-0063 (D460): whether the footnote has room for the tax of the plan WITH its basis: every one of these sentences is printed,
 * and the sentence that the actionables are the adviser's inputs is not pushed out by them. The screen-deck asks before it prints
 * the figure on a deck without Cost and Tax Impact: a figure never stands without its basis.
 */
export function c27KeepsTax(vm: ProposalVM, asOnText: string | null, sold: ReadonlySet<HoldingId> | undefined, tax: readonly string[], measure: Measure): boolean {
  const kept = clientFootnote(proseCopy(c27Lead(vm, asOnText, sold, tax)), measure).kept;
  return proseCopy([...tax, WS.adviser]).every((s) => kept.includes(deckText(s)));
}

const REASON = 3;
const FUNDS = 4;
/** The heights of the lines of a row, one to a proposed fund: what its name needs and an equal part of the room left. */
function fundHeights(table: FitTable<ActionRow>, r: ActionRow, h: number, measure: Measure): number[] {
  if (r.funds.length < 2) return [h];
  const [top, right, bottom, left] = table.margin;
  const need = r.funds.map((x) => Math.max(...x.map((t, k) => measure.lines(t, table.size, false, table.widths[FUNDS + k]! - left - right))) * table.size * FIT.leading + top + bottom);
  const spare = Math.max(0, h - need.reduce((a, n) => a + n, 0)) / need.length;
  return need.map((n) => n + spare);
}

export type C27Result = { pages: number; figures: WideFigure[]; footnote: string; charts: [] };
export function renderC27(pptx: PptxPresentation, vm: ProposalVM, opts: { asOnText: string | null; logo: Logo | null; measure: Measure; previewMarker: string | null; sold?: ReadonlySet<HoldingId>; reasons?: Reasons; /** CR-0063: the sentence, or sentences, on the plan's tax. */ taxNote?: string | readonly string[] }): C27Result {
  const { measure } = opts;
  const L = C27_LAYOUT;
  const header = c27Heads(vm).map(xmlSafe);
  const all = proseCopy(c27Rows(vm, opts.sold, opts.reasons));
  // a line more between two funds: each stands in a cell of its own, with its margins
  const texts = (r: ActionRow): string[] => (r.funds.length < 2 ? r.cells : r.cells.map((t, c) => (c === FUNDS || c === FUNDS + 1 ? r.funds.map((x) => x[c - FUNDS]).join('\n \n') : t)));
  // CR-0062: the actions of two pages stand on one when they fit there at the deck's floor for a table
  const table = fitTable<ActionRow>({
    joined: true, box: CONTENT_AREA, header, rows: all, wrap: [1, FUNDS, REASON, 0], shares: [1.2, 3.2, 1.1, 1.7, 3.2, 1.3], least: { 1: L.holding, [REASON]: L.reason }, rowMax: L.rowMax, bodyFills: L.under, dense: true, onePage: true, measure,
    cells: (r) => ({ texts: texts(r), bold: r.total }), kinds: { isTotal: (r) => r.total, isGroupHeader: () => false, totalOnce: true },
  });
  const footnote = clientFootnote(proseCopy(c27Lead(vm, opts.asOnText, opts.sold, opts.taxNote)), measure).text;
  const figures: WideFigure[] = [];
  table.pages.forEach((page, p) => {
    const slide = chromeSlide(pptx, { title: C27_TITLE, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    addFittedTable(slide, table, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, name: LINED_TABLES[0]! }, [
      header.map((h) => fittedCell(table, 'header', h, { border: 'ink' })),
      ...page.rows.flatMap((r) => {
        const span = Math.max(1, r.funds.length);
        const cellAt = (t: string, c: number): PptxTableCell => fittedCell(table, r.total ? 'grandTotal' : c === REASON ? 'sleeve' : r.exit && c < L.sold ? 'exitAction' : 'body', t, { border: 'ink', name: c < 2 || c === FUNDS });
        const first = r.cells.map((t, c) => {
          const own = span > 1 && (c === FUNDS || c === FUNDS + 1);
          const cell = cellAt(own ? r.funds[0]![c - FUNDS]! : t, c);
          return { ...cell, options: { ...cell.options, ...(span > 1 && !own ? { rowspan: span } : {}) } } as PptxTableCell;
        });
        return [first, ...r.funds.slice(1).map((x) => x.map((t, k) => cellAt(t, FUNDS + k)))];
      }),
    ], [page.headerH, ...page.rows.flatMap((r, i) => fundHeights(table, r, page.rowH[i]!, measure))]);
    for (const r of page.rows) r.cells.forEach((text, col) => figures.push({ page: p + 1, row: r.key, col, text }));
  });
  return { pages: table.pages.length, figures, footnote, charts: [] };
}

export function c27Renderer(vm: ProposalVM, asOnText: string | null, measure: Measure, sold?: ReadonlySet<HoldingId>, reasons?: Reasons, taxNote?: string | readonly string[]): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C27_ID) throw new Error(`the C-27 renderer cannot draw ${slide.id}`);
    const r = renderC27(pptx, vm, { asOnText, logo: ctx.logo, measure, previewMarker: ctx.previewMarker, ...(sold ? { sold } : {}), ...(reasons ? { reasons } : {}), ...(taxNote ? { taxNote } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}

// ---------------------------------------------------------------------------------------------------------------
// C-28 the Rebalancing Holding Sheet (live __rebalHoldSlides), CR-0043: sized to the page as the other sheets

/** Client, instrument, then seven figures. */
export const C28_SHARES = [1.5, 3.6, 1, 1.1, 1, 1.1, 1.1, 1.1, 1.1] as const;
export const C28_NAME = `${C28_ID} table`;
/** What each tint says, in the order of the plan's actions; only the actions the plan has are said. */
const C28_TINTS = [['Exit', 'orange'], ['Partial Rebalance', 'cream'], ['Top-Up', 'tan'], ['New Addition', 'green']] as const;
const C28_KIND = { asset: 'assetClass', product: 'product', item: 'body', grand: 'grandTotal' } as const satisfies Record<SheetRowVM['level'], TableRowKind>;
const C28_INDENT = { asset: FIT.margin[3], product: 14, item: 21, grand: FIT.margin[3] } as const satisfies Record<SheetRowVM['level'], number>;

export type SheetRow = { key: string; level: SheetRowVM['level']; action: SheetRowVM['action']; cells: string[]; red: readonly number[] };
export function c28Rows(vm: HoldSheetVM): SheetRow[] {
  return vm.rows.map((r, i) => ({
    key: `r${i}`, level: r.level, action: r.action,
    cells: [r.client, r.label, r.inv, r.cmv, r.alloc, r.prop, r.reb, r.rebAlloc, deckChange(r.dev)].map(deckText), red: [...(r.propNegative ? [5] : []), ...(r.devNegative ? [8] : [])],
  }));
}

export function c28Lead(vm: HoldSheetVM, rows: readonly SheetRow[]): string[] {
  const tints = C28_TINTS.filter(([a]) => rows.some((r) => r.action === a)).map(([a, c]) => `${a} ${c}`);
  return [
    `Amounts in ${deckUnitName(vm.unit)}.`, 'Proposed Amount: negative where money leaves a holding, positive where it arrives.',
    ...(tints.length ? [`Shading: ${tints.join(', ')}.`] : []), vm.note, ...(rows.some((r) => r.cells.includes(DECK_EMPTY.unknown)) ? [NA_NOTE] : []), ...vm.notes.map((x) => x.replace(MISSING_MARKER, () => DECK_EMPTY.unknown)),
  ];
}

export function c28Renderer(vm: HoldSheetVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C28_ID) throw new Error(`the C-28 renderer cannot draw ${slide.id}`);
    const header = proseCopy([...vm.heads]).map((h) => xmlSafe(headText(h)));
    const all = proseCopy(c28Rows(vm));
    const table = fitTable<SheetRow>({
      joined: true, box: CONTENT_AREA, header, rows: all, wrap: [1, 0], shares: C28_SHARES, dense: true, measure,
      cells: (r) => ({ texts: r.cells, bold: r.level !== 'item', indent: C28_INDENT[r.level] }), indented: 1, lineSlack: true, // CR-0065: the names are drawn indented, so they are measured so; no line of a head or a name fills its cell
      kinds: { isTotal: (r) => r.level === 'grand', isGroupHeader: (r) => r.level === 'asset' || r.level === 'product', groupDepth: (r) => (r.level === 'asset' ? 0 : 1) },
    });
    const footnote = clientFootnote(proseCopy(c28Lead(vm, all)), measure).text;
    table.pages.forEach((page, p) => {
      const at = chromeSlide(pptx, { title: C28_TITLE, page: p + 1, pages: table.pages.length, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote });
      addFittedTable(at, table, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, name: C28_NAME }, [
        header.map((h) => fittedCell(table, 'header', h)),
        ...page.rows.map((r) => r.cells.map((t, c) => {
          const cell = fittedCell(table, C28_KIND[r.level], t, { name: c < 2, negative: r.red.includes(c), ...(c === 1 ? { left: C28_INDENT[r.level] } : {}) });
          return r.action && r.action !== 'Retain' ? { ...cell, options: { ...cell.options, fill: { color: colour(r.action === 'Exit' ? 'exitAction' : RB_ROW_TOKEN[r.action]) } } } : cell;
        })),
      ], pageHeights(page));
    });
    return { pages: table.pages.length, charts: [] };
  };
}

// ---------------------------------------------------------------------------------------------------------------
// C-29 the impact (live __rbImpactSlides): equity, then debt, each one slide of three tables of current, post and change (CR-0043):
// two tables one above the other on the left, the longest list on the right, all from the top of the slide to its foot

export const C29_LAYOUT = {
  /** The most lines a table prints (the live slide's 14), and the least when two tables share the left side. */
  rows: 14, least: 5,
  gap: 14, between: 12, shares: [3, 1.1, 1.2, 1.1], rowMax: 40,
} as const;

/** The first `most` lines of a table: the lines that are no single name ("Other issuers under 2%", the cash the source does not list by
 * company, the cash of arbitrage funds) close it and are never left out. */
export function c29Rows(rows: readonly ImpactRowVM[], most: number): string[][] {
  const rest = rows.filter((r) => r.beside || /^(?:Others?|Cash and other assets|Cash, repo and other lines)\b/.test(r.label));
  const own = rows.filter((r) => !rest.includes(r));
  const nameOf = (r: ImpactRowVM): string => (r.label === REST_COMPANIES_ARBITRAGE ? REST_COMPANIES_ARBITRAGE_SHORT : r.label);
  return [...own.slice(0, Math.max(0, most - rest.length)), ...rest].map((r) => [nameOf(r), r.cur, r.post, deckChange(r.change)].map(deckText));
}

/** What the shares are of, whose cash the equity's line is (`cash`, CR-0076), and what the lines of a table that leaves some out add to (the
 * printed figures, added). */
export function c29Lead(part: 'Equity' | 'Debt', tables: ReadonlyArray<{ title: string; rows: readonly string[][] }>, cash?: string): string[] {
  const added = (rows: readonly string[][], c: number): number => rows.reduce((a, r) => a + Math.round(Number(r[c]) * 100), 0);
  const short = tables.flatMap((t) => {
    const [cur, post] = [added(t.rows, 1), added(t.rows, 2)];
    // rounding alone moves a full table by half a hundredth a line at most
    return [cur, post].every((x) => Math.abs(x - 10000) <= Math.max(1, t.rows.length / 2)) ? [] : [`${t.title}: the lines shown add to ${(cur / 100).toFixed(2)}% now and ${(post / 100).toFixed(2)}% after the plan; the smaller ones are left out.`];
  });
  return [`Shares are of the ${part.toLowerCase()} part of the portfolio, now and after the plan.`, ...(cash ? [cash] : []), ...short, 'A change reflects a shift in mix, not in value.'];
}

export function c29Renderer(vm: ImpactVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C29_ID) throw new Error(`the C-29 renderer cannot draw ${slide.id}`);
    const L = C29_LAYOUT;
    const A = CONTENT_AREA;
    const w = (A.w - L.gap) / 2;
    let pages = 0;
    for (const [part, given] of [['Equity', vm.equity], ['Debt', vm.debt]] as const) {
      if (!given) continue;
      const tables = proseCopy(given);
      const fitted = (t: ImpactVM['equity'] extends (infer X)[] | null ? X : never, most: number, h: number): { t: typeof t; most: number; header: string[]; table: FitTable<string[]> } => {
        const header = [t.title, ...proseCopy([...RB.impactHeads])];
        return { t, most, header, table: fitTable<string[]>({ box: { x: 0, y: 0, w, h }, header, rows: c29Rows(t.rows, most), wrap: [0], shares: L.shares, rowMax: L.rowMax, dense: true, onePage: true, measure, cells: (r) => ({ texts: r }), kinds: { isTotal: () => false, isGroupHeader: () => false } }) };
      };
      // the two tables of the left side share its height by their rows; the longer one prints fewer lines when they do not fit
      const left = tables.slice(0, 2).filter((t) => t.rows.length > 0);
      const lines = left.map((t) => Math.min(L.rows, t.rows.length));
      const room = A.h - L.between * Math.max(0, left.length - 1);
      const share = (): ReturnType<typeof fitted>[] => left.map((t, i) => fitted(t, lines[i]!, (room * (lines[i]! + 1.5)) / lines.reduce((a, n) => a + n + 1.5, 0)));
      let drawn = share();
      const broken = (d: ReturnType<typeof fitted>): boolean => d.table.pages.length > 1 || !d.table.fits;
      while (drawn.some(broken) && Math.max(...lines) > L.least) { lines[lines.indexOf(Math.max(...lines))]! -= 1; drawn = share(); }
      let y: number = A.y;
      const placed = drawn.map((d) => { const at = { ...d, x: A.x, y }; y += pageHeights(d.table.pages[0]!).reduce((a, h) => a + h, 0) + L.between; return at; });
      for (const t of tables.slice(2).filter((x) => x.rows.length > 0)) {
        let d = fitted(t, Math.min(L.rows, t.rows.length), A.h);
        while (broken(d) && d.most > L.least) d = fitted(t, d.most - 1, A.h);
        placed.push({ ...d, x: A.x + w + L.gap, y: A.y });
      }
      if (placed.some(broken)) throw new Error(`C-29: a table of ${part} does not fit its side of the slide`);
      const footnote = clientFootnote(proseCopy([...c29Lead(part, placed.map((d) => ({ title: d.t.title, rows: d.table.pages[0]!.rows })), part === 'Equity' ? vm.cash : undefined), ...(vm.note ? [vm.note] : [])]), measure).text;
      const at = chromeSlide(pptx, { title: `${C29_TITLE}: ${part}`, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote });
      for (const d of placed) {
        const page = d.table.pages[0]!;
        addFittedTable(at, d.table, { x: d.x, y: d.y, name: `${C29_ID} ${d.t.id} table` }, [
          d.header.map((h) => fittedCell(d.table, 'header', h)),
          ...page.rows.map((r) => r.map((t, c) => fittedCell(d.table, 'body', t, { name: c === 0, negative: c === 3 && t.startsWith('-') }))),
        ], pageHeights(page));
      }
      pages += 1;
    }
    if (pages === 0) throw new Error('C-29: neither the equity nor the debt has a comparison');
    return { pages, charts: [] };
  };
}
