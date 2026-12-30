// Native objects of the client-ready deck (CR-0035), each ONE object an analyst edits in PowerPoint: a chart (bar, column, 100%
// stacked column, pie, doughnut) with its data labels, on one of the two panels; a KPI strip, one table of one row; an insight line,
// one rounded text box. Helpers only: a slide places them; the figures and the texts are the caller's, printed as given (chart values
// are the figures the slide prints, already rounded by the caller, so a label and a table never differ).

import type { PptxSlide, PptxTableCell } from './pptxgen-types.ts';
import { CHART, SHAPE } from './pptxgen-types.ts';
import { colour, contrastRatio, FONT, normaliseColour, typeSize, type ColourToken } from './chrome.ts';
import { insightHeight, PANEL_RADIUS } from './blocks.ts';
import { cambria, type Measure } from './measure.ts';
import { KPI_STRIP, xmlSafe, type BarLabels, type BarRepair, type ChartLabels, type ScatterAxis, type ScatterChart } from './postprocess.ts';
import { addPercentStackedBar, SUM_TOLERANCE } from './stacked-bar.ts';
import { deckPct } from './deck-format.ts';
import { inchBox, inches, type Box } from './units.ts';

// ---------------------------------------------------------------------------------------------------------------
// Charts

/** The chart palette, in the order series and slices take it; a loss or a breach is `CHART_ALERT`. */
export const CHART_PALETTE: readonly ColourToken[] = ['gold', 'tan', 'grey75', 'grey50', 'ink'];
export const CHART_ALERT: ColourToken = 'negative';

/** CR-0038: the further colours of a chart of more than five parts (eight asset classes, the ratings), so no two parts share one. */
export const CHART_PALETTE_MORE: readonly ColourToken[] = ['goldDeep', 'cash', 'alternatives', 'textLabel', 'warn', 'grey85'];
/** CR-0042: the part that gathers the small ones ("Other ratings"); in no place of the palette, so no named part shares it. */
export const CHART_OTHERS: ColourToken = 'brown';

/** The palette's colour of the i-th series or slice; after the last, the same ones in lighter tints (CR-0042), never the first again. */
export const paletteColour = (i: number): string => {
  const all = [...CHART_PALETTE, ...CHART_PALETTE_MORE];
  const round = Math.floor(i / all.length);
  const base = colour(all[i % all.length] as ColourToken);
  if (round === 0) return base;
  const light = round / (round + 1.7); // a step that repeats none of the palette (tested)
  return normaliseColour([0, 2, 4].map((k) => { const v = parseInt(base.replace('#', () => '').slice(k, k + 2), 16); return Math.round(v + (255 - v) * light).toString(16).padStart(2, '0'); }).join('').toUpperCase());
};

/** The two panels: white with a 1 pt black line (fund overview, fund houses, distributors, analytics); light with a grey one (Asset Allocation). */
export const CHART_PANEL = {
  outlined: { fill: 'white', line: 'ink', width: 1 },
  light: { fill: 'panel', line: 'grey85', width: 0.75 },
} as const satisfies Record<string, { fill: ColourToken; line: ColourToken; width: number }>;

/** The panel under a chart: one rounded rectangle; `title` (CR-0038): the chart's title, at the top of the same object. */
export function addChartPanel(slide: PptxSlide, box: Box, style: keyof typeof CHART_PANEL, name: string, title?: string): void {
  const p = CHART_PANEL[style];
  if (title !== undefined) {
    slide.addText(xmlSafe(title), {
      ...inchBox(box), shape: SHAPE.roundRect, rectRadius: inches(PANEL_RADIUS), fill: { color: colour(p.fill) }, line: { type: 'solid', color: colour(p.line), width: p.width },
      fontFace: FONT, fontSize: typeSize('panelHeading'), bold: true, color: colour('ink'), align: 'center', valign: 'top', margin: [7.2, 7.2, 3.6, 5], objectName: name,
    });
    return;
  }
  slide.addShape(SHAPE.roundRect, { ...inchBox(box), fill: { color: colour(p.fill) }, line: { color: colour(p.line), width: p.width }, rectRadius: inches(PANEL_RADIUS), objectName: name });
}

