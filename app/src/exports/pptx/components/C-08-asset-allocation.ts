// C-08 asset-allocation (deck-design-system.md §4; D-039): three KPIs (invested, market value,
// unrealised gain or loss per OD-18), the asset and product table with its Grand Total, the asset-class pie and the
// liquidity pie. W-187: the live insight line under the table, where it ends and when it fits. Every number is a Figure of the one view-model;
// nothing here computes or rounds a value. The table runs over continuation pages, "(n/N)" in the title, with the
// header and the Grand Total on every page; continuation pages carry neither KPIs nor charts.

import type { AllocationRow, Figure, Kpi, KpiId, OverviewVM, PieChart, PieSlice } from '../../../views/overview-vm.ts';
import { STATUS } from '../../../model/status.ts';
import { STATUS_PHRASE } from '../../../views/format.ts';
import type { PptxBorder, PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import { CHART } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, contrastRatio, FONT, FOOTNOTE_LINES, NO_MARGIN, normaliseColour, typeSize, type Logo } from '../chrome.ts';
import { chartPanel, displayRuns, INSIGHT_PLACE, kpiTile, placeInsight, sectionLabel } from '../blocks.ts';
import { INSIGHT_LABEL } from '../../../views/insights.ts';
import { paginateRows } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe, type ChartLabels, type LabelPosition } from '../postprocess.ts';
// W-56b B2: the one rule of protected footnote sentences, shared with C-21 and C-22 (called only at render time).
import { fitFootnote, markerNotes } from './C-21-holdings-sheet.ts';
import { MISSING_MARKER } from '../../../config/formats.ts';
import { inchBox, type Box } from '../units.ts';

export const C08_ID = 'C-08';
export const C08_TITLE = 'Asset Allocation';
export const MORE_NOTES = 'More notes in the slide notes.';
/**
 * W-56c H2: the last line of a footnote whose protected notes (the as-on date, the notes of the markers and the reasons
 * of the dashes the page prints) do not all fit its two lines; the rest go to the slide notes. Bounded fallback: a
 * default awaiting the owner.
 */
export const DASH_FALLBACK = 'Further reasons for a dash are in the notes under this slide.';

type KpiSlot = Extract<KpiId, 'invested' | 'cmv' | 'gain'>;
type ChartId = PieChart['id'];

const n = (s: string): string => `${C08_ID} ${s}`;

/** Object names on the slide; tests and the overlap rules refer to them. */
export const C08_NAMES = {
  kpi: (id: KpiSlot): string => n(`kpi ${id}`),
  sectionLabel: n('section label'),
  table: n('table'),
  panel: (id: ChartId): string => n(`${id} panel`),
  pie: (id: ChartId): string => n(`${id} pie`),
  pieEmpty: (id: ChartId): string => n(`${id} pie empty`),
} as const;

const KPI_SLOTS: readonly KpiSlot[] = ['invested', 'cmv', 'gain'];
const CHART_IDS: readonly ChartId[] = ['asset', 'liquidity'];

