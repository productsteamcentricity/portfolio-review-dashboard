// C-09 Client Allocation (deck-design-system.md §4 "Client-level table and 100% stacked chart on one slide"; piece
// W-117a), and the shared builder the distributor slide C-10 reuses with its own spec (piece W-117b). The slide shows
// the screen's Client Allocation matrix (section 2, ui/components/entity-matrix.tsx) as a native table, and above it a
// native 100% stacked column chart of each client's asset mix (stacked-bar.ts). Every figure of the table is a Figure of
// the overview view-model (views/overview.ts matrixVM), printed with its own display text; the chart's shares are
// views/entity-mix.ts (the engine's pctOf on the same unrounded cells); nothing here computes or rounds a figure.
//
// Decisions, each the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it), never the
// owner's ruling:
//   D20: the slide's title (and the picker row's) is the screen's own title, `matrix.title` ("Client Allocation").
//   D21: drawn for the family only (the owner accepted "allocation for the family only" on 7 Dec 2026, item 50); at a
//        client or adviser scope the picker marks it unavailable (views/deck-picker-vm.ts).
//   D22 (confirmed in set 9): the chart shows each client's asset mix in percent of THAT client's market value, labels
//        one decimal (the app's displayPct), no label on a part under 2% (PIE_LABEL_MIN_PCT, the pie's rule); the chart
//        is headed "Asset mix of each client (% of that client's market value)", because the table's "% of total CMV"
//        is a share of the family.
// Ticket check 10, W-117a amendments: blocks of 10 columns (C-17's pattern), each block's first page with its own chart
// of its columns, the header, the Total column, the Grand Total and the "% of total CMV" row on every page; the chart
// 458 x 245 pt (the level chart's one size, §2.4); the table starts on the next page when the room under the chart is
// too small; a column with a market value of 0 or less or a negative asset part is left out of the chart (never of the
// table) and named in the footnote; the rounding sentence when a drawn column's printed labels do not add to 100.0.
// W-117b adds C-10 (C10_SPEC, renderC10) and D49 (set 17, the Moderator's decision under the owner's delegation of
// 10 Dec 2026, he can overturn it) in this shared builder, so C-09 follows it too: (a) the left-out sentence in the pie
// slide's pattern; (b) "Chart not drawn: not applicable." and (c) "Portfolio as on <date>." stay; (d) "(n/N)" only;
// (e) the notes of the segments a chart draws print on that chart's slide.
// W-117c: D53 replaces (b) (the box reads "Chart not drawn." and the sentence naming who was left out); D61 and D65 give
// the count that stands for names that cannot fit, in the box or in the footnote; D26: no input makes the deck refuse.
// Each is the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it).

import type { EntityMatrixVM, Figure, MatrixRow, OverviewVM } from '../../../views/overview-vm.ts';
import { PIE_LABEL_MIN_PCT } from '../../../views/overview.ts';
import { ROUNDING_SENTENCE } from '../../../views/amc.ts';
import { entityMixOf, type EntityMixColumn } from '../../../views/entity-mix.ts';
import { displayRounded } from '../../../views/format.ts';
import { categoryColour } from '../../../views/colours.ts';
import { MISSING_MARKER } from '../../../config/formats.ts';
import { isNotGivenColumn, matrixNote } from '../../../ui/matrix-text.ts';
import type { PptxBorder, PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, FOOTNOTE_LINES, NO_MARGIN, typeSize, type Logo, type SizeDeclaration, type TextBoxBudget } from '../chrome.ts';
import { displayRuns, sectionLabel } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import type { BarLabels } from '../postprocess.ts';
import { addPercentStackedBar, STACKED_BAR_SIZES } from '../stacked-bar.ts';
import { inchBox, type Box } from '../units.ts';
import { DASH_FALLBACK, MORE_NOTES, xmlSafeVM, type FigureLocation } from './C-08-asset-allocation.ts';
import { MIN_TABLE_ROOM, sentence } from './C-15-analytics-equity.ts';
import { fitFootnote, markerNotes } from './C-21-holdings-sheet.ts';

/** What tells the client slide (C-09) and the distributor slide (C-10) apart. */
export type EntityAllocationSpec = {
  id: string;
  level: EntityMatrixVM['level'];
  /** The chart's heading, also its alternative text (D22, set 9). */
  heading: string;
};