/** Room a panel's title takes above its chart. */
export const PANEL_TITLE_H = 22;

/** CR-0038: a heading over a table or a panel: one text box, black and bold at the panel heading size. */
export const HEADING_H = 18;
export function addHeading(slide: PptxSlide, box: Box, text: string, name: string): void {
  slide.addText(xmlSafe(text), { ...inchBox(box), fontFace: FONT, fontSize: typeSize('panelHeading'), bold: true, color: colour('ink'), align: 'left', valign: 'middle', margin: [0, 0, 0, 0], objectName: name });
}

export type NativeChartSpec = {
  kind: 'bar' | 'column' | 'stacked100' | 'pie' | 'doughnut';
  /** The chart frame's object name: the post-processor finds the chart by it. */
  objectName: string;
  altText: string;
  box: Box;
  categories: readonly string[];
  /** The first category stands at the top of a bar chart, as in the list. One value per category in each series. A pie or a doughnut has one series, and its values, like a 100% stacked chart's, are shares in percent. */
  series: ReadonlyArray<{ name: string; values: readonly number[] }>;
  /** The colours fixed by name (KI-150: an asset class keeps its colour whatever stands beside it): one per slice of a pie or a doughnut, one per bar of a chart of one series (CR-0054; over `alerts`), one per series of a 100% stacked chart. The palette in order when left out. */
  partColours?: readonly string[];
  /** Categories drawn in the alert red (a breach, a loss), by index: a chart of one series. */
  alerts?: readonly number[];
  /** The number format of a bar's label; "0.00" with a percent sign when left out. */
  labelFormat?: string;
  /** Type size of the labels (fit.ts fitChart); the chart label token when left out. */
  labelSize?: number;
  /** Shares under this percent carry no label in a 100% stacked chart (2 when left out). */
  labelMinPct?: number;
  /** CR-0042: the axis of a bar chart ends past the longest bar by the width of its label. PowerPoint ends it at the bar, and prints the label on it, when the values are close. */
  headRoom?: boolean;
  /** CR-0054: a doughnut with nothing on its slices and the legend at its right, a line to a part with its share, the parts in the caller's order. */
  legendRight?: boolean;
};

/** A share from which a label stands on its slice; a smaller one's stands outside, a pie's with a line to it. A pie's label carries the name too, so it needs the wider slice. */
export const LABEL_INSIDE_PCT = { pie: 25, doughnut: 12 } as const;
const PCT_FORMAT = '0.00"%"';

type Share = { x: number; y: number; w: number; h: number };
/** CR-0054: the ring and, at its right, the legend that carries the shares; the two stand in the middle of the box together. */
const RIGHT_LEGEND = { ring: 0.9, gap: 30, key: 26, row: 1.75 } as const;
function legendRightLayout(box: Box, lines: readonly string[], size: number): { plot: Share; legend: Share } {
  const w = Math.max(...lines.map((t) => cambria.width(t, size, false))) + RIGHT_LEGEND.key;
  const h = Math.min(box.h, lines.length * size * RIGHT_LEGEND.row);
  const d = Math.min(box.h * RIGHT_LEGEND.ring, box.w - w - RIGHT_LEGEND.gap, box.w * 0.5);
  const x = (box.w - d - RIGHT_LEGEND.gap - w) / 2;
  const of = (px: number, py: number, pw: number, ph: number): Share => ({ x: share4(px / box.w), y: share4(py / box.h), w: share4(pw / box.w), h: share4(ph / box.h) });
  return { plot: of(x, (box.h - d) / 2, d, d), legend: of(x + d + RIGHT_LEGEND.gap, (box.h - h) / 2, w, h) };
}
/** A line of that legend: the part and its share, as the slide prints a percentage. */
export const legendLine = (name: string, share: number): string => `${name} - ${deckPct(share)}`;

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

