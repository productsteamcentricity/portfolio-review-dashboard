// A native 100% stacked column chart (piece W-117a0): a building block with no slide of its own, for the allocation
// slides C-09 (by client) and C-10 (by distributor) of later pieces. One column per category (an entity), one segment
// per series (an asset class), each segment's value its share of that category in percent. PptxGenJS writes the chart
// part, its embedded workbook (PowerPoint's "Edit Data" opens it), the relationships, the content types and the
// graphic frame; postprocess.ts (rewriteBarLabels) then writes each segment's label as the app prints it, or deletes it.
//
// Decisions it serves, each the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it):
// D22 (the chart shows each entity's asset mix in percent of that entity's market value, 100% stacked, labels one
// decimal) and, confirmed in set 9, no label on a part under 2% (the pie's rule, PIE_LABEL_MIN_PCT, passed in by the
// caller as `labelMinPct`).
//
// The values are SHARES (percent numbers that add up to 100 in each category, within SUM_TOLERANCE): the labels must
// print the app's own one-decimal text of each share (displayPct, KI-091), and AC-20 asks that a chart's cached values
// equal its workbook's cells, so the workbook holds the very figures the labels print from. The chart is not asked to
// stack raw amounts into percentages: PowerPoint's own rounding would then make the labels, not the app. A category
// whose shares add to 99.99 or 100.01 is drawn full height (PowerPoint stacks to 100%) and its labels are not adjusted.
// Nothing is computed here but the label text and the "no label" rule.

import type { PptxSlide } from './pptxgen-types.ts';
import { CHART } from './pptxgen-types.ts';
import { colour, FONT, normaliseColour, typeSize, type SizeDeclaration } from './chrome.ts';
import { inchBox, type Box } from './units.ts';
import { xmlSafe, type BarLabels } from './postprocess.ts';
import { displayPct, displayRounded } from '../../views/format.ts';

export type StackedBarSeries = {
  /** The segment's name (an asset class), shown in the legend. */
  name: string;
  /** '#RRGGBB' or 'RRGGBB': the series' fill (a category token's colour). */
  colour: string;
  /** One share per category, in percent (59.3 is 59.3%), 0 or more. */
  values: readonly number[];
};

export type StackedBarSpec = {
  /** The chart frame's object name ("C-09 mix chart"): the post-processor finds the chart by it. */
  objectName: string;
  altText: string;
  /** Position and size on the slide, in points. */
  box: Box;
  /** The column labels (entities), in drawing order, left to right. */
  categories: readonly string[];
  /** The segments, bottom to top; the legend lists them in this order. */
  series: readonly StackedBarSeries[];
  /** A segment whose share, rounded to two decimals, is under this percent carries no label (a 0 never has one). */
  labelMinPct: number;
  /** Rotation of the category labels, in degrees (0, or -45 / -90 for long names). */
  categoryLabelRotation: 0 | -45 | -90;
  /** Decimals of a label: 1 when left out (D22); the client-ready deck prints 2 (CR-0035). */
  labelDecimals?: 1 | 2;
  /** Type size of every text of the chart; the chart label and legend tokens when left out. */
  textSize?: number;
};

/** How far a category's shares may add up away from 100 (rounding of the caller's inputs), in percentage points. */
export const SUM_TOLERANCE = 0.05;

/** The format of a data label reset in PowerPoint: the share with one decimal and a percent sign ("59.3%"). */
export const BAR_LABEL_FORMAT = '0.0"%"';

/**
 * The declared text sizes of the chart (decision D9's scheme, W-109a): every text the chart part holds at a type
 * token. The data labels at chartLabel and the legend at legend (deck-design-system.md §2.2, §2.4); the two axes'
 * tick labels at chartLabel: no document gives an axis size, so the chart's own label token is used (the worker's
 * choice, listed in the report). Keyed by the chart part's text role.
 */
export const STACKED_BAR_SIZES: SizeDeclaration = {
  dense: false,
  roles: { 'data labels': 'chartLabel', legend: 'legend', 'category axis': 'chartLabel', 'value axis': 'chartLabel' },
};