export const C08_LAYOUT = {
  kpis: { ids: KPI_SLOTS, xs: [13, 173.5, 334], y: 76 },
  sectionLabel: {
    x: 13, y: 143, continuedY: 76, textW: 462.4,
    text: 'Allocation by Asset Class & Product',
    continuedText: 'Allocation by Asset Class & Product (continued)',
  },
  table: {
    x: 13, y: 168.5, continuedY: 101.5, bottom: 495,
    colW: [180, 104, 119, 72],
    /** Line height of 9 pt Cambria (1.2 em) and the cell's top and bottom margins: row height = lines x 10.8 + 6. */
    lineHeight: 10.8,
    margin: [3, 5, 3, 5] as [number, number, number, number],
    productIndent: 14,
    border: 0.5,
  },
  panels: {
    asset: { x: 504, y: 72, w: 443, h: 209.5 },
    liquidity: { x: 504, y: 285.5, w: 443, h: 209.5 },
  } as Record<ChartId, Box>,
  pie: { x: 615.5, dy: 19.5, w: 220, h: 190 },
  /**
   * The pie's plot area when its legend wraps to two rows, as it does from 5 categories (M1.4 fix round 2, N13).
   * Measured in PowerPoint (Office acceptance of 27 Oct 2026, the 220 x 190 pt chart): a two-row legend's top is at
   * 148.6 pt and the pie PowerPoint places itself spans 16.5 to 128 pt, so a label outside a slice at 6 o'clock sat
   * about 2.5 pt above the legend and read as part of it. The manual layout keeps that top and leaves 26 pt between
   * the pie and the legend's top: the height of a two-line label (24.1 pt) and its gap to the slice. With fewer
   * categories the legend is one row and PowerPoint places the pie itself.
   */
  piePlot: { minCategories: 5, top: 16.5, legendTop: 148.6, gapAboveLegend: 26 },
  altText: {
    asset: 'Pie chart of asset classes by share of total market value',
    liquidity: 'Pie chart of liquidity categories by share of total market value',
  } as Record<ChartId, string>,
  seriesName: { asset: 'Asset class', liquidity: 'Liquidity' } as Record<ChartId, string>,
  /** A slice label is drawn where it fits (best fit) unless its text would read under 4.5:1 on the slice. */
  labelContrast: 4.5,
  /**
   * Text boxes per slide (deck-design-system.md §8 item 7). First page: title, footnote, preview marker, three KPI
   * values and three KPI labels, the section label, two panel titles, and a note in each panel whose chart is empty.
   * Continuation pages: title, footnote, preview marker, section label.
   */
  textBoxBudget: { first: 15, continued: 5 }, // W-187: the insight's text box under the table (the page where the table ends)
  /**
   * Objects that may overlap (§8 item 5): each `over` object lies inside its `under` object, except the gold rule,
   * which runs along the lower edge of the header bar.
   */
  layering: [
    { under: 'chrome header bar', over: ['chrome title', 'chrome logo'], contained: true },
    { under: 'chrome header bar', over: ['chrome header rule'], contained: false },
    { under: 'chrome footer band', over: ['chrome preview marker'], contained: true },
    ...KPI_SLOTS.map((id) => ({ under: `${n(`kpi ${id}`)} tile`, over: [`${n(`kpi ${id}`)} strip`, `${n(`kpi ${id}`)} value`, `${n(`kpi ${id}`)} label`], contained: true })),
    ...CHART_IDS.map((id) => ({ under: n(`${id} panel`), over: [`${n(`${id} panel`)} title`, n(`${id} pie`), n(`${id} pie empty`)], contained: true })),
    { under: n('insight'), over: [`${n('insight')} bar`, `${n('insight')} text`], contained: true },
  ],
  /**
   * Figures printed more than once on one slide, by registry key (§8 item 7; '*' stands for one key segment). The
   * KPI tiles show the Grand Total's invested value and market value; the asset pie labels show the table's % CMV to
   * one decimal; the Grand Total repeats on every page of the paginated table.
   */
  repeats: [
    { keys: ['totals.invested', 'alloc.total.invested'], reason: 'the KPI tile and the Grand Total row' },
    { keys: ['totals.cmv', 'alloc.total.cmv'], reason: 'the KPI tile and the Grand Total row' },
    { keys: ['alloc.asset.*.pct'], reason: 'the asset pie label repeats the table % CMV, to one decimal' },
    { keys: ['alloc.total.*'], reason: 'the Grand Total on every page of the paginated table' },
  ],
} as const;

/** Where a figure is printed: page (1-based) and cell ('kpi:<id>', 'table:<row>:<col>' with the header as row 0, or
 * 'pie:<chart>:<slice index>'). */
export type FigureLocation = { key: string; page: number; cell: string };

/** W-187: where the insight went: drawn on a page, left out for want of room (reported), or none given. */
export type InsightPlacement = { page: number } | 'left-out' | null;
export type C08Result = { pages: number; overflowNotes: string[]; figures: FigureLocation[]; charts: ChartLabels[]; insight: InsightPlacement };

// ---------------------------------------------------------------------------------------------------------------
// Table

type RowStyle = { fill: string; text: string; bold: boolean };

