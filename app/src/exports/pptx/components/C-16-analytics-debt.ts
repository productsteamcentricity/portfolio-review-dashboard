// C-16 analytics-debt (CR-0038, the current dashboard's one-slide Debt slide; parity rows E-58, DA-16, BR-6.3): the debt
// look-through of ONE scope on ONE slide: the average duration and yield, the credit ratings as a native doughnut, the twenty
// largest issuers as a table. Section 4 (views/lookthrough.ts debtVM) is the source of every figure; nothing here computes a value.
// The ratings under 2% stay the one line the engine folds them into ("Other ratings under 2%"); the issuers under 2% are listed by
// name, from the same view-model (LtTable.foldedRows), so the table is the twenty largest lines and never a fold. The credit
// buckets, the line in default and the lists of folded names are on the screen and in the workbook, not on the slide.
// Included only when the scope has a debt look-through.
//
// Issuer shares are the view-model's (each issuer over the whole debt looked through): the top-30 rescaling of KI-039 is not applied.

import type { DebtVM, LtRow } from '../../../views/lookthrough-vm.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, colour, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { deckFootnote, plainFigure, plainNote, proposedTitle, staleSentence, uploadSentence } from '../deck-notes.ts';
import { addChartPanel, addHeading, addKpiStrip, addNativeChart, CHART_OTHERS, HEADING_H, KPI_STRIP_LAYOUT, paletteColour } from '../native-objects.ts';
import { fitChart } from '../fit.ts';
import { SUM_TOLERANCE } from '../stacked-bar.ts';
import type { Box } from '../units.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { vmUploadItems } from '../../upload-marks.ts';
import { ANALYTICS_LAYOUT, basisSentence, chartName, shareOf, topTable, TOP_LINES, type AnalyticsResult, type PostVariant } from './C-15-analytics-equity.ts';

export const C16_ID = 'C-16';
export const C16_TITLE = 'Debt Analytics';
/** The engine's line of the small ratings. */
const OTHER_RATINGS = /^Other ratings under (\S+)$/;

/** CR-0043: a rating keeps its colour whatever stands beside it, so the current and the proposed ring compare: its place here is its place
 * in the palette, the ones a book holds most often first. A rating of no place takes the next colours, in the order of the slide. */
const RATING_ORDER: readonly string[] = [
  'SOV', 'AAA', 'A1+', 'AA+', 'AA', 'UNRATED', 'CASH & EQUIVALENT', 'AA-', 'REITS & INVITS', 'NON-CREDIT ITEMS', 'A+', 'AAA(CE)', 'AAA(IND)', 'DERIVATIVES', 'DEPOSITS', 'A', 'A-',
  'AA-(IND)', 'AA(SO)', 'AA(CE)', 'AA+(SO)', 'A+(SO)', 'A+(CE)', 'A(CE)', 'D', 'AAA(SO)', 'MUTUAL FUND UNITS', 'EQUITY',
];
/** The colours of the ratings of a slide; the line of the small ones has its own. */
export function ratingColours(labels: readonly string[]): string[] {
  let next = RATING_ORDER.length;
  return labels.map((l) => {
    if (OTHER_RATINGS.test(l)) return colour(CHART_OTHERS);
    const at = RATING_ORDER.indexOf(l.trim().split(/\s+/).join(' ').split(' (').join('(').toUpperCase());
    return paletteColour(at >= 0 ? at : next++);
  });
}

const n = (s: string): string => `${C16_ID} ${s}`;
export const C16_NAMES = { kpis: n('kpi strip'), label: n('ratings label'), panel: n('ratings panel'), chart: n('ratings chart'), table: n('issuers table') } as const;

/** Title, footnote, preview marker, the heading. */
export const C16_LAYOUT = { textBoxBudget: 4, chartLabel: 10, layering: [{ under: 'C-16 ratings panel', over: ['C-16 ratings chart', 'C-16 ratings chart proposed'], contained: true }] } as const;

/** Whether the slide exists: debt looked through above 0 with a rating or issuer line (deck-picker-vm.ts tests the same facts
 * on the engine's result). */
export function c16Included(vm: DebtVM | null | undefined): boolean {
  return !!vm && vm.exposure.value.kind === 'value' && vm.exposure.value.v > 0 && (vm.ratings.rows.length > 0 || vm.issuers.rows.length > 0);
}

export type C16Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; post?: PostVariant };

/** The issuers by name, the largest first: the view-model's own lines and the ones its fold took. */
export function topIssuers(vm: Pick<DebtVM, 'issuers'>): LtRow[] {
  const value = (r: LtRow): number => shareOf(r) ?? Number.NEGATIVE_INFINITY;
  return [...vm.issuers.rows.filter((r) => r.kind === 'component'), ...vm.issuers.foldedRows].filter((r) => value(r) > 0).sort((a, b) => value(b) - value(a)).slice(0, TOP_LINES);
}

