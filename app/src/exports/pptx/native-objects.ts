// Native objects of the client-ready deck (CR-0035), each ONE object an analyst edits in PowerPoint: a chart (bar, column, 100%
// stacked column, pie, doughnut) with its data labels, on one of the two panels; a KPI strip, one table of one row; an insight line,
// one rounded text box. Helpers only: a slide places them; the figures and the texts are the caller's, printed as given (chart values
// are the figures the slide prints, already rounded by the caller, so a label and a table never differ).

import type { PptxSlide, PptxTableCell } from './pptxgen-types.ts';
import { CHART, SHAPE } from './pptxgen-types.ts';
import { colour, contrastRatio, FONT, typeSize, type ColourToken } from './chrome.ts';
import { insightHeight, PANEL_RADIUS } from './blocks.ts';
import type { Measure } from './measure.ts';
import { KPI_STRIP, xmlSafe, type BarLabels, type BarRepair, type ChartLabels } from './postprocess.ts';
import { addPercentStackedBar, SUM_TOLERANCE } from './stacked-bar.ts';
import { deckPct } from './deck-format.ts';
import { inchBox, inches, type Box } from './units.ts';

// ---------------------------------------------------------------------------------------------------------------
// Charts

/** The chart palette, in the order series and slices take it; a loss or a breach is `CHART_ALERT`. */
export const CHART_PALETTE: readonly ColourToken[] = ['gold', 'tan', 'grey75', 'grey50', 'ink'];
export const CHART_ALERT: ColourToken = 'negative';

/** The palette's colour of the i-th series or slice; after the fifth, the first again (a chart of more parts groups its small ones). */
export const paletteColour = (i: number): string => colour(CHART_PALETTE[i % CHART_PALETTE.length] as ColourToken);

/** The two panels: white with a 1 pt black line (fund overview, fund houses, distributors, analytics); light with a grey one (Asset Allocation). */
export const CHART_PANEL = {
  outlined: { fill: 'white', line: 'ink', width: 1 },
  light: { fill: 'panel', line: 'grey85', width: 0.75 },
} as const satisfies Record<string, { fill: ColourToken; line: ColourToken; width: number }>;

/** The panel under a chart: one rounded rectangle. */
export function addChartPanel(slide: PptxSlide, box: Box, style: keyof typeof CHART_PANEL, name: string): void {
  const p = CHART_PANEL[style];
  slide.addShape(SHAPE.roundRect, { ...inchBox(box), fill: { color: colour(p.fill) }, line: { color: colour(p.line), width: p.width }, rectRadius: inches(PANEL_RADIUS), objectName: name });
}

export type NativeChartSpec = {
  kind: 'bar' | 'column' | 'stacked100' | 'pie' | 'doughnut';
  /** The chart frame's object name: the post-processor finds the chart by it. */
  objectName: string;
  altText: string;
  box: Box;
  categories: readonly string[];
  /** One value per category in each series. A pie or a doughnut has one series, and its values, like a 100% stacked chart's, are shares in percent. */
  series: ReadonlyArray<{ name: string; values: readonly number[] }>;
  /** Categories drawn in the alert red (a breach, a loss), by index: a chart of one series. */
  alerts?: readonly number[];
  /** The number format of a bar's label; "0.00" with a percent sign when left out. */
  labelFormat?: string;
  /** Type size of the labels (fit.ts fitChart); the chart label token when left out. */
  labelSize?: number;
  /** Shares under this percent carry no label in a 100% stacked chart (2 when left out). */
  labelMinPct?: number;
};

/** A share from which a pie's label stands on its slice; a smaller one's stands outside, with a line to it. */
export const LABEL_INSIDE_PCT = 12;
const PCT_FORMAT = '0.00"%"';