/** The label of one segment: the app's one-decimal percent text, or null under the threshold or at 0. */
export function segmentLabel(share: number, labelMinPct: number, decimals: 1 | 2 = 1): string | null {
  if (!(share > 0) || displayRounded(share, 2) < labelMinPct) return null;
  return displayPct({ kind: 'value', v: share, unit: 'pct', prov: { sources: [], method: 'chart share' } }, decimals).text;
}

function check(spec: StackedBarSpec): void {
  const n = spec.categories.length;
  if (n === 0) throw new RangeError(`${spec.objectName}: no category`);
  if (spec.series.length === 0) throw new RangeError(`${spec.objectName}: no series`);
  if (!(Number.isFinite(spec.labelMinPct) && spec.labelMinPct >= 0)) throw new RangeError(`${spec.objectName}: label threshold ${spec.labelMinPct}`);
  // W-117a (review V-122 follow-up F3): two series of one name would make an ambiguous legend.
  const names = spec.series.map((s) => s.name);
  const twice = names.find((x, i) => names.indexOf(x) !== i);
  if (twice !== undefined) throw new RangeError(`${spec.objectName}: two series are named ${twice}`);
  for (const s of spec.series) {
    if (s.values.length !== n) throw new RangeError(`${spec.objectName}: series ${s.name} has ${s.values.length} values for ${n} categories`);
    for (const v of s.values) if (!(Number.isFinite(v) && v >= 0)) throw new RangeError(`${spec.objectName}: series ${s.name} holds ${v}, not a share of 0 or more`);
    normaliseColour(s.colour);
  }
  for (let i = 0; i < n; i++) {
    const sum = spec.series.reduce((t, s) => t + (s.values[i] as number), 0);
    if (!(Math.abs(sum - 100) <= SUM_TOLERANCE)) throw new RangeError(`${spec.objectName}: the shares of category ${i + 1} add up to ${sum}, not 100`);
  }
}

/**
 * Places a native 100% stacked column chart on a slide and returns its labels for the post-processor (to be passed
 * in PostprocessSpec.charts). Throws a RangeError for an input it cannot draw truthfully (see check).
 */
export function addPercentStackedBar(slide: PptxSlide, spec: StackedBarSpec): BarLabels {
  check(spec);
  const categories = spec.categories.map(xmlSafe);
  const text = colour('textBody');
  const axisLine = colour('grey75');
  const size = spec.textSize ?? typeSize('chartLabel');
  const decimals = spec.labelDecimals ?? 1;
  const format = decimals === 1 ? BAR_LABEL_FORMAT : '0.00"%"';
  slide.addChart(
    CHART.bar,
    spec.series.map((s) => ({ name: xmlSafe(s.name), labels: categories, values: [...s.values] })),
    {
      ...inchBox(spec.box),
      barDir: 'col', barGrouping: 'percentStacked',
      chartColors: spec.series.map((s) => normaliseColour(s.colour)),
      showValue: true, showLabel: false, showPercent: false, showTitle: false,
      dataLabelFormatCode: format, dataLabelColor: text, dataLabelFontFace: FONT,
      dataLabelFontSize: size, dataLabelFontBold: false, dataLabelPosition: 'ctr',
      showLegend: true, legendPos: 'b', legendFontFace: FONT, legendFontSize: spec.textSize ?? typeSize('legend'), legendColor: text,
      // The value axis of a 100% stacked chart: 0 to 1 is 0% to 100%; no gridlines (deck-design-system.md §2.4).
      valAxisMinVal: 0, valAxisMaxVal: 1, valAxisLabelFormatCode: '0%',
      valAxisLabelFontFace: FONT, valAxisLabelFontSize: size, valAxisLabelColor: text,
      valAxisLineShow: true, valAxisLineColor: axisLine, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
      catAxisLabelRotate: spec.categoryLabelRotation,
      catAxisLabelFontFace: FONT, catAxisLabelFontSize: size, catAxisLabelColor: text,
      catAxisLineShow: true, catAxisLineColor: axisLine,
      altText: xmlSafe(spec.altText), objectName: spec.objectName,
    },
  );
  return {
    kind: 'bar',
    objectName: spec.objectName,
    font: FONT,
    sizePt: size,
    labelColour: text,
    formatCode: format,
    series: spec.series.map((s) => ({ points: s.values.map((v) => segmentLabel(v, spec.labelMinPct, decimals)) })),
  };
}
