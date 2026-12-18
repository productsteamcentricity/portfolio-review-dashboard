// W-177: the slides of the With Rebalancing deck that are not variants of an existing component, ported from the live
// deck (08_exporters.js __rebalSlides, __rebalHoldSlides, __rbImpactSlides): C-27 the proposal (the plan table), C-28 the
// Rebalancing Holding Sheet, C-29 the impact (current vs post). Native editable tables in Cambria with the design system's
// tokens (deck-design-system.md sections 2 and 4); every cell is the view-model's text (views/rebalancing-after.ts and
// views/worksheet-vm.ts), nothing is computed here. A table runs over as many pages as its rows need (paginateTable on
// measured heights), the header on every page, the group rows of the sheet repeated above a continued page.
//
// Defaults awaiting the owner (listed in the W-177 report): the column widths; the legend of the sheet as words in the
// footnote (the live slide draws swatches); the proposal's grand total closing every page (the live slide adds a page total).

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addChrome, colour, FONT, type ColourToken, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import { inchBox } from '../units.ts';
import { typeSize } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { proseCopy } from '../prose.ts';
import { MORE_NOTES } from './C-08-asset-allocation.ts';
import { addOverflow, C21_LAYOUT, fitFootnote, headerCell, measuredRowHeight, tableBorders } from './C-21-holdings-sheet.ts';
import { renderFlow, type FlowTable } from './C-15-analytics-equity.ts';
import type { HoldSheetVM, ImpactVM } from '../../../views/rebalancing-after.ts';
import { RB, RB_ROW_TOKEN } from '../../../views/rebalancing-after.ts';
import type { WorksheetVM } from '../../../views/worksheet-vm.ts';
import { WS } from '../../../views/worksheet-vm.ts';
import { unitName } from '../../../views/format.ts';

export const C27_ID = 'C-27';
export const C28_ID = 'C-28';
export const C29_ID = 'C-29';
export const C27_TITLE = 'Portfolio Rebalancing';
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
  const widths = [...spec.colW];
  const lefts = widths.map(() => T.margin[3] as number);
  const headerH = measuredRowHeight(spec.heads, widths, lefts, true, spec.measure);
  const heights = spec.rows.map((r) => measuredRowHeight(r.cells.map((c) => c.text), widths, lefts, r.total === true || r.cells.some((c) => c.bold), spec.measure));
  const foot = (): ReturnType<typeof fitFootnote> => fitFootnote([...spec.lead, ...spec.general], spec.measure, [...spec.lead], MORE_NOTES);
  const room = { top: T.y, bottom: T.bottom };
  const pages = spec.rows.length === 0
    ? [{ rows: [] as WideRow[], continued: false, repeated: 0 }]
    : paginateTable(spec.rows, heights, room, room, headerH, {
      isTotal: (r) => r.total === true,
      isGroupHeader: (r) => r.group !== undefined && r.group !== null,
      groupDepth: (r) => r.group ?? 0,
    });
  const heightOf = new Map(spec.rows.map((r, i) => [r, heights[i] as number]));
  const figures: WideFigure[] = [];
  const overflowNotes: string[] = [];
  pages.forEach((page, p) => {
    const f = foot();
    const slide = pptx.addSlide();
    addChrome(slide, { title: spec.title, page: p + 1, pages: pages.length, logo: spec.logo, previewMarker: spec.previewMarker, footnote: f.text });
    addOverflow(slide, f.overflow, overflowNotes);
    sectionLabel(slide, 13, 76, 900, { text: page.continued ? `${spec.label} (continued)` : spec.label, name: `${spec.id} section label` });
    if (page.rows.length > 0) {
      const rows: PptxTableCell[][] = [spec.heads.map((h) => headerCell(xmlSafe(h))), ...page.rows.map((r) => r.cells.map((c) => cellOf(c, r.total === true)))];
      const rowH = [headerH, ...page.rows.map((r) => heightOf.get(r) as number)];
      slide.addTable(rows, {
        ...inchBox({ x: T.x, y: T.y, w: T.width, h: rowH.reduce((a, x) => a + x, 0) }),
        colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
        margin: T.margin, autoPage: false, objectName: `${spec.id} table`,
      });
    }
    for (const r of page.rows) r.cells.forEach((c, col) => figures.push({ page: p + 1, row: r.key, col, text: c.text }));
  });
  return { pages: pages.length, overflowNotes, figures, charts: [] };
}

