// Post-processing of the deck PptxGenJS writes (D-039, chart labels; architecture §15), with the JSZip it bundles:
//   1. pie labels: each slice gets its own data label, the view-model's text as rich text on two lines, the
//      category and then its percent ('Equity' / '59.3%'), in a text body that never wraps (PowerPoint caps a pie
//      label's width and broke a one-line label inside a word, 'Commodi / ty 3.9%'); or a deleted label for a slice
//      under 2.00% and for the one slice of a one-slice pie (PptxGenJS cannot suppress the label of one data point);
//      the series outline and the label defaults take the deck's tokens instead of the library's (#F9F9F9, Arial
//      18 pt), and a one-slice pie has no outline (its 360-degree slice would show a radius at 12 o'clock);
//   1b. 100% stacked column labels (W-117a0, stacked-bar.ts): per series and point the app's one-line text or a deleted
//      label, at the deck's tokens, in the schema's element order; the axis id PptxGenJS adds beyond the two a bar chart
//      allows is dropped; in the bar chart's embedded workbook a 0 is written as 0 (not an empty cell) and the table range
//      loses its stray apostrophe;
//   2. structure: one paragraph properties element per paragraph, one paragraph per table cell, unique shape ids
//      per slide, and no content type for a part that does not exist (PptxGenJS repeats paragraph properties
//      between runs, splits a cell's runs into paragraphs, numbers tables apart from the other shapes and names a
//      slide master per slide);
//   3. determinism: docProps/core.xml created and modified, and every zip entry, at the export's clock; chart parts
//      and their workbooks numbered from 1 (PptxGenJS counts charts across every deck of the page); the embedded
//      chart workbooks zipped again the same way; so two builds of the same view-model and clock are byte-identical;
//   4. file properties: docProps/app.xml lists the deck font (Cambria) as the one font used (appFontsUsed).
// The parts are edited as text, using only the namespace prefixes the library already declares. Every replacement is
// a function, never a replacement string: String.prototype.replace expands $&, $', $` and $$ in a string, and a label
// read from the file may hold them (M1.4 fix round 2, N14).

import type { JSZipInstance, JSZipObject, JSZipStatic } from './pptxgen-types.ts';
import { FONT } from './chrome.ts';
import { MODE_LABEL } from '../../views/observations-vm.ts';
import type { ObservationMode } from '../../model/observation.ts';

export type LabelPosition = 'bestFit' | 'outEnd' | 'ctr';

/** The labels of one pie chart, found on its slide by the chart's object name. */
export type ChartLabels = {
  objectName: string;
  font: string;
  sizePt: number;
  /** 'RRGGBB'. */
  labelColour: string;
  /** Slice outline colour, 'RRGGBB'; null for no outline on the slices or the series (a pie of one slice). */
  borderColour: string | null;
  /**
   * One per slice, in slice order: the lines of its label (the category, then its percent), each written as a run
   * with a line break between them, or null for no label.
   */
  points: Array<{ lines: readonly string[] | null; position: LabelPosition; /** The label's own colour on its slice; absent, the chart's. */ labelColour?: string; /** CR-0038: how far the label is moved from its place, as shares of the chart's width and height. */ offset?: { x: number; y: number } }>;
  /** CR-0035: a line from a label outside the pie to its slice; absent, none. */
  leaderLines?: boolean;
  /** CR-0054: where the legend stands, as shares of the chart; absent, where the reader puts it. */
  legend?: { x: number; y: number; w: number; h: number };
};

/**
 * The labels of one 100% stacked column chart (stacked-bar.ts), found on its slide by the chart's object name: per
 * series (in series order) and per point (in category order) the label's one line of text, or null for no label.
 */
export type BarLabels = {
  kind: 'bar';
  objectName: string;
  font: string;
  sizePt: number;
  /** 'RRGGBB'. */
  labelColour: string;
  /** The number format a label reset in PowerPoint takes (the value is a percent number: 59.3 is 59.3%). */
  formatCode: string;
  /** `labelColour`: the series' own, where the deck's text colour does not read on its fill; absent, the chart's. */
  series: ReadonlyArray<{ points: ReadonlyArray<string | null>; labelColour?: string }>;
};

/** CR-0035: a clustered bar or column chart (native-chart.ts): its labels stay as PptxGenJS writes them; its part and workbook are repaired. */
export type BarRepair = { kind: 'repair'; objectName: string; /** CR-0048: the values never break over two lines, which a reader does in a low chart. */ oneLine?: true };

/** CR-0043: labels of single points moved off a line or a neighbour (C-04): per series and per point, where the label stands beside its point
 * and how far it is moved from there, as shares of the chart's width and height; null leaves the label where the chart puts it. */
export type MovedLabel = { position?: 't' | 'b'; offset?: { x: number; y: number } };
export type PointLabels = { kind: 'points'; objectName: string; series: ReadonlyArray<ReadonlyArray<MovedLabel | null>> };

/** CR-0048: a scatter of one series (native-objects.ts addNativeScatter). PptxGenJS writes its axes with elements the schema does not allow
 * there, so the chart is written here as a whole; the embedded sheet gets the points' names in a third column. */
export type ScatterAxis = { title: string; /** The title's lines, where it is longer than its axis; the same words. */ lines?: readonly string[]; min: number; max: number; step: number; format: string };
export type ScatterChart = {
  kind: 'scatter'; objectName: string; font: string; sizePt: number;
  /** 'RRGGBB'. */
  labelColour: string; gridColour: string; axisColour: string; markerColour: string; markerPt: number;
  x: ScatterAxis; y: ScatterAxis;
  /** The inner plot area, as shares of the chart. */
  plot: { x: number; y: number; w: number; h: number };
  /** `label`: the text beside the point; `name`: what the point is, in the sheet an analyst edits. */
  points: ReadonlyArray<{ x: number; y: number; label: string; name: string; position: 'r' | 'l' | 't' | 'b' }>;
};

/** The name ending of a KPI strip (native-chart.ts, blocks): the one table whose cells keep their two paragraphs. */
export const KPI_STRIP = 'kpi strip';
/** CR-0043: the tables whose cells keep their lines too: Portfolio Actions (a holding over its product, a proposed fund to a line),
 * the AI Analyst's (a fund over its plans, a holding over its action) and the laggards (a fund over why it is a contributor too, CR-0072). */