export const C09_ID = 'C-09';

/** D22 (set 9): the heading over the chart of slide C-09. */
export const C09_HEADING = 'Asset mix of each client (% of that client\'s market value)';

export const C09_SPEC: EntityAllocationSpec = { id: C09_ID, level: 'client', heading: C09_HEADING };

export const C10_ID = 'C-10';

/** D22 (set 9): the heading over the chart of slide C-10. */
export const C10_HEADING = 'Asset mix of each distributor (% of that distributor\'s market value)';

export const C10_SPEC: EntityAllocationSpec = { id: C10_ID, level: 'distributor', heading: C10_HEADING };

/**
 * The sentence naming the columns left out of the chart. D49 (a) (set 17; the Moderator's decision under the owner's
 * delegation of 10 Dec 2026, he can overturn it): the pie slide's own pattern (views/notes.ts, "Asset classes with a
 * market value of 0 or less are left out of the pie: ..."), "Clients ..." on C-09 and "Distributors ..." on C-10.
 */
export const leftOutOfChartSentence = (level: EntityMatrixVM['level'], labels: readonly string[]): string =>
  `${level === 'client' ? 'Clients' : 'Distributors'} with a market value of 0 or less, or with a negative part, are left out of the chart: ${labels.join(', ')}.`;

/**
 * The sentence that stands for the names when they cannot fit (piece W-117c). D61 (set 24) and D65 (set 25), each the
 * Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it), quoted: D61 "the names give
 * way to a count: "N clients with a market value of 0 or less, or with a negative part, are left out of the chart; their
 * names are in the notes under this slide." (and "N distributors ...")"; D65 (M2) "The singular reads "1 distributor
 * with a market value of 0 or less, or with a negative part, is left out of the chart; its name is in the notes under
 * this slide." (and "1 client ...")". D65 (M1): `n` counts only the NAMED clients or distributors that are left out.
 */
export const leftOutCountSentence = (level: EntityMatrixVM['level'], n: number): string => {
  const who = level === 'client' ? 'client' : 'distributor';
  return n === 1
    ? `1 ${who} with a market value of 0 or less, or with a negative part, is left out of the chart; its name is in the notes under this slide.`
    : `${n} ${who}s with a market value of 0 or less, or with a negative part, are left out of the chart; their names are in the notes under this slide.`;
};

/**
 * The note a chart that is not drawn shows. D53 (set 21; the Moderator's decision under the owner's delegation of 10 Dec
 * 2026, he can overturn it), quoted: ""Chart not drawn: not applicable." reads as if no asset mix applied (V-126b F1). It
 * becomes "Chart not drawn." followed, in the same box, by the existing sentence that names who was left out and why."
 */
export const ENTITY_CHART_NOT_DRAWN = 'Chart not drawn.';

/** The screen's words for the table (ui/components/entity-matrix.tsx). */
export const MATRIX_WORDS = { assetClass: 'Asset Class', total: 'Total', share: '% of total CMV' } as const;

/** Object names on the slide, by component id. */
export function entityNames(id: string) {
  const n = (s: string): string => `${id} ${s}`;
  return {
    heading: n('mix heading'),
    chart: n('mix chart'),
    chartEmpty: n('mix chart empty'),
    tableLabel: n('table label'),
    table: n('table'),
  } as const;
}

/**
 * Layout in points (the 960 x 540 canvas; content area x 13 to 947, y 70 to 495). Measured with the committed Cambria
 * widths: page 1 of a block holds the heading (y 76), the chart (y 99.5 to 344.5) and the table's label (y 350.5); the
 * table starts at y 373.8 with 121.2 pt to the footnote line, of which the header, the Grand Total and the "% of total
 * CMV" row take 50.4 pt at one line each. Continuation pages hold the table's label at y 76 and the table from y 101.5
 * (C-08's places). These are the places of a block of more than five columns; a smaller block is drawn beside the chart (D209).
 */
