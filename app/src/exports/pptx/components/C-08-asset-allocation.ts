// What the current dashboard's insights bundle carries of slide C-08. The slide itself is C-08-allocation-slide.ts (CR-0038).
// The bundle (scripts/build-insights-legacy.mjs) reaches this file through MORE_NOTES and carries the names and the layout of the
// slide as they were before CR-0038. They are kept word for word, because the page's committed bundle must not change with a deck
// layout; no slide reads them. They go when that bundle is next rebuilt on purpose.
// Export nothing of the slide from here: a re-export moves the bundle.

import type { KpiId, PieChart } from '../../../views/overview-vm.ts';
import type { Box } from '../units.ts';

export const C08_ID = 'C-08';
export const MORE_NOTES = 'More notes in the slide notes.';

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