/** The date of the yield and the duration, from the view-model's date line. */
const averagesDate = (asOn: string): string => { const m = / as on (\d{1,2} \w{3} \d{4})$/.exec(asOn.trim().replace(/\.$/, () => '')); return m ? ` as on ${m[1] as string}` : ''; };

export function renderC16(pptx: PptxPresentation, source: DebtVM, opts: C16Options): AnalyticsResult {
  if (!c16Included(source)) throw new Error('C-16: the scope has no debt look-through');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = ANALYTICS_LAYOUT;
  const ratings = vm.ratings.rows.filter((r) => Math.abs(shareOf(r) ?? 0) >= 0.005); // no part that prints as 0.00%
  const issuers = topIssuers(vm);
  const averages = [vm.modifiedDuration.figure, vm.ytm.figure];
  const printed = [...averages, ...ratings.map((r) => r.pct), ...issuers.map((r) => r.pct)];
  const why = new Set(printed.filter((f) => plainFigure(f) !== f.display.text).flatMap((f) => f.notes));
  const hybrid = /hybrid fund/.test(vm.ytm.text) || /hybrid fund/.test(vm.modifiedDuration.text);
  // Never "pure": the sentence stands beside one that counts hybrid funds.
  const covers = (vm.ytm.text === vm.modifiedDuration.text ? vm.ytm.text : `${vm.ytm.text} (yield) and ${vm.modifiedDuration.text} (duration)`).replace(/\bpure debt fund/g, () => 'debt fund');
  const foot = deckFootnote([
    ...(opts.post?.lead ?? []),
    averages.every((f) => plainFigure(f) !== f.display.text) ? null : `YTM and duration${averagesDate(vm.asOn)}, weighted by debt value, from ${covers}${hybrid ? '; the debt of hybrid funds is included' : '; no other debt is in these averages'}.`,
    basisSentence(vm, 'debt', ', and the source gives no date for it'),
    issuers.length > 0 ? vm.directBonds : null, // CR-0040
    uploadSentence(vmUploadItems(vm.contributors), ['holding', 'holdings']),
    ...vm.notes.filter((x) => why.has(x.id)).map((x) => plainNote(x.text)),
    vm.coverage.outside,
    staleSentence(printed),
  ], measure);
  const slide = chromeSlide(pptx, { title: opts.post?.title ?? C16_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const figures: AnalyticsResult['figures'] = [];
  const put = (table: string, rows: ReadonlyArray<{ pct: LtRow['pct'] }>): void => rows.forEach((r, i) => figures.push({ key: r.pct.key, page: 1, table, row: i + 1, text: plainFigure(r.pct) }));
  addKpiStrip(slide, { x: L.left.x, y: L.top, w: L.left.w, h: KPI_STRIP_LAYOUT.h }, [
    { value: plainFigure(vm.modifiedDuration.figure), label: 'Avg Modified Duration (yrs)' }, { value: plainFigure(vm.ytm.figure), label: 'Avg YTM' },
  ], C16_ID, true);
  put('key', averages.map((pct) => ({ pct })));
  const charts: AnalyticsResult['charts'] = [];
  if (ratings.length > 0) {
    const y = L.top + KPI_STRIP_LAYOUT.h + L.gap;
    addHeading(slide, { x: L.left.x, y, w: L.left.w, h: HEADING_H }, 'Credit Rating Distribution (% of debt)', C16_NAMES.label);
    const panel: Box = { x: L.left.x, y: y + HEADING_H + L.headingGap, w: L.left.w, h: L.bottom - y - HEADING_H - L.headingGap };
    addChartPanel(slide, panel, 'outlined', C16_NAMES.panel);
    const box: Box = { x: panel.x + 6, y: panel.y + 6, w: panel.w - 12, h: panel.h - 12 };
    const values = ratings.map((r) => shareOf(r) as number);
    const categories = ratings.map((r) => r.label.replace(OTHER_RATINGS, (_all, line: string) => `Other ratings (each under ${line})`));
    // A line below zero (a hedge, net current assets) is no part of a ring: bars then, which show it.
    const ring = values.every((v) => v >= 0) && Math.abs(values.reduce((a, v) => a + v, 0) - 100) <= SUM_TOLERANCE;
    charts.push(addNativeChart(slide, {
      kind: ring ? 'doughnut' : 'bar', objectName: chartName(C16_NAMES.chart, opts.post), altText: 'Chart of the debt by credit rating, in percent', box, categories, series: [{ name: '% of debt', values }],
      ...(ring ? { partColours: ratingColours(ratings.map((r) => r.label)) } : {}),
      labelSize: ring ? C16_LAYOUT.chartLabel : fitChart({ direction: 'bar', categories, dataLabels: ['100.00%'] }, box, measure).labelSize,
    }));
    put('ratings', ratings);
  }
  if (issuers.length > 0) {
    topTable(slide, { x: L.right.x, y: L.top, w: L.right.w, h: L.bottom - L.top }, { head: [`Top ${issuers.length} Issuers`, '% of debt'], rows: issuers, name: C16_NAMES.table, measure });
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