export const ENTITY_LAYOUT = {
  /** Columns of entities per block (C-17's pattern): each block has its own chart on its first page. */
  cols: 10,
  heading: { x: 13, y: 76, textW: 445.4 },
  chart: { x: 13, y: 99.5, w: 458, h: 245 } as Box,
  tableLabel: { x: 13, firstY: 350.5, continuedY: 76, textW: 908.4 },
  table: {
    x: 13, firstY: 373.8, continuedY: 101.5, bottom: 495,
    labelW: 150, colW: 70, totalW: 74,
    lineHeight: 10.8,
    margin: [3, 5, 3, 5] as [number, number, number, number],
    productIndent: 14,
    border: 0.5,
  },
  /**
   * D209 (the Moderator's decision under the owner's delegation, 17 Dec 2026; he can overturn it): a block of at most `cols`
   * columns has its table beside the chart, from the continuation pages' places, so an ordinary family's slide is one page.
   */
  beside: { cols: 5, x: 487, w: 460, labelW: 130, totalW: 62, maxColW: 80 },
  /** A category label wider than this share of its slot is drawn at -45 degrees, so it is never cut or overlapped. */
  labelSlotShare: 0.9,
  /**
   * Text boxes per slide (deck-design-system.md §8 item 7): the title, the footnote, the preview marker, the chart's
   * heading, the table's label and, when no column of the block can be drawn, the "Chart not drawn" note.
   */
  textBoxBudget: 6 as TextBoxBudget,
} as const;

/** The declared text sizes (decision D9's scheme): the two labels at panelHeading, the not-drawn note at body. */
export function entitySizes(id: string): SizeDeclaration {
  const n = entityNames(id);
  return { dense: false, roles: { [n.heading]: 'panelHeading', [n.tableLabel]: 'panelHeading', [n.chartEmpty]: 'body' } };
}
export const C09_SIZES: SizeDeclaration = entitySizes(C09_ID);
export const C10_SIZES: SizeDeclaration = entitySizes(C10_ID);
/** The chart's own declared sizes (stacked-bar.ts). */
export const C09_CHART_SIZES: SizeDeclaration = STACKED_BAR_SIZES;

export type EntityAllocationResult = {
  pages: number;
  charts: BarLabels[];
  figures: FigureLocation[];
  overflowNotes: string[];
  /** Per page: the block (0-based), whether the page has the chart, and the labels of the columns the chart leaves out. */
  layout: Array<{ block: number; chart: boolean; table: boolean; leftOut: string[]; rounding: boolean }>;
};

// ---------------------------------------------------------------------------------------------------------------
// Table

type Kind = MatrixRow['kind'] | 'share';
type BodyRow = { kind: Kind; label: string; cells: Figure[]; total: Figure | null };

function rowStyle(kind: Kind): { fill: string; text: string; bold: boolean } {
  if (kind === 'asset') return { fill: colour('grey75'), text: colour('ink'), bold: true };
  if (kind === 'total') return { fill: colour('ink'), text: colour('white'), bold: true };
  return { fill: colour('white'), text: colour('ink'), bold: false };
}

function borders(): [PptxBorder, PptxBorder, PptxBorder, PptxBorder] {
  const b: PptxBorder = { type: 'solid', pt: ENTITY_LAYOUT.table.border, color: colour('grey85') };
  return [b, b, b, b];
}

const figureText = (f: Figure): string => f.display.text + (f.display.marker ?? '');
const leftOf = (kind: Kind): number => (kind === 'product' ? ENTITY_LAYOUT.table.productIndent : ENTITY_LAYOUT.table.margin[3]);

function rowHeight(texts: readonly string[], widths: readonly number[], bold: boolean, firstLeft: number, measure: Measure): number {
  const t = ENTITY_LAYOUT.table;
  const lines = texts.reduce((most, text, c) => {
    const left = c === 0 ? firstLeft : t.margin[3];
    return Math.max(most, measure.lines(text, typeSize('table'), bold, (widths[c] as number) - left - t.margin[1]));
  }, 1);
  return lines * t.lineHeight + t.margin[0] + t.margin[2];
}