type RoundPart = { name: string; share: number; fill: string };
type RoundLabel = ChartLabels['points'][number];

/**
 * CR-0038: where a pie or a doughnut stands in its box and where its labels go. The parts run from the largest to the smallest, so
 * the small ones lie side by side, and the first starts where that puts them on the right, at 3 o'clock: there their labels stand
 * one under the other, moved apart where they would touch. A share from LABEL_INSIDE_PCT up is labelled on its slice.
 * CR-0042: when a doughnut's small parts take more than half the ring, they run up to 6 o'clock, so that the ones left of it are the
 * largest of them; a label whose name does not fit beside the ring prints its share alone, and the legend names the part.
 * CR-0043: when a doughnut has more small parts than one column of labels holds, half of them stand on each side of 6 o'clock.
 */
function roundLayout(kind: 'pie' | 'doughnut', box: Box, parts: readonly RoundPart[], size: number): { start: number; plot: { x: number; y: number; w: number; h: number }; points: RoundLabel[] } {
  const inside = LABEL_INSIDE_PCT[kind];
  const small = parts.filter((p) => p.share > 0 && p.share < inside);
  // The legend on one line, or in as many equal columns as its longest name allows (PowerPoint's way, CR-0042).
  const items = parts.map((p) => cambria.width(p.name, size, false) + 18);
  const lines = items.reduce((a, w) => a + w, 0) <= box.w * 0.9 ? 1 : Math.ceil(parts.length / Math.max(1, Math.floor((box.w * 0.9) / Math.max(...items))));
  const legendH = kind === 'doughnut' ? size * 1.8 * lines + 6 : 0;
  const H = box.h - legendH;
  const R = Math.min(H * 0.86, box.w * (small.length > 0 ? 0.44 : 0.6)) / 2;
  const gap = size * 1.3;
  const split = kind === 'doughnut' && small.length > Math.floor(H / gap);
  const cx = small.length > 0 && !split ? box.w * 0.4 : box.w / 2;
  const cy = H / 2;
  const tail = small.reduce((a, p) => a + p.share, 0) * 3.6;
  const end = 90 + tail / 2;
  const before = parts.slice(0, parts.indexOf(small[Math.ceil(small.length / 2)] as RoundPart)).reduce((a, p) => a + p.share, 0) * 3.6;
  const start = small.length === 0 ? 0 : split ? Math.round((540 - before) % 360) : Math.round((kind === 'doughnut' ? Math.min(end, 180) : end) % 360);
  let at = start;
  type Out = { i: number; side: 1 | -1; y: number; natural: number };
  const outs: Out[] = [];
  const points = parts.map((p, i): RoundLabel => {
    const mid = ((at + p.share * 1.8) * Math.PI) / 180;
    at += p.share * 3.6;
    const text = deckPct(p.share);
    if (p.share === 0) return { lines: null, position: 'bestFit' };
    if (p.share >= inside) return { lines: kind === 'pie' ? [`${p.name} `, text] : [text], position: 'ctr', labelColour: labelOn(p.fill) };
    const y = cy - (R + size) * Math.cos(mid);
    outs.push({ i, side: Math.sin(mid) >= 0 ? 1 : -1, y, natural: kind === 'pie' ? y : cy - R * RING_MIDDLE * Math.cos(mid) });
    // Moved off the slice's edge, so that a pie's line to it shows.
    if (kind === 'pie') return { lines: [`${p.name} ${text}`], position: 'outEnd', offset: { x: share4(((Math.sin(mid) >= 0 ? 1 : -1) * size * 1.2) / box.w), y: 0 } };
    const right = Math.sin(mid) >= 0;
    const room = (right ? box.w - cx : cx) - R - size;
    const said = cambria.width(`${p.name} ${text}`, size, false) <= room ? `${p.name} ${text}` : text;
    const to = cx + (right ? 1 : -1) * (R + size + cambria.width(said, size, false) / 2);
    return { lines: [said], position: 'outEnd', offset: { x: share4((to - cx - R * RING_MIDDLE * Math.sin(mid)) / box.w), y: 0 } };
  });
  for (const side of [1, -1] as const) {
    const col = outs.filter((o) => o.side === side).sort((a, b) => a.y - b.y);
    const wanted = col.map((o) => o.y);
    col.forEach((o, k) => { if (k > 0) o.y = Math.max(o.y, (col[k - 1] as Out).y + gap); });
    // CR-0042: a doughnut's column too long to move as one closes up from below, so that it ends above the legend.
    const end = H - gap / 2;
    if (kind === 'doughnut' && col.length > 1 && (col[col.length - 1] as Out).y - (col[0] as Out).y > end - gap / 2) {
      for (let k = col.length - 1, limit = end; k >= 0; k--, limit -= gap) { const o = col[k] as Out; o.y = limit = Math.min(o.y, limit); }
    }
    // The column keeps its middle, inside the box.
    const drift = col.reduce((a, o, k) => a + o.y - (wanted[k] as number), 0) / Math.max(1, col.length);
    const top = Math.max(gap / 2, Math.min((col[0]?.y ?? 0) - drift, H - gap / 2 - ((col[col.length - 1]?.y ?? 0) - (col[0]?.y ?? 0))));
    const by = top - (col[0]?.y ?? 0);
    for (const o of col) {
      const p = points[o.i] as RoundLabel;
      points[o.i] = { ...p, offset: { x: p.offset?.x ?? 0, y: share4((o.y + by - o.natural) / box.h) } };
    }
  }
  return { start, plot: { x: share4((cx - R) / box.w), y: share4((cy - R) / box.h), w: share4((2 * R) / box.w), h: share4((2 * R) / box.h) }, points };
}
const HOLE = 55;
/** The middle of a doughnut's ring, as a share of its radius: a label's own place there. */
const RING_MIDDLE = /* @__PURE__ */ (() => (1 + HOLE / 100) / 2)();
const share4 = (x: number): number => Math.round(x * 10000) / 10000;

