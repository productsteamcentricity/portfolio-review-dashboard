// Checks of a native 100% stacked column chart (app/src/exports/pptx/stacked-bar.ts) read back from its XML, shared by
// tests/exports/pptx/stacked-bar.test.ts and the AC-20 acceptance test: the schema's element order (PowerPoint offers to
// repair a chart part whose children are out of order) and the chart against what it was asked to draw. Each check
// returns its faults as lines; an empty list is a pass.

import { chartDetail, parseXml, type ChartDetail, type XmlNode } from './slide-inventory.ts';
import type { Chart } from './slide-inventory.ts';

/**
 * The child sequences of ECMA-376 Part 1, dml-chart.xsd (5th edition), for the elements a bar chart part holds. A name
 * in REPEATS may occur more than once in a row; every other name at most once. Children not listed for an element are
 * faults. CT_DLbls and CT_DLbl hold either c:delete or the group that follows it (CHOICE_AFTER_DELETE), never both.
 */
export const SCHEMA_ORDER: Readonly<Record<string, readonly string[]>> = {
  'c:chartSpace': ['c:date1904', 'c:lang', 'c:roundedCorners', 'mc:AlternateContent', 'c:style', 'c:clrMapOvr', 'c:pivotSource', 'c:protection', 'c:chart', 'c:spPr', 'c:txPr', 'c:externalData', 'c:printSettings', 'c:userShapes', 'c:extLst'],
  'c:chart': ['c:title', 'c:autoTitleDeleted', 'c:pivotFmts', 'c:view3D', 'c:floor', 'c:sideWall', 'c:backWall', 'c:plotArea', 'c:legend', 'c:plotVisOnly', 'c:dispBlanksAs', 'c:showDLblsOverMax', 'c:extLst'],
  'c:plotArea': ['c:layout', 'c:barChart', 'c:scatterChart', 'c:catAx', 'c:valAx', 'c:dTable', 'c:spPr', 'c:extLst'],
  'c:barChart': ['c:barDir', 'c:grouping', 'c:varyColors', 'c:ser', 'c:dLbls', 'c:gapWidth', 'c:overlap', 'c:serLines', 'c:axId', 'c:extLst'],
  'c:ser': ['c:idx', 'c:order', 'c:tx', 'c:spPr', 'c:invertIfNegative', 'c:pictureOptions', 'c:dPt', 'c:dLbls', 'c:trendline', 'c:errBars', 'c:cat', 'c:val', 'c:shape', 'c:extLst'],
  // CR-0048: CT_ScatterChart; CT_ScatterSer is SCATTER_SER, for a series has one name in both charts.
  'c:scatterChart': ['c:scatterStyle', 'c:varyColors', 'c:ser', 'c:dLbls', 'c:axId', 'c:extLst'],
  'c:marker': ['c:symbol', 'c:size', 'c:spPr', 'c:extLst'],
  'c:dLbls': ['c:dLbl', 'c:delete', 'c:numFmt', 'c:spPr', 'c:txPr', 'c:dLblPos', 'c:showLegendKey', 'c:showVal', 'c:showCatName', 'c:showSerName', 'c:showPercent', 'c:showBubbleSize', 'c:separator', 'c:showLeaderLines', 'c:leaderLines', 'c:extLst'],
  'c:dLbl': ['c:idx', 'c:delete', 'c:layout', 'c:tx', 'c:numFmt', 'c:spPr', 'c:txPr', 'c:dLblPos', 'c:showLegendKey', 'c:showVal', 'c:showCatName', 'c:showSerName', 'c:showPercent', 'c:showBubbleSize', 'c:separator', 'c:extLst'],
  'c:catAx': ['c:axId', 'c:scaling', 'c:delete', 'c:axPos', 'c:majorGridlines', 'c:minorGridlines', 'c:title', 'c:numFmt', 'c:majorTickMark', 'c:minorTickMark', 'c:tickLblPos', 'c:spPr', 'c:txPr', 'c:crossAx', 'c:crosses', 'c:crossesAt', 'c:auto', 'c:lblAlgn', 'c:lblOffset', 'c:tickLblSkip', 'c:tickMarkSkip', 'c:noMultiLvlLbl', 'c:extLst'],
  'c:valAx': ['c:axId', 'c:scaling', 'c:delete', 'c:axPos', 'c:majorGridlines', 'c:minorGridlines', 'c:title', 'c:numFmt', 'c:majorTickMark', 'c:minorTickMark', 'c:tickLblPos', 'c:spPr', 'c:txPr', 'c:crossAx', 'c:crosses', 'c:crossesAt', 'c:crossBetween', 'c:majorUnit', 'c:minorUnit', 'c:dispUnits', 'c:extLst'],
  'c:scaling': ['c:logBase', 'c:orientation', 'c:max', 'c:min', 'c:extLst'],
  'c:legend': ['c:legendPos', 'c:legendEntry', 'c:layout', 'c:overlay', 'c:spPr', 'c:txPr', 'c:extLst'],
  'c:strRef': ['c:f', 'c:strCache', 'c:extLst'],
  'c:numRef': ['c:f', 'c:numCache', 'c:extLst'],
  'c:multiLvlStrRef': ['c:f', 'c:multiLvlStrCache', 'c:extLst'],
  'c:strCache': ['c:ptCount', 'c:pt', 'c:extLst'],
  'c:numCache': ['c:formatCode', 'c:ptCount', 'c:pt', 'c:extLst'],
  'c:multiLvlStrCache': ['c:ptCount', 'c:lvl', 'c:extLst'],
  'c:externalData': ['c:autoUpdate'],
};
const SCATTER_SER: readonly string[] = ['c:idx', 'c:order', 'c:tx', 'c:spPr', 'c:marker', 'c:dPt', 'c:dLbls', 'c:trendline', 'c:errBars', 'c:xVal', 'c:yVal', 'c:smooth', 'c:extLst'];
const REPEATS = new Set(['c:ser', 'c:dLbl', 'c:dPt', 'c:trendline', 'c:serLines', 'c:axId', 'c:legendEntry', 'c:pt', 'c:lvl', 'c:catAx', 'c:valAx', 'c:barChart']);
const CHOICE_AFTER_DELETE: Readonly<Record<string, number>> = { 'c:dLbls': 1, 'c:dLbl': 1 };