function checkSpec(s: NativeChartSpec): void {
  if (s.categories.length === 0 || s.series.length === 0) throw new RangeError(`${s.objectName}: nothing to draw`);
  for (const x of s.series) {
    if (x.values.length !== s.categories.length) throw new RangeError(`${s.objectName}: series ${x.name} has ${x.values.length} values for ${s.categories.length} categories`);
    if (x.values.some((v) => !Number.isFinite(v))) throw new RangeError(`${s.objectName}: series ${x.name} holds a value that is no number`);
  }
  const round = s.kind === 'pie' || s.kind === 'doughnut';
  if (round && s.series.length !== 1) throw new RangeError(`${s.objectName}: a ${s.kind} has one series, not ${s.series.length}`);
  if (round && (s.series[0] as { values: readonly number[] }).values.some((v) => v < 0)) throw new RangeError(`${s.objectName}: a ${s.kind} cannot show a negative share`);
  if (s.alerts !== undefined && (s.kind === 'stacked100' || s.series.length !== 1)) throw new RangeError(`${s.objectName}: alerts need a chart of one series`);
}

/** The text colour that reads on a fill: the deck's body colour, or white on a dark fill. */
const labelOn = (fill: string): string => (contrastRatio(fill, colour('textBody')) >= contrastRatio(fill, colour('white')) ? colour('textBody') : colour('white'));

/** Places a native chart and returns what the post-processor needs (a renderer's `charts`). Throws on an input it cannot draw truthfully. */
export function addNativeChart(slide: PptxSlide, spec: NativeChartSpec): ChartLabels | BarLabels | BarRepair {
  checkSpec(spec);
  const size = spec.labelSize ?? typeSize('chartLabel');
  const text = colour('textBody');
  if (spec.kind === 'stacked100') {
    const labels = addPercentStackedBar(slide, {
      objectName: spec.objectName, altText: spec.altText, box: spec.box, categories: spec.categories,
      series: spec.series.map((s, i) => ({ name: s.name, values: s.values, colour: paletteColour(i) })),
      labelMinPct: spec.labelMinPct ?? 2, categoryLabelRotation: 0, labelDecimals: 2, textSize: size,
    });
    return { ...labels, series: labels.series.map((s, i) => ({ ...s, labelColour: labelOn(paletteColour(i)) })) };
  }
  const cats = spec.categories.map(xmlSafe);
  const data = spec.series.map((s) => ({ name: xmlSafe(s.name), labels: cats, values: [...s.values] }));
  const alert = new Set(spec.alerts ?? []);
  const common = {
    ...inchBox(spec.box), showTitle: false, dataLabelFontFace: FONT, dataLabelFontSize: size, dataLabelColor: text, dataLabelFontBold: false,
    legendPos: 'b' as const, legendFontFace: FONT, legendFontSize: size, legendColor: text, altText: xmlSafe(spec.altText), objectName: spec.objectName,
  };
  if (spec.kind === 'pie' || spec.kind === 'doughnut') {
    const values = (data[0] as { values: number[] }).values;
    const total = values.reduce((a, v) => a + v, 0);
    if (!(Math.abs(total - 100) <= SUM_TOLERANCE)) throw new RangeError(`${spec.objectName}: the shares add up to ${total}, not 100`);
    const fill = (i: number): string => (alert.has(i) ? colour(CHART_ALERT) : paletteColour(i));
    slide.addChart(spec.kind === 'pie' ? CHART.pie : CHART.doughnut, data, {
      ...common, chartColors: cats.map((_c, i) => fill(i)),
      dataBorder: { pt: 0.75, color: colour('white') }, showPercent: true, showLabel: true, showValue: false, showLegend: true,
      ...(spec.kind === 'doughnut' ? { holeSize: 55 } : { dataLabelPosition: 'bestFit' as const }),
    });
    // The space ends the name's line: a reader that joins a label's two lines still shows them apart.
    // A pie's label names its slice; a doughnut's prints the share alone (its ring is narrow and its legend names the parts).
    return {
      objectName: spec.objectName, font: FONT, sizePt: size, labelColour: text, borderColour: cats.length === 1 ? null : colour('white'), leaderLines: spec.kind === 'pie',
      points: cats.map((c, i) => {
        const share = values[i] as number;
        if (share === 0) return { lines: null, position: 'bestFit' as const };
        const inside = share >= LABEL_INSIDE_PCT || spec.kind === 'doughnut';
        return { lines: spec.kind === 'pie' ? [`${c} `, deckPct(share)] : [deckPct(share)], position: inside ? 'ctr' as const : 'outEnd' as const, ...(inside ? { labelColour: labelOn(fill(i)) } : {}) };
      }),
    };
  }
  const line = colour('grey75');
  slide.addChart(CHART.bar, data, {
    ...common, barDir: spec.kind === 'bar' ? 'bar' : 'col', barGrouping: 'clustered', barGapWidthPct: 60,
    // One series: a colour per bar, so a breach is red; several: a colour per series, named by the legend.
    chartColors: data.length === 1 ? (alert.size === 0 ? [paletteColour(0)] : cats.map((_c, i) => (alert.has(i) ? colour(CHART_ALERT) : paletteColour(0)))) : data.map((_s, i) => paletteColour(i)),
    showValue: true, showLabel: false, showPercent: false, showLegend: data.length > 1,
    dataLabelFormatCode: spec.labelFormat ?? PCT_FORMAT, dataLabelPosition: 'outEnd',
    valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
    catAxisLabelFontFace: FONT, catAxisLabelFontSize: size, catAxisLabelColor: text, catAxisLabelPos: 'low', catAxisLineShow: true, catAxisLineColor: line,
  });
  return { kind: 'repair', objectName: spec.objectName };
}

