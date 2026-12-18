// C-15 analytics-equity (deck-design-system.md §4, §2.3, §2.4, §5; parity rows E-58, DA-15, BR-6.2; deck A slide 15): the
// equity look-through of ONE scope as section 4 shows it (views/lookthrough.ts equityVM): the stock counts and the share of
// the three largest sectors, the market-cap table, the top 10 sector lines, the top 20 company lines with their market cap,
// the coverage line, the basis of the shares and the look-through's date. Never the debt sub-2% rule (the view-model folds
// equity by count only, as the engine gives it). Included only when the scope has an equity look-through (no slide, never a
// blank one). Every figure is a Figure of the view-model; nothing here computes a value: the only arithmetic is the length
// of a share bar, laid out from the row's `bar` (0 to 100) given by the view-model.
//
// The flow helpers below (tables placed down two columns over as many slides as they need, a share bar column, the
// protected footnote) are shared by C-16 and C-11.
//
// Defaults awaiting the owner, each marked where it is set: the share bars drawn as shapes in a table column (no native
// chart: the deck's chart support draws pies only); the column widths; the slide title. Not built: the highlight of the three
// largest sectors' bars (the view-model names them in words, `topThreeLabel`, and gives no keys to mark the rows by).

import type { Figure, Note } from '../../../views/overview-vm.ts';
import type { CellDisplay } from '../../../views/format.ts';
import { unitHeader } from '../../../views/format.ts';
import type { EquityVM, LtRow, LtTable } from '../../../views/lookthrough-vm.ts';
import type { PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { INSIGHT_PLACE, placeInsight, sectionLabel } from '../blocks.ts';
import { INSIGHT_LABEL } from '../../../views/insights.ts';
import { flowBlocks, type FlowBlock, type FlowColumn } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox, type Box } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import {
  addOverflow, C21_LAYOUT, displayText, headerCell, markedRuns, measuredRowHeight, noteBoxHeight, splitFootnote, statusSentences, tableBorders, xmlSafeCopy,
} from './C-21-holdings-sheet.ts';
import { MORE_NOTES } from './C-08-asset-allocation.ts';
import { uploadLevels, uploadPageDetails, vmUploadItems, type UploadDetail, type UploadLevel } from '../../upload-marks.ts';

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
    return { text: markedRuns(d.text, d.marker ? [d.marker] : []), options: { ...base, color, align: 'center' } };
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
    const slide: PptxSlide = pptx.addSlide();
    drawn.push(slide);
    addChrome(slide, { title: spec.title, page, pages: pages.length, logo: spec.logo, previewMarker: spec.previewMarker, footnote: foot.text });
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
/** The slide title (deck A's "Equity analytics"): a default awaiting the owner. */
export const C15_TITLE = 'Equity Analytics';

/** Column widths in points: defaults awaiting the owner (the documents give the columns, not their widths). */
export const C15_COLUMNS = {
  counts: [353, 100],
  share: [173, 70, 70, 140],
  companies: [213, 80, 80, 80],
} as const;

/**
 * Text boxes a slide (§8 item 7; decision D10, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
 * overturn it): the largest counts in the AC-20 test decks, C-15's own (C-11 and C-16 declare theirs; FLOW_LAYOUT is shared).
 * First slide: title, footnote, preview marker, notes and five table labels; a continued slide: 5. Read by the tests only.
 */
export const C15_LAYOUT = {
  textBoxBudget: { first: 10, continued: 6 }, // W-187: the insight's text box
  layering: [{ under: 'C-15 insight', over: ['C-15 insight bar', 'C-15 insight text'], contained: true }],
} as const;

/** Whether the slide exists: equity looked through above 0 with a market-cap, sector or company line (deck-picker-vm.ts tests
 * the same facts on the engine's result). */
export function c15Included(vm: EquityVM | null | undefined): boolean {
  return !!vm && vm.exposure.value.kind === 'value' && vm.exposure.value.v > 0
    && (vm.marketCap.rows.length > 0 || vm.sectors.rows.length > 0 || vm.companies.rows.length > 0);
}

/** W-177: the post-rebalancing variant (the live page's `postan` / `rbovlp` slides): its title and the lead sentences that open its
 * footnote (what the after-list is, the proposed funds with no look-through data). Absent: the current slide, unchanged. */