export const LINED_TABLES: readonly string[] = ['C-27 table', 'C-40 table', 'C-24 laggards table'];

export type PostprocessSpec = {
  now: string;
  charts: ReadonlyArray<ChartLabels | BarLabels | BarRepair | PointLabels | ScatterChart>;
  /**
   * W-109b (D7, the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the review mode
   * the deck was made in. Written into docProps/core.xml as `cp:category`, the screen's own label (MODE_LABEL), and nowhere
   * else: no slide text, no audit entry, no manifest row. Left out, the file names no mode. Named `reviewMode` because
   * frame-build's `mode` is preview or final.
   */
  reviewMode?: ObservationMode;
};

/**
 * Text that XML 1.0 can carry: control characters other than tab, line feed and carriage return, lone surrogates
 * and U+FFFE/U+FFFF are dropped (a label read from an uploaded file could hold one, and PowerPoint would then
 * repair the file). PptxGenJS escapes the markup characters itself.
 */
export function xmlSafe(s: string): string {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, () => '');
}

const XML_ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export function xmlEscape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => XML_ESCAPES[c] as string);
}

const PPR = /<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/g;
const PPR_LEAD = /^\s*<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/;

/** Keeps only the leading paragraph properties of each paragraph (DrawingML allows one, first). */
export function oneParagraphProperties(xml: string): string {
  return xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (_all, inner: string) => {
    const lead = PPR_LEAD.exec(inner);
    const head = lead ? lead[0] : '';
    return `<a:p>${head}${inner.slice(head.length).replace(PPR, () => '')}</a:p>`;
  });
}

/**
 * Joins the paragraphs of each table cell into one: the first one's properties, every run, the last end mark. A KPI strip keeps
 * its cells' two paragraphs (the figure, then its label), and the tables of LINED_TABLES their lines.
 */
export function oneParagraphPerCell(xml: string): string {
  const strip = new RegExp(`<p:cNvPr\\b[^>]*\\bname="(?:[^"]*${KPI_STRIP}|${LINED_TABLES.join('|')})"`);
  return xml.split(/(<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>)/).map((part) => (strip.test(part) && part.startsWith('<p:graphicFrame>') ? part : joinCells(part))).join('');
}

function joinCells(xml: string): string {
  return xml.replace(/(<a:tc>\s*<a:txBody>)([\s\S]*?)(<\/a:txBody>)/g, (all, open: string, body: string, close: string) => {
    const paras = body.match(/<a:p>[\s\S]*?<\/a:p>/g);
    if (!paras || paras.length < 2) return all;
    const prefix = body.slice(0, body.indexOf('<a:p>'));
    const lead = PPR_LEAD.exec((paras[0] as string).slice(5));
    const runs = paras.flatMap((p) => p.match(/<a:r>[\s\S]*?<\/a:r>/g) ?? []);
    const end = /<a:endParaRPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:endParaRPr>)/.exec(paras[paras.length - 1] as string);
    return `${open}${prefix}<a:p>${lead ? lead[0] : ''}${runs.join('')}${end ? end[0] : ''}</a:p>${close}`;
  });
}

/** Numbers the shapes of a slide 1, 2, 3 ... in the order they appear (the shape tree's group is 1). */
export function uniqueShapeIds(xml: string): string {
  let id = 0;
  return xml.replace(/<p:cNvPr id="\d+"/g, () => `<p:cNvPr id="${++id}"`);
}

/** The chart part each named chart frame of a slide points to. */
export function chartTargets(slideXml: string, relsXml: string, slidePath: string): Map<string, string> {
  const rels = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*?\bId="([^"]+)"[^>]*?\bTarget="([^"]+)"/g)) rels.set(m[1] as string, m[2] as string);
  const dir = slidePath.slice(0, slidePath.lastIndexOf('/'));
  const out = new Map<string, string>();
  for (const frame of slideXml.match(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g) ?? []) {
    const name = /<p:cNvPr\b[^>]*?\bname="([^"]*)"/.exec(frame);
    const rid = /<c:chart\b[^>]*?\br:id="([^"]+)"/.exec(frame);
    if (!name || !rid) continue;
    const target = rels.get(rid[1] as string);
    if (!target) throw new Error(`${slidePath}: chart relationship ${rid[1]} not found`);
    out.set(name[1] as string, resolvePart(dir, target));
  }
  return out;
}