// ---------------------------------------------------------------------------------------------------------------
// C-27 the proposal (live __rebalSlides): one row per plan row, its proposed funds one per line

export const C27_HEADS = ['Client', 'Instruments Name', 'Amount', '% Allocation', 'Actionables', 'Proposed Funds', 'Amount / %', 'Rationale'] as const;
/** Points, 934 in all. The live columns gave the rationale 160 pt, so a plan of twelve rows took nine slides: the rationale is
 * the wide column here (the Moderator's choice under the owner's delegation, D209). */
export const C27_COLW = [66, 160, 62, 56, 82, 136, 76, 296] as const;
/** An amount as the slide prints it: the live slide's two decimals (the screen's box keeps the stored digits, fullText). */
const twoDp = (text: string): string => (/^-?\d+\.\d{3,}$/.test(text) ? Number(text).toFixed(2) : text);

export type ProposalVM = Extract<WorksheetVM, { kind: 'review' }>;

/** The rows of the proposal slide, from the worksheet's own rows and strip (the screen's view-model). */
export function c27Rows(vm: ProposalVM): WideRow[] {
  const u = vm.unit;
  const rows: WideRow[] = vm.rows.map((r) => {
    const sub = [r.asset, r.product, r.category].filter((x) => x !== '').join(' · ');
    const amount = twoDp(r.amount.kind === 'exit' ? r.amount.text : r.amount.kind === 'qty' ? r.amount.amount : r.amount.kind === 'add' ? r.amount.amount : '');
    const pct = r.amount.kind === 'exit' ? `${r.amount.pct}%` : r.amount.kind === 'qty' && r.amount.pct !== '' ? `${r.amount.pct}%` : '—';
    const dests = r.dests ?? [];
    return {
      key: r.key,
      cells: [
        { text: r.clientText || '—', align: 'left' },
        { text: sub ? `${r.name}\n${sub}` : r.name, align: 'left' },
        { text: r.ofText && r.amount.kind !== 'retain' ? `${amount}\n${r.ofText}` : (amount || (r.ofText ?? '').replace(/^of /, () => '')) },
        { text: pct },
        { text: r.action, fill: 'tan', color: 'ink', bold: true },
        { text: dests.length ? dests.map((d) => d.name).join('\n') : '—', align: 'left' },
        { text: dests.length ? dests.map((d) => `${twoDp(d.cell.amount)} / ${d.cell.pct === '' ? '—' : `${d.cell.pct}%`}`).join('\n') : '—' },
        { text: r.rationale || '—', align: 'left' },
      ],
    };
  });
  const strip = (id: string): string => vm.strip.find((s) => s.id === id)?.text ?? '';
  rows.push({
    key: 'grand', total: true,
    cells: [
      { text: 'Grand Total', align: 'left' }, { text: 'Amount Being Rebalanced' }, { text: strip('ws-strip-released') }, { text: '' }, { text: '' },
      { text: 'Proposed for Redeployment' }, { text: strip('ws-strip-deployed') },
      { text: `${vm.strip[4]!.label} ${strip('ws-strip-unallocated')} ${unitName(u)}`, align: 'left' },
    ],
  });
  return rows;
}

export function c27Lead(vm: ProposalVM, asOnText: string | null): string[] {
  return [
    `Amounts in ${unitName(vm.unit)}.`, ...(asOnText ? [`Holdings as on ${asOnText}.`] : []), WS.adviser,
    `${WS.w3}; ${WS.w8}`, ...(vm.line ? [vm.line] : []),
  ];
}