// ---------------------------------------------------------------------------------------------------------------
// KPI strip

export type KpiStripItem = { value: string; label: string; negative?: boolean };

/** Height 0.66 in, the gold band on top 0.06 in, 0.12 in between two tiles. */
export const KPI_STRIP_LAYOUT = { h: 47.5, band: 4.32, gap: 8.64 } as const;

/** A row of KPI tiles as ONE table of one row: each figure over its label in one cell, a gold band on top, an empty cell between two. */
export function addKpiStrip(slide: PptxSlide, box: Box, items: readonly KpiStripItem[], name: string): void {
  if (items.length === 0) throw new RangeError(`${name}: no figure to show`);
  const { gap, band } = KPI_STRIP_LAYOUT;
  const none = { type: 'none' as const, pt: 0, color: colour('white') };
  const side = { type: 'solid' as const, pt: 0.75, color: colour('grey85') };
  const w = (box.w - gap * (items.length - 1)) / items.length;
  const cells: PptxTableCell[] = [];
  const colW: number[] = [];
  items.forEach((k, i) => {
    if (i > 0) { cells.push({ text: '', options: { border: [none, none, none, none], fontSize: typeSize('kpiLabel'), margin: [0, 0, 0, 0] } }); colW.push(inches(gap)); }
    cells.push({
      text: [
        { text: xmlSafe(k.value), options: { bold: true, fontSize: typeSize('kpiValue'), color: colour(k.negative === true ? 'negative' : 'ink'), breakLine: true } },
        { text: xmlSafe(k.label), options: { fontSize: typeSize('kpiLabel'), color: colour('textSub') } },
      ],
      options: { fill: { color: colour('cream') }, align: 'left', valign: 'middle', margin: [3.6, 7.2, 3.6, 7.2], border: [{ type: 'solid', pt: band, color: colour('gold') }, side, side, side] },
    });
    colW.push(inches(w));
  });
  slide.addTable([cells], { ...inchBox({ ...box, h: box.h }), colW, rowH: [inches(box.h)], fontFace: FONT, fontSize: typeSize('kpiLabel'), autoPage: false, objectName: `${name} ${KPI_STRIP}` });
}

// ---------------------------------------------------------------------------------------------------------------
// Insight line

export const INSIGHT_WORD = 'INSIGHT';

/** The height of an insight line `w` points wide. */
export const insightLineHeight = (text: string, w: number, measure: Measure): number => insightHeight(INSIGHT_WORD, text, w, measure);

/** The insight line: ONE rounded text box, the word in gold and the sentence after it. */
export function addInsightLine(slide: PptxSlide, box: Box, text: string, name: string): void {
  slide.addText(
    [
      { text: `${INSIGHT_WORD}  `, options: { bold: true, color: colour('gold'), fontSize: typeSize('insightLabel') } },
      { text: xmlSafe(text), options: { color: colour('textBody'), fontSize: typeSize('insightText') } },
    ],
    {
      ...inchBox(box), shape: SHAPE.roundRect, rectRadius: inches(PANEL_RADIUS), fill: { color: colour('sand') }, line: { type: 'solid', color: colour('gold'), width: 0.75 },
      fontFace: FONT, align: 'left', valign: 'middle', margin: [10, 10, 4, 4], objectName: `${name} insight`,
    },
  );
}