function resolvePart(dir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = dir.split('/');
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

const SHOW_FLAGS = '<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="1"/><c:showSerName val="0"/>'
  + '<c:showPercent val="1"/><c:showBubbleSize val="0"/>';
/** A label's text body: never wrapped, so each line keeps its words whole (the Office acceptance of 27 Oct 2026). */
export const LABEL_BODY = '<a:bodyPr wrap="none"/>';
/** The separator of category and percent is a new line, so a label reset in PowerPoint reads as the slide does. */
export const LABEL_SEPARATOR = '<c:separator>\n</c:separator>';
/** No outline, on the slices and the series of a one-slice pie. */
export const NO_LINE = '<a:ln><a:noFill/></a:ln>';

function runProps(spec: Pick<ChartLabels, 'sizePt' | 'labelColour' | 'font'>, tag: 'a:rPr' | 'a:defRPr'): string {
  const lang = tag === 'a:rPr' ? ' lang="en-US"' : '';
  return `<${tag}${lang} sz="${Math.round(spec.sizePt * 100)}" b="0" i="0" u="none" strike="noStrike">`
    + `<a:solidFill><a:srgbClr val="${spec.labelColour}"/></a:solidFill><a:latin typeface="${xmlEscape(spec.font)}"/></${tag}>`;
}

/** The data labels of a pie series: one per slice, then the series defaults. A doughnut's (`ring`) name no position: PowerPoint allows none. */
/** The line from a label moved off its slice to the slice. */
const leaderLine = (ink: string): string => `<c:leaderLines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="${ink}"/></a:solidFill></a:ln></c:spPr></c:leaderLines>`;

export function pieLabelsXml(spec: ChartLabels, ring = false): string {
  const noFill = `<c:spPr><a:noFill/>${NO_LINE}</c:spPr>`;
  const fmt = '<c:numFmt formatCode="0.0%" sourceLinked="0"/>';
  const rPr = runProps(spec, 'a:rPr');
  const at = (pos: string): string => (ring ? '' : `<c:dLblPos val="${pos}"/>`);
  const points = spec.points.map((p, idx) => {
    if (p.lines === null || p.lines.length === 0) return `<c:dLbl><c:idx val="${idx}"/><c:delete val="1"/></c:dLbl>`;
    const own = p.labelColour === undefined ? rPr : runProps({ ...spec, labelColour: p.labelColour }, 'a:rPr');
    const runs = p.lines.map((line) => `<a:r>${own}<a:t>${xmlEscape(line)}</a:t></a:r>`).join(`<a:br>${own}</a:br>`);
    const moved = p.offset === undefined ? '' : `<c:layout><c:manualLayout><c:x val="${p.offset.x}"/><c:y val="${p.offset.y}"/></c:manualLayout></c:layout>`;
    return `<c:dLbl><c:idx val="${idx}"/>${moved}<c:tx><c:rich>${LABEL_BODY}<a:lstStyle/><a:p>${runs}</a:p></c:rich></c:tx>${fmt}${noFill}`
      + `${at(p.position)}${SHOW_FLAGS}${LABEL_SEPARATOR}</c:dLbl>`;
  });
  return `<c:dLbls>${points.join('')}${fmt}${noFill}`
    + `<c:txPr>${LABEL_BODY}<a:lstStyle/><a:p><a:pPr>${runProps(spec, 'a:defRPr')}</a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`
    + `${at('bestFit')}${SHOW_FLAGS}${LABEL_SEPARATOR}<c:showLeaderLines val="${spec.leaderLines ? 1 : 0}"/>${spec.leaderLines ? leaderLine(spec.labelColour) : ''}</c:dLbls>`;
}

const LINE = /<a:ln\b[^>]*?(?:\/>|>[\s\S]*?<\/a:ln>)/g;

/** CR-0054: the legend's own place (CT_Legend: c:legendPos, c:legendEntry, c:layout, c:overlay). */
function placeLegend(chartXml: string, name: string, at: { x: number; y: number; w: number; h: number }): string {
  const pos = /<c:legendPos val="[a-z]+"\/>(?:\s*<c:layout\s*\/>)?/g;
  if ((chartXml.match(pos) ?? []).length !== 1) throw new Error(`${name}: not one legend`);
  return chartXml.replace(pos, () => '<c:legendPos val="r"/><c:layout><c:manualLayout><c:xMode val="edge"/><c:yMode val="edge"/>'
    + `<c:x val="${at.x}"/><c:y val="${at.y}"/><c:w val="${at.w}"/><c:h val="${at.h}"/></c:manualLayout></c:layout>`);
}

/** Rewrites the labels and the outlines of a one-series pie or doughnut chart part. */
export function rewritePieLabels(chartXml: string, spec: ChartLabels): string {
  if ((chartXml.match(/<c:ser>/g) ?? []).length !== 1 || !/<c:(?:pie|doughnut)Chart>/.test(chartXml)) {
    throw new Error(`${spec.objectName}: not a one-series pie chart`);
  }
  const cat = /<c:cat>[\s\S]*?<c:ptCount val="(\d+)"\/>/.exec(chartXml);
  if (!cat || Number(cat[1]) !== spec.points.length) {
    throw new Error(`${spec.objectName}: ${cat ? cat[1] : 'no'} categories for ${spec.points.length} labels`);
  }
  const labels = chartXml.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g) ?? [];
  if (labels.length !== 1) throw new Error(`${spec.objectName}: expected one data label block, found ${labels.length}`);
  // A function, not the block as a replacement string: a label holding $& or $' would otherwise splice the old block
  // or the rest of the part into the new one (N14).
  const block = pieLabelsXml(spec, chartXml.includes('<c:doughnutChart>'));
  let xml = chartXml.replace(labels[0] as string, () => block);
  if (spec.legend) xml = placeLegend(xml, spec.objectName, spec.legend);
  if (spec.borderColour === null) {
    // No outline: every line of the series and of its data points (all before the data labels) is no line.
    const serStart = xml.indexOf('<c:ser>');
    const lblStart = xml.indexOf('<c:dLbls>', serStart);
    const head = xml.slice(serStart, lblStart).replace(LINE, () => NO_LINE);
    return xml.slice(0, serStart) + head + xml.slice(lblStart);
  }
  // The series-level outline (under the per-slice ones): the deck's slice outline colour.
  const txEnd = xml.indexOf('</c:tx>', xml.indexOf('<c:ser>'));
  const spStart = xml.indexOf('<c:spPr>', txEnd);
  const spEnd = xml.indexOf('</c:spPr>', spStart);
  const firstPoint = xml.indexOf('<c:dPt>', txEnd);
  if (txEnd > 0 && spStart > 0 && spEnd > spStart && (firstPoint < 0 || spStart < firstPoint)) {
    const border = spec.borderColour;
    const sp = xml.slice(spStart, spEnd).replace(/(<a:ln\b[^>]*>\s*<a:solidFill>\s*<a:srgbClr val=")[0-9A-Fa-f]{6}/, (_all, open: string) => `${open}${border}`);
    xml = xml.slice(0, spStart) + sp + xml.slice(spEnd);
  }
  return xml;
}

// ---------------------------------------------------------------------------------------------------------------
// 100% stacked column charts (stacked-bar.ts). PowerPoint refuses (offers to repair) a chart part whose children are
// out of the order of the ECMA-376 schema (Part 1, dml-chart.xsd), so the blocks below are written in that order:
//   c:dLbls (CT_DLbls):  c:dLbl*, then c:numFmt, c:spPr, c:txPr, c:dLblPos, c:showLegendKey, c:showVal, c:showCatName,
//                        c:showSerName, c:showPercent, c:showBubbleSize (c:separator, c:showLeaderLines not written);
//   c:dLbl (CT_DLbl):    c:idx, then c:delete alone, or c:tx, c:numFmt, c:spPr, c:dLblPos, c:showLegendKey, c:showVal,
//                        c:showCatName, c:showSerName, c:showPercent, c:showBubbleSize;
//   c:ser (CT_BarSer, as PptxGenJS writes it): c:idx, c:order, c:tx, c:spPr, c:invertIfNegative, c:dLbls, c:cat, c:val;
//   c:barChart (CT_BarChart): c:barDir, c:grouping, c:varyColors, c:ser*, c:dLbls, c:gapWidth, c:overlap, c:axId x 2.
// Only "ctr", "inEnd" and "inBase" are label positions of a stacked bar; "ctr" is used. PptxGenJS writes a third
// c:axId (its series-axis id, with no c:serAx) in every 2-D bar chart, one more than CT_BarChart allows: it is dropped.
// tests/exports/pptx/stacked-bar.test.ts asserts these orders on the written part.

/** The label position of every segment of a stacked bar: the centre of its segment. */
export const BAR_LABEL_POSITION = 'ctr';
const BAR_SHOW_FLAGS = '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/>'
  + '<c:showPercent val="0"/><c:showBubbleSize val="0"/>';

/** The data labels of one series of a stacked bar: one per point (its text, or deleted), then the series defaults. */
export function barLabelsXml(spec: BarLabels, seriesIndex: number): string {
  const series = spec.series[seriesIndex];
  if (!series) throw new Error(`${spec.objectName}: no labels for series ${seriesIndex}`);
  const fmt = `<c:numFmt formatCode="${xmlEscape(spec.formatCode)}" sourceLinked="0"/>`;
  const noFill = `<c:spPr><a:noFill/>${NO_LINE}</c:spPr>`;
  const own = series.labelColour === undefined ? spec : { ...spec, labelColour: series.labelColour };
  const rPr = runProps(own, 'a:rPr');
  const points = series.points.map((text, idx) => {
    if (text === null || text === '') return `<c:dLbl><c:idx val="${idx}"/><c:delete val="1"/></c:dLbl>`;
    return `<c:dLbl><c:idx val="${idx}"/><c:tx><c:rich>${LABEL_BODY}<a:lstStyle/><a:p><a:r>${rPr}<a:t>${xmlEscape(text)}</a:t></a:r></a:p></c:rich></c:tx>`
      + `${fmt}${noFill}<c:dLblPos val="${BAR_LABEL_POSITION}"/>${BAR_SHOW_FLAGS}</c:dLbl>`;
  });
  return `<c:dLbls>${points.join('')}${barLabelDefaults(own)}</c:dLbls>`;
}

/** The group part of a c:dLbls block (no c:dLbl): format, no fill, the token font, centred, values shown. */
function barLabelDefaults(spec: BarLabels): string {
  return `<c:numFmt formatCode="${xmlEscape(spec.formatCode)}" sourceLinked="0"/><c:spPr><a:noFill/>${NO_LINE}</c:spPr>`
    + `<c:txPr>${LABEL_BODY}<a:lstStyle/><a:p><a:pPr>${runProps(spec, 'a:defRPr')}</a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`
    + `<c:dLblPos val="${BAR_LABEL_POSITION}"/>${BAR_SHOW_FLAGS}`;
}

/**
 * Rewrites the data labels of a 100% stacked column chart part: each series' labels per point (the app's text or a
 * deleted label) and the chart-level label defaults, at the deck's tokens; drops the axis ids that name no axis.
 * Refuses a part that is not exactly one c:barChart with grouping percentStacked, barDir col and overlap 100, or whose
 * series and points do not match the labels.
 */
export function rewriteBarLabels(chartXml: string, spec: BarLabels): string {
  const types = chartXml.match(/<c:[A-Za-z0-9]+Chart>/g) ?? [];
  if (types.length !== 1 || types[0] !== '<c:barChart>') throw new Error(`${spec.objectName}: not one bar chart (${types.join(' ') || 'none'})`);
  const start = chartXml.indexOf('<c:barChart>');
  const end = chartXml.indexOf('</c:barChart>');
  const body = chartXml.slice(start, end);
  if (!/<c:grouping val="percentStacked"\/>/.test(body)) throw new Error(`${spec.objectName}: the bar chart is not 100% stacked`);
  if (!/<c:barDir val="col"\/>/.test(body)) throw new Error(`${spec.objectName}: the bars are not columns`);
  if (!/<c:overlap val="100"\/>/.test(body)) throw new Error(`${spec.objectName}: the segments do not overlap fully`);
  const sers = body.match(/<c:ser>[\s\S]*?<\/c:ser>/g) ?? [];
  if (sers.length !== spec.series.length) throw new Error(`${spec.objectName}: ${sers.length} series for ${spec.series.length} label sets`);
  let k = 0;
  const out = body.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (ser) => {
    const i = k++;
    const want = (spec.series[i] as BarLabels['series'][number]).points.length;
    const val = /<c:val>[\s\S]*?<c:ptCount val="(\d+)"\/>/.exec(ser);
    if (!val || Number(val[1]) !== want) throw new Error(`${spec.objectName}: series ${i} has ${val ? val[1] : 'no'} points for ${want} labels`);
    const blocks = ser.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g) ?? [];
    if (blocks.length !== 1) throw new Error(`${spec.objectName}: series ${i} has ${blocks.length} data label blocks`);
    // A function, not a replacement string (N14): a label may hold $& or $'.
    const block = barLabelsXml(spec, i);
    return ser.replace(blocks[0] as string, () => block);
  });
  // The chart-level block sits after the last series (CT_BarChart); it takes the same defaults.
  const lastSer = out.lastIndexOf('</c:ser>') + '</c:ser>'.length;
  const tail = out.slice(lastSer).replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, () => `<c:dLbls>${barLabelDefaults(spec)}</c:dLbls>`);
  return dropStrayAxes(chartXml.slice(0, start) + out.slice(0, lastSer) + tail + chartXml.slice(end));
}

