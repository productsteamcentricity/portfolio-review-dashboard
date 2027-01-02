// C-15 analytics-equity (CR-0038, the current dashboard's one-slide Equity slide; parity rows E-58, DA-15, BR-6.2): the equity
// look-through of ONE scope on ONE slide: the two stock counts, the market-cap split as columns, the ten largest sector lines as
// bars, the twenty largest company lines as a table, the insight line. Section 4 (views/lookthrough.ts equityVM) is the source of
// every figure; nothing here computes a value. Included only when the scope has an equity look-through.
//
// The flow helpers below (tables placed down two columns over as many slides as they need, a share bar column, the protected
// footnote) are no longer C-15's own; the taxation, observation and CIO slides use them.

import type { Figure, Note } from '../../../views/overview-vm.ts';
import type { CellDisplay } from '../../../views/format.ts';
import { onShares, type EquityVM, type LtContributor, type LtCoverage, type LtRow, type LtTable } from '../../../views/lookthrough-vm.ts';
import type { PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { chromeSlide, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { INSIGHT_PLACE, placeInsight, sectionLabel } from '../blocks.ts';
import { INSIGHT_LABEL, isArbitrageCashRow } from '../../../views/insights.ts';
import { flowBlocks, type FlowBlock, type FlowColumn } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox, type Box } from '../units.ts';
import { xmlSafe, type BarLabels, type BarRepair, type ChartLabels } from '../postprocess.ts';
import { cutToWidth, deckFootnote, plainFigure, plainInsight, plainNote, proposedTitle, staleSentence, uploadSentence } from '../deck-notes.ts';
import { FIT, fitChart, fitTable } from '../fit.ts';
import { addChartPanel, addHeading, addInsightLine, addKpiStrip, addNativeChart, HEADING_H, insightLineHeight, KPI_STRIP_LAYOUT, paletteColour } from '../native-objects.ts';
import { tableCell } from '../table-style.ts';
import type { ContentRenderer } from '../frame-build.ts';
import {
  addOverflow, C21_LAYOUT, displayText, headerCell, measuredRowHeight, noteBoxHeight, splitFootnote, statusSentences, tableBorders, xmlSafeCopy,
} from './C-21-holdings-sheet.ts';
import { MORE_NOTES } from './C-08-asset-allocation.ts';
import { uploadLevels, vmUploadItems, type UploadDetail, type UploadLevel } from '../../upload-marks.ts';

// ---------------------------------------------------------------------------------------------------------------
// Shared flow (C-11, C-15, C-16)

/** One cell of a flow table: a figure (its display, marker and sign kept) or a text. */
export type FlowCell = { figure: Figure } | { text: string };
export type FlowRow = {
  key: string;
  cells: FlowCell[];
  total?: boolean;
  /** The share bar's length, 0 to 100 (the view-model's), drawn in the table's bar column; null for no bar. */
  bar?: number | null;
  /** The bar's colour token: gold, or `negative` for a breach (C-11). */
  barColour?: 'gold' | 'negative';
};
export type FlowTable = {
  id: string;
  label: string;
  heads: string[];
  /** Column widths in points; with `bars`, the last is the bar column (its cells are empty). */
  colW: number[];
  rows: FlowRow[];
  bars?: boolean;
  /** C-11: a vertical line across the bar column at this fraction of its width (the cap), with its object name. */
  capLine?: { at: number; name: string } | null;
};

export const FLOW_LAYOUT = {
  /** The two columns of the analytics grid (§1: 13 to 466 and 486 to 947). */
  columns: [{ x: 13, w: 453 }, { x: 486, w: 461 }],
  top: 76,
  bottom: 495,
  labelH: 25.5,
  gap: 10,
  /** The bar inside its cell: this far from the cell's edges. */
  barPad: 3,
} as const;

/** W-62b: a text as one sentence: a full stop added only when it does not already end one (no ".."). */
export function sentence(s: string): string {
  const t = s.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

// W-62b C-B2: every text cell XML-safe (a view-model's strings are already; a text built here is made so too).
/**
 * W-62b follow-up 3: the plurals of a view-model's fold note ("209 companys", "1 issuer together", views/lookthrough.ts table()):
 * "companies", and no "together" for one line. Done here until the view-model's wording is corrected (outside this lane).
 */
export function foldNoteText(note: string): string {
  return note.replace(/\b(\d[\d,]*) companys\b/g, (_m, n: string) => `${n} companies`)
    .replace(/: 1 (\w+) together, /g, (_m, w: string) => `: 1 ${w}, `);
}

const cellText = (c: FlowCell): string => ('figure' in c ? displayText(c.figure.display) : xmlSafe(c.text));

export type FlowFigure = { key: string; page: number; table: string; row: number; col: number; text: string };
/** W-187: where the insight went: drawn on a page, left out for want of room (reported), or none given. */
export type FlowInsight = { page: number } | 'left-out' | null;
export type FlowResult = { pages: number; overflowNotes: string[]; figures: FlowFigure[]; charts: []; footnotes: string[]; boxes: string[][]; insight?: FlowInsight };

export type FlowSpec = {
  id: string;
  title: string;
  tables: FlowTable[];
  /** The footnote's sentences that need no figure (scope, date, coverage, basis), in order; all protected. */
  lead: string[];
  /** Further sentences, kept when they fit (else to the slide notes). */
  general: string[];
  /** The view-model's notes; a note is protected on a page that prints a figure referring to it. */
  notes: readonly Note[];
  /** Sentences protected on a page that prints the row (a fold note beside its folded row). */
  rowNotes?: ReadonlyMap<string, string | readonly string[]>;
  /** W-62c: long name lists, by row key, printed on the page that prints the row (or their pointer: placeNotes). */
  rowDetails?: ReadonlyMap<string, Detail>;
  /** W-74b: the upload line on every page (upload-marks.ts uploadPageDetails), after the row details; its forms tried in order. */
  pageDetails?: readonly UploadDetail[];
  logo: Logo | null;
  measure: Measure;
  previewMarker: string | null;
  /** W-176: one full-width column (C-34 to C-38) in place of the two, a lower top (room for KPI tiles) and what a page adds. */
  columns?: ReadonlyArray<{ x: number; w: number }>;
  top?: number;
  decorate?: (slide: PptxSlide, page: number) => void;
  /** W-187 (D214 item 3): the live insight sentence (views/insights.ts), drawn where a page has room under its tables. */
  insight?: string | null;
};

function bodyCells(r: FlowRow, t: FlowTable): PptxTableCell[] {
  const m = C21_LAYOUT.table.margin;
  const total = r.total === true;
  const fill = { color: total ? colour('ink') : colour('white') };
  const base = { fill, bold: total, valign: 'middle' as const, border: tableBorders(), margin: [m[0], m[1], m[2], m[3]] as [number, number, number, number] };
  const cells: PptxTableCell[] = r.cells.map((c, i) => {
    if ('text' in c) return { text: xmlSafe(c.text), options: { ...base, color: total ? colour('white') : colour('textBody'), align: i === 0 ? 'left' : 'center' } };
    const d: CellDisplay = c.figure.display;
    // §2.3: a negative figure red; on the black total row it stays white and its minus sign marks it.
    const color = total ? colour('white') : d.negative ? colour('negative') : colour('textBody');
    return { text: displayText(d), options: { ...base, color, align: 'center' } };
  });
  if (t.bars) cells.push({ text: '', options: { ...base, color: colour('textBody'), align: 'left' } });
  return cells;
}

/** W-62b follow-up 7: the scale of the share bars of C-15 and C-16 (a default awaiting the owner, as the bars are). */
export const BAR_SCALE_0_100 = "Each bar runs from 0 to 100% of its table's basis.";

/**
 * W-62c: the most room the notes box gives to LONG NAME LISTS (default awaiting the owner: two fifths of the content height).
 * It never applies to the protected sentences (scope, date, coverage, basis, a default mark, the reason for a dash or a
 * marker): they always stay on the slide, and when they alone need more room the tables give up rows to a further page.
 */
export const MAX_NOTE_BOX = (FLOW_LAYOUT.bottom - FLOW_LAYOUT.top) * 0.4;
/** W-62c: the least room a page keeps for its tables (label, header and a row), so a notes box never overlaps a table. */
export const MIN_TABLE_ROOM = 80;

/** W-62c: a long name list (the folded issuers, the funds left out) and the line that stands for it on the slide. W-74b:
 * `notes`, what the speaker notes get when the pointer is printed (else `full`), also when `full` is printed if `notesAlways`. */
export type Detail = { full: string; pointer: string; notes?: string; notesAlways?: boolean };

/**
 * W-62c: the notes of a page. Every protected sentence stays on the slide (the footnote's two lines, then the notes box above
 * the footnote line, however tall). A name list is printed in full when the box still fits `maxBoxH`; otherwise the slide
 * prints its pointer (which keeps the count; the total is in the protected note beside it) and the list goes to the notes
 * under the slide. The general sentences go to those notes when they do not fit.
 */
export function placeNotes(protectedS: readonly string[], details: readonly Detail[], general: readonly string[], measure: Measure, maxBoxH: number): { text: string; box: string[]; overflow: string[] } {
  const full = details.map((d) => d.full);
  const a = splitFootnote([...protectedS, ...full, ...general], measure, [...protectedS, ...full]);
  if (details.length === 0 || noteBoxHeight(a.box, measure) <= maxBoxH + 1e-9) {
    const always = details.flatMap((d) => (d.notesAlways && d.notes ? [d.notes] : []));
    return always.length === 0 ? a : { ...a, overflow: [...a.overflow, ...always] };
  }
  const ptr = details.map((d) => d.pointer);
  const b = splitFootnote([...protectedS, ...ptr, ...general], measure, [...protectedS, ...ptr]);
  return { text: b.text, box: b.box, overflow: [...details.map((d) => d.notes ?? d.full), ...b.overflow] };
}

/** W-74b: placeNotes for one form of the upload line (upload-marks.ts uploadLevels): its details after the renderer's own,
 * the room its full form may take (null: the renderer's own `maxBoxH`), and its sentences for the notes under the slide. */
export function placeLevel(protectedS: readonly string[], own: readonly Detail[], level: UploadLevel, general: readonly string[], measure: Measure, maxBoxH: number): { text: string; box: string[]; overflow: string[] } {
  const f = placeNotes(protectedS, [...own, ...level.details], general, measure, level.maxBoxH ?? maxBoxH);
  return level.extraNotes.length === 0 ? f : { ...f, overflow: [...f.overflow, ...level.extraNotes] };
}

/** Draws the tables of `spec` down the two columns over as many slides as they need; returns the pages and where each figure is. */
export function renderFlow(pptx: PptxPresentation, spec: FlowSpec): FlowResult {
  const { measure } = spec;
  const L = { ...FLOW_LAYOUT, columns: spec.columns ?? FLOW_LAYOUT.columns, top: spec.top ?? FLOW_LAYOUT.top }; // W-176
  const margin = C21_LAYOUT.table.margin[3] as number;
  const heightOf = (texts: string[], colW: number[], bold: boolean): number => measuredRowHeight(texts, colW, colW.map(() => margin), bold, measure);
  const sized = spec.tables.filter((t) => t.rows.length > 0).map((t) => {
    const textW = t.bars ? t.colW.slice(0, -1) : t.colW;
    return {
      t,
      headerH: heightOf(t.bars ? [...t.heads, ''] : t.heads, t.colW, true),
      heights: t.rows.map((r) => heightOf(r.cells.map(cellText), textW, r.total === true)),
    };
  });
  // The footnote of a page: the lead sentences, the notes of the figures it prints, the status of each dash or marker it
  // prints and the notes of its rows, all protected (never only in the slide notes); the rest when it fits.
  const lead = spec.lead.map(xmlSafe); // W-62b C-B2: a scope label passed by any caller
  let cap: number = MAX_NOTE_BOX;
  const footOf = (rows: readonly FlowRow[]) => {
    const figs = rows.flatMap((r) => r.cells.flatMap((c) => ('figure' in c ? [c.figure] : [])));
    const ids = new Set(figs.flatMap((f) => f.notes));
    const explaining = [
      ...lead,
      ...rows.flatMap((r) => (spec.rowNotes?.has(r.key) ? [spec.rowNotes.get(r.key) as string | readonly string[]].flat() : [])),
      ...spec.notes.filter((n) => ids.has(n.id)).map((n) => n.text),
      ...statusSentences(figs.map((f) => f.display)),
    ];
    const details = rows.flatMap((r) => (spec.rowDetails?.has(r.key) ? [spec.rowDetails.get(r.key) as Detail] : []));
    return placeLevel(explaining, details, level, spec.general, measure, cap);
  };
  // W-74b: the first form of the upload line (uploadLevels; form 1 is part of the renderer's own rule here) that leaves room
  const levels = uploadLevels(spec.pageDetails ?? []);
  let level = levels[0]!;
  // The room every page keeps for the notes box: the box the whole component's notes need (W-62c: then a page prints a name
  // list in full only when its box stays within that room, so no page needs more).
  const reserveOf = (): number => { cap = MAX_NOTE_BOX; return noteBoxHeight(footOf(spec.tables.flatMap((t) => t.rows)).box, measure); };
  let reserve = reserveOf();
  for (const next of levels.slice(2)) {
    if (L.bottom - reserve - L.top >= MIN_TABLE_ROOM) break;
    level = next;
    reserve = reserveOf();
  }
  cap = Math.min(MAX_NOTE_BOX, reserve);
  if (L.bottom - reserve - L.top < MIN_TABLE_ROOM) throw new Error(`${spec.id}: the notes that must stay on the slide leave no room for a table`);
  const columns: FlowColumn[] = L.columns.map((c) => ({ x: c.x, top: L.top, bottom: L.bottom - reserve }));
  const blocks: FlowBlock<FlowRow>[] = sized.map((s) => ({ id: s.t.id, labelH: L.labelH, headerH: s.headerH, rows: s.t.rows, heights: s.heights, isTotal: (r) => r.total === true }));
  const pages = flowBlocks(blocks, columns, columns, L.gap);
  const figures: FlowFigure[] = [];
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  const boxes: string[][] = [];
  const drawn: PptxSlide[] = [];
  // W-187: the lowest point each column's tables reach on each page (the column's top when it has none)
  const lows: number[][] = pages.map(() => L.columns.map(() => L.top));
  pages.forEach((pieces, p) => {
    const page = p + 1;
    const foot = footOf(pieces.flatMap((x) => x.rows));
    const slide: PptxSlide = chromeSlide(pptx, { title: spec.title, page, pages: pages.length, logo: spec.logo, previewMarker: spec.previewMarker, footnote: foot.text });
    drawn.push(slide);
    spec.decorate?.(slide, page); // W-176
    addOverflow(slide, foot.overflow, overflowNotes);
    footnotes.push(foot.text);
    boxes.push(foot.box);
    if (foot.box.length > 0) {
      const h = noteBoxHeight(foot.box, measure) - C21_LAYOUT.noteBoxGap;
      if (h + C21_LAYOUT.noteBoxGap > reserve + 1e-9) throw new Error(`${spec.id}: the notes of page ${page} need more room than kept`);
      slide.addText(foot.box.join(' '), {
        ...inchBox({ x: CHROME.footnote.x, y: L.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
        color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${spec.id} notes`,
      });
    }
    for (const piece of pieces) {
      const s = sized.find((x) => x.t.id === piece.block) as (typeof sized)[number];
      const col = L.columns[piece.column] as { x: number; w: number };
      const w = s.t.colW.reduce((a, b) => a + b, 0);
      if (w > col.w + 1e-9) throw new Error(`${spec.id}: the table ${s.t.id} is wider than its column`);
      sectionLabel(slide, col.x, piece.y, col.w - 13, { text: piece.continued ? `${s.t.label} (continued)` : s.t.label, name: `${spec.id} ${s.t.id} label` });
      const rowH = [s.headerH, ...piece.rows.map((r) => s.heights[s.t.rows.indexOf(r)] as number)];
      const tableY = piece.y + L.labelH;
      slide.addTable([[...s.t.heads, ...(s.t.bars ? [''] : [])].map(headerCell), ...piece.rows.map((r) => bodyCells(r, s.t))], {
        ...inchBox({ x: col.x, y: tableY, w, h: rowH.reduce((a, b) => a + b, 0) }),
        colW: s.t.colW.map((c) => c / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
        margin: C21_LAYOUT.table.margin, autoPage: false, objectName: `${spec.id} ${s.t.id} table`,
      });
      const barX = col.x + s.t.colW.slice(0, -1).reduce((a, b) => a + b, 0) + L.barPad;
      const barW = (s.t.colW[s.t.colW.length - 1] as number) - 2 * L.barPad;
      let y = tableY + s.headerH;
      piece.rows.forEach((r, i) => {
        const h = rowH[i + 1] as number;
        // The only arithmetic of the slide: a bar's length laid out from the view-model's 0 to 100.
        if (s.t.bars && r.bar !== undefined && r.bar !== null && r.bar > 0) {
          slide.addShape(SHAPE.rect, {
            ...inchBox({ x: barX, y: y + L.barPad, w: (barW * Math.min(r.bar, 100)) / 100, h: h - 2 * L.barPad }),
            fill: { color: colour(r.barColour ?? 'gold') }, line: { type: 'none' }, objectName: `${spec.id} ${s.t.id} bar ${s.t.rows.indexOf(r) + 1}`,
          });
        }
        r.cells.forEach((c, k) => {
          if ('figure' in c) figures.push({ key: c.figure.key, page, table: s.t.id, row: s.t.rows.indexOf(r) + 1, col: k + 1, text: displayText(c.figure.display) });
        });
        y += h;
      });
      (lows[p] as number[])[piece.column] = Math.max((lows[p] as number[])[piece.column] as number, y);
      if (s.t.bars && s.t.capLine) {
        slide.addShape(SHAPE.rect, {
          ...inchBox({ x: barX + barW * s.t.capLine.at - 0.5, y: tableY + s.headerH, w: 1, h: y - tableY - s.headerH }),
          fill: { color: colour('ink') }, line: { type: 'none' }, objectName: `${spec.id} ${s.t.capLine.name}`,
        });
      }
    }
  });
  // W-187: the insight under the tables: the last page first, across the columns under the lowest table, else in one column;
  // never over a table or the notes box (the columns end where the room kept for the notes starts); left out when no page has room.
  let insight: FlowInsight = spec.insight ? 'left-out' : null;
  if (spec.insight) {
    const bottom = L.bottom - reserve;
    const regions: Array<{ page: number; box: Box }> = [];
    for (let p = pages.length - 1; p >= 0; p--) {
      const low = lows[p] as number[];
      const first = L.columns[0] as { x: number; w: number };
      const last = L.columns[L.columns.length - 1] as { x: number; w: number };
      const yAll = Math.max(...low) + INSIGHT_PLACE.gap;
      regions.push({ page: p, box: { x: first.x, y: yAll, w: last.x + last.w - first.x, h: bottom - yAll } });
      L.columns.forEach((c, i) => { const y = (low[i] as number) + (low[i] === L.top ? 0 : INSIGHT_PLACE.gap); regions.push({ page: p, box: { x: c.x, y, w: c.w, h: bottom - y } }); });
    }
    for (const r of regions) {
      if (placeInsight(drawn[r.page] as PptxSlide, [r.box], { label: INSIGHT_LABEL, text: xmlSafe(spec.insight), name: `${spec.id} insight` }, measure)) { insight = { page: r.page + 1 }; break; }
    }
  }
  return { pages: pages.length, overflowNotes, figures, charts: [], footnotes, boxes, insight };
}

/** The rows of a look-through table (Crore, share, bar), its total last. */
export function ltRows(t: LtTable, bars: boolean): FlowRow[] {
  const one = (r: LtRow, total: boolean): FlowRow => ({ key: r.key, cells: [{ text: r.label }, { figure: r.cr }, { figure: r.pct }], total, bar: bars && !total ? r.bar : null });
  return [...t.rows.map((r) => one(r, false)), ...(t.total ? [one(t.total, true)] : [])];
}

// ---------------------------------------------------------------------------------------------------------------
// C-15

export const C15_ID = 'C-15';
export const C15_TITLE = 'Equity Analytics';

const n15 = (s: string): string => `${C15_ID} ${s}`;
// Marked pure: the current dashboard's insights bundle reaches this file and must drop what it does not use.
export const C15_NAMES = /* @__PURE__ */ (() => ({
  kpis: n15('kpi strip'), capLabel: n15('marketCap label'), capPanel: n15('marketCap panel'), capChart: n15('marketCap chart'),
  sectorLabel: n15('sectors label'), sectorPanel: n15('sectors panel'), sectorChart: n15('sectors chart'), table: n15('companies table'),
} as const))();

/** The two halves of the equity and the debt slide, in points, measured on the client-ready deck (its slides 20 and 21). */
export const ANALYTICS_LAYOUT = {
  left: { x: 13, w: 460.8 },
  right: { x: 486, w: 461 },
  top: 74,
  /** Where the panels and the table end, over the insight line; without one they run to `end`. */
  bottom: 495,
  gap: 8,
  headingGap: 5,
} as const;

/** Title, footnote, preview marker, two headings, the insight. */
export const C15_LAYOUT = {
  textBoxBudget: 6,
  /** The market-cap panel's share of the left half's height; the sectors take the rest (ten bars). */
  capShare: 0.4,
  columnLabel: 9.5,
  layering: [
    { under: 'C-15 marketCap panel', over: ['C-15 marketCap chart', 'C-15 marketCap chart proposed'], contained: true },
    { under: 'C-15 sectors panel', over: ['C-15 sectors chart', 'C-15 sectors chart proposed'], contained: true },
  ],
} as const;
/** The most companies in the table. */
export const TOP_LINES = 20;
/** CR-0076: the column of the arbitrage funds' cash beside the columns of the sizes, which are gold: a dark grey of the deck's chart palette,
 * far enough from the gold to be apart in a grey print. */
export const C15_CASH_COLOUR = 'textLabel';

/** Whether the slide exists: equity looked through above 0 with a market-cap, sector or company line (deck-picker-vm.ts tests
 * the same facts on the engine's result). CR-0076: a scope whose only shares are those of arbitrage funds has no equity to show. */
export function c15Included(vm: EquityVM | null | undefined): boolean {
  const own = vm ? onShares(vm).exposure.value : null;
  return !!vm && own?.kind === 'value' && own.v > 0
    && (vm.marketCap.rows.length > 0 || vm.sectors.rows.length > 0 || vm.companies.rows.length > 0);
}

/** W-177: the slide of the portfolio after the rebalancing plan: its title and the sentences that open its footnote (what the
 * after-list is, the proposed funds with no look-through data). Absent: the current slide. */
export type PostVariant = { title: string; lead: string[] };
export type C15Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null;
  post?: PostVariant;
  /** The scope's words as section 4's picker gives them; the deck's title slide names the portfolio, so the slide does not print them. */
  scopeLabel: string;
  /** W-187: the live insight sentence (views/insights.ts equityInsight). CR-0043: on the post variant too, so the pair is laid out alike. */
  insight?: string | null;
  /** CR-0088: the deck being made has the IPS table (C-12). */
  ipsInDeck?: boolean;
};
export type AnalyticsFigure = { key: string; page: number; table: string; row: number; text: string };
export type AnalyticsResult = {
  pages: number; overflowNotes: string[]; figures: AnalyticsFigure[]; charts: Array<ChartLabels | BarLabels | BarRepair>; footnotes: string[]; insight: { page: number } | null;
};

/**
 * What the shares of a look-through slide are of. The view-model's base is the whole value of every investment that belongs to the
 * look-through, a hybrid fund's included, so it is neither the equity nor the debt of Asset Allocation: the sentence gives the known
 * part of it and no amount, and names the hybrid funds. A hybrid fund without a list is an exclusion the view-model does not mark
 * as one, so without a hybrid record the words are "any hybrid fund included".
 */
export function basisSentence(vm: { coverage: LtCoverage; contributors: ReadonlyArray<Pick<LtContributor, 'provider'>> }, what: 'equity' | 'debt', tail = ''): string {
  const c = vm.coverage;
  const hybrids = vm.contributors.some((x) => x.provider === 'hybrid-vendor') ? 'hybrid funds included' : 'any hybrid fund included';
  const of = `the investments that hold ${what}, ${hybrids}; the shares are of the ${what} in that part${tail}.`;
  if (c.share.value.kind !== 'value') return `The shares are of the ${what} whose holdings are known, ${hybrids}: ${c.text.replace(/\.$/, () => '')}.`;
  return c.by === 'market-value' ? `Holdings are known for ${c.share.display.text} by value of ${of}` : `Holdings are known for ${c.text.replace(/ holdings?$/, () => '')} of ${of}`;
}

/** The post-processor finds a chart by its name in the whole deck, so the proposed slide's charts carry their own. */
export const chartName = (name: string, post: PostVariant | undefined): string => (post ? `${name} proposed` : name);

/** A row and its value, for the lines a chart draws; `rows` whose share is not known are left out. */
export const shareOf = (r: LtRow): number | null => (r.pct.shown.kind === 'value' ? r.pct.shown.v : null);

/** The table on the right of an analytics slide: names and shares, twenty rows on bands of white and sand, sized to `box`. */
export function topTable(
  slide: PptxSlide, box: Box, spec: { head: readonly [string, string]; rows: ReadonlyArray<{ label: string; pct: Figure }>; name: string; measure: Measure },
): void {
  const { measure } = spec;
  type R = { label: string; pct: Figure; band: boolean };
  // A name that would wrap is cut with an ellipsis: every row is one line.
  const rows: R[] = spec.rows.map((r, i) => ({ label: cutToWidth(r.label, box.w * 0.8 - 16, FIT.table.min, false, measure), pct: r.pct, band: i % 2 === 1 }));
  const fit = fitTable<R>({
    box, header: spec.head, rows, cells: (r) => ({ texts: [r.label, plainFigure(r.pct)] }), wrap: [0], shares: [5.3, 1.1], dense: true, measure,
    kinds: { isTotal: () => false, isGroupHeader: () => false },
  });
  const page = fit.pages[0]!;
  if (fit.pages.length > 1) throw new Error(`${spec.name}: ${rows.length} rows do not fit one slide`);
  const rowH = [page.headerH, ...page.rowH];
  slide.addTable([
    spec.head.map((t) => tableCell('header', t, { margin: fit.margin })),
    ...page.rows.map((r) => [tableCell(r.band ? 'band' : 'body', r.label, { name: true, margin: fit.margin }), tableCell(r.band ? 'band' : 'body', plainFigure(r.pct), { margin: fit.margin, negative: r.pct.display.negative })]),
  ], {
    ...inchBox({ ...box, h: rowH.reduce((a, b) => a + b, 0) }), colW: fit.widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72),
    fontFace: FONT, fontSize: fit.size, margin: fit.margin, autoPage: false, objectName: spec.name,
  });
}

/** The date of the equity holdings, from the view-model's date line ("Equity analytics as on ...; the hybrid ..."). */
const NO_EQUITY_DATE = 'The source gives no date for the equity holdings.';
export const equityDate = (asOn: string): string => {
  const m = /^Equity analytics as on ([^;]+)/.exec(asOn);
  return m ? `Equity holdings as on ${(m[1] as string).trim()}.` : NO_EQUITY_DATE;
};

/** CR-0088: C-12 measures a market cap, a sector and a stock on the shares alone, this slide with that cash inside: a few words say so, in a deck that has C-12. */
export const C15_IPS_BASE = ', which the IPS table leaves out of market caps, sectors and stocks';

export function renderC15(pptx: PptxPresentation, source: EquityVM, opts: C15Options): AnalyticsResult {
  if (!c15Included(source)) throw new Error('C-15: the scope has no equity look-through');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = ANALYTICS_LAYOUT;
  const insight = opts.insight ? xmlSafe(plainInsight(opts.insight)) : null;
  const w = L.right.x + L.right.w - L.left.x;
  const insightH = insight ? insightLineHeight(insight, w, measure) : 0;
  const end = L.bottom - (insight ? insightH + L.gap : 0);
  const caps = vm.marketCap.rows.filter((r) => shareOf(r) !== null);
  const ranked = vm.sectors.rows.filter((r) => r.kind === 'component' && shareOf(r) !== null).length;
  const sectors = ranked === 0 ? [] : vm.sectors.rows.filter((r) => (r.kind === 'component' || isArbitrageCashRow(r)) && shareOf(r) !== null);
  const cashLast = (rows: readonly LtRow[]): boolean => rows.some(isArbitrageCashRow); // CR-0076: the last column and the last bar, in their own colour
  const altCash = (rows: readonly LtRow[]): string => (cashLast(rows) ? ', the cash of arbitrage funds last' : '');
  const companies = vm.companies.rows.filter((r) => r.kind === 'component').slice(0, TOP_LINES);
  const printed = [vm.positions.total, vm.positions.unique, ...caps.map((r) => r.pct), ...sectors.map((r) => r.pct), ...companies.map((r) => r.pct)];
  const why = new Set(printed.filter((f) => plainFigure(f) !== f.display.text).flatMap((f) => f.notes));
  const uploads = vmUploadItems(vm.contributors);
  const date = equityDate(vm.asOn);
  const foot = deckFootnote([
    ...(opts.post?.lead ?? []),
    // Every holding read from an uploaded statement: the statement's own date, below, is the date.
    uploads.length > 0 && uploads.length === vm.contributors.length && date === NO_EQUITY_DATE ? null : date,
    basisSentence(vm, 'equity', vm.arbitrage?.note ? ` and the cash of arbitrage funds${opts.ipsInDeck ? C15_IPS_BASE : ''}` : ''),
    vm.arbitrage?.note ?? null, // CR-0076
    vm.arbitrage?.asHeld ?? null,
    uploadSentence(uploads, ['holding', 'holdings']),
    ...vm.notes.filter((x) => why.has(x.id)).map((x) => plainNote(x.text)),
    'The total number counts a stock once in each holding that owns it.',
    staleSentence(printed),
  ], measure);
  const slide = chromeSlide(pptx, { title: opts.post?.title ?? C15_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const figures: AnalyticsFigure[] = [];
  const put = (table: string, rows: ReadonlyArray<{ pct: Figure }>): void => rows.forEach((r, i) => figures.push({ key: r.pct.key, page: 1, table, row: i + 1, text: plainFigure(r.pct) }));
  addKpiStrip(slide, { x: L.left.x, y: L.top, w: L.left.w, h: KPI_STRIP_LAYOUT.h }, [
    { value: plainFigure(vm.positions.total), label: 'Total Number of Stocks' }, { value: plainFigure(vm.positions.unique), label: 'Total Unique Number of Stocks' },
  ], C15_ID, true);
  put('counts', [{ pct: vm.positions.total }, { pct: vm.positions.unique }]);
  const charts: AnalyticsResult['charts'] = [];
  const area: Box = { x: L.left.x, y: L.top + KPI_STRIP_LAYOUT.h + L.gap, w: L.left.w, h: end - L.top - KPI_STRIP_LAYOUT.h - L.gap };
  const blocks = [
    ...(caps.length > 0 ? [{ id: 'marketCap', rows: caps, kind: 'column' as const, title: 'Market-Cap Allocation (% of equity)', part: sectors.length > 0 ? C15_LAYOUT.capShare : 1, names: [C15_NAMES.capLabel, C15_NAMES.capPanel, C15_NAMES.capChart] as const, alt: `Column chart of the equity by market capitalisation, in percent${altCash(caps)}` }] : []),
    ...(sectors.length > 0 ? [{ id: 'sectors', rows: sectors, kind: 'bar' as const, title: `Top ${ranked} ${ranked === 1 ? 'Sector' : 'Sectors'}${cashLast(sectors) ? ' and Cash' : ''} (% of equity)`, part: caps.length > 0 ? 1 - C15_LAYOUT.capShare : 1, names: [C15_NAMES.sectorLabel, C15_NAMES.sectorPanel, C15_NAMES.sectorChart] as const, alt: `Bar chart of the largest sectors of the equity, in percent${altCash(sectors)}` }] : []),
  ];
  let y = area.y;
  const headH = HEADING_H + L.headingGap;
  const room = area.h - blocks.length * headH - (blocks.length - 1) * L.gap;
  for (const b of blocks) {
    addHeading(slide, { x: area.x, y, w: area.w, h: HEADING_H }, b.title, b.names[0]);
    const panel: Box = { x: area.x, y: y + headH, w: area.w, h: room * b.part };
    addChartPanel(slide, panel, 'outlined', b.names[1]);
    const box: Box = { x: panel.x + 6, y: panel.y + 4, w: panel.w - 12, h: panel.h - 8 };
    const categories = b.rows.map((r) => r.label);
    const { labelSize: fitted } = fitChart({ direction: b.kind, categories, dataLabels: b.rows.map((r) => plainFigure(r.pct)) }, box, measure);
    const labelSize = b.kind === 'column' ? Math.min(C15_LAYOUT.columnLabel, fitted) : fitted;
    const cash = cashLast(b.rows) ? { partColours: b.rows.map((r) => (isArbitrageCashRow(r) ? colour(C15_CASH_COLOUR) : paletteColour(0))) } : {};
    charts.push(addNativeChart(slide, { kind: b.kind, objectName: chartName(b.names[2], opts.post), altText: b.alt, box, categories, series: [{ name: '% of equity', values: b.rows.map((r) => shareOf(r) as number) }], labelSize, headRoom: true, ...cash }));
    put(b.id, b.rows);
    y = panel.y + panel.h + L.gap;
  }
  if (companies.length > 0) {
    topTable(slide, { x: L.right.x, y: L.top, w: L.right.w, h: end - L.top }, { head: [`Top ${companies.length} Underlying Stocks`, '% of equity'], rows: companies, name: C15_NAMES.table, measure });
    put('companies', companies);
  }
  if (insight) addInsightLine(slide, { x: L.left.x, y: end + L.gap, w, h: insightH }, insight, C15_ID);
  return { pages: 1, overflowNotes: foot.dropped, figures, charts, footnotes: [foot.text], insight: insight ? { page: 1 } : null };
}

/** C-15 for one scope's view-model, as a content renderer of the frame builder. The post variant's title is the slide's own with "(Proposed)". */
export function c15Renderer(vm: EquityVM, scopeLabel: string, measure: Measure, post?: PostVariant, insight: string | null = null, ipsInDeck = false): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== (post ? 'C-15:post' : 'C-15:current')) throw new Error(`the C-15 renderer cannot draw ${slide.id}`);
    const r = renderC15(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, insight: insight, ipsInDeck, ...(post ? { post: { ...post, title: proposedTitle(C15_TITLE) } } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