function rowStyle(kind: AllocationRow['kind']): RowStyle {
  if (kind === 'asset') return { fill: colour('grey75'), text: colour('ink'), bold: true };
  if (kind === 'total') return { fill: colour('ink'), text: colour('white'), bold: true };
  return { fill: colour('white'), text: colour('ink'), bold: false };
}

const TABLE_FIGURES = ['invested', 'cmv', 'pct'] as const;

function figureText(f: Figure): string {
  return f.display.text + (f.display.marker ?? '');
}

function borders(): [PptxBorder, PptxBorder, PptxBorder, PptxBorder] {
  const b: PptxBorder = { type: 'solid', pt: C08_LAYOUT.table.border, color: colour('grey85') };
  return [b, b, b, b];
}

function leftMargin(kind: AllocationRow['kind']): number {
  return kind === 'product' ? C08_LAYOUT.table.productIndent : (C08_LAYOUT.table.margin[3] as number);
}

/** Height in points of a table row whose cells hold these texts. */
function rowHeight(texts: readonly string[], bold: boolean, firstLeft: number, measure: Measure): number {
  const t = C08_LAYOUT.table;
  const lines = texts.reduce((most, text, c) => {
    const left = c === 0 ? firstLeft : (t.margin[3] as number);
    const box = (t.colW[c] as number) - left - (t.margin[1] as number);
    return Math.max(most, measure.lines(text, typeSize('table'), bold, box));
  }, 1);
  return lines * t.lineHeight + (t.margin[0] as number) + (t.margin[2] as number);
}

function headerCells(headers: readonly string[]): PptxTableCell[] {
  return headers.map((h) => ({
    text: h,
    options: { bold: true, color: colour('white'), fill: { color: colour('ink') }, align: 'center', valign: 'middle', border: borders() },
  }));
}

function bodyCells(row: AllocationRow): PptxTableCell[] {
  const s = rowStyle(row.kind);
  const t = C08_LAYOUT.table;
  const label: PptxTableCell = {
    text: row.label,
    options: {
      bold: s.bold, color: s.text, fill: { color: s.fill }, align: 'left', valign: 'middle', border: borders(),
      margin: [t.margin[0] as number, t.margin[1] as number, t.margin[2] as number, leftMargin(row.kind)],
    },
  };
  const numbers = TABLE_FIGURES.map((field): PptxTableCell => {
    const f = row[field];
    // Red marks a negative figure; on the black Grand Total row the text stays white and the minus sign shows it.
    const text = f.display.negative && row.kind !== 'total' ? colour('negative') : s.text;
    return {
      text: f.display.marker ? displayRuns(f.display) : f.display.text,
      options: { bold: s.bold, color: text, fill: { color: s.fill }, align: 'center', valign: 'middle', border: borders() },
    };
  });
  return [label, ...numbers];
}

// ---------------------------------------------------------------------------------------------------------------
// Footnote

/**
 * The footnote of one page: the as-on date, then the notes its figures refer to, in the view-model's order, each
 * sentence once. The slide words nothing of its own: the excluded holdings are the view-model's 'excluded' note,
 * which the market value and the Grand Total refer to, so screen and slide say the same. What does not fit the
 * footnote's two lines goes to the slide notes.
 */
export function footnoteFor(vm: OverviewVM, figures: readonly Figure[], measure: Measure): { text: string; overflow: string[]; fits: boolean } {
  const ids = new Set(figures.flatMap((f) => f.notes));
  const sentences: string[] = [];
  const add = (s: string): void => { if (!sentences.includes(s)) sentences.push(s); };
  if (vm.meta.asOnText) add(`Portfolio as on ${vm.meta.asOnText}.`);
  for (const note of vm.notes) if (ids.has(note.id)) add(note.text);
  // W-56b B2, W-56c H2: protected, in this order: the as-on date, a note explaining a marker the page prints ("p",
  // "s"), and the reasons of a dash the page prints (the notes a dashed figure refers to; identical reasons are one
  // sentence, as every sentence is). They stay on the slide on overflow; the other sentences move to the slide notes
  // first. If the protected ones alone exceed the two lines, those that fit stay, DASH_FALLBACK closes the footnote and
  // the rest go to the slide notes (bounded fallback).
  const asOn = vm.meta.asOnText ? [`Portfolio as on ${vm.meta.asOnText}.`] : [];
  const dashIds = new Set(figures.filter((f) => f.display.text === MISSING_MARKER).flatMap((f) => f.notes));
  const dashReasons = vm.notes.filter((x) => dashIds.has(x.id)).map((x) => x.text);
  const protectedNotes = [...asOn, ...markerNotes(sentences, figures.map((f) => f.display.marker ?? '')), ...dashReasons];
  const r = fitFootnote(sentences, measure, protectedNotes, DASH_FALLBACK);
  // W-56c FU-2: the footnote is proven to fit its band; never drawn past it.
  if (measure.lines(r.text, typeSize('footnote'), false, CHROME.footnote.w) > FOOTNOTE_LINES) throw new Error('C-08: the footnote does not fit its two lines');
  return { text: r.text, overflow: r.overflow, fits: r.fits };
}

