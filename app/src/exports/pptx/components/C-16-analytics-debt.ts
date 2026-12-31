// C-16 analytics-debt (CR-0038, laid out again by CR-0054; parity rows E-58, DA-16, BR-6.3): the debt look-through of ONE scope on ONE
// slide. Left: the largest issuer types (the source's sectors of the debt) as bars, and the credit ratings as a native doughnut with its
// legend at the right, a line to a category with its share. Right: the average duration and yield, and the twenty largest issuers.
// Section 4 (views/lookthrough.ts debtVM) is the source of every figure; nothing here computes a value.
// The ratings are the house rating map's groups, as section 4's "Rating groups" lists them, in the order of credit quality, each in its
// own colour (views/credit-colours.ts). The issuers and the issuer types under 2% are listed by name, from the same view-model
// (LtTable.foldedRows), so neither list has a fold. The credit buckets, the ratings one by one and the line in default are on the screen
// and in the workbook, not on the slide. Included only when the scope has a debt look-through.
//
// Issuer shares are the view-model's (each issuer over the whole debt looked through): the top-30 rescaling of KI-039 is not applied.
// The table has no rating: the look-through gives a scheme's issuers and its ratings in two lists that nothing joins.

import type { DebtVM, LtRow, LtTable } from '../../../views/lookthrough-vm.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { CATCH_ALL_SECTORS } from '../../../engine/lookthrough/figures.ts';
import { UNMAPPED_GROUP } from '../../../engine/lookthrough/ratings.ts';
import { colourToken } from '../../../views/colours.ts';
import { CREDIT_ORDER, creditColour } from '../../../views/credit-colours.ts';
import { chromeSlide, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { deckFootnote, plainFigure, plainNote, proposedTitle, staleSentence, uploadSentence } from '../deck-notes.ts';
import { addChartPanel, addHeading, addKpiStrip, addNativeChart, HEADING_H, KPI_STRIP_LAYOUT } from '../native-objects.ts';
import { fitChart } from '../fit.ts';
import { SUM_TOLERANCE } from '../stacked-bar.ts';
import type { Box } from '../units.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { vmUploadItems } from '../../upload-marks.ts';
import { ANALYTICS_LAYOUT, basisSentence, chartName, shareOf, topTable, TOP_LINES, type AnalyticsResult, type PostVariant } from './C-15-analytics-equity.ts';

export const C16_ID = 'C-16';
export const C16_TITLE = 'Debt Analytics';
/** The most issuer types in the chart. */
export const TOP_TYPES = 10;

/** The words of a rating group on the slide, where the view-model's own are a key. */
const GROUP_WORDS: Readonly<Record<string, string>> = { UNRATED: 'Unrated', [UNMAPPED_GROUP]: 'Other ratings' };

const n = (s: string): string => `${C16_ID} ${s}`;
export const C16_NAMES = { kpis: n('kpi strip'), typesLabel: n('types label'), typesPanel: n('types panel'), typesChart: n('types chart'), label: n('ratings label'), panel: n('ratings panel'), chart: n('ratings chart'), table: n('issuers table') } as const;

/** Title, footnote, preview marker, two headings. */
export const C16_LAYOUT = {
  textBoxBudget: 5, chartLabel: 11, typesLabel: 10,
  /** The types' share of the left half's height; the ratings take the rest. */
  typesShare: 0.48,
  layering: [
    { under: 'C-16 types panel', over: ['C-16 types chart', 'C-16 types chart proposed'], contained: true },
    { under: 'C-16 ratings panel', over: ['C-16 ratings chart', 'C-16 ratings chart proposed'], contained: true },
  ],
} as const;

/** Whether the slide exists: debt looked through above 0 with a rating or issuer line (deck-picker-vm.ts tests the same facts
 * on the engine's result). */
export function c16Included(vm: DebtVM | null | undefined): boolean {
  return !!vm && vm.exposure.value.kind === 'value' && vm.exposure.value.v > 0 && (vm.ratingGroups.rows.length > 0 || vm.issuers.rows.length > 0);
}

export type C16Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; post?: PostVariant };

/** The lines of a series by name, the largest first: the view-model's own and the ones its fold took. */
const byName = (t: LtTable): LtRow[] => {
  const value = (r: LtRow): number => shareOf(r) ?? Number.NEGATIVE_INFINITY;
  return [...t.rows.filter((r) => r.kind === 'component'), ...t.foldedRows].filter((r) => value(r) > 0).sort((a, b) => value(b) - value(a));
};
export const topIssuers = (vm: Pick<DebtVM, 'issuers'>): LtRow[] => byName(vm.issuers).slice(0, TOP_LINES);