/** CR-0043: gives single points of a chart part their own label place; the label's text, number format and font stay the series' own. */
export function movePointLabels(chartXml: string, spec: PointLabels): string {
  let k = 0;
  const out = chartXml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (ser) => {
    const points = spec.series[k++];
    const block = /<c:dLbls>([\s\S]*?)<\/c:dLbls>/.exec(ser);
    const count = /<c:val>[\s\S]*?<c:ptCount val="(\d+)"\/>/.exec(ser);
    if (!points || !block || !count || Number(count[1]) !== points.length) throw new Error(`${spec.objectName}: the labels do not match series ${k}`);
    const own = (block[1] as string).replace(/<c:showLeaderLines[^>]*\/>/, () => '');
    const moved = points.map((p, idx) => {
      if (p === null) return '';
      const layout = p.offset ? `<c:layout><c:manualLayout><c:x val="${p.offset.x}"/><c:y val="${p.offset.y}"/></c:manualLayout></c:layout>` : '';
      const rest = p.position === undefined ? own : own.replace(/<c:dLblPos val="[^"]*"\/>/, () => '').replace('<c:showLegendKey', () => `<c:dLblPos val="${p.position}"/><c:showLegendKey`);
      return `<c:dLbl><c:idx val="${idx}"/>${layout}${rest}</c:dLbl>`;
    });
    return ser.replace('<c:dLbls>', () => `<c:dLbls>${moved.join('')}`);
  });
  if (k !== spec.series.length) throw new Error(`${spec.objectName}: ${k} series for ${spec.series.length} label sets`);
  return out;
}

