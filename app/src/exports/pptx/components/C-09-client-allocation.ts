// C-09 and C-10 (CR-0038, to the client-ready deck's "Asset Allocation: Distributor Level" slide): the screen's Client or
// Distributor Allocation matrix (section 2) as one native table over the full width and, under it in a panel, a native 100%
// stacked column chart of each client's or distributor's asset mix. One builder, two specs. Every figure of the table is a Figure of
// the overview view-model (views/overview.ts matrixVM); the chart's shares are views/entity-mix.ts (the engine's pctOf on the same
// unrounded cells); nothing here computes or rounds a figure. A cell of a class nobody holds there prints "-", never 0.00.
//
// More than ENTITY_LAYOUT.cols columns continue on a further slide, each with its own table and chart. When the table is too tall to
// share the slide with its chart at the least type size, it takes a slide of its own and the chart the next.
// A column with a market value of 0 or less, or with a negative part, is left out of the chart (never of the table) and the
// footnote names it, or counts them when the names do not fit (D49, D61, D65: the Moderator's decisions of 10 Dec 2026).

import type { EntityMatrixVM, Figure, MatrixRow, OverviewVM } from '../../../views/overview-vm.ts';
import { entityMixOf, type EntityMixColumn } from '../../../views/entity-mix.ts';
import { categoryColour } from '../../../views/colours.ts';
import { ASSET_LABEL } from '../../../model/review.ts';
import { isNotGivenColumn } from '../../../ui/matrix-text.ts';
import type { PptxCellMargin, PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration, type TextBoxBudget } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { BarLabels, BarRepair, ChartLabels } from '../postprocess.ts';
import { deckPct, deckUnitName, DECK_EMPTY } from '../deck-format.ts';
import { cutToWidth, deckFootnote, plainFigure, plainNote, staleSentence } from '../deck-notes.ts';
import { FIT, fitChart, fitTable, type FitTable } from '../fit.ts';
import { addChartPanel, addNativeChart, PANEL_TITLE_H } from '../native-objects.ts';
import { segmentLabel } from '../stacked-bar.ts';
import { tableCell, type TableRowKind } from '../table-style.ts';
import { inchBox, type Box } from '../units.ts';
import { xmlSafeVM, type FigureLocation } from './C-08-allocation-slide.ts';

/** What tells the client slide (C-09) and the distributor slide (C-10) apart. */
export type EntityAllocationSpec = {
  id: string;
  level: EntityMatrixVM['level'];
  title: string;
  /** The chart panel's title, also the chart's alternative text. */
  heading: string;
};

export const C09_ID = 'C-09';
export const C09_HEADING = 'Asset mix of each client (% of CMV)';
export const C09_SPEC: EntityAllocationSpec = { id: C09_ID, level: 'client', title: 'Asset Allocation: Client Level', heading: C09_HEADING };
export const C10_ID = 'C-10';
export const C10_HEADING = 'Asset mix of each distributor (% of CMV)';
export const C10_SPEC: EntityAllocationSpec = { id: C10_ID, level: 'distributor', title: 'Asset Allocation: Distributor Level', heading: C10_HEADING };

/** The sentence naming the columns left out of the chart (D49 (a)). */
export const leftOutOfChartSentence = (level: EntityMatrixVM['level'], labels: readonly string[]): string =>
  `${level === 'client' ? 'Clients' : 'Distributors'} with a market value of 0 or less, or with a negative part, are left out of the chart: ${labels.join(', ')}.`;

/** The sentence that stands for the names when they do not fit (D61, D65), without a pointer: the deck has no slide notes. */
export const leftOutCountSentence = (level: EntityMatrixVM['level'], n: number): string =>
  `${n} ${level === 'client' ? 'client' : 'distributor'}${n === 1 ? '' : 's'} with a market value of 0 or less, or with a negative part, ${n === 1 ? 'is' : 'are'} left out of the chart.`;