/** Children out of the schema's order, repeated where the schema allows one, unknown, or a delete beside its group. */
export function orderFaults(chartXml: string): string[] {
  const out: string[] = [];
  const walk = (n: XmlNode, at: string): void => {
    const seq = n.name === 'c:ser' && at.includes('c:scatterChart') ? SCATTER_SER : SCHEMA_ORDER[n.name];
    if (seq) {
      let last = -1;
      let prev = '';
      for (const c of n.children) {
        const i = seq.indexOf(c.name);
        if (i < 0) out.push(`${at}: <${c.name}> is not a child of <${n.name}>`);
        else if (i < last) out.push(`${at}: <${c.name}> after <${prev}>`);
        else if (i === last && !REPEATS.has(c.name)) out.push(`${at}: <${c.name}> twice`);
        if (i >= 0) { last = i; prev = c.name; }
      }
      const del = CHOICE_AFTER_DELETE[n.name];
      if (del !== undefined && n.children.some((c) => c.name === 'c:delete')) {
        const group = n.children.filter((c) => seq.indexOf(c.name) > del && c.name !== 'c:extLst');
        if (group.length) out.push(`${at}: <c:delete> beside ${group.map((c) => `<${c.name}>`).join(' ')}`);
      }
    }
    if (n.name === 'c:barChart' || n.name === 'c:scatterChart') {
      const ids = n.children.filter((c) => c.name === 'c:axId').length;
      if (ids !== 2) out.push(`${at}: ${ids} <c:axId>, the schema takes exactly 2`);
    }
    n.children.forEach((c, k) => walk(c, `${at}/${c.name}[${k}]`));
  };
  const root = parseXml(chartXml);
  walk(root, root.name);
  return out;
}

export type BarWant = {
  categories: readonly string[];
  /** In series order; colour 'RRGGBB'; labels per point (the text, or null for a deleted label). */
  series: ReadonlyArray<{ name: string; colour: string; values: readonly number[]; labels: ReadonlyArray<string | null> }>;
  face: string;
  labelSize: number;
  legendSize: number;
  axisSize: number;
  textColour: string;
  axisLineColour: string;
  categoryRotation: number;
};

/** The chart against what it was asked to draw (a native 100% stacked column chart with its own workbook). */
export function barChartFaults(c: Chart, w: BarWant, d: ChartDetail = chartDetail(c.xml)): string[] {
  const f: string[] = [];
  const eq = (what: string, got: unknown, want: unknown): void => {
    if (JSON.stringify(got) !== JSON.stringify(want)) f.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  };
  eq('type', c.type, 'barChart');
  eq('barDir', d.bar?.dir, 'col');
  eq('grouping', d.bar?.grouping, 'percentStacked');
  eq('overlap', d.bar?.overlap, 100);
  eq('axis ids', d.bar?.axIds, [d.catAxis?.id, d.valAxis?.id]);
  eq('value axis min, max, format', [d.valAxis?.min, d.valAxis?.max, d.valAxis?.numFmt], [0, 1, '0%']);
  eq('gridlines', c.gridlines, false);
  eq('category rotation', d.catAxis?.rotation ?? 0, w.categoryRotation);
  for (const [k, a] of [['category axis', d.catAxis], ['value axis', d.valAxis]] as const) {
    eq(`${k} text`, [a?.size, a?.font, a?.colour, a?.deleted], [w.axisSize, w.face, w.textColour, false]);
    eq(`${k} line`, a?.line?.colour, w.axisLineColour);
  }
  eq('legend', c.legend, { position: 'b', size: w.legendSize, font: w.face });
  if (!c.embedding) f.push('no embedded workbook');
  eq('series count', d.series.length, w.series.length);
  w.series.forEach((s, i) => {
    const got = d.series[i];
    if (!got) return;
    eq(`series ${i} name`, got.name, s.name);
    eq(`series ${i} colour`, got.colour, s.colour);
    eq(`series ${i} categories`, got.categories, w.categories);
    eq(`series ${i} values`, got.values, s.values);
    eq(`series ${i} label defaults`, [got.defaults.size, got.defaults.font, got.defaults.colour, got.defaults.position], [w.labelSize, w.face, w.textColour, 'ctr']);
    eq(`series ${i} label points`, got.labels.map((l) => l.idx), s.labels.map((_l, k) => k));
    s.labels.forEach((want, k) => {
      const l = got.labels.find((x) => x.idx === k);
      if (!l) return;
      if (want === null) eq(`series ${i} point ${k} label`, l.deleted, true);
      else eq(`series ${i} point ${k} label`, [l.deleted, l.text, l.position, l.size, l.font, l.colour], [false, want, 'ctr', w.labelSize, w.face, w.textColour]);
    });
  });
  return f;
}