/** Puts the data points of a bar series before its labels, their place in CT_BarSer (PptxGenJS writes them after). */
export function pointsBeforeLabels(chartXml: string): string {
  return chartXml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (ser) => {
    const points = (ser.match(/<c:dPt>[\s\S]*?<\/c:dPt>/g) ?? []).join('');
    const at = ser.indexOf('<c:dLbls>');
    return points === '' || at < 0 ? ser : ser.slice(0, at) + points + ser.slice(at).replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, () => '');
  });
}

/** CR-0038: every category's label is drawn: PowerPoint leaves some out on its own when it finds the axis crowded. The element's place in CT_CatAx is before c:noMultiLvlLbl. A label with no turn of its own is pinned level, for PowerPoint turns the labels of a crowded axis too. */
export function everyCategoryLabel(chartXml: string): string {
  return chartXml.replace(/<c:catAx>[\s\S]*?<\/c:catAx>/g, (axis) => {
    const ax = axis.replace(/<a:bodyPr\/>/g, () => '<a:bodyPr rot="0" vert="horz"/>');
    return ax.includes('<c:tickLblSkip') ? ax : ax.replace(/<c:noMultiLvlLbl\b/, () => '<c:tickLblSkip val="1"/><c:noMultiLvlLbl');
  });
}

/** CR-0048: the value labels of a chart part on one line each. */
export function labelsOnOneLine(chartXml: string): string {
  return chartXml.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g, (block) => block.replace(/<a:bodyPr\/>/g, () => LABEL_BODY));
}

/** Drops the axis ids of a bar chart part that name no axis: PptxGenJS writes a third in every 2-D bar chart, one more than CT_BarChart allows. */
export function dropStrayAxes(chartXml: string): string {
  const axes = new Set([...chartXml.matchAll(/<c:(?:catAx|valAx|dateAx|serAx)>\s*<c:axId val="(\d+)"\/>/g)].map((m) => m[1] as string));
  return chartXml.replace(/<c:barChart>[\s\S]*?<\/c:barChart>/g, (body) => body.replace(/<c:axId val="(\d+)"\/>/g, (all, id: string) => (axes.has(id) ? all : '')));
}

/**
 * The embedded workbook of a bar chart: PptxGenJS writes a value of 0 as an empty number cell (`values[i] || ""`), so
 * "Edit Data" would show a blank where the chart's cache holds 0; the cell gets its 0. Applied to bar charts' workbooks
 * only (the pies' workbooks stay as they are).
 */
export function zeroCells(sheetXml: string): string {
  return sheetXml.replace(/<c r="([A-Z]+\d+)"><v><\/v><\/c>/g, (_all, ref: string) => `<c r="${ref}"><v>0</v></c>`);
}

