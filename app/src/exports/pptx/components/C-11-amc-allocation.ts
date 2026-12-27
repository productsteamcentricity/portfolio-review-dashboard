// C-11 amc-allocation (CR-0038, to the client-ready deck's AMC Allocation slide): each fund house's share of the scope's
// mutual-fund book as section 2 shows it (views/amc.ts buildAmcVM on the engine's AmcConcentration), as ONE native bar chart over the
// full width, largest first, the line "AMC not given" among them; the houses above the cap in red, and named by the insight line and
// the footnote, so a breach is told by text, not by colour alone. The cap is the view-model's (`vm.cap`), never a number of this
// file, and is tested on the family only (OD-1, the owner's ruling of 3 Dec 2026): another scope shows its shares with no cap.
// "Above the cap" is the view-model's verdict: strictly above at four decimals (config/fund-house-cap.ts), so the cap itself is within.
// Included when the scope's book has at least one house row. Every figure is the view-model's; nothing is computed here.

import type { AmcVM } from '../../../views/overlap-vm.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import type { BarLabels, BarRepair, ChartLabels } from '../postprocess.ts';
import { deckUnitName } from '../deck-format.ts';
import { deckFootnote, plainFigure, plainInsight, plainNote, staleSentence } from '../deck-notes.ts';
import { FIT, fitChart } from '../fit.ts';
import { addChartPanel, addInsightLine, addNativeChart, insightLineHeight } from '../native-objects.ts';
import { inchBox, type Box } from '../units.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C11_ID = 'C-11';
export const C11_TITLE = 'AMC Allocation (Across Mutual Funds)';
export const C11_NOT_DRAWN = 'Chart not drawn: no fund house has a share of the mutual fund book.';

/** Points. `textBoxBudget`, `layering`: read by the tests only (title, footnote, preview marker, the insight). */
export const C11_LAYOUT = {
  area: { x: 13, y: 73.4, w: 934, h: 421.6 } as Box,
  gap: 8,
  /** The chart inside its panel. */
  pad: { x: 11, y: 7 },
  textBoxBudget: 4,
  layering: [{ under: 'C-11 panel', over: ['C-11 chart', 'C-11 chart N'], contained: true }],
} as const;

/** Notes of the screen's table the slide says in its own words, or that explain a total it does not print. */
const SAID_HERE: ReadonlySet<string> = new Set(['book-def', 'excluded-negative', 'amc-rounding', 'outside-book']);
/** The labels' decimals: two, or more where the view-model prints more so that a share reads on its side of the cap. */
const labelFormatOf = (texts: readonly string[]): string => `0.${'0'.repeat(Math.max(2, ...texts.map((t) => /\.(\d+)%$/.exec(t)?.[1]?.length ?? 0)))}"%"`;

/** The most houses on one slide: a bar's slot holds its name at the least label size. */
export const c11HousesPerSlide = (chartH: number): number => Math.floor((chartH * 0.92) / (FIT.chart.min * FIT.leading));

/** Whether the slide exists: the scope's mutual-fund book has a house (or the "AMC not given" line). */
export function c11Included(vm: AmcVM | null | undefined): boolean {
  return !!vm && vm.rows.some((r) => r.kind === 'house' || r.kind === 'not-given');
}

export type C11Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null; /** W-187: views/insights.ts amcInsight */ insight?: string | null };
export type C11Figure = { key: string; page: number; row: number; text: string };
export type C11Result = { pages: number; overflowNotes: string[]; figures: C11Figure[]; charts: Array<ChartLabels | BarLabels | BarRepair>; footnotes: string[]; insight: { page: number } | null };