/** The largest issuer types. The source's catch-all headings are no type: never ranked (the owner's ruling of 4 Dec 2026), they stand last. */
export function topTypes(vm: Pick<DebtVM, 'sectors'>): { rows: LtRow[]; catchAll: string[] } {
  const all = byName(vm.sectors).filter((r) => (shareOf(r) as number) >= 0.005);
  const last = all.filter((r) => CATCH_ALL_SECTORS.includes(r.label));
  return { rows: [...all.filter((r) => !last.includes(r)).slice(0, TOP_TYPES - last.length), ...last], catchAll: last.map((r) => r.label) };
}

/** The rating groups in the fixed order of the colour map; no part that prints as 0.00%. */
export function ratingRows(vm: Pick<DebtVM, 'ratingGroups'>): LtRow[] {
  const at = (r: LtRow): number => { const i = CREDIT_ORDER.indexOf(r.label); return i < 0 ? CREDIT_ORDER.length : i; };
  return vm.ratingGroups.rows.filter((r) => Math.abs(shareOf(r) ?? 0) >= 0.005).sort((a, b) => at(a) - at(b));
}

/** The shares are the screen's, each rounded on its own: where they do not add up to 100.00%, the footnote says so. */
function roundingSentence(rows: readonly LtRow[]): string | null {
  const sum = rows.reduce((a, r) => a + Number((shareOf(r) ?? 0).toFixed(2)), 0).toFixed(2);
  return rows.length === 0 || sum === '100.00' ? null : `The rating shares are rounded one by one and add up to ${sum}%.`;
}

/** The date of the yield and the duration, from the view-model's date line. */
const averagesDate = (asOn: string): string => { const m = / as on (\d{1,2} \w{3} \d{4})$/.exec(asOn.trim().replace(/\.$/, () => '')); return m ? ` as on ${m[1] as string}` : ''; };