/** PptxGenJS closes the embedded table's range with a stray apostrophe (ref="A1:D3'"): the range without it. */
export function tableRef(tableXml: string): string {
  return tableXml.replace(/(\bref="[A-Z]+\d+:[A-Z]+\d+)'"/, (_all, head: string) => `${head}"`);
}

const SCATTER_SHEET = { x: 'A', y: 'B', name: 'C' } as const;

/** CR-0048: the chart part of a scatter, its c:chart written in the schema's order (CT_ScatterChart, CT_ScatterSer, CT_ValAx). */
export function scatterChartXml(chartXml: string, s: ScatterChart): string {
  const start = chartXml.indexOf('<c:chart>');
  const end = chartXml.indexOf('</c:chart>');
  if (start < 0 || end < start || (chartXml.match(/<c:scatterChart>/g) ?? []).length !== 1) throw new Error(`${s.objectName}: not one scatter chart`);
  const n = s.points.length;
  const drawn = /<c:yVal>[\s\S]*?<c:ptCount val="(\d+)"\/>/.exec(chartXml);
  if (!drawn || Number(drawn[1]) !== n) throw new Error(`${s.objectName}: ${drawn ? drawn[1] : 'no'} points for ${n} labels`);
  const own = { sizePt: s.sizePt, labelColour: s.labelColour, font: s.font };
  const body = '<a:bodyPr wrap="none" lIns="19050" tIns="0" rIns="19050" bIns="0"/>';
  const text = `<c:txPr><a:bodyPr rot="0" vert="horz"/><a:lstStyle/><a:p><a:pPr>${runProps(own, 'a:defRPr')}</a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
  const line = (rgb: string, w: number): string => `<c:spPr><a:ln w="${w}"><a:solidFill><a:srgbClr val="${rgb}"/></a:solidFill></a:ln></c:spPr>`;
  const none = `<c:spPr><a:noFill/>${NO_LINE}</c:spPr>`;
  const flags = (value: 0 | 1): string => `<c:showLegendKey val="0"/><c:showVal val="${value}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>`;
  const labels = s.points.map((p, i) => `<c:dLbl><c:idx val="${i}"/><c:tx><c:rich>${body}<a:lstStyle/><a:p><a:r>${runProps(own, 'a:rPr')}<a:t>${xmlEscape(p.label)}</a:t></a:r></a:p></c:rich></c:tx>${none}<c:dLblPos val="${p.position}"/>${flags(1)}</c:dLbl>`);
  const ref = (col: string, format: string, vs: readonly number[]): string => `<c:numRef><c:f>Sheet1!$${col}$2:$${col}$${n + 1}</c:f><c:numCache><c:formatCode>${format}</c:formatCode><c:ptCount val="${n}"/>${vs.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache></c:numRef>`;
  const axis = (id: number, cross: number, a: ScatterAxis, pos: 'b' | 'l', crosses: string): string => `<c:valAx><c:axId val="${id}"/><c:scaling><c:orientation val="minMax"/><c:max val="${a.max}"/><c:min val="${a.min}"/></c:scaling><c:delete val="0"/><c:axPos val="${pos}"/>`
    + `<c:majorGridlines>${line(s.gridColour, 6350)}</c:majorGridlines>`
    + `<c:title><c:tx><c:rich><a:bodyPr rot="${pos === 'l' ? -5400000 : 0}" vert="horz"/><a:lstStyle/>${(a.lines ?? [a.title]).map((t) => `<a:p><a:r>${runProps(own, 'a:rPr')}<a:t>${xmlEscape(t)}</a:t></a:r></a:p>`).join('')}</c:rich></c:tx><c:overlay val="0"/></c:title>`
    + `<c:numFmt formatCode="${xmlEscape(a.format)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${line(s.axisColour, 9525)}${text}`
    + `<c:crossAx val="${cross}"/><c:crosses val="${crosses}"/><c:crossBetween val="midCat"/><c:majorUnit val="${a.step}"/></c:valAx>`;
  const chart = '<c:chart><c:autoTitleDeleted val="1"/><c:plotArea>'
    + `<c:layout><c:manualLayout><c:layoutTarget val="inner"/><c:xMode val="edge"/><c:yMode val="edge"/><c:x val="${s.plot.x}"/><c:y val="${s.plot.y}"/><c:w val="${s.plot.w}"/><c:h val="${s.plot.h}"/></c:manualLayout></c:layout>`
    + '<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/>'
    + `<c:tx><c:strRef><c:f>Sheet1!$${SCATTER_SHEET.y}$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${xmlEscape(s.y.title)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`
    + `<c:spPr>${'<a:ln w="19050"><a:noFill/></a:ln>'}</c:spPr><c:marker><c:symbol val="circle"/><c:size val="${s.markerPt}"/><c:spPr><a:solidFill><a:srgbClr val="${s.markerColour}"/></a:solidFill>${NO_LINE}</c:spPr></c:marker>`
    + `<c:dLbls>${labels.join('')}${none}${text}<c:dLblPos val="r"/>${flags(1)}</c:dLbls>`
    + `<c:xVal>${ref(SCATTER_SHEET.x, 'General', s.points.map((p) => p.x))}</c:xVal><c:yVal>${ref(SCATTER_SHEET.y, 'General', s.points.map((p) => p.y))}</c:yVal><c:smooth val="0"/></c:ser>`
    + `<c:axId val="1001"/><c:axId val="1002"/></c:scatterChart>${axis(1001, 1002, s.x, 'b', 'autoZero')}${axis(1002, 1001, s.y, 'l', 'min')}<c:spPr><a:noFill/>${NO_LINE}</c:spPr></c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>`;
  return chartXml.slice(0, start) + chart + chartXml.slice(end);
}

/** CR-0048: the sheet and the table of a scatter's workbook: the x value, the y value and the name of each point, a row each. */
export function scatterSheet(sheetXml: string, tableXml: string, s: ScatterChart): { sheet: string; table: string } {
  const heads = [s.x.title, s.y.title, 'Point'];
  const ref = `A1:C${s.points.length + 1}`;
  const words = (at: string, t: string): string => `<c r="${at}" t="inlineStr"><is><t>${xmlEscape(t)}</t></is></c>`;
  const rows = s.points.map((p, i) => `<row r="${i + 2}"><c r="A${i + 2}"><v>${p.x}</v></c><c r="B${i + 2}"><v>${p.y}</v></c>${words(`C${i + 2}`, p.name)}</row>`);
  const data = `<sheetData><row r="1">${heads.map((h, i) => words(`${'ABC'[i]}1`, h)).join('')}</row>${rows.join('')}</sheetData>`;
  return {
    sheet: sheetXml.replace(/<sheetData>[\s\S]*?<\/sheetData>/, () => data).replace(/<dimension\b[^>]*\/>/, () => `<dimension ref="${ref}"/>`),
    table: tableXml.replace(/\bref="[^"]*"/, () => `ref="${ref}"`)
      .replace(/<tableColumns\b[\s\S]*?<\/tableColumns>/, () => `<tableColumns count="3">${heads.map((h, i) => `<tableColumn id="${i + 1}" name="${xmlEscape(h)}"/>`).join('')}</tableColumns>`),
  };
}

/** ISO date-time to the W3CDTF form of Office files, without fractions of a second. */
export function w3cdtf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new RangeError(`not a date: ${iso}`);
  return d.toISOString().replace(/\.\d{3}Z$/, () => 'Z');
}

/**
 * W-109b (D7): the deck's file property naming the review mode: `<cp:category>label</cp:category>`, replacing the element when
 * the part has one (once, attributes dropped) and else added before `</cp:coreProperties>`. The core properties schema
 * (ECMA-376 Part 2, OPC, opc-coreProperties.xsd: CT_CoreProperties is an xsd:all, each element at most once, in any order)
 * leaves the element's place free. The `cp:` prefix is the one the part already declares. A part with no root close is left as it is.
 */
export function setCoreCategory(coreXml: string, label: string): string {
  const element = `<cp:category>${xmlEscape(xmlSafe(label))}</cp:category>`;
  const existing = /<cp:category\b[^>]*?(?:\/>|>[^<]*<\/cp:category>)/;
  if (existing.test(coreXml)) return coreXml.replace(existing, () => element);
  if (!coreXml.includes('</cp:coreProperties>')) return coreXml;
  return coreXml.replace('</cp:coreProperties>', () => `${element}</cp:coreProperties>`);
}

export function setCoreDates(coreXml: string, iso: string): string {
  const when = w3cdtf(iso);
  return coreXml
    .replace(/(<dcterms:created\b[^>]*>)[^<]*(<\/dcterms:created>)/, (_all, open: string, close: string) => `${open}${when}${close}`)
    .replace(/(<dcterms:modified\b[^>]*>)[^<]*(<\/dcterms:modified>)/, (_all, open: string, close: string) => `${open}${when}${close}`);
}