/** The text colour that reads on a fill: the deck's body colour, or white on a dark fill. */
const labelOn = (fill: string): string => (contrastRatio(fill, colour('textBody')) >= contrastRatio(fill, colour('white')) ? colour('textBody') : colour('white'));

/** CR-0042: where the value axis of a bar chart ends so that the label of its longest bar stands clear of it: the plot is what the category names leave of the box. */
function axisEnd(width: number, categories: readonly string[], values: readonly number[], size: number): number {
  const longest = Math.max(...values);
  const plot = Math.max(width * 0.4, width - Math.max(...categories.map((c) => cambria.width(c, size, false))) - 24);
  return share4(longest / (1 - (cambria.width(deckPct(longest), size, false) + 10) / plot));
}

/** Places a native chart and returns what the post-processor needs (a renderer's `charts`). Throws on an input it cannot draw truthfully. */
export function addNativeChart(slide: PptxSlide, spec: NativeChartSpec): ChartLabels | BarLabels | BarRepair {
  checkSpec(spec);
  const size = spec.labelSize ?? typeSize('chartLabel');
  const text = colour('textBody');
  const fillOf = (i: number): string => (spec.partColours?.[i] !== undefined ? normaliseColour(spec.partColours[i]) : paletteColour(i));
  if (spec.kind === 'stacked100') {
    const labels = addPercentStackedBar(slide, {
      objectName: spec.objectName, altText: spec.altText, box: spec.box, categories: spec.categories,
      series: spec.series.map((s, i) => ({ name: s.name, values: s.values, colour: fillOf(i) })),
      labelMinPct: spec.labelMinPct ?? 2, categoryLabelRotation: 0, labelDecimals: 2, textSize: size,
    });
    return { ...labels, series: labels.series.map((s, i) => ({ ...s, labelColour: labelOn(fillOf(i)) })) };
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
    if (spec.legendRight === true && spec.kind === 'doughnut') {
      const lines = cats.map((c, i) => legendLine(c, values[i] as number));
      const { plot, legend } = legendRightLayout(spec.box, lines, size);
      slide.addChart(CHART.doughnut, [{ name: (data[0] as { name: string }).name, labels: lines, values }], {
        ...common, chartColors: cats.map((_c, i) => fillOf(i)), firstSliceAng: 0, layout: plot, holeSize: HOLE, dataBorder: { pt: 0.75, color: colour('white') },
        showPercent: true, showLabel: true, showValue: false, showLegend: true, legendPos: 'r',
      });
      return {
        objectName: spec.objectName, font: FONT, sizePt: size, labelColour: text, borderColour: cats.length === 1 ? null : colour('white'),
        points: cats.map(() => ({ lines: null, position: 'bestFit' as const })), legend,
      };
    }
    // The largest first; a part keeps the colour of its place in the caller's list.
    const parts: RoundPart[] = cats.map((c, i) => ({ name: c, share: values[i] as number, fill: alert.has(i) ? colour(CHART_ALERT) : fillOf(i) })).sort((a, b) => b.share - a.share);
    const place = roundLayout(spec.kind, spec.box, parts, size);
    slide.addChart(spec.kind === 'pie' ? CHART.pie : CHART.doughnut, [{ name: (data[0] as { name: string }).name, labels: parts.map((p) => p.name), values: parts.map((p) => p.share) }], {
      ...common, chartColors: parts.map((p) => p.fill), firstSliceAng: place.start, layout: place.plot,
      dataBorder: { pt: 0.75, color: colour('white') }, showPercent: true, showLabel: true, showValue: false,
      // A pie's labels name every slice, so it needs no legend.
      showLegend: spec.kind === 'doughnut',
      ...(spec.kind === 'doughnut' ? { holeSize: HOLE } : { dataLabelPosition: 'bestFit' as const }),
    });
    // The space ends the name's line: a reader that joins a label's two lines still shows them apart.
    return {
      objectName: spec.objectName, font: FONT, sizePt: size, labelColour: text, borderColour: cats.length === 1 ? null : colour('white'),
      // CR-0042: PowerPoint draws a doughnut's lines through the first letters of a long label and leaves some out, so there are none: the label names its part and the legend has its colour.
      leaderLines: spec.kind === 'pie', points: place.points,
    };
  }
  const line = colour('grey75');
  const all = data.flatMap((s) => s.values);
  slide.addChart(CHART.bar, data, {
    ...common, barDir: spec.kind === 'bar' ? 'bar' : 'col', barGrouping: 'clustered', barGapWidthPct: 60, catAxisLabelRotate: 0,
    ...(spec.kind === 'bar' ? { catAxisOrientation: 'maxMin' as const } : {}),
    // The axis starts at 0, so a bar's length is its value (PowerPoint starts it higher when the values are close).
    ...(all.every((v) => v >= 0) ? { valAxisMinVal: 0, ...(spec.headRoom === true && spec.kind === 'bar' && all.some((v) => v > 0) ? { valAxisMaxVal: axisEnd(spec.box.w, cats, all, size) } : {}) } : {}),
    // One series: a colour per bar, so a breach is red; several: a colour per series, named by the legend.
    chartColors: data.length === 1 ? (spec.partColours ? cats.map((_c, i) => fillOf(i)) : alert.size === 0 ? [paletteColour(0)] : cats.map((_c, i) => (alert.has(i) ? colour(CHART_ALERT) : paletteColour(0)))) : data.map((_s, i) => paletteColour(i)),
    showValue: true, showLabel: false, showPercent: false, showLegend: data.length > 1,
    dataLabelFormatCode: spec.labelFormat ?? PCT_FORMAT, dataLabelPosition: 'outEnd',
    valAxisHidden: true, valAxisLabelFontFace: FONT, valAxisLabelFontSize: size, valAxisLabelColor: text, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
    catAxisLabelFontFace: FONT, catAxisLabelFontSize: size, catAxisLabelColor: text, catAxisLabelPos: 'low', catAxisLineShow: true, catAxisLineColor: line,
  });
  return { kind: 'repair', objectName: spec.objectName };
}