function cellsOf(row: BodyRow, cols: readonly number[]): PptxTableCell[] {
  const s = rowStyle(row.kind);
  const t = ENTITY_LAYOUT.table;
  const label: PptxTableCell = {
    text: row.label,
    options: { bold: s.bold, color: s.text, fill: { color: s.fill }, align: 'left', valign: 'middle', border: borders(), margin: [t.margin[0], t.margin[1], t.margin[2], leftOf(row.kind)] },
  };
  const figs = [...cols.map((c) => row.cells[c] as Figure), row.total];
  return [label, ...figs.map((f): PptxTableCell => {
    if (f === null) return { text: '', options: { color: s.text, fill: { color: s.fill }, border: borders() } };
    // Red marks a negative figure; on the black Grand Total row the text stays white and the minus sign shows it.
    const ink = f.display.negative && row.kind !== 'total' ? colour('negative') : s.text;
    return { text: f.display.marker ? displayRuns(f.display) : f.display.text, options: { bold: s.bold, color: ink, fill: { color: s.fill }, align: 'center', valign: 'middle', border: borders() } };
  })];
}

// ---------------------------------------------------------------------------------------------------------------
// Chart

/** Whether a drawn column's printed labels (every asset part, labelled or not) add up to 100.0 (amendment 6). */
export function printedAddsUp(shares: readonly number[]): boolean {
  return Math.round(shares.reduce((t, s) => t + displayRounded(s, 1), 0) * 10) === 1000;
}

/** The rotation of the category labels: 0 when every label fits its slot on one line, else -45 degrees. */
export function labelRotation(labels: readonly string[], measure: Measure): 0 | -45 {
  const slot = ENTITY_LAYOUT.chart.w / Math.max(1, labels.length);
  const widest = Math.max(0, ...labels.map((l) => measure.width(l, typeSize('chartLabel'), false)));
  return widest <= slot * ENTITY_LAYOUT.labelSlotShare ? 0 : -45;
}

// ---------------------------------------------------------------------------------------------------------------
// Footnote

/**
 * `segments`: the asset cells the page's chart draws as a segment (D49 (e)): their notes print on the chart's slide too
 * (a note that explains a segment, the "Unknown" class for example), not only where the table row lands.
 */
function footnote(vm: OverviewVM, head: readonly string[], figures: readonly Figure[], segments: readonly Figure[], tail: readonly string[], measure: Measure): { text: string; overflow: string[]; lostProtected: boolean } {
  const ids = new Set([...figures, ...segments].flatMap((f) => f.notes));
  const asOn = vm.meta.asOnText ? [`Portfolio as on ${vm.meta.asOnText}.`] : [];
  const noteTexts = vm.notes.filter((x) => ids.has(x.id)).map((x) => x.text);
  const sentences = [...asOn, ...head, ...noteTexts, ...tail];
  const dashIds = new Set(figures.filter((f) => f.display.text === MISSING_MARKER).flatMap((f) => f.notes));
  const dashReasons = vm.notes.filter((x) => dashIds.has(x.id)).map((x) => x.text);
  const protectedNotes = [...asOn, ...tail, ...markerNotes(sentences, figures.map((f) => f.display.marker ?? '')), ...dashReasons];
  // D61 (set 24; the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): "The footnote
  // no longer says "Further reasons for a dash ..." when the slide shows no dash." The bounded fallback is DASH_FALLBACK
  // only when this page prints a dash, else the existing MORE_NOTES (C-08); never null (ticket check 14, amendment 4).
  const r = fitFootnote(sentences, measure, protectedNotes, dashReasons.length ? DASH_FALLBACK : MORE_NOTES);
  if (measure.lines(r.text, typeSize('footnote'), false, CHROME.footnote.w) > FOOTNOTE_LINES) throw new Error('the allocation slide\'s footnote does not fit its two lines');
  // W-160: whether a protected sentence (a dash reason, the rounding sentence, a marker's note) did not fit the slide
  return { text: r.text, overflow: r.overflow, lostProtected: r.overflow.some((s) => protectedNotes.includes(s)) };
}

// ---------------------------------------------------------------------------------------------------------------
// The shared builder

/**
 * Draws the allocation slides of one matrix of the overview (the family's): `spec.level` picks the client or the
 * distributor matrix. `withoutEntity`: the included holdings that name no client (or distributor), as the screen's
 * header note counts them (totals.counts.withoutClient / withoutDistributor). Throws when the matrix is hidden: the
 * picker never offers the slide then.
 */