/** CR-0042: the holdings that name no client (or distributor); null when every one does. The columns are not counted: the table shows them. */
export function withoutEntitySentence(matrix: EntityMatrixVM, n: number): string | null {
  return n > 0 && matrix.columns.some((c) => isNotGivenColumn(matrix, c)) ? `${n} ${n === 1 ? 'holding' : 'holdings'} with no ${matrix.level}.` : null;
}

/** CR-0042: what the brackets of the table hold, on a slide whose chart has a part too thin for its label. */
export const inBracketsSentence = (level: EntityMatrixVM['level']): string => `In brackets: the asset class as a share of that ${level}'s market value.`;

/** The note in the panel of a chart that is not drawn (D53). */
export const ENTITY_CHART_NOT_DRAWN = 'Chart not drawn.';

/** The screen's words for the table (ui/components/entity-matrix.tsx). */
export const MATRIX_WORDS = { assetClass: 'Asset Class', total: 'Total', share: '% of total CMV' } as const;

/** Object names on the slide, by component id. */
export function entityNames(id: string) {
  const n = (s: string): string => `${id} ${s}`;
  return { panel: n('mix panel'), chart: n('mix chart'), chartEmpty: n('mix chart empty'), table: n('table') } as const;
}

/** Points. */
export const ENTITY_LAYOUT = {
  /** Columns of clients or distributors on a slide. */
  cols: 10,
  area: { x: 13, y: 72, w: 934, h: 423 } as Box,
  gap: 9,
  /** The least height of the chart's panel under the table, and the row a table is not stretched past. */
  chartMin: 180,
  row: 24,
  chartLabel: 10,
  productIndent: 14,
  /** Title, footnote, preview marker, the panel's title and the "Chart not drawn" note. */
  textBoxBudget: 5 as TextBoxBudget,
  layering: ['C-09', 'C-10'].map((id) => ({ under: `${id} mix panel`, over: [`${id} mix chart`, `${id} mix chart N`, `${id} mix chart empty`], contained: true })),
} as const;

/** The declared text sizes (decision D9's scheme): the panel's title and the not-drawn note. */
export function entitySizes(id: string): SizeDeclaration {
  const n = entityNames(id);
  return { dense: false, roles: { [n.panel]: 'panelHeading', [n.chartEmpty]: 'panelHeading' } };
}
export const C09_SIZES: SizeDeclaration = entitySizes(C09_ID);
export const C10_SIZES: SizeDeclaration = entitySizes(C10_ID);

export type EntityAllocationResult = {
  pages: number;
  charts: Array<ChartLabels | BarLabels | BarRepair>;
  figures: FigureLocation[];
  /** Sentences the footnote could not hold; they are not on the slide. */
  overflowNotes: string[];
  /** Per page: the block (0-based), what the page carries, and the labels of the columns the chart leaves out. */
  layout: Array<{ block: number; chart: boolean; table: boolean; leftOut: string[] }>;
};

const LEGAL = /[\s,]+(?:\(?(?:P|Pvt|Private)\.?\)?[\s,]+(?:Ltd|Limited)\.?|Ltd\.?|Limited|LLP)$/i;
/** The names without their legal form ("Private Limited", "LLP"); a name keeps it where two would read the same. */
export function shortNames(names: readonly string[]): string[] {
  const cut = names.map((n) => { const s = n.trim().replace(LEGAL, () => ''); return s === '' ? n : s; });
  return cut.map((s, i) => (cut.filter((x) => x === s).length > 1 ? (names[i] as string) : s));
}

/** A name that its column can hold: a word wider than the column, and a name of more than three lines, end in an ellipsis. */
export function columnName(name: string, width: number, measure: Measure): string {
  const [size, bold] = [FIT.table.denseMin, true];
  const words = name.split(/\s+/).filter((x) => x !== '').map((x) => cutToWidth(x, width, size, bold, measure));
  while (words.length > 1 && measure.lines(words.join(' '), size, bold, width) > 3) { words.pop(); words[words.length - 1] = `${(words.at(-1) as string).replace(/\.{3}$/, () => '')}...`; }
  return words.length === 0 ? name : words.map((x) => cutToWidth(x, width, size, bold, measure)).join(' ');
}