// ---------------------------------------------------------------------------------------------------------------
// Scatter (CR-0048)

export type NativeScatterSpec = {
  objectName: string;
  altText: string;
  box: Box;
  /** The axes' titles, their units in them. */
  x: string;
  y: string;
  /** Numbered 1, 2, 3 ... in this order: the number stands beside the point, the caller prints the names beside the chart. */
  points: ReadonlyArray<{ name: string; x: number; y: number }>;
  labelSize?: number;
};
const SCATTER = { marker: 7, pad: 2, left: 46, right: 12, top: 8, bottom: 38 } as const;

/** A round axis over the values: about five steps of 1, 2, 2.5 or 5 times a power of ten, with air at both ends. `zero`: 0 is on it. */
export function niceAxis(title: string, values: readonly number[], zero: boolean): ScatterAxis {
  const lo = Math.min(...values, ...(zero ? [0] : []));
  const hi = Math.max(...values, ...(zero ? [0] : []));
  const span = hi - lo || Math.abs(hi) || 1;
  const p = 10 ** Math.floor(Math.log10(span / 5));
  const step = share4([1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => span / s <= 6) as number);
  const from = (v: number, way: -1 | 1): number => {
    const at = (way < 0 ? Math.floor(v / step + 1e-9) : Math.ceil(v / step - 1e-9)) * step;
    return share4(v !== 0 && Math.abs(at - v) < span * 0.04 ? at + way * step : at);
  };
  const decimals = Number.isInteger(step) ? 0 : Number.isInteger(share4(step * 10)) ? 1 : 2;
  return { title, min: from(lo, -1), max: from(hi, 1), step, format: decimals === 0 ? '0' : `0.${'0'.repeat(decimals)}` };
}