export function renderEntityAllocation(
  pptx: PptxPresentation, source: OverviewVM, spec: EntityAllocationSpec,
  opts: { withoutEntity: number; logo: Logo | null; measure: Measure; previewMarker: string | null },
): EntityAllocationResult {
  const vm = xmlSafeVM(source);
  const matrix = spec.level === 'client' ? vm.matrices.client : vm.matrices.distributor;
  if (!matrix.shown) throw new Error(`${spec.id}: the ${matrix.title} matrix is hidden, so the slide is not drawn`);
  const { measure } = opts;
  const L = ENTITY_LAYOUT;
  const t = L.table;
  const names = entityNames(spec.id);
  const mix = entityMixOf(matrix);
  const assetRows = matrix.rows.filter((r) => r.kind === 'asset');
  const head = [sentence(matrixNote(matrix, opts.withoutEntity))];
  const caption = `${matrix.title} ${vm.meta.unitHeader}`;

  const body: BodyRow[] = [
    ...matrix.rows.map((r): BodyRow => ({ kind: r.kind, label: r.label, cells: r.cells, total: r.total })),
  ];
  const share: BodyRow = { kind: 'share', label: MATRIX_WORDS.share, cells: matrix.columns.map((c) => c.share), total: null };

  type Page = { block: number; cols: number[]; chart: boolean; rows: BodyRow[]; headerH: number; heights: Map<BodyRow, number>; widths: number[]; beside: boolean };
  const pages: Page[] = [];
  const blocks: number[][] = [];
  for (let i = 0; i < matrix.columns.length; i += L.cols) blocks.push(matrix.columns.slice(i, i + L.cols).map((_c, k) => i + k));
  blocks.forEach((cols, b) => {
    const B = L.beside;
    const beside = cols.length <= B.cols;
    const widths = beside
      ? [B.labelW, ...cols.map(() => Math.min(B.maxColW, (B.w - B.labelW - B.totalW) / cols.length)), B.totalW]
      : [t.labelW, ...cols.map(() => t.colW), t.totalW];
    const headerH = rowHeight([MATRIX_WORDS.assetClass, ...cols.map((c) => (matrix.columns[c] as EntityMatrixVM['columns'][number]).label), MATRIX_WORDS.total], widths, true, t.margin[3], measure);
    const textsOf = (r: BodyRow): string[] => [r.label, ...cols.map((c) => figureText(r.cells[c] as Figure)), r.total ? figureText(r.total) : ''];
    const heights = new Map<BodyRow, number>([...body, share].map((r) => [r, rowHeight(textsOf(r), widths, rowStyle(r.kind).bold, leftOf(r.kind), measure)]));
    const shareH = heights.get(share) as number;
    const next = { top: t.continuedY, bottom: t.bottom - shareH };
    const first = beside ? next : { top: t.firstY, bottom: t.bottom - shareH };
    // The table starts under the chart only when that room holds the header, the Grand Total and the first group's
    // first two rows (an asset row never ends a page), and is at least MIN_TABLE_ROOM (C-15); else on the next page.
    const total = body.find((r) => r.kind === 'total');
    const lead = body.filter((r) => r.kind !== 'total').slice(0, 2).reduce((s, r) => s + (heights.get(r) as number), 0);
    const underChart = beside || t.bottom - t.firstY >= MIN_TABLE_ROOM
      && first.bottom - first.top - headerH - (total ? (heights.get(total) as number) : 0) >= lead;
    const split = paginateTable(body, body.map((r) => heights.get(r) as number), underChart ? first : next, next, headerH, {
      isTotal: (r) => r.kind === 'total', isGroupHeader: (r) => r.kind === 'asset',
    });
    if (!underChart) pages.push({ block: b, cols, chart: true, rows: [], headerH, heights, widths, beside });
    split.forEach((p, i) => pages.push({ block: b, cols, chart: underChart && i === 0, rows: [...p.rows, share], headerH, heights, widths, beside }));
  });

  const figures: FigureLocation[] = [];
  const overflowNotes: string[] = [];
  const charts: BarLabels[] = [];
  const layout: EntityAllocationResult['layout'] = [];
  const marker = opts.previewMarker;

  pages.forEach((pg, p) => {
    const page = p + 1;
    const blockMix = pg.cols.map((c) => mix.columns[c] as EntityMixColumn);
    const drawn = blockMix.filter((c) => c.shares !== null);
    const leftCols = pg.chart ? blockMix.filter((c) => c.shares === null) : [];
    const leftOut = leftCols.map((c) => c.label);
    const rounding = pg.chart && drawn.some((c) => !printedAddsUp(c.shares as number[]));
    const leftOutText = leftOut.length ? leftOutOfChartSentence(matrix.level, leftOut) : null;
    const roundingTail = rounding ? [ROUNDING_SENTENCE] : [];
    const pageFigures = pg.rows.flatMap((r) => [...pg.cols.map((c) => r.cells[c] as Figure), ...(r.total ? [r.total] : [])]);
    // D49 (e): the asset cells the chart draws as a segment (a share above 0) carry their notes to this slide.
    const segments = pg.chart
      ? drawn.flatMap((c) => assetRows.filter((_r, k) => ((c.shares as number[])[k] as number) > 0).map((r) => r.cells[c.index] as Figure))
      : [];
    // D61 and D65 (M1) (the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them): when
    // the names cannot fit, they give way to the count of the NAMED columns left out; a "Client not given" / "Distributor
    // not given" column left out keeps the existing D49 (a) sentence for that column alone. The named columns' full
    // sentence goes to the slide's speaker notes, where the count points.
    const namedOut = leftCols.filter((c) => !isNotGivenColumn(matrix, c)).map((c) => c.label);
    const notGivenOut = leftCols.filter((c) => isNotGivenColumn(matrix, c)).map((c) => c.label);
    const countText = namedOut.length ? leftOutCountSentence(matrix.level, namedOut.length) : null;
    const countForm = [
      ...(countText ? [countText] : []),
      ...(notGivenOut.length ? [leftOutOfChartSentence(matrix.level, notGivenOut)] : []),
    ];
    const moved: string[] = [];
    const moveNamed = (): void => { if (namedOut.length) moved.push(leftOutOfChartSentence(matrix.level, namedOut)); };
    let foot: { text: string; overflow: string[]; lostProtected: boolean };
    let emptyText = ENTITY_CHART_NOT_DRAWN;
    if (pg.chart && drawn.length === 0) {
      // D53: every column of the block is left out: the box reads "Chart not drawn." and the sentence naming who was left
      // out and why, and the footnote no longer carries that sentence (it would say it twice). D61: when the box cannot
      // hold the names, the count stands in the box and the names go to the notes; a deck never refuses (D26).
      foot = footnote(vm, head, pageFigures, segments, roundingTail, measure);
      const boxH = (text: string): number => measure.lines(text, typeSize('body'), false, L.chart.w) * typeSize('body') * 1.2;
      emptyText = leftOutText ? `${ENTITY_CHART_NOT_DRAWN} ${leftOutText}` : ENTITY_CHART_NOT_DRAWN;
      if (boxH(emptyText) > L.chart.h) {
        emptyText = [ENTITY_CHART_NOT_DRAWN, ...countForm].join(' ');
        moveNamed();
      }
    } else {
      foot = footnote(vm, head, pageFigures, segments, [...(leftOutText ? [leftOutText] : []), ...roundingTail], measure);
      // D61: a chart IS drawn and the sentence naming the columns left out cannot stay in the footnote (code review V-126a
      // F2): the count takes its place there, protected, and the names go to the notes. A sentence that fits stays whole.
      // W-160 (D186 (3)): also when the names, kept, push another protected sentence (a dash reason) off the slide.
      if (leftOutText && (foot.overflow.includes(leftOutText) || foot.lostProtected)) {
        foot = footnote(vm, head, pageFigures, segments, [...countForm, ...roundingTail], measure);
        moveNamed();
      }
    }
    // The speaker notes: what the footnote could not hold, then the names the count points to. A count that itself did
    // not fit the footnote is not repeated there: the names it stands for are.
    const notes = [...foot.overflow.filter((s) => !(moved.length > 0 && s === countText)), ...moved];
    const slide: PptxSlide = pptx.addSlide();
    addChrome(slide, { title: matrix.title, page, pages: pages.length, logo: opts.logo, previewMarker: marker, footnote: foot.text });
    if (notes.length) {
      slide.addNotes(notes.join(' '));
      for (const s of notes) if (!overflowNotes.includes(s)) overflowNotes.push(s);
    }
    layout.push({ block: pg.block, chart: pg.chart, table: pg.rows.length > 0, leftOut, rounding });

    if (pg.chart) {
      sectionLabel(slide, L.heading.x, L.heading.y, L.heading.textW, { text: spec.heading, name: names.heading });
      if (drawn.length === 0) {
        slide.addText(emptyText, {
          ...inchBox(L.chart), fontFace: FONT, fontSize: typeSize('body'), color: colour('textBody'), align: 'center',
          valign: 'middle', margin: NO_MARGIN, objectName: names.chartEmpty,
        });
      } else {
        const categories = drawn.map((c) => c.label);
        charts.push(addPercentStackedBar(slide, {
          // One name per chart (the post-processor finds a chart by its name): the block's number after it.
          objectName: `${names.chart} ${pg.block + 1}`, altText: spec.heading, box: L.chart, categories,
          series: mix.assets.map((a, k) => ({ name: a, colour: categoryColour(a), values: drawn.map((c) => (c.shares as number[])[k] as number) })),
          labelMinPct: PIE_LABEL_MIN_PCT, categoryLabelRotation: labelRotation(categories, measure),
        }));
      }
    }
    if (pg.rows.length === 0) return;
    const under = pg.chart && !pg.beside;
    const x = pg.chart && pg.beside ? L.beside.x : t.x;
    const labelY = under ? L.tableLabel.firstY : L.tableLabel.continuedY;
    sectionLabel(slide, x, labelY, pg.chart && pg.beside ? L.beside.w - 14 : L.tableLabel.textW, { text: caption, name: names.tableLabel });
    const tableY = under ? t.firstY : t.continuedY;
    const header: PptxTableCell[] = [MATRIX_WORDS.assetClass, ...pg.cols.map((c) => (matrix.columns[c] as EntityMatrixVM['columns'][number]).label), MATRIX_WORDS.total].map((h) => ({
      text: h, options: { bold: true, color: colour('white'), fill: { color: colour('ink') }, align: 'center', valign: 'middle', border: borders() },
    }));
    const rowH = [pg.headerH, ...pg.rows.map((r) => pg.heights.get(r) as number)];
    slide.addTable([header, ...pg.rows.map((r) => cellsOf(r, pg.cols))], {
      ...inchBox({ x, y: tableY, w: pg.widths.reduce((a, b) => a + b, 0), h: rowH.reduce((a, b) => a + b, 0) }),
      colW: pg.widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
      margin: t.margin, autoPage: false, objectName: names.table,
    });
    pg.rows.forEach((r, i) => {
      pg.cols.forEach((c, k) => figures.push({ key: (r.cells[c] as Figure).key, page, cell: `table:${i + 1}:${k + 1}` }));
      if (r.total) figures.push({ key: r.total.key, page, cell: `table:${i + 1}:${pg.cols.length + 1}` });
    });
  });

  return { pages: pages.length, charts, figures, overflowNotes, layout };
}

/** Slide C-09: the Client Allocation of the family. */
export function renderC09(
  pptx: PptxPresentation, source: OverviewVM, opts: { withoutClient: number; logo: Logo | null; measure: Measure; previewMarker: string | null },
): EntityAllocationResult {
  return renderEntityAllocation(pptx, source, C09_SPEC, { withoutEntity: opts.withoutClient, logo: opts.logo, measure: opts.measure, previewMarker: opts.previewMarker });
}

/**
 * Slide C-10 (piece W-117b): the Distributor Allocation of the family, the screen's distributor matrix (section 2) with
 * the same builder. The holdings that name no distributor are the matrix's own "Distributor not given" column, counted
 * in the screen's header note (`withoutDistributor`: totals.counts.withoutDistributor), as the screen shows them.
 */
export function renderC10(
  pptx: PptxPresentation, source: OverviewVM, opts: { withoutDistributor: number; logo: Logo | null; measure: Measure; previewMarker: string | null },
): EntityAllocationResult {
  return renderEntityAllocation(pptx, source, C10_SPEC, { withoutEntity: opts.withoutDistributor, logo: opts.logo, measure: opts.measure, previewMarker: opts.previewMarker });
}