export function renderC16(pptx: PptxPresentation, source: DebtVM, opts: C16Options): AnalyticsResult {
  if (!c16Included(source)) throw new Error('C-16: the scope has no debt look-through');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = ANALYTICS_LAYOUT;
  const ratings = ratingRows(vm);
  const types = topTypes(vm);
  const issuers = topIssuers(vm);
  // The base file gives a bond held directly no issuer type and no rating: it is in the issuers alone, and each heading says so.
  const apart = issuers.length > 0 && vm.directBonds !== null;
  const base = apart ? '% of debt, direct bonds left out' : '% of debt';
  const averages = [vm.modifiedDuration.figure, vm.ytm.figure];
  const printed = [...averages, ...types.rows.map((r) => r.pct), ...ratings.map((r) => r.pct), ...issuers.map((r) => r.pct)];
  const why = new Set(printed.filter((f) => plainFigure(f) !== f.display.text).flatMap((f) => f.notes));
  const hybrid = /hybrid fund/.test(vm.ytm.text) || /hybrid fund/.test(vm.modifiedDuration.text);
  // Never "pure": the sentence stands beside one that counts hybrid funds.
  const covers = (vm.ytm.text === vm.modifiedDuration.text ? vm.ytm.text : `${vm.ytm.text} (yield) and ${vm.modifiedDuration.text} (duration)`).replace(/\bpure debt fund/g, () => 'debt fund');
  const foot = deckFootnote([
    ...(opts.post?.lead ?? []),
    averages.every((f) => plainFigure(f) !== f.display.text) ? null : `YTM and duration${averagesDate(vm.asOn)}, weighted by debt value, from ${covers}${hybrid ? '; the debt of hybrid funds is included' : '; no other debt is in these averages'}.`,
    basisSentence(vm, 'debt', ', and the source gives no date for it'),
    vm.arbitrage?.note ? 'The yield and duration count the cash of arbitrage funds; the rating and issuer percentages do not.' : null, // CR-0076
    vm.arbitrage?.asHeld ?? null,
    issuers.length > 0 ? vm.directBonds : null, // CR-0040; with why the charts leave them out (CR-0068)
    types.catchAll.length > 0 ? `${types.catchAll.map((x) => `"${x}"`).join(' and ')} ${types.catchAll.length === 1 ? 'is a heading' : 'are headings'} of the source.` : null,
    roundingSentence(ratings),
    uploadSentence(vmUploadItems(vm.contributors), ['holding', 'holdings']),
    ...vm.notes.filter((x) => why.has(x.id)).map((x) => plainNote(x.text)),
    vm.coverage.outside,
    staleSentence(printed),
  ], measure);
  const slide = chromeSlide(pptx, { title: opts.post?.title ?? C16_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const figures: AnalyticsResult['figures'] = [];
  const put = (table: string, rows: ReadonlyArray<{ pct: LtRow['pct'] }>): void => rows.forEach((r, i) => figures.push({ key: r.pct.key, page: 1, table, row: i + 1, text: plainFigure(r.pct) }));
  const charts: AnalyticsResult['charts'] = [];
  const room = L.bottom - L.top - (types.rows.length > 0 && ratings.length > 0 ? L.gap : 0);
  const headH = HEADING_H + L.headingGap;
  let y: number = L.top;
  const chartBox = (share: number, heading: string, names: readonly [string, string]): Box => {
    addHeading(slide, { x: L.left.x, y, w: L.left.w, h: HEADING_H }, heading, names[0]);
    const panel: Box = { x: L.left.x, y: y + headH, w: L.left.w, h: room * share - headH };
    addChartPanel(slide, panel, 'outlined', names[1]);
    y = panel.y + panel.h + L.gap;
    return { x: panel.x + 6, y: panel.y + 4, w: panel.w - 12, h: panel.h - 8 };
  };
  if (types.rows.length > 0) {
    const box = chartBox(ratings.length > 0 ? C16_LAYOUT.typesShare : 1, `Top Issuer Types (${base})`, [C16_NAMES.typesLabel, C16_NAMES.typesPanel]);
    const categories = types.rows.map((r) => r.label);
    charts.push(addNativeChart(slide, {
      kind: 'bar', objectName: chartName(C16_NAMES.typesChart, opts.post), altText: 'Bar chart of the largest issuer types of the debt, in percent', box, categories, series: [{ name: '% of debt', values: types.rows.map((r) => shareOf(r) as number) }],
      // no larger, so that a few long names are not broken over two lines
      labelSize: Math.min(C16_LAYOUT.typesLabel, fitChart({ direction: 'bar', categories, dataLabels: types.rows.map((r) => plainFigure(r.pct)) }, box, measure).labelSize), headRoom: true,
    }));
    put('types', types.rows);
  }
  if (ratings.length > 0) {
    const box = chartBox(types.rows.length > 0 ? 1 - C16_LAYOUT.typesShare : 1, `Credit Rating Distribution (${base})`, [C16_NAMES.label, C16_NAMES.panel]);
    const values = ratings.map((r) => shareOf(r) as number);
    const categories = ratings.map((r) => GROUP_WORDS[r.label] ?? r.label);
    // A line below zero (a hedge, net current assets) is no part of a ring: bars then, which show it.
    const ring = values.every((v) => v >= 0) && Math.abs(values.reduce((a, v) => a + v, 0) - 100) <= SUM_TOLERANCE;
    charts.push(addNativeChart(slide, {
      kind: ring ? 'doughnut' : 'bar', objectName: chartName(C16_NAMES.chart, opts.post), altText: 'Chart of the debt by credit rating, in percent', box, categories, series: [{ name: '% of debt', values }],
      partColours: ratings.map((r) => creditColour(r.label) ?? colourToken('unknown')), ...(ring ? { legendRight: true } : {}),
      labelSize: ring ? C16_LAYOUT.chartLabel : fitChart({ direction: 'bar', categories, dataLabels: ['100.00%'] }, box, measure).labelSize,
    }));
    put('ratings', ratings);
  }
  addKpiStrip(slide, { x: L.right.x, y: L.top, w: L.right.w, h: KPI_STRIP_LAYOUT.h }, [
    { value: plainFigure(vm.modifiedDuration.figure), label: 'Avg Modified Duration (yrs)' }, { value: plainFigure(vm.ytm.figure), label: 'Avg YTM' },
  ], C16_ID, true);
  put('key', averages.map((pct) => ({ pct })));
  if (issuers.length > 0) {
    topTable(slide, { x: L.right.x, y: L.top + KPI_STRIP_LAYOUT.h + L.gap, w: L.right.w, h: L.bottom - L.top - KPI_STRIP_LAYOUT.h - L.gap }, { head: [`Top ${issuers.length} Issuers${apart ? ', direct bonds included' : ''}`, '% of debt'], rows: issuers, name: C16_NAMES.table, measure });
    put('issuers', issuers);
  }
  return { pages: 1, overflowNotes: foot.dropped, figures, charts, footnotes: [foot.text], insight: null };
}

/** C-16 for one scope's view-model, as a content renderer of the frame builder. The post variant's title is the slide's own with "(Proposed)". */
export function c16Renderer(vm: DebtVM, scopeLabel: string, measure: Measure, post?: PostVariant): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== (post ? 'C-16:post' : 'C-16:current')) throw new Error(`the C-16 renderer cannot draw ${slide.id}`);
    const r = renderC16(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, ...(post ? { post: { ...post, title: proposedTitle(C16_TITLE) } } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