type Side = 'r' | 'l' | 't' | 'b';
type Rect = { x0: number; x1: number; y0: number; y1: number };
const meet = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The side of each point its number stands on, so that no number touches a point or another number. `clashes`: numbers no side was free for. */
export function placeNumbers(at: ReadonlyArray<{ x: number; y: number }>, size: number, area: Rect): { sides: Side[]; clashes: number } {
  const r = SCATTER.marker / 2;
  const dot = at.map((p): Rect => ({ x0: p.x - r, x1: p.x + r, y0: p.y - r, y1: p.y + r }));
  const boxOf = (i: number, side: Side): Rect => {
    const p = at[i] as { x: number; y: number };
    const w = cambria.width(String(i + 1), size, false) + 2 * SCATTER.pad;
    const h = size * 1.17;
    const x0 = side === 'r' ? p.x + r : side === 'l' ? p.x - r - w : p.x - w / 2;
    const y0 = side === 't' ? p.y - r - h : side === 'b' ? p.y + r : p.y - h / 2;
    return { x0, x1: x0 + w, y0, y1: y0 + h };
  };
  const all: readonly Side[] = ['r', 't', 'b', 'l'];
  const within = (b: Rect): boolean => b.x0 >= area.x0 && b.x1 <= area.x1 && b.y0 >= area.y0 && b.y1 <= area.y1;
  const open = at.map((_p, i) => all.filter((s) => {
    const b = boxOf(i, s);
    return within(b) && dot.every((d, j) => j === i || !meet(b, d));
  }));
  // The point with the fewest free sides chooses first; a choice that leaves another none is taken back.
  const order = at.map((_p, i) => i).sort((a, b) => (open[a] as Side[]).length - (open[b] as Side[]).length || a - b);
  const chosen = new Map<number, Side>();
  let steps = 0;
  const place = (k: number): boolean => {
    if (k === order.length) return true;
    const i = order[k] as number;
    for (const s of open[i] as Side[]) {
      if (++steps > 20000) return false;
      const b = boxOf(i, s);
      if ([...chosen].some(([j, t]) => meet(b, boxOf(j, t)))) continue;
      chosen.set(i, s);
      if (place(k + 1)) return true;
      chosen.delete(i);
    }
    return false;
  };
  if (place(0)) return { sides: at.map((_p, i) => chosen.get(i) as Side), clashes: 0 };
  // No arrangement leaves every number clear: each takes the side that touches the least.
  chosen.clear();
  let clashes = 0;
  for (const i of order) {
    const hits = (s: Side): number => { const b = boxOf(i, s); return (within(b) ? 0 : 100) + dot.filter((d, j) => j !== i && meet(b, d)).length + [...chosen].filter(([j, t]) => meet(b, boxOf(j, t))).length; };
    const best = all.reduce((a, s) => (hits(s) < hits(a) ? s : a));
    if (hits(best) > 0) clashes++;
    chosen.set(i, best);
  }
  return { sides: at.map((_p, i) => chosen.get(i) as Side), clashes };
}