/**
 * docProps/app.xml names the deck's one typeface as the fonts used (AC-20, deck-design-system.md §2.2 "Cambria
 * throughout"): PptxGenJS lists Arial and Calibri, which no run, theme or chart of the deck uses. The "Fonts Used" group
 * of the heading pairs becomes one entry, its count 1, and the titles-of-parts vector shrinks by as many entries, so the
 * counts of the heading pairs still sum to the vector's size. Nothing else changes; a part of another shape (no "Fonts
 * Used" group, counts that do not add up) is left as it is. PowerPoint writes this part again when it saves.
 */
export function appFontsUsed(appXml: string, font: string): string {
  const pairsM = /(<HeadingPairs>\s*<vt:vector size=")(\d+)("[^>]*>)([\s\S]*?)(<\/vt:vector>\s*<\/HeadingPairs>)/.exec(appXml);
  const titlesM = /(<TitlesOfParts>\s*<vt:vector size=")(\d+)("[^>]*>)([\s\S]*?)(<\/vt:vector>\s*<\/TitlesOfParts>)/.exec(appXml);
  if (!pairsM || !titlesM) return appXml;
  const pairs = [...(pairsM[4] as string).matchAll(/<vt:variant>\s*<vt:lpstr>([^<]*)<\/vt:lpstr>\s*<\/vt:variant>\s*<vt:variant>\s*<vt:i4>(\d+)<\/vt:i4>\s*<\/vt:variant>/g)]
    .map((m) => ({ name: m[1] as string, n: Number(m[2]), at: m.index, text: m[0] }));
  const titles = [...(titlesM[4] as string).matchAll(/<vt:lpstr>[^<]*<\/vt:lpstr>/g)];
  const total = pairs.reduce((s, p) => s + p.n, 0);
  if (pairs.length * 2 !== Number(pairsM[2]) || total !== Number(titlesM[2]) || titles.length !== total) return appXml;
  const k = pairs.findIndex((p) => p.name === 'Fonts Used');
  if (k < 0 || (pairs[k] as { n: number }).n < 1) return appXml;
  const fonts = pairs[k] as (typeof pairs)[number];
  const from = pairs.slice(0, k).reduce((s, p) => s + p.n, 0);
  const first = titles[from] as RegExpExecArray;
  const last = titles[from + fonts.n - 1] as RegExpExecArray;
  const body = titlesM[4] as string;
  const newTitles = body.slice(0, first.index) + `<vt:lpstr>${xmlEscape(font)}</vt:lpstr>` + body.slice(last.index + last[0].length);
  const pairsBody = pairsM[4] as string;
  const newPairs = pairsBody.slice(0, fonts.at) + fonts.text.replace(/<vt:i4>\d+<\/vt:i4>/, () => '<vt:i4>1</vt:i4>') + pairsBody.slice(fonts.at + fonts.text.length);
  const titlesBlock = `${titlesM[1]}${total - fonts.n + 1}${titlesM[3]}${newTitles}${titlesM[5]}`;
  const pairsBlock = `${pairsM[1]}${pairsM[2]}${pairsM[3]}${newPairs}${pairsM[5]}`;
  return appXml.replace(titlesM[0], () => titlesBlock).replace(pairsM[0], () => pairsBlock);
}

/** The relationship part of a part: ppt/charts/chart1.xml has ppt/charts/_rels/chart1.xml.rels. */
export function relsPartOf(part: string): string {
  return part.replace(/([^/]+)$/, (_all, base: string) => `_rels/${base}.rels`);
}

const num = (part: string): number => Number(/(\d+)\.[a-z]+$/.exec(part)?.[1] ?? NaN);

/**
 * New names for the chart parts, their relationship parts and their embedded workbooks: 1, 2, 3 ... in creation
 * order. PptxGenJS numbers charts with a counter shared by every presentation it makes in the page, so the second
 * export of a session would otherwise name its charts 3 and 4.
 */
export function chartRenames(names: readonly string[], chartRels: ReadonlyMap<string, string>): Map<string, string> {
  const renames = new Map<string, string>();
  const charts = names.filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b));
  charts.forEach((part, i) => {
    const k = i + 1;
    renames.set(part, `ppt/charts/chart${k}.xml`);
    const rels = relsPartOf(part);
    if (names.includes(rels)) renames.set(rels, `ppt/charts/_rels/chart${k}.xml.rels`);
    const workbook = chartRels.get(part);
    if (workbook && /^ppt\/embeddings\/[^/]+\.xlsx$/.test(workbook)) renames.set(workbook, `ppt/embeddings/Microsoft_Excel_Worksheet${k}.xlsx`);
  });
  for (const [from, to] of [...renames]) if (from === to) renames.delete(from);
  return renames;
}

const basename = (p: string): string => p.slice(p.lastIndexOf('/') + 1);

/** Rewrites the targets of a relationship part and the part names of [Content_Types].xml after renames. */
export function renameReferences(partName: string, xml: string, renames: ReadonlyMap<string, string>): string {
  if (partName === '[Content_Types].xml') {
    return xml.replace(/(\bPartName=")\/([^"]+)"/g, (all, head: string, p: string) => (renames.has(p) ? `${head}/${renames.get(p)}"` : all));
  }
  const source = partName.replace(/_rels\/([^/]*)\.rels$/, (_all, base: string) => base);
  const dir = source.includes('/') ? source.slice(0, source.lastIndexOf('/')) : '';
  return xml.replace(/(\bTarget=")([^"]+)"/g, (all, head: string, target: string) => {
    if (/^[a-z]+:/i.test(target)) return all;
    const to = renames.get(resolvePart(dir, target));
    return to ? `${head}${target.slice(0, target.length - basename(target).length)}${basename(to)}"` : all;
  });
}

/**
 * Drops the content-type overrides of parts the package does not hold: PptxGenJS names a slide master for every
 * slide although it writes only the first.
 */
export function dropMissingOverrides(contentTypesXml: string, parts: readonly string[]): string {
  return contentTypesXml.replace(/\s*<Override\b[^>]*?\bPartName="\/([^"]+)"[^>]*\/>/g, (all, p: string) => (parts.includes(p) ? all : ''));
}