export function renderC11(pptx: PptxPresentation, source: AmcVM, opts: C11Options): C11Result {
  if (!c11Included(source)) throw new Error('C-11: the scope has no mutual-fund book');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C11_LAYOUT;
  const tested = vm.cap.tested && vm.cap.pct !== null && vm.cap.text !== null;
  const insight = opts.insight ? plainInsight(opts.insight) : null;
  const insightH = insight ? insightLineHeight(insight, L.area.w, measure) : 0;
  const panel: Box = { ...L.area, h: L.area.h - (insight ? insightH + L.gap : 0) };
  const box: Box = { x: panel.x + L.pad.x, y: panel.y + L.pad.y, w: panel.w - 2 * L.pad.x, h: panel.h - 2 * L.pad.y };
  const bars = vm.rows.flatMap((r) => (r.kind !== 'total' && r.pct.shown.kind === 'value' ? [{ r, v: r.pct.shown.v }] : []));
  const unknown = vm.rows.filter((r) => r.kind !== 'total' && r.pct.shown.kind !== 'value');
  // A book of nil or negative value has no shares: the panel says so, the footnote names the houses.
  const pages = Math.max(1, Math.ceil(bars.length / c11HousesPerSlide(box.h)));
  const each = Math.ceil(bars.length / pages);
  const above = vm.rows.filter((r) => r.capStatus === 'above');
  const foot = deckFootnote([
    bookSentence(vm),
    tested ? `Per-AMC cap = ${vm.cap.text as string}; ${above.length > 0 ? 'breaches shown in red' : 'no fund house is above it'}.` : null,
    opts.asOnText ? `Portfolio as on ${opts.asOnText}.` : null,
    unknown.length > 0 ? `Not drawn, no share known: ${unknown.map((r) => r.name).join(', ')}.` : null,
    ...bookEdges(vm),
    ...vm.notes.filter((x) => !SAID_HERE.has(x.id)).map((x) => plainNote(x.text)),
    staleSentence(bars.map((b) => b.r.pct)),
  ], measure);
  const figures: C11Figure[] = [];
  const charts: C11Result['charts'] = [];
  for (let p = 0; p < pages; p++) {
    const mine = bars.slice(p * each, (p + 1) * each);
    const slide = chromeSlide(pptx, { title: C11_TITLE, page: p + 1, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addChartPanel(slide, panel, 'outlined', `${C11_ID} panel`);
    if (insight) addInsightLine(slide, { x: L.area.x, y: panel.y + panel.h + L.gap, w: L.area.w, h: insightH }, insight, C11_ID);
    if (mine.length === 0) {
      slide.addText(C11_NOT_DRAWN, { ...inchBox(box), fontFace: FONT, fontSize: typeSize('body'), color: colour('textBody'), align: 'center', valign: 'middle', margin: NO_MARGIN, objectName: `${C11_ID} chart empty` });
      continue;
    }
    const categories = mine.map((b) => b.r.name);
    const { labelSize } = fitChart({ direction: 'bar', categories, dataLabels: ['100.00%'] }, box, measure);
    charts.push(addNativeChart(slide, {
      kind: 'bar', objectName: pages === 1 ? `${C11_ID} chart` : `${C11_ID} chart ${p + 1}`, altText: 'Bar chart of the share of each fund house in the mutual fund book, in percent', box,
      categories, series: [{ name: '% of mutual fund book', values: mine.map((b) => b.v) }], labelSize, labelFormat: labelFormatOf(mine.map((b) => b.r.pct.display.text)), alerts: mine.flatMap((b, i) => (b.r.capStatus === 'above' ? [i] : [])),
    }));
    mine.forEach((b, i) => figures.push({ key: b.r.pct.key, page: p + 1, row: p * each + i + 1, text: plainFigure(b.r.pct) }));
  }
  return { pages, overflowNotes: foot.dropped, figures, charts, footnotes: Array.from({ length: pages }, () => foot.text), insight: insight ? { page: pages } : null };
}

/** What the shares are of, and the holdings that are no mutual fund, by count and amount (CR-0042: one sentence). */
export function bookSentence(vm: AmcVM): string {
  const of = 'Weights normalised to the Mutual Fund book (100%)';
  const k = vm.outsideBook.holdingCount;
  if (k === 0) return `${of}.`;
  const cmv = plainFigure(vm.outsideBook.cmv);
  const amount = vm.outsideBook.cmv.value.kind === 'value' ? `, ${cmv.startsWith('-') ? '-' : ''}${deckUnitName(vm.meta.unit).replace(' ', () => cmv.replace('-', () => '') + ' ')},` : '';
  return `${of}; ${k} ${k === 1 ? 'holding that is not a mutual fund' : 'holdings that are not mutual funds'}${amount} ${k === 1 ? 'is' : 'are'} not in it.`;
}

/** The mutual-fund rows of negative value, by count. */
export function bookEdges(vm: AmcVM): string[] {
  const n = vm.excluded.length;
  return n === 0 ? [] : [`${n} mutual fund ${n === 1 ? 'holding' : 'holdings'} of negative value ${n === 1 ? 'is' : 'are'} left out of every share.`];
}

export function c11Renderer(vm: AmcVM, scopeLabel: string, asOnText: string | null, measure: Measure, insight: string | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C11_ID) throw new Error(`the C-11 renderer cannot draw ${slide.id}`);
    const r = renderC11(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, insight });
    return { pages: r.pages, charts: r.charts };
  };
}