/** Places a native scatter of numbered points; the post-processor writes its axes and the names into its sheet. */
export function addNativeScatter(slide: PptxSlide, spec: NativeScatterSpec): ScatterChart {
  const { box, points } = spec;
  if (points.length === 0) throw new RangeError(`${spec.objectName}: nothing to draw`);
  if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new RangeError(`${spec.objectName}: a point holds a value that is no number`);
  const size = spec.labelSize ?? typeSize('chartLabel');
  const x = niceAxis(xmlSafe(spec.x), points.map((p) => p.x), false);
  const y = niceAxis(xmlSafe(spec.y), points.map((p) => p.y), true);
  // An upright title longer than three quarters of the chart breaks before its unit, on a line of its own, not where a reader happens to wrap it.
  const cut = y.title.lastIndexOf(' (');
  const twoLines = cut > 0 && cambria.width(y.title, size, false) > box.h * 0.75;
  if (twoLines) y.lines = [y.title.slice(0, cut), y.title.slice(cut + 1)];
  const L = { ...SCATTER, left: SCATTER.left + (twoLines ? 10 : 0) };
  const w = box.w - L.left - L.right;
  const h = box.h - L.top - L.bottom;
  const at = points.map((p) => ({ x: ((p.x - x.min) / (x.max - x.min)) * w, y: (1 - (p.y - y.min) / (y.max - y.min)) * h }));
  const { sides } = placeNumbers(at, size, { x0: 0, x1: w + L.right, y0: -L.top, y1: h });
  slide.addChart(CHART.scatter, [{ name: x.title, values: points.map((p) => p.x) }, { name: y.title, values: points.map((p) => p.y) }], {
    ...inchBox(box), chartColors: [paletteColour(0)], altText: xmlSafe(spec.altText), objectName: spec.objectName,
  });
  return {
    kind: 'scatter', objectName: spec.objectName, font: FONT, sizePt: size, labelColour: colour('textBody'), gridColour: colour('grey85'), axisColour: colour('grey75'),
    markerColour: paletteColour(0), markerPt: L.marker, x, y,
    plot: { x: share4(L.left / box.w), y: share4(L.top / box.h), w: share4(w / box.w), h: share4(h / box.h) },
    points: points.map((p, i) => ({ x: p.x, y: p.y, label: String(i + 1), name: `${i + 1}. ${xmlSafe(p.name)}`, position: sides[i] as Side })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// KPI strip

export type KpiStripItem = { value: string; label: string; negative?: boolean; /** CR-0052: a second line under the label, in italics (the value before a plan, what the figure covers). */ sub?: string };

/** Height 0.66 in, the gold band on top 0.06 in, 0.12 in between two tiles. */
export const KPI_STRIP_LAYOUT = { h: 47.5, band: 4.32, gap: 8.64, /** CR-0052: the height with a second line under the labels. */ hSub: 46 } as const;

/** The margins left and right of a tile's text. CR-0052: six cards with a second line have narrower margins, so that it stays one line. */
const kpiPad = (items: readonly KpiStripItem[]): number => (items.length > 5 && items.some((k) => k.sub) ? 4 : 7.2);

/**
 * CR-0065: the height a strip with second lines needs when it is `w` points wide: KPI_STRIP_LAYOUT.hSub while every label and every
 * second line stays one line, and a line of their type more for each line the fullest tile wraps to. A figure is one line.
 */
export function kpiStripNeed(items: readonly KpiStripItem[], w: number, measure: Measure): number {
  if (items.length === 0) return KPI_STRIP_LAYOUT.hSub;
  const size = typeSize('kpiLabel');
  const room = (w - KPI_STRIP_LAYOUT.gap * (items.length - 1)) / items.length - 2 * kpiPad(items) - 0.75;
  const lines = Math.max(2, ...items.map((k) => measure.lines(k.label, size, false, room) + (k.sub ? measure.lines(k.sub, size, false, room) : 0)));
  return KPI_STRIP_LAYOUT.hSub + (lines - 2) * size * 1.2;
}

/**
 * A row of KPI tiles as ONE table of one row: each figure over its label in one cell, a gold band on top, an empty cell between two.
 * No tile: nothing is drawn (CR-0065: a strip without a figure never stops a deck; a page that can have none gives its room to the rest).
 * `level` (CR-0065): for a strip made taller because a label wraps (kpiStripNeed). Every tile's text then starts where the text of the
 * fullest tile stands, so that the figures stand level; centred, the figure of a tile with fewer lines stood lower than its neighbour's.
 */
export function addKpiStrip(slide: PptxSlide, box: Box, items: readonly KpiStripItem[], name: string, everyLine = false, level = false): void {
  if (items.length === 0) return;
  // the room over a text of three lines centred in the usual height: the fullest tile of a taller strip has the same over its own
  const top = level ? 3.6 + (KPI_STRIP_LAYOUT.hSub - (typeSize('kpiValue') + 2 * typeSize('kpiLabel')) * 1.2 - 7.2) / 2 : 3.6;
  const { gap, band } = KPI_STRIP_LAYOUT;
  const none = { type: 'none' as const, pt: 0, color: colour('white') };
  const side = { type: 'solid' as const, pt: 0.75, color: colour('grey85') };
  // `everyLine` (CR-0042 and CR-0043; every slide with a strip): the empty cell carries its neighbours' lines, for PowerPoint draws the edge two cells share as the last one written has it.
  const gapLine = everyLine ? side : none;
  const w = (box.w - gap * (items.length - 1)) / items.length;
  const pad = kpiPad(items);
  const cells: PptxTableCell[] = [];
  const colW: number[] = [];
  items.forEach((k, i) => {
    if (i > 0) { cells.push({ text: '', options: { border: [none, gapLine, none, gapLine], margin: [0, 0, 0, 0], fontSize: typeSize('kpiLabel') } }); colW.push(inches(gap)); }
    cells.push({
      text: [
        { text: xmlSafe(k.value), options: { bold: true, fontSize: typeSize('kpiValue'), color: colour(k.negative === true ? 'negative' : 'ink'), breakLine: true } },
        { text: xmlSafe(k.label), options: { fontSize: typeSize('kpiLabel'), color: colour('textSub'), ...(k.sub ? { breakLine: true } : {}) } },
        ...(k.sub ? [{ text: xmlSafe(k.sub), options: { fontSize: typeSize('kpiLabel'), italic: true, color: colour('textSub') } }] : []),
      ],
      options: { fill: { color: colour('cream') }, align: 'left', valign: level ? 'top' : 'middle', margin: [top, pad, 3.6, pad], border: [{ type: 'solid', pt: band, color: colour('gold') }, side, side, side] },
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