/** Zips the files of `zip` again, in their order, without folder entries, every entry dated `date`. */
async function rezip(
  JSZip: JSZipStatic, zip: JSZipInstance, date: Date, replaced: ReadonlyMap<string, string | Uint8Array>,
  renames: ReadonlyMap<string, string> = new Map(),
): Promise<Uint8Array> {
  const out = new JSZip();
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    let data = replaced.get(name) ?? (await entry.async('uint8array'));
    if (renames.size && (name === '[Content_Types].xml' || name.endsWith('.rels'))) {
      data = renameReferences(name, typeof data === 'string' ? data : await entry.async('string'), renames);
    }
    out.file(renames.get(name) ?? name, data, { date, createFolders: false, binary: typeof data !== 'string' });
  }
  return out.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

function entry(zip: JSZipInstance, name: string): JSZipObject {
  const e = zip.file(name);
  if (!e) throw new Error(`part ${name} missing`);
  return e;
}

export async function postprocessDeck(bytes: Uint8Array, spec: PostprocessSpec, JSZip: JSZipStatic): Promise<Uint8Array> {
  const date = new Date(w3cdtf(spec.now));
  const zip = await JSZip.loadAsync(bytes);
  const replaced = new Map<string, string | Uint8Array>();
  const byName = new Map(spec.charts.map((c) => [c.objectName, c]));
  const done = new Set<string>();
  const barParts = new Set<string>();
  const scatters = new Map<string, ScatterChart>();

  for (const name of Object.keys(zip.files)) {
    const m = /^ppt\/slides\/(slide\d+\.xml)$/.exec(name);
    if (!m) continue;
    const slideXml = await entry(zip, name).async('string');
    const rels = zip.file(`ppt/slides/_rels/${m[1]}.rels`);
    if (rels) {
      const targets = chartTargets(slideXml, await rels.async('string'), name);
      for (const [objectName, part] of targets) {
        const labels = byName.get(objectName);
        if (!labels) continue;
        const chart = zip.file(part);
        if (!chart) throw new Error(`${objectName}: chart part ${part} missing`);
        const xml = await chart.async('string');
        if ('kind' in labels && labels.kind === 'bar') {
          replaced.set(part, everyCategoryLabel(rewriteBarLabels(xml, labels)));
          barParts.add(part);
        } else if ('kind' in labels && labels.kind === 'repair') {
          const whole = everyCategoryLabel(pointsBeforeLabels(dropStrayAxes(xml)));
          replaced.set(part, labels.oneLine ? labelsOnOneLine(whole) : whole);
          barParts.add(part);
        } else if ('kind' in labels && labels.kind === 'scatter') {
          replaced.set(part, scatterChartXml(xml, labels));
          scatters.set(part, labels);
        } else if ('kind' in labels && labels.kind === 'points') replaced.set(part, movePointLabels(xml, labels));
        else replaced.set(part, rewritePieLabels(xml, labels as ChartLabels));
        done.add(objectName);
      }
    }
    replaced.set(name, uniqueShapeIds(oneParagraphPerCell(oneParagraphProperties(slideXml))));
  }
  const missing = spec.charts.filter((c) => !done.has(c.objectName)).map((c) => c.objectName);
  if (missing.length) throw new Error(`charts not found in the deck: ${missing.join(', ')}`);

  const core = zip.file('docProps/core.xml');
  if (core) {
    const dated = setCoreDates(await core.async('string'), spec.now);
    // W-109b (D7): a caller that names no mode writes no property; a mode no label is known for is refused.
    const label = spec.reviewMode === undefined ? null : MODE_LABEL[spec.reviewMode];
    if (spec.reviewMode !== undefined && typeof label !== 'string') throw new Error(`the review mode must be 'RO' or 'RB', not ${JSON.stringify(spec.reviewMode) ?? String(spec.reviewMode)}`);
    replaced.set('docProps/core.xml', label === null ? dated : setCoreCategory(dated, label));
  }
  const app = zip.file('docProps/app.xml');
  if (app) replaced.set('docProps/app.xml', appFontsUsed(await app.async('string'), FONT));

  const names = Object.keys(zip.files).filter((k) => !(zip.files[k] as JSZipObject).dir);
  const chartWorkbooks = new Map<string, string>();
  for (const name of names) {
    if (!/^ppt\/charts\/chart\d+\.xml$/.test(name)) continue;
    const rels = zip.file(relsPartOf(name));
    if (!rels) continue;
    const target = /\bTarget="([^"]+\.xlsx)"/.exec(await rels.async('string'));
    if (target) chartWorkbooks.set(name, resolvePart('ppt/charts', target[1] as string));
  }
  for (const name of names) {
    if (!/^ppt\/embeddings\/[^/]+\.xlsx$/.test(name)) continue;
    const inner = await JSZip.loadAsync(await entry(zip, name).async('uint8array'));
    const innerCore = inner.file('docProps/core.xml');
    const innerReplaced = new Map<string, string>();
    if (innerCore) innerReplaced.set('docProps/core.xml', setCoreDates(await innerCore.async('string'), spec.now));
    if ([...barParts].some((part) => chartWorkbooks.get(part) === name)) {
      const sheet = inner.file('xl/worksheets/sheet1.xml');
      if (sheet) innerReplaced.set('xl/worksheets/sheet1.xml', zeroCells(await sheet.async('string')));
      const table = inner.file('xl/tables/table1.xml');
      if (table) innerReplaced.set('xl/tables/table1.xml', tableRef(await table.async('string')));
    }
    const scatter = [...scatters].find(([part]) => chartWorkbooks.get(part) === name)?.[1];
    if (scatter) {
      const made = scatterSheet(await entry(inner, 'xl/worksheets/sheet1.xml').async('string'), await entry(inner, 'xl/tables/table1.xml').async('string'), scatter);
      innerReplaced.set('xl/worksheets/sheet1.xml', made.sheet);
      innerReplaced.set('xl/tables/table1.xml', made.table);
    }
    replaced.set(name, await rezip(JSZip, inner, date, innerReplaced));
  }
  const types = zip.file('[Content_Types].xml');
  if (types) replaced.set('[Content_Types].xml', dropMissingOverrides(await types.async('string'), names));
  return rezip(JSZip, zip, date, replaced, chartRenames(names, chartWorkbooks));
}