export type PostVariant = { title: string; lead: string[] };
export type C15Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null;
  post?: PostVariant;
  /** The scope's words as section 4's picker gives them ("Family", "Client: ..."). */
  scopeLabel: string;
  /** W-187: the live insight sentence (views/insights.ts equityInsight); none on the post variant (live prints none there). */
  insight?: string | null;
};

export function renderC15(pptx: PptxPresentation, source: EquityVM, opts: C15Options): FlowResult {
  if (!c15Included(source)) throw new Error('C-15: the scope has no equity look-through');
  const vm = xmlSafeCopy(source);
  const u = unitHeader(vm.unit);
  const share = (label: string, t: LtTable, id: string): FlowTable => ({
    id, label, heads: [label.split(',')[0] as string, u, 'Share'], colW: [...C15_COLUMNS.share], rows: ltRows(t, true), bars: true,
  });
  const counts: FlowTable = {
    id: 'counts', label: 'Stock counts and the largest sectors', heads: ['Line', 'Figure'], colW: [...C15_COLUMNS.counts],
    rows: [
      { key: 'positions.total', cells: [{ text: vm.positions.label }, { figure: vm.positions.total }] },
      { key: 'positions.unique', cells: [{ text: 'Different companies' }, { figure: vm.positions.unique }] },
      { key: 'top3', cells: [{ text: vm.topThreeLabel }, { figure: vm.topThreeSectors }] },
    ],
  };
  const companyRows: FlowRow[] = [
    ...vm.companies.rows.map((r) => ({ key: r.key, cells: [{ text: r.label }, { text: vm.companyMarketCap[r.key] ?? '' }, { figure: r.cr }, { figure: r.pct }] as FlowCell[] })),
    ...(vm.companies.total ? [{ key: vm.companies.total.key, total: true, cells: [{ text: vm.companies.total.label }, { text: '' }, { figure: vm.companies.total.cr }, { figure: vm.companies.total.pct }] as FlowCell[] }] : []),
  ];
  const companies: FlowTable = { id: 'companies', label: `Top 20 company lines, ${vm.mix.shareOf}`, heads: ['Company', 'Market cap', u, 'Share'], colW: [...C15_COLUMNS.companies], rows: companyRows };
  const rowNotes = new Map<string, string>();
  const folded = (t: LtTable): void => { const f = t.rows.find((r) => r.kind === 'folded'); if (f && t.foldNote) rowNotes.set(f.key, foldNoteText(t.foldNote)); };
  folded(vm.sectors);
  folded(vm.companies);
  // The lines left out of the three largest sectors are said where that figure is printed.
  if (vm.sectorsNotRanked) rowNotes.set('top3', vm.sectorsNotRanked);
  return renderFlow(pptx, {
    id: C15_ID, title: opts.post?.title ?? C15_TITLE,
    tables: [counts, share(`Market cap, ${vm.mix.shareOf}`, vm.marketCap, 'marketCap'), share(`Top 10 sector lines, ${vm.mix.shareOf}`, vm.sectors, 'sectors'), companies],
    lead: [...(opts.post?.lead ?? []), sentence(opts.scopeLabel), sentence(vm.asOn), sentence(`Coverage: ${vm.coverage.text}`), vm.mix.text, BAR_SCALE_0_100],
    // W-74, W-74b: the holdings read from an uploaded statement, with section 4's mark, and its dates sentence, on every page:
    // five names (the rest in the notes under the slide), or the count alone when that does not fit
    pageDetails: uploadPageDetails('slide', vmUploadItems(vm.contributors)),
    general: [...(vm.companiesNotRanked ? [vm.companiesNotRanked] : [])],
    notes: vm.notes, rowNotes,
    logo: opts.logo, measure: opts.measure, previewMarker: opts.previewMarker, insight: opts.insight ?? null,
  });
}

/** C-15 for one scope's view-model, as a content renderer of the frame builder; the post-rebalancing variant is refused. */
export function c15Renderer(vm: EquityVM, scopeLabel: string, measure: Measure, post?: PostVariant, insight: string | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== (post ? 'C-15:post' : 'C-15:current')) throw new Error(`the C-15 renderer cannot draw ${slide.id}`);
    const r = renderC15(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, ...(post ? { post } : { insight }) });
    return { pages: r.pages, charts: r.charts };
  };
}