// ---------------------------------------------------------------------------------------------------------------
// Charts

export function labelPosition(sliceColour: string): LabelPosition {
  return contrastRatio(colour('textBody'), normaliseColour(sliceColour)) >= C08_LAYOUT.labelContrast ? 'bestFit' : 'outEnd';
}

/**
 * The lines of a slice label on the slide: the view-model's text ('Equity 59.3%') as the category, then its percent
 * ('Equity', '59.3%'). PowerPoint caps the width of a pie label, so one line broke inside a word ("Commodi / ty
 * 3.9%"); two lines in a text body that never wraps keep both whole.
 */
export function pieLabelLines(slice: Pick<PieSlice, 'category' | 'label'>): string[] | null {
  const { category, label } = slice;
  if (label === null) return null;
  const cut = label.startsWith(`${category} `) ? category.length : label.lastIndexOf(' ');
  const lines = (cut < 0 ? [label] : [label.slice(0, cut), label.slice(cut + 1)]).filter((l) => l !== '');
  return lines.length ? lines : null;
}

/** The inner plot box of a chart, as fractions of the chart's width and height (PptxGenJS `layout`). */
export type PlotLayout = { x: number; y: number; w: number; h: number };

const r4 = (x: number): number => Math.round(x * 10000) / 10000;

/**
 * The manual plot layout of a pie with this many categories (N13): from 5 categories, a square inner box centred
 * across the chart, its top at `piePlot.top` and its bottom `piePlot.gapAboveLegend` above the two-row legend's
 * top; null below 5, where PowerPoint places the pie. On the 220 x 190 pt chart the diameter is
 * 148.6 - 26 - 16.5 = 106.1 pt: x 0.2589, y 0.0868, w 0.4823, h 0.5584.
 */
export function piePlotLayout(categories: number): PlotLayout | null {
  const p = C08_LAYOUT.piePlot;
  if (categories < p.minCategories) return null;
  const { w, h } = C08_LAYOUT.pie;
  const d = p.legendTop - p.gapAboveLegend - p.top;
  return { x: r4((w - d) / 2 / w), y: r4(p.top / h), w: r4(d / w), h: r4(d / h) };
}

/** The text a chart that is not drawn shows: "Chart not drawn: " and its status as the screen's notes word it. */
export function chartNotDrawnText(chart: Pick<PieChart, 'emptyStatus'>): string {
  return `Chart not drawn: ${STATUS_PHRASE[chart.emptyStatus ?? STATUS.NOT_AVAILABLE]}.`;
}