export function c27Renderer(vm: ProposalVM, asOnText: string | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C27_ID) throw new Error(`the C-27 renderer cannot draw ${slide.id}`);
    const r = renderWide(pptx, { id: C27_ID, title: C27_TITLE, label: 'The rebalancing plan', heads: C27_HEADS, colW: C27_COLW, rows: c27Rows(vm), lead: c27Lead(vm, asOnText), general: [], logo: ctx.logo, measure, previewMarker: ctx.previewMarker });
    return { pages: r.pages, charts: r.charts };
  };
}

// ---------------------------------------------------------------------------------------------------------------
// C-28 the Rebalancing Holding Sheet (live __rebalHoldSlides)

export const C28_COLW = [100, 270, 66, 90, 62, 76, 86, 90, 94] as const;
const LEGEND = `Row shading: Exit, Partial Rebalance, Top-Up and New Addition each have their own tint; ${RB.legendTail}`;

export function c28Rows(vm: HoldSheetVM): WideRow[] {
  return vm.rows.map((r, i) => {
    const fill: ColourToken = r.action && r.action !== 'Retain' ? RB_ROW_TOKEN[r.action] : r.level === 'asset' ? 'stone' : 'white';
    const bold = r.level !== 'item';
    const c = (text: string, neg = false): WideCell => ({ text, fill, bold, ...(neg ? { color: 'negative' as const } : {}) });
    const indent = r.level === 'item' ? '    ' : r.level === 'product' ? '  ' : '';
    return {
      key: `r${i}`, total: r.level === 'grand', group: r.level === 'asset' ? 0 : r.level === 'product' ? 1 : null,
      cells: [{ ...c(r.client), align: 'left' }, { ...c(indent + r.label), align: 'left' }, c(r.inv), c(r.cmv), c(r.alloc), c(r.prop, r.propNegative), c(r.reb), c(r.rebAlloc), c(r.dev, r.devNegative)],
    };
  });
}

export function c28Lead(vm: HoldSheetVM): string[] {
  return [RB.sheetSub, `Amounts in ${unitName(vm.unit)}.`, vm.note, ...vm.notes, LEGEND];
}

export function c28Renderer(vm: HoldSheetVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C28_ID) throw new Error(`the C-28 renderer cannot draw ${slide.id}`);
    const r = renderWide(pptx, { id: C28_ID, title: C28_TITLE, label: 'Holdings with the plan applied', heads: vm.heads, colW: C28_COLW, rows: c28Rows(vm), lead: c28Lead(vm), general: [], logo: ctx.logo, measure, previewMarker: ctx.previewMarker });
    return { pages: r.pages, charts: r.charts };
  };
}

// ---------------------------------------------------------------------------------------------------------------
// C-29 the impact (live __rbImpactSlides): equity, then debt, each three tables of current, post and change

/** The live slide prints the first 14 lines of each table. */
export const C29_ROWS = 14;
export const C29_COLW = [200, 80, 80, 80] as const;

export function c29Tables(tables: NonNullable<ImpactVM['equity']>): FlowTable[] {
  return tables.map((t) => ({
    id: t.id, label: t.title, heads: [t.title, ...RB.impactHeads], colW: [...C29_COLW],
    rows: t.rows.slice(0, C29_ROWS).map((r) => ({ key: r.key, cells: [{ text: r.label }, { text: r.cur }, { text: r.post }, { text: r.change }] })),
  }));
}

export function c29Renderer(vm: ImpactVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C29_ID) throw new Error(`the C-29 renderer cannot draw ${slide.id}`);
    let pages = 0;
    for (const [part, tables] of [['Equity', vm.equity], ['Debt', vm.debt]] as const) {
      if (!tables) continue;
      const r = renderFlow(pptx, {
        id: C29_ID, title: `${C29_TITLE} — ${part}`, tables: c29Tables(tables),
        lead: [`${RB.impactSub} A change reflects a shift in mix, not in value.${vm.note ? ` ${vm.note}` : ''}`, `Each table prints its ${C29_ROWS} largest lines.`],
        general: [], notes: [], logo: ctx.logo, measure, previewMarker: ctx.previewMarker,
      });
      pages += r.pages;
    }
    if (pages === 0) throw new Error('C-29: neither the equity nor the debt has a comparison');
    return { pages, charts: [] };
  };
}