/** A cell as the slide prints it: "-" where nothing is held, "<0.01" for an amount too small to print. */
export function holdingText(f: Figure): string {
  if (f.value.kind === 'value' && f.value.v === 0) return DECK_EMPTY.none;
  const t = plainFigure(f);
  return /^-?0\.00$/.test(t) ? '<0.01' : t;
}

type Kind = MatrixRow['kind'] | 'share';
type BodyRow = { kind: Kind; label: string; cells: Figure[]; total: Figure | null };
const ROW_KIND: Readonly<Record<Kind, TableRowKind>> = { asset: 'assetClass', product: 'body', total: 'grandTotal', share: 'body' };

/**
 * Draws the allocation slides of one matrix of the overview (the family's): `spec.level` picks the client or the distributor
 * matrix. `withoutEntity`: the included holdings that name no client (or distributor), as the screen's header note counts them.
 * Throws when the matrix is hidden: the picker never offers the slide then.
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
  const A = L.area;
  const names = entityNames(spec.id);
  const mix = entityMixOf(matrix);
  const assetRows = matrix.rows.filter((r) => r.kind === 'asset');
  const widest = Math.min(L.cols, matrix.columns.length);
  const labels = shortNames(matrix.columns.map((c) => c.label)).map((x) => columnName(x, A.w / (widest + 3) - 18, measure));
  const body: BodyRow[] = [
    ...matrix.rows.map((r): BodyRow => ({ kind: r.kind, label: r.label, cells: r.cells, total: r.total })),
    { kind: 'share', label: MATRIX_WORDS.share, cells: matrix.columns.map((c) => c.share), total: null },
  ];
  const shareTotal = matrix.columns.every((c) => c.share.value.kind === 'value') ? '100.00%' : '';
  // CR-0042: with `shares`, an asset class's amount is followed by its share of the column, the chart's own figure.
  const shareText = (r: BodyRow, c: number): string => {
    const s = mix.columns[c]?.shares?.[assetRows.findIndex((x) => x.cells === r.cells)];
    return r.kind !== 'asset' || s === undefined || s === 0 ? '' : ` (${deckPct(s).replace(/^0\.00%$/, () => '<0.01%')})`;
  };
  const textOf = (r: BodyRow, f: Figure | null, c: number | null, shares: boolean): string =>
    (f === null ? shareTotal : r.kind === 'share' ? plainFigure(f) : `${holdingText(f)}${shares && c !== null ? shareText(r, c) : ''}`);
  const headerOf = (cols: readonly number[], shares: boolean): string[] => [`${MATRIX_WORDS.assetClass} (${deckUnitName(vm.meta.unit)}${shares ? ', % in brackets' : ''})`, ...cols.map((c) => labels[c] as string), MATRIX_WORDS.total];
  /** The chart of a panel: its box, its label size and the least share that carries a label. */
  const chartOf = (panel: Box, drawn: readonly EntityMixColumn[]): { box: Box; categories: string[]; labelSize: number; labelMinPct: number } => {
    const box: Box = { x: panel.x + 12, y: panel.y + PANEL_TITLE_H, w: panel.w - 24, h: panel.h - PANEL_TITLE_H - 5 };
    const categories = drawn.map((c) => labels[c.index] as string);
    // Small labels, so that the thin parts carry theirs.
    const labelSize = Math.min(L.chartLabel, fitChart({ direction: 'column', categories, dataLabels: ['100.00%'] }, box, measure).labelSize);
    // A part too thin for its label's height carries none; its share is then in the table.
    return { box, categories, labelSize, labelMinPct: Math.ceil((labelSize * 1.05 * 100) / Math.max(1, box.h - 5 * labelSize)) };
  };

  type Page = { block: number; cols: number[]; shares: boolean; table: { fit: FitTable<BodyRow>; part: FitTable<BodyRow>['pages'][number]; h: number } | null; chart: Box | null };
  const blockPages = (block: number, cols: number[], shares: boolean): Page[] => {
    const pages: Page[] = [];
    const fitted = (h: number): FitTable<BodyRow> => fitTable<BodyRow>({
      box: { ...A, h }, header: headerOf(cols, shares), rows: body,
      cells: (r) => ({ texts: [r.label, ...cols.map((c) => textOf(r, r.cells[c] as Figure, c, shares)), textOf(r, r.total, null, shares)], bold: r.kind === 'asset' || r.kind === 'total', indent: r.kind === 'product' ? 7.2 + L.productIndent : 7.2 }),
      wrap: [0], shares: [2, ...cols.map(() => 1), 1], dense: true, measure,
      kinds: { isTotal: (r) => r.kind === 'share', totalOnce: true, isGroupHeader: (r) => r.kind === 'asset' },
    });
    const heightOf = (p: FitTable<BodyRow>['pages'][number]): number => p.headerH + p.rowH.reduce((a, b) => a + b, 0);
    const together = fitted(Math.min(A.h - L.gap - L.chartMin, (body.length + 1) * L.row + 14));
    if (together.pages.length === 1) {
      const part = together.pages[0]!;
      const h = heightOf(part);
      pages.push({ block, cols, shares, table: { fit: together, part, h }, chart: { x: A.x, y: A.y + h + L.gap, w: A.w, h: A.h - h - L.gap } });
    } else {
      const alone = fitted(A.h);
      for (const part of alone.pages) pages.push({ block, cols, shares, table: { fit: alone, part, h: heightOf(part) }, chart: null });
      pages.push({ block, cols, shares, table: null, chart: { ...A } });
    }
    return pages;
  };
  const pages: Page[] = [];
  for (let from = 0, block = 0; from < matrix.columns.length; from += L.cols, block++) {
    const cols = matrix.columns.slice(from, from + L.cols).map((_c, k) => from + k);
    const plain = blockPages(block, cols, false);
    const drawn = cols.map((c) => mix.columns[c] as EntityMixColumn).filter((c) => c.shares !== null);
    const panel = plain.find((p) => p.chart !== null)?.chart;
    const least = panel && drawn.length > 0 ? chartOf(panel, drawn).labelMinPct : 0;
    const thin = drawn.some((c) => (c.shares as number[]).some((s) => s > 0 && segmentLabel(s, least, 2) === null));
    pages.push(...(thin ? blockPages(block, cols, true) : plain));
  }

  const figures: FigureLocation[] = [];
  const overflowNotes: string[] = [];
  const charts: EntityAllocationResult['charts'] = [];
  const layout: EntityAllocationResult['layout'] = [];

  pages.forEach((pg, p) => {
    const page = p + 1;
    const blockMix = pg.cols.map((c) => mix.columns[c] as EntityMixColumn);
    const drawn = pg.chart ? blockMix.filter((c) => c.shares !== null) : [];
    const leftCols = pg.chart ? blockMix.filter((c) => c.shares === null) : [];
    const rows = pg.table?.part.rows ?? [];
    const printed = [
      ...rows.flatMap((r) => [...pg.cols.map((c) => r.cells[c] as Figure), ...(r.total ? [r.total] : [])]),
      ...drawn.flatMap((c) => assetRows.map((r) => r.cells[c.index] as Figure)),
    ];
    const ids = new Set(printed.flatMap((f) => f.notes));
    // Why a share reads "NA" stays on the slide (D186 (3)): it comes before the names of the columns the chart leaves out.
    const why = new Set(printed.filter((f) => f.value.kind !== 'value').flatMap((f) => f.notes));
    const notesOf = (first: boolean): Array<string | null> => vm.notes.filter((x) => ids.has(x.id) && why.has(x.id) === first).map((x) => plainNote(x.text));
    const named = leftCols.filter((c) => !isNotGivenColumn(matrix, c)).length;
    const foot = deckFootnote([
      vm.meta.asOnText ? `Portfolio as on ${vm.meta.asOnText}.` : null,
      ...notesOf(true),
      pg.shares && pg.table ? inBracketsSentence(matrix.level) : null,
      leftCols.length === 0 ? null : [
        leftOutOfChartSentence(matrix.level, leftCols.map((c) => c.label)),
        [...(named > 0 ? [leftOutCountSentence(matrix.level, named)] : []), ...(named < leftCols.length ? [leftOutOfChartSentence(matrix.level, leftCols.filter((c) => isNotGivenColumn(matrix, c)).map((c) => c.label))] : [])].join(' '),
      ],
      withoutEntitySentence(matrix, opts.withoutEntity),
      ...notesOf(false),
      staleSentence(printed),
    ], measure);
    for (const s of foot.dropped) if (!overflowNotes.includes(s)) overflowNotes.push(s);
    const slide = chromeSlide(pptx, { title: spec.title, page, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    layout.push({ block: pg.block, chart: pg.chart !== null, table: pg.table !== null, leftOut: leftCols.map((c) => c.label) });

    if (pg.table) {
      const { fit, part, h } = pg.table;
      const m: PptxCellMargin = fit.margin;
      const header: PptxTableCell[] = headerOf(pg.cols, pg.shares).map((t) => tableCell('header', t, { margin: m }));
      slide.addTable([header, ...rows.map((r) => [
        tableCell(ROW_KIND[r.kind], r.label, { name: true, margin: m, indent: r.kind === 'product' ? L.productIndent : 0 }),
        ...[...pg.cols.map((c) => [r.cells[c] as Figure, c] as const), [r.total, null] as const].map(([f, c]) => tableCell(ROW_KIND[r.kind], textOf(r, f, c, pg.shares), { margin: m, negative: f !== null && f.display.negative })),
      ])], {
        ...inchBox({ x: A.x, y: A.y, w: A.w, h }), colW: fit.widths.map((w) => w / 72), rowH: [part.headerH, ...part.rowH].map((x) => x / 72),
        fontFace: FONT, fontSize: fit.size, margin: m, autoPage: false, objectName: names.table,
      });
      rows.forEach((r, i) => {
        pg.cols.forEach((c, k) => figures.push({ key: (r.cells[c] as Figure).key, page, cell: `table:${i + 1}:${k + 1}` }));
        if (r.total) figures.push({ key: r.total.key, page, cell: `table:${i + 1}:${pg.cols.length + 1}` });
      });
    }
    if (pg.chart) {
      addChartPanel(slide, pg.chart, 'outlined', names.panel, spec.heading);
      const { box, categories, labelSize, labelMinPct } = chartOf(pg.chart, drawn);
      if (drawn.length === 0) {
        slide.addText(ENTITY_CHART_NOT_DRAWN, {
          ...inchBox(box), fontFace: FONT, fontSize: typeSize('panelHeading'), color: colour('textBody'), align: 'center', valign: 'middle', margin: NO_MARGIN, objectName: names.chartEmpty,
        });
      } else {
        charts.push(addNativeChart(slide, {
          // One name per chart (the post-processor finds a chart by its name): the block's number after it.
          kind: 'stacked100', objectName: `${names.chart} ${pg.block + 1}`, altText: spec.heading, box, categories, labelSize,
          series: mix.assets.map((a, k) => ({ name: ASSET_LABEL[a], values: drawn.map((c) => (c.shares as number[])[k] as number) })),
          partColours: mix.assets.map(categoryColour), labelMinPct,
        }));
      }
    }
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
 * Slide C-10: the Distributor Allocation of the family, the screen's distributor matrix. The holdings that name no distributor are
 * the matrix's own "Distributor not given" column, counted in the footnote (totals.counts.withoutDistributor).
 */
export function renderC10(
  pptx: PptxPresentation, source: OverviewVM, opts: { withoutDistributor: number; logo: Logo | null; measure: Measure; previewMarker: string | null },
): EntityAllocationResult {
  return renderEntityAllocation(pptx, source, C10_SPEC, { withoutEntity: opts.withoutDistributor, logo: opts.logo, measure: opts.measure, previewMarker: opts.previewMarker });
}