function pieChart(slide: PptxSlide, chart: PieChart, figures: FigureLocation[], page: number): ChartLabels | null {
  const panel = C08_LAYOUT.panels[chart.id];
  chartPanel(slide, panel, { title: chart.title, name: C08_NAMES.panel(chart.id) });
  const box: Box = { x: C08_LAYOUT.pie.x, y: panel.y + C08_LAYOUT.pie.dy, w: C08_LAYOUT.pie.w, h: C08_LAYOUT.pie.h };
  const present = chart.slices.filter((s) => s.pct.shown.kind === 'value');
  if (chart.emptyStatus !== null || present.length === 0) {
    slide.addText(chartNotDrawnText(chart), {
      ...inchBox(box), fontFace: FONT, fontSize: typeSize('body'), color: colour('textBody'), align: 'center',
      valign: 'middle', margin: NO_MARGIN, objectName: C08_NAMES.pieEmpty(chart.id),
    });
    return null;
  }
  const colours = chart.slices.map((s) => normaliseColour(s.colour));
  // The legend lists every slice; from 5 it wraps to two rows and the pie takes the manual plot layout (N13).
  const layout = piePlotLayout(chart.slices.length);
  slide.addChart(
    CHART.pie,
    [{
      name: C08_LAYOUT.seriesName[chart.id],
      labels: chart.slices.map((s) => s.category),
      values: chart.slices.map((s) => (s.pct.shown.kind === 'value' ? s.pct.shown.v : 0)),
    }],
    {
      ...inchBox(box),
      chartColors: colours,
      dataBorder: { pt: 0.75, color: colour('grey75') },
      showLabel: true, showPercent: true, showValue: false, showTitle: false,
      showLegend: true, legendPos: 'b', legendFontFace: FONT, legendFontSize: typeSize('legend'), legendColor: colour('textBody'),
      dataLabelFormatCode: '0.0%', dataLabelColor: colour('textBody'), dataLabelFontFace: FONT,
      dataLabelFontSize: typeSize('chartLabel'), dataLabelFontBold: false, dataLabelPosition: 'bestFit',
      ...(layout ? { layout: { ...layout } } : {}),
      altText: C08_LAYOUT.altText[chart.id], objectName: C08_NAMES.pie(chart.id),
    },
  );
  // A pie of one slice (a family whose holdings are all open-ended, say) draws no label, since the legend and the
  // table carry its 100%, and no outline, which would show as a radius at 12 o'clock (D-039 point 6).
  const one = chart.slices.filter((s) => s.pct.shown.kind === 'value' && s.pct.shown.v > 0).length === 1;
  const lines = chart.slices.map((s) => (one ? null : pieLabelLines(s)));
  lines.forEach((l, i) => {
    if (l !== null) figures.push({ key: (chart.slices[i] as PieSlice).pct.key, page, cell: `pie:${chart.id}:${i}` });
  });
  return {
    objectName: C08_NAMES.pie(chart.id),
    font: FONT,
    sizePt: typeSize('chartLabel'),
    labelColour: colour('textBody'),
    borderColour: one ? null : colour('grey75'),
    points: chart.slices.map((_s, i) => ({ lines: lines[i] as string[] | null, position: labelPosition(colours[i] as string) })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The component

function kpiOf(vm: OverviewVM, id: KpiSlot): Kpi {
  const k = vm.kpis.find((x) => x.id === id);
  if (!k) throw new Error(`the view-model has no ${id} KPI`);
  return k;
}

/** A copy of the view-model whose texts XML can carry (postprocess.ts xmlSafe); registry keys stay as they are. */
export function xmlSafeVM(vm: OverviewVM): OverviewVM {
  const copy = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return key === 'key' ? v : xmlSafe(v);
    if (Array.isArray(v)) return v.map((x) => copy(x, ''));
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      for (const [k, x] of Object.entries(v)) out[k] = copy(x, k);
      return out;
    }
    return v;
  };
  return copy(vm, '') as OverviewVM;
}

export function renderC08(
  pptx: PptxPresentation,
  source: OverviewVM,
  opts: {
    logo: Logo | null;
    measure: Measure;
    /**
     * A31 (review follow-up 3, F8): the frame builder's marker (ctx.previewMarker), the one mode of the deck. Left out,
     * the view-model's own marker stands (the overview deck, deck.ts); given (a string or null), it replaces it.
     */
    previewMarker?: string | null;
    /** W-187 (D214 item 3): the insight sentence (views/insights.ts assetInsight), under the table where it ends, when it fits. */
    insight?: string | null;
  },
): C08Result {
  const vm = xmlSafeVM(source);
  const { measure } = opts;
  const t = C08_LAYOUT.table;
  const rows = vm.allocation.rows.filter((r) => r.kind === 'asset' || r.kind === 'product' || r.kind === 'total');
  const headerHeight = rowHeight(vm.allocation.headers, true, t.margin[3] as number, measure);
  const heights = rows.map((r) =>
    rowHeight([r.label, ...TABLE_FIGURES.map((f) => figureText(r[f]))], rowStyle(r.kind).bold, leftMargin(r.kind), measure),
  );
  const heightOf = new Map(rows.map((r, i) => [r, heights[i] as number]));
  const marker = opts.previewMarker === undefined ? vm.meta.previewMarker : opts.previewMarker === null ? null : xmlSafe(opts.previewMarker);
  const tablePages = paginateRows(rows, heights, { top: t.y, bottom: t.bottom }, { top: t.continuedY, bottom: t.bottom }, headerHeight);
  const pages = tablePages.length;
  const figures: FigureLocation[] = [];
  const overflowNotes: string[] = [];
  const charts: ChartLabels[] = [];
  let insight: InsightPlacement = opts.insight ? 'left-out' : null;

  tablePages.forEach((tp, p) => {
    const page = p + 1;
    // The figures this page prints decide its footnote; the chrome goes first, under everything else.
    const pageFigures: Figure[] = [
      ...(page === 1 ? KPI_SLOTS.map((id) => kpiOf(vm, id).figure) : []),
      ...tp.rows.flatMap((r) => TABLE_FIGURES.map((field) => r[field])),
      ...(page === 1 ? CHART_IDS.flatMap((id) => vm.charts[id].slices.map((s) => s.pct)) : []),
    ];
    const foot = footnoteFor(vm, pageFigures, measure);
    const slide = pptx.addSlide();
    addChrome(slide, { title: C08_TITLE, page, pages, logo: opts.logo, previewMarker: marker, footnote: foot.text });
    if (foot.overflow.length) {
      slide.addNotes(foot.overflow.join(' '));
      for (const s of foot.overflow) if (!overflowNotes.includes(s)) overflowNotes.push(s);
    }

    if (page === 1) {
      C08_LAYOUT.kpis.ids.forEach((id, i) => {
        const k = kpiOf(vm, id);
        kpiTile(slide, C08_LAYOUT.kpis.xs[i] as number, C08_LAYOUT.kpis.y, { display: k.figure.display, label: k.label, name: C08_NAMES.kpi(id) });
        figures.push({ key: k.figure.key, page, cell: `kpi:${id}` });
      });
    }
    const label = C08_LAYOUT.sectionLabel;
    sectionLabel(slide, label.x, tp.continued ? label.continuedY : label.y, label.textW, {
      text: tp.continued ? label.continuedText : label.text, name: C08_NAMES.sectionLabel,
    });

    const tableY = tp.continued ? t.continuedY : t.y;
    const cells: PptxTableCell[][] = [headerCells(vm.allocation.headers), ...tp.rows.map(bodyCells)];
    const rowH = [headerHeight, ...tp.rows.map((r) => heightOf.get(r) as number)];
    slide.addTable(cells, {
      ...inchBox({ x: t.x, y: tableY, w: t.colW.reduce((a, b) => a + b, 0), h: rowH.reduce((a, b) => a + b, 0) }),
      colW: t.colW.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
      margin: t.margin, autoPage: false, objectName: C08_NAMES.table,
    });
    tp.rows.forEach((r, i) => {
      TABLE_FIGURES.forEach((field, c) => figures.push({ key: r[field].key, page, cell: `table:${i + 1}:${c + 1}` }));
    });
    // W-187: the insight under the table on the page where it ends (live: under the table, its width), when the room holds it.
    if (opts.insight && page === pages) {
      const top = tableY + rowH.reduce((a, b) => a + b, 0) + INSIGHT_PLACE.gap;
      const w = t.colW.reduce((a, b) => a + b, 0);
      if (placeInsight(slide, [{ x: t.x, y: top, w, h: t.bottom - top }], { label: INSIGHT_LABEL, text: xmlSafe(opts.insight), name: n('insight') }, measure)) insight = { page };
    }

    if (page === 1) {
      for (const id of CHART_IDS) {
        const spec = pieChart(slide, vm.charts[id], figures, page);
        if (spec) charts.push(spec);
      }
    }
  });

  return { pages, overflowNotes, figures, charts, insight };
}
