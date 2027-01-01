// CR-0052: Portfolio Analytics (C-54), Pre-Rebalancing Portfolio Analytics (C-54:pre) and Post-Rebalancing Portfolio Analytics
// (C-54:post): one slide design for the portfolio now and after the plan. A KPI strip; the categories with their weighted analytics; every
// fund with its share, shaded by what the plan does with it; two or three paragraphs (commentary/rebalancing-analytics.ts). Native
// tables and text. Every figure is views/weighted-analytics.ts'; nothing is computed here. A figure that is not known is "-", never zero.
//
// The page (CR-0065: one slide wherever the tables hold at the deck's least type, 9 pt with rows of 12.8 pt): the tiles across the
// slide and under them the two tables side by side, with the paragraphs under both; with more funds the fund table takes the whole
// height of its column and the paragraphs stand under the categories; with more again the fund table runs down the whole slide and the
// tiles stand over the categories only. More funds than that: the first slide holds as many as its column takes and a further slide
// only the rows that are left; under a fund table that goes on, a line says how many of its lines the reader has seen ("23 of 30,
// continued on the next slide"). Many categories: the categories across the slide and the funds on slides of their own, as before.
// One arrangement for the two slides of a plan: `pair` is the other one, and both take the arrangement with the fewest slides over
// the two; each then takes only the slides its own funds need.
// A side of which no tile's figure is known has no strip of tiles, and its tables stand at the top (CR-0065): the page never stops a
// deck. A side with nothing to show at all (c54Empty) is left out by the slide picker, with its reason.

import type { PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, type Logo } from '../chrome.ts';
import { addKpiStrip, KPI_STRIP_LAYOUT, kpiStripNeed, type KpiStripItem } from '../native-objects.ts';
import { addFittedTable, fittedCell, pageHeights } from '../client-table.ts';
import { DECK_EMPTY, deckAmount, deckDate, deckPct, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, FIT, fitTable, type FitTable } from '../fit.ts';
import { cutToWidth, deckFootnote, type FootSentence } from '../deck-notes.ts';
import { inchBox, type Box } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { TableRowKind } from '../table-style.ts';
import { formatIndian } from '../../../views/format.ts';
import { drawBullets, fitBullets, type RichBullet } from './C-44-portfolio-observations.ts';
import { SAME_FUND, type Paragraph } from '../../../commentary/rebalancing-analytics.ts';
import { BROAD_INDEX, RETURN_LABEL, SHARPE_LABEL, type AnalyticsFund, type AnalyticsRow, type AnalyticsSide, type FundMove, type WeightedFigure, type WeightedMetric } from '../../../views/weighted-analytics.ts';
import { noted, withMark } from '../../../views/note-mark.ts';
import { BREAKS_ID } from '../../../views/plan-breaks.ts'; // CR-0071

export const C54_ID = 'C-54';
export const C54_PRE_ID = 'C-54:pre';
export const C54_POST_ID = 'C-54:post';
export const C54_TITLES: Readonly<Record<string, string>> = { [C54_ID]: 'Portfolio Analytics', [C54_PRE_ID]: 'Pre-Rebalancing Portfolio Analytics', [C54_POST_ID]: 'Post-Rebalancing Portfolio Analytics' };
export const C54_HEADS = { categories: 'CATEGORY ALLOCATION AND WEIGHTED ANALYTICS', funds: 'FUND ALLOCATION', now: 'WHAT THE CURRENT PORTFOLIO LOOKS LIKE', after: 'WHAT CHANGES AFTER REBALANCING' } as const;

export const C54_LAYOUT = {
  gap: 7.2, /** Kept free over the footnote. */ under: 5, heading: 15, /** Cell margins left and right of the two tables: 5 or 4 pt, and 2 pt where fifteen columns take it. */ sides: [5, 4], side: 2,
  /** Widths of the two tables side by side. */
  left: [600, 650], between: 9, rowMax: 26, /** The type the paragraphs are tried in: the first that keeps the piece on fewest slides. CR-0065: 10 and 9 pt, the tables' least, and never under it. */ textSizes: [13, 12, 11, 10, 9], /** The sizes under this one are tried only when no arrangement holds the piece on one slide at the others. */ textUsual: 11, /** Columns of funds on a slide of their own. */ columns: 3, /** Title, three headings, paragraphs, footnote, preview marker; CR-0065: and the line under a fund table that goes on. */ textBoxBudget: 8, /** The widest a name may be at the least type: two lines of the narrowest column. */ nameMax: 300,
  /** CR-0065: the fewest lines of funds a further slide holds, so that it is not left more than 30% blank (rows of 32 pt at the most). */
  restLeast: 8, /** The greatest height of a row on a slide of funds alone. */ restRowMax: 32,
} as const;

/** The columns of the category table after its name; the score's only with a pack. */
export const C54_METRICS: ReadonlyArray<readonly [WeightedMetric, string]> = [
  ['score', 'Score %'], ['r1y', '1Y %'], ['r3y', '3Y %'], ['r5y', '5Y %'], ['beta', 'Beta'], ['sd', 'SD %'], ['alpha', 'Alpha %'], ['sortino', 'Sortino'], ['sharpe', 'Sharpe'], ['dc', 'Down Cap. %'], ['roll3y', '3Y Roll %'],
];
/** D442: a fund the plan buys may be a mutual fund, and it is not on record: the footnotes of C-54:post and C-55. */
export const FUNDS_NOT_KNOWN = `${DECK_EMPTY.unknown}: whether a fund the plan buys is a mutual fund is not on record.`;
/** The note of the mark beside a figure that rests on a part of its line's value only. */
export const PART_NOTE = noted("A marked figure rests on a part of its line's value only.");
export const isPart = (f: WeightedFigure): boolean => formatIndian(f.covered * 100) !== '100.00';
export const figureText = (f: WeightedFigure | null): string => (f === null ? DECK_EMPTY.none : withMark(formatIndian(f.v), isPart(f)));
const isRed = (t: string): boolean => /^-\d/.test(t);

export type Line = { key: string; kind: TableRowKind; cells: string[]; name: string };
export const c54CategoryHeads = (score: boolean, unit: DisplayUnit): string[] => ['Category', 'Funds', deckUnitName(unit).replace(' ', () => '\u00a0'), '% Total', ...C54_METRICS.filter(([k]) => score || k !== 'score').map(([, h]) => h)];
const ROW_KIND = { asset: 'sleeve', category: 'body', total: 'grandTotal' } as const satisfies Record<AnalyticsRow['level'], TableRowKind>;
export function c54CategoryLines(side: AnalyticsSide, score: boolean, unit: DisplayUnit): Line[] {
  return [...side.a.rows, side.a.total].map((r) => ({
    key: r.key, kind: ROW_KIND[r.level], name: r.label,
    cells: [r.label, r.funds === null ? DECK_EMPTY.unknown : r.funds === 0 ? DECK_EMPTY.none : String(r.funds), deckAmount(r.cr, unit), formatIndian(r.pct), ...C54_METRICS.filter(([k]) => score || k !== 'score').map(([k]) => figureText(r.m[k]))].map(xmlSafe),
  }));
}

/** The tints of the fund table: what each says, on the slide before the plan and on the slide after it. */
export const C54_TINT: Readonly<Record<FundMove, { kind: TableRowKind; now: string | null; after: string | null }>> = {
  exit: { kind: 'exit', now: 'red: proposed exit', after: null }, reduced: { kind: 'reduced', now: 'yellow: to be reduced', after: 'yellow: reduced' },
  topup: { kind: 'toppedUp', now: null, after: 'tan: top-up' }, new: { kind: 'added', now: null, after: 'green: new addition' },
};
export const c54FundHeads = (score: boolean): string[] => ['Fund', '% Total', ...(score ? ['Score %'] : []), '3Y %'];
/** The lines of the fund table: every fund in the order of the categories; what is no fund in one line per product, but a holding the
 * plan moves, which keeps its own line and tint; the total. */
export function c54FundLines(side: AnalyticsSide, score: boolean, when: 'now' | 'pre' | 'post'): Line[] {
  const cells = (name: string, pct: number, f: AnalyticsFund | AnalyticsRow | null): string[] => [name, formatIndian(pct), ...(score ? [figureText(f?.m.score ?? null)] : []), figureText(f?.m.r3y ?? null)].map(xmlSafe);
  const tint = (f: AnalyticsFund): TableRowKind => {
    const t = f.move === null || when === 'now' ? null : C54_TINT[f.move];
    return t !== null && t[when === 'pre' ? 'now' : 'after'] !== null ? t.kind : 'body';
  };
  const out: Line[] = [];
  const rest = new Map<string, AnalyticsFund[]>();
  for (const f of side.a.funds) {
    if (f.fund || tint(f) !== 'body') out.push({ key: f.key, kind: tint(f), name: f.name, cells: cells(f.name, f.pct, f) });
    else rest.set(f.category, [...(rest.get(f.category) ?? []), f]);
  }
  for (const [what, list] of rest) {
    const name = list.length === 1 ? list[0]!.name : `${what} (${list.length} holdings)`;
    out.push({ key: `rest|${what}`, kind: 'body', name, cells: cells(name, list.reduce((s, f) => s + f.pct, 0), null) });
  }
  out.push({ key: 'total', kind: 'grandTotal', name: 'Total', cells: cells('Total', side.a.total.pct, side.a.total) });
  return out;
}
/** The heading of the fund table with its legend: only the tints the slide has. */
export function c54FundHeading(lines: readonly Line[], when: 'now' | 'pre' | 'post'): string {
  const words = (['new', 'topup', 'reduced', 'exit'] as const).filter((m) => lines.some((l) => l.kind === C54_TINT[m].kind)).map((m) => C54_TINT[m][when === 'post' ? 'after' : 'now']);
  return words.length === 0 || when === 'now' ? C54_HEADS.funds : `${C54_HEADS.funds} (${words.join('; ')})`;
}
/** The same, its name short where the place is narrow. */
const fitHeading = (t: string, w: number, measure: Measure): string => (measure.width(t, 9.5, true) <= w - 10 ? t : t.replace(C54_HEADS.funds, () => 'FUNDS'));

const covers = (f: WeightedFigure): string => `over ${deckPct(f.covered * 100)}`;
/** The label of the first tile: how many mutual funds are held. */
const FUNDS_HELD = 'Mutual funds held';
/** The tiles: a figure that is not known has none. After the plan each carries the figure before it; a weighted one what it covers, on both sides. */
export function c54Tiles(side: AnalyticsSide, before: AnalyticsSide | null): KpiStripItem[] {
  const out: KpiStripItem[] = [];
  const add = (label: string, now: string | null, was: string | null, sub: string, cover = ''): void => {
    if (now !== null) out.push({ value: now, label, negative: isRed(now), ...(before ? { sub: cover ? (was?.endsWith(` ${cover}`) ? `Before: ${was.slice(0, -cover.length - 1)}; both ${cover}` : `${cover} (${was === null ? 'before: not available' : `was ${was}`})`) : `Before: ${was ?? 'not available'}` } : sub ? { sub } : {}) });
  };
  const t = side.a.total, b = before?.a.total ?? null;
  const others = side.a.funds.filter((f) => !f.fund).length;
  add(FUNDS_HELD, t.funds === null ? null : String(t.funds), b && b.funds !== null ? String(b.funds) : null, others > 0 ? `and ${others} other ${others === 1 ? 'holding' : 'holdings'}` : 'each scheme once');
  const fig = (k: WeightedMetric, label: string, show: (v: number) => string): void => { const x = t.m[k], y = b?.m[k] ?? null; add(label, x ? show(x.v) : null, y ? `${show(y.v)} ${covers(y)}` : null, x ? `${covers(x)} of the value` : '', x ? covers(x) : ''); };
  if (side.a.hasScore) fig('score', 'Score (weighted)', deckPct);
  fig('r3y', RETURN_LABEL.r3y, deckPct);
  fig('sharpe', SHARPE_LABEL, formatIndian);
  fig('alpha', '3Y alpha (weighted)', deckPct);
  add(`Equity overlap with ${BROAD_INDEX}`, side.indexOverlap === null ? null : deckPct(side.indexOverlap), before?.indexOverlap == null ? null : deckPct(before.indexOverlap), 'by weight in common');
  return out;
}
/**
 * CR-0065: a side with nothing to show: no weighted figure of its total, so that every weighted cell of the two tables is "-", and no
 * tile that carries the page: the weighted score, return, Sharpe ratio and alpha and the overlap with the index are all unknown, and
 * the number of mutual funds is unknown or 0 ("0 Mutual funds held" is no figure to print a page for: a client with portfolio
 * services only). The slide picker leaves such a page out and says why (views/deck-picker-vm.ts), before a plan, after it and
 * without one; the renderer draws what it is given either way.
 */
export const c54Empty = (side: AnalyticsSide): boolean => C54_METRICS.every(([k]) => side.a.total.m[k] === null) && c54Tiles(side, null).every((t) => t.label === FUNDS_HELD && t.value === '0');

/** How the figures are read: printed over the footnote, never left out. */
/** Two lines under every slide of the piece: first what the figures are, then their dates and what is missing. The sheet has the definitions in full. */
export function c54Footnote(side: AnalyticsSide, before: AnalyticsSide | null, asOnText: string | null, extra: readonly FootSentence[] = [], /** CR-0077: the slide's paragraph says that a scheme moved to its own Direct plan is the same fund. */ said = false): FootSentence[] {
  const a = side.a, m = [a.total.m, ...(before ? [before.a.total.m] : [])];
  const has = (k: WeightedMetric): boolean => m.some((x) => x[k] !== null);
  const dates = a.returnDates.map(deckDate).join(' and ');
  const risk = a.total.m.alpha ?? a.total.m.sharpe;
  return [
    C54_METRICS.some(([k]) => has(k)) ? `Weighted: the funds' figures averaged by market value, not the portfolio's own figure.` : null,
    [side, ...(before ? [before] : [])].some((x) => [...x.a.rows, x.a.total].some((r) => C54_METRICS.some(([k]) => { const f = r.m[k]; return f !== null && isPart(f); }))) ? PART_NOTE : null,
    has('beta') || has('alpha') || has('dc') ? 'Beta, alpha and down capture are measured against the index of each fund\'s category, so an average mixes benchmarks.' : null,
    [...(asOnText ? [`Portfolio as on ${asOnText}`] : []), ...(dates ? [`returns to ${dates}, 3Y and 5Y a year`] : []), ...(risk && a.riskDate ? [`risk ratios over 3Y to ${a.riskDate}, equity funds only`] : [])].join('; ').replace(/^./, (c) => c.toUpperCase()).concat('.'),
    ...extra, // the money a plan leaves unplaced is said before anything that may be dropped
    a.total.funds === null ? FUNDS_NOT_KNOWN : null,
    before ? ['Past record of the funds held after the plan, not a forecast.', 'Past record, not a forecast.'] : null,
    a.planSwitched && !said ? 'A switch between two plans of one scheme is no change of fund.' : null,
    a.directUnscored ? 'A Direct plan has no score: the score is given to the Regular plan.' : null,
    '"-": not available.',
    a.directRatios ? 'The ratios of a Direct plan are the scheme\'s.' : null,
    side.indexOverlap === null ? null : `${BROAD_INDEX}: read through its largest index fund.`,
  ];
}

export type C54Input = { id: string; side: AnalyticsSide; /** After the plan: the portfolio now. */ before: AnalyticsSide | null; unit: DisplayUnit; paragraphs: readonly Paragraph[]; asOnText: string | null; extra?: readonly FootSentence[]; /** The other slide of the plan: the two have one arrangement. */ pair?: C54Input | null };
export type C54Result = { pages: number; /** The arrangement of the first slide; 'apart': the categories across it and every fund on slides of their own. */ layout: 'beside' | 'column' | 'tall' | 'apart'; footnote: string; sizes: { categories: number; funds: number; text: number }; charts: [] };

const kinds = { isTotal: (r: Line) => r.kind === 'grandTotal', isGroupHeader: (r: Line) => r.kind === 'sleeve', totalOnce: true };

/** A gold band with a heading in it, one text box. */
export function goldHeading(slide: PptxSlide, box: Box, text: string, name: string): void {
  slide.addText(xmlSafe(text), { ...inchBox(box), fontFace: FONT, fontSize: 9.5, bold: true, color: colour('ink'), fill: { color: colour('tan') }, align: 'left', valign: 'middle', margin: [4, 4, 0, 0], objectName: name });
}
/** CR-0065: under a fund table that goes on to the next slide: how many of its lines the reader has seen by the end of this slide (the Total is none of them).
 * "lines", because a line is a mutual fund or a product of other holdings ("PMS (7 holdings)"): beside "28 Mutual funds held" a bare "24 of 32" puzzled. */
export const c54Continued = (shown: number, all: number): string => `${shown} of ${all} lines, continued on the next slide`;
/** The room that line takes under its table: a line of the deck's least type, a point over it and a point under it. */
const MORE = FIT.table.denseMin * FIT.leading + 2;
function continued(slide: PptxSlide, x: number, y: number, w: number, shown: number, all: number, id: string): void {
  slide.addText(c54Continued(shown, all), { ...inchBox({ x, y: y + 1, w, h: MORE - 1 }), fontFace: FONT, fontSize: FIT.table.denseMin, italic: true, color: colour('textSub'), align: 'right', valign: 'top', margin: NO_MARGIN, objectName: `${id} funds continued` });
}
const bulletsOf = (ps: readonly Paragraph[]): RichBullet[] => ps.map((p) => [{ text: `${xmlSafe(p.lead)} `, bold: true }, { text: xmlSafe(p.text) }]);
const INDENT = 12;
/**
 * The height the paragraphs take at this type, in a box of this width: the least height at which fitBullets sets them all on one
 * page in that type. The least type handed to it is a step under the type asked, so that a page in the type itself says that the
 * paragraphs hold. (CR-0065: at its own least type fitBullets returns ONE paragraph on one page whether it holds or not, so the
 * height found for a single paragraph was none, and a table that filled its slide left that paragraph no room.)
 */
export function textNeed(ps: readonly Paragraph[], w: number, size: number, measure: Measure): number {
  let lo = 0, hi = 600;
  for (let i = 0; i < 14; i++) { const h = (lo + hi) / 2, p = fitBullets(bulletsOf(ps), { x: 0, y: 0, w, h }, size, INDENT, measure, size - FIT.step); if (p.length === 1 && p[0]!.size >= size - 1e-9) hi = h; else lo = h; }
  return hi;
}
export function drawParagraphs(slide: PptxSlide, ps: readonly Paragraph[], box: Box, heading: string, id: string, max: number, measure: Measure): number {
  if (ps.length === 0) return max; // no paragraph, no heading: a gold bar with nothing under it says nothing
  goldHeading(slide, { ...box, h: C54_LAYOUT.heading }, heading, `${id} text heading`);
  const own = { x: box.x, y: box.y + C54_LAYOUT.heading + 4, w: box.w, h: box.h - C54_LAYOUT.heading - 4 };
  const page = fitBullets(bulletsOf(ps), own, max, INDENT, measure, Math.min(...C54_LAYOUT.textSizes))[0]!;
  drawBullets(slide, page, own, INDENT, `${id} text`);
  return page.size;
}

type Fit = FitTable<Line>;
type Page = Fit['pages'][number];
const KINDS = ['beside', 'column', 'tall'] as const;
/** One arrangement of the first slide: the two tables side by side under the tiles, the paragraphs under both ('beside') or under the
 * categories ('column'); or the funds down the whole slide and the tiles over the categories only ('tall', CR-0065). */
type Arrangement = { kind: (typeof KINDS)[number]; left: number; size: number };
/** In the order of preference: the tiles across the slide, then the funds down the whole slide, each in the usual type of the paragraphs;
 * then the same in their small type. The fifteen columns with a score take the wider place first. */
const arrangements = (score: boolean): Arrangement[] => {
  const L = C54_LAYOUT, lefts = [...L.left].sort((a, b) => (score ? b - a : a - b));
  const of = (kinds: ReadonlyArray<Arrangement['kind']>, sizes: readonly number[]): Arrangement[] => lefts.flatMap((left) => kinds.flatMap((kind) => sizes.map((size) => ({ kind, left, size }))));
  const usual = L.textSizes.filter((z) => z >= L.textUsual), small = L.textSizes.filter((z) => z < L.textUsual);
  return [...of(['beside', 'column'], usual), ...of(['tall'], usual), ...of(KINDS, small)];
};
const heightOf = (p: Page): number => pageHeights(p).reduce((a, h) => a + h, 0);
const one = (t: Fit | null): t is Fit => t !== null && t.fits && t.pages.length === 1;
const HEAD = C54_LAYOUT.heading + 3, TEXT_HEAD = C54_LAYOUT.heading + 4;
const BOTTOM = CONTENT_AREA.y + CONTENT_AREA.h - C54_LAYOUT.under;
/** A row of one line at the deck's least: 9 pt type and 1 pt above and below it (fit.ts). */
const LEAST_ROW = FIT.table.denseMin * FIT.leading + 2 * Math.min(...FIT.onePagePads);

/** Where the parts of the first slide stand in an arrangement whose strip of tiles is `strip` points tall; none (0): the tables stand at the top. */
function frame(x: Arrangement, strip: number) {
  const L = C54_LAYOUT, top = CONTENT_AREA.y + (strip > 0 ? strip + L.gap : 0), fundsTop = x.kind === 'tall' ? CONTENT_AREA.y : top;
  return {
    stripW: x.kind === 'tall' ? x.left : CONTENT_AREA.w, /** The heading of the categories. */ top, /** The heading of the funds. */ fundsTop,
    fundX: CONTENT_AREA.x + x.left + L.between, fundW: CONTENT_AREA.w - x.left - L.between, textW: x.kind === 'beside' ? CONTENT_AREA.w : x.left,
    /** The rooms of the two tables when the paragraphs with their heading take `text` points. */
    catRoom: (text: number): number => BOTTOM - top - HEAD - text,
    fundRoom: (text: number): number => BOTTOM - fundsTop - HEAD - (x.kind === 'beside' ? text : 0),
  };
}
/** The first slide of a side in an arrangement, and what is left for further slides. */
type Laid = { /** Slides of the side. */ pages: number; c: Fit; f: Fit; /** The lines of funds the first slide does not hold, for slides of `columns` columns. */ rest: Line[]; columns: number };

/** What a slide prints and how its tables take a box; no drawing. */
function sizing(inp: C54Input, measure: Measure) {
  const L = C54_LAYOUT, width = CONTENT_AREA.w;
  const when = inp.id === C54_POST_ID ? 'post' : inp.id === C54_PRE_ID ? 'pre' : 'now';
  const score = [inp.side, inp.before, inp.pair?.side].some((x) => x?.a.hasScore === true);
  // a name longer than two lines of the fund table's narrowest column is cut, as every table of the deck cuts one
  const named = (l: Line): Line => { const n = cutToWidth(l.cells[0]!, L.nameMax, FIT.table.denseMin, false, measure); return n === l.cells[0] ? l : { ...l, cells: [n, ...l.cells.slice(1)] }; };
  const cats = c54CategoryLines(inp.side, score, inp.unit).map(named), funds = c54FundLines(inp.side, score, when).map(named);
  const catHeads = c54CategoryHeads(score, inp.unit).map(xmlSafe), fundHeads = c54FundHeads(score);
  const catShares = [3.4, 1, 1.5, 1.2, ...catHeads.slice(4).map(() => 1.15)], fundShares = [6, 1, ...fundHeads.slice(2).map(() => 1)];
  const fit = (w: number, h: number, header: string[], rows: readonly Line[], shares: number[], rowMax: number, reserve?: (r: readonly Line[]) => number): Fit => {
    const at = (side: number): Fit => fitTable<Line>({
      box: { x: 0, y: 0, w, h }, header, rows, cells: (r) => ({ texts: r.cells, bold: r.kind === 'sleeve' || r.kind === 'grandTotal' }), wrap: [0], shares, dense: true, onePage: true, side, joined: true, rowMax, kinds, measure, ...(reserve ? { reserve } : {}),
    });
    // figures and headings of neighbouring columns stand apart: the narrow margin only when no wider one holds the table at 9.5 pt
    // or (CR-0065) in the type the narrow margin itself gives, so that two headings do not read as one in the least type
    const got = new Map<number, Fit | null>();
    const wide = (side: number): Fit | null => {
      if (!got.has(side)) { try { const t = at(side); got.set(side, one(t) ? t : null); } catch (e) { if (!(e instanceof RangeError)) throw e; got.set(side, null); } }
      return got.get(side) ?? null;
    };
    const widest = (least: number): Fit | null => { for (const side of L.sides) { const t = wide(side); if (t !== null && t.size >= least) return t; } return null; };
    // the narrow margin first: a table it does not hold on one page is held by no wider one, and the searches below ask for many such
    const narrow = at(L.side);
    if (!one(narrow)) return narrow;
    return widest(9.5) ?? widest(narrow.size) ?? narrow;
  };
  /** Null when the columns are too many for the width: another arrangement is wider. */
  const tried = (...a: Parameters<typeof fit>): Fit | null => { try { return a[1] < 60 ? null : fit(...a); } catch (e) { if (e instanceof RangeError) return null; throw e; } };
  /** Asked once for a width and a height (or a type): the arrangements ask for the same boxes again and again. */
  const kept = <T>(f: (w: number, h: number) => T): ((w: number, h: number) => T) => { const known = new Map<string, T>(); return (w, h) => { const k = `${w}|${h}`; if (!known.has(k)) known.set(k, f(w, h)); return known.get(k) as T; }; };
  const catsIn = kept((w, h) => tried(w, h, catHeads, cats, catShares, L.rowMax));
  const fundsIn = kept((w, h) => tried(w, h, fundHeads, funds, fundShares, L.rowMax));
  /** The height the paragraphs take in a type, with their heading and the gap over it; none where there is no paragraph. */
  const textAt = (w: number, size: number): number => (inp.paragraphs.length === 0 ? 0 : textNeed(inp.paragraphs, w, size, measure) + TEXT_HEAD + L.gap);
  const textOf = kept(textAt);
  const tiles = c54Tiles(inp.side, inp.before);
  /** No table of `n` lines under its header stands in `h` points: each takes the least row at the very least. */
  const tooTall = (n: number, h: number): boolean => (n + 1) * LEAST_ROW > h + 1e-6;
  /** Both tables on the first slide, or null when one of them does not fit there. */
  const onOne = (x: Arrangement, stripH: number): { c: Fit; f: Fit } | null => {
    const g = frame(x, stripH), text = textOf(g.textW, x.size);
    if (tooTall(funds.length, g.fundRoom(text)) || tooTall(cats.length, g.catRoom(text))) return null;
    const f = fundsIn(g.fundW, g.fundRoom(text));
    if (!one(f)) return null;
    const c = catsIn(x.left, g.catRoom(text));
    return one(c) ? { c, f } : null;
  };
  /** CR-0065: as many funds as a column of this width and height holds at the least type, and the lines left: never fewer than L.restLeast. */
  const firstIn = kept((w, h): { f: Fit; rest: Line[] } | null => {
    // The most lines that fit: a list one line shorter never fits worse (its columns need no more width and its rows no more height),
    // so the number is found by halving between none and the most the least row allows.
    let lo = 0, hi = Math.min(funds.length - L.restLeast, Math.floor(h / LEAST_ROW) - 1), f: Fit | null = null;
    while (lo < hi) {
      const k = Math.ceil((lo + hi) / 2), t = tried(w, h, fundHeads, funds.slice(0, k), fundShares, L.rowMax);
      if (one(t)) { lo = k; f = t; } else hi = k - 1;
    }
    return f !== null && lo >= 1 ? { f, rest: funds.slice(lo) } : null;
  });

  // a slide of funds alone, in columns
  const room = CONTENT_AREA.h - L.under - HEAD, strip = tiles.length === 0 ? 0 : KPI_STRIP_LAYOUT.hSub + L.gap;
  const columnsLeast = (rows: readonly Line[], least: number): number => Math.min(L.columns, Math.max(least, Math.ceil((rows.length * 15.5) / (room - 16))));
  const colW = (columns: number): number => (width - L.between * (columns - 1)) / columns;
  const split = (rows: readonly Line[], n: number, columns: number): Line[][][] => Array.from({ length: n }, (_x, p) => {
    const own = rows.slice(Math.round((rows.length * p) / n), Math.round((rows.length * (p + 1)) / n)), each = Math.ceil(own.length / columns);
    return Array.from({ length: columns }, (_y, k) => own.slice(k * each, (k + 1) * each)).filter((x) => x.length > 0);
  });
  // every column is sized with the Total in it, the widest figures of the list, so that all take one type and one set of widths
  const columnsOf = new Map<string, Fit[][]>();
  /** `rows`: the fund lines or the last of them (the lines a first slide leaves), so their number names them. */
  const inColumns = (rows: readonly Line[], n: number, columns: number): Fit[][] => {
    const key = `${rows.length}|${n}|${columns}`, known = columnsOf.get(key);
    if (known) return known;
    // several slides of funds: each keeps the room of the line that says the table goes on
    const h = room - (n > 1 ? MORE : 0);
    const made = split(rows, n, columns).map((parts) => parts.map((x) => {
      const sum = rows[rows.length - 1]!;
      if (x.includes(sum)) return fit(colW(columns), h, fundHeads, x, fundShares, L.restRowMax);
      const t = fit(colW(columns), h, fundHeads, [...x, sum], fundShares, L.restRowMax);
      return { ...t, pages: t.pages.map((p) => (p.rows.includes(sum) ? { ...p, rows: p.rows.slice(0, -1), rowH: p.rowH.slice(0, -1) } : p)) };
    }));
    columnsOf.set(key, made);
    return made;
  };
  /** As few slides as hold these lines: one more while a column of one of them is too tall (long names take two lines). */
  const pagesLeast = (rows: readonly Line[], columns: number): number => {
    let n = Math.max(1, Math.ceil(rows.length / (columns * Math.floor((room - 28) / 13.2))));
    while (n < rows.length && inColumns(rows, n, columns).some((ts) => ts.some((x) => !one(x)))) n++;
    return n;
  };
  /** CR-0065: the side in an arrangement: on one slide, or its first slide with as many funds as fit and the others on slides of their own; null when the first slide cannot be made so. */
  const onPages = (x: Arrangement, stripH: number): Laid | null => {
    const all = onOne(x, stripH);
    if (all) return { pages: 1, ...all, rest: [], columns: 0 };
    if (x.kind === 'beside') return null;
    const g = frame(x, stripH), text = textOf(g.textW, x.size), c = catsIn(x.left, g.catRoom(text));
    const part = one(c) ? firstIn(g.fundW, g.fundRoom(text) - MORE) : null; // the room of the line that says the table goes on
    if (!one(c) || part === null) return null;
    const columns = columnsLeast(part.rest, 1);
    return { pages: 1 + pagesLeast(part.rest, columns), c, ...part, columns };
  };
  // the categories across the slide with the paragraphs under them: on one slide in the first type that allows it
  const across = (): Fit => {
    const at = (size: number): Fit => {
      const need = textAt(width, size);
      return fit(width, room, catHeads, cats, catShares, L.rowMax, (rows) => (rows.includes(cats[0]!) ? strip : 0) + (rows.includes(cats[cats.length - 1]!) ? need : 0));
    };
    return L.textSizes.filter((z) => z >= L.textUsual).map(at).reduce((a, t) => (t.pages.length < a.pages.length ? t : a));
  };
  return { when, score, catHeads, fundHeads, funds, tiles, stripNeed: (w: number): number => kpiStripNeed(tiles, w, measure), onOne, onPages, across, columnsLeast, colW, inColumns, pagesLeast } as const;
}

type Sizing = ReturnType<typeof sizing>;
/** The strip of tiles: its usual height across the slide; over the categories alone the height its lines need there, on both slides of a plan. A side without a tile has none. */
const stripHeight = (x: Arrangement, own: Sizing, pair: Sizing | null, side: Sizing): number => (side.tiles.length === 0 ? 0 : x.kind === 'tall' ? Math.max(own.stripNeed(x.left), pair?.stripNeed(x.left) ?? 0) : KPI_STRIP_LAYOUT.hSub);
type Choice = { kind: 'one'; x: Arrangement; t: { c: Fit; f: Fit } } | { kind: 'more'; x: Arrangement; mine: Laid; total: number } | { kind: 'apart'; c: Fit; columns: number; fundPages: number };
/** How a side is laid out, with the other side of its plan; no drawing. */
function choose(own: Sizing, pair: Sizing | null): Choice {
  const xs = arrangements(own.score);
  // 1. one slide each: the first arrangement that holds this side and the other side of the plan
  for (const x of xs) {
    const t = own.onOne(x, stripHeight(x, own, pair, own));
    if (t === null || (pair && pair.onOne(x, stripHeight(x, own, pair, pair)) === null)) continue;
    return { kind: 'one', x, t };
  }
  // 2. CR-0065: a side has more funds than its slide holds. The arrangement with the fewest slides over the two sides, the first of
  // them in the order of preference; each side then has its first slide so, with as many funds as fit, and only the rows left after it.
  let best: { kind: 'more'; x: Arrangement; mine: Laid; total: number } | null = null;
  const seen = new Set<string>();
  for (const x of xs) {
    const key = `${x.kind}|${x.left}`;
    if (x.kind === 'beside' || seen.has(key)) continue;
    const mine = own.onPages(x, stripHeight(x, own, pair, own)), other = pair ? pair.onPages(x, stripHeight(x, own, pair, pair)) : null;
    if (mine === null || (pair && other === null)) continue;
    seen.add(key); // the paragraphs' first type that allows it: the slides of funds are the same in every type
    const total = mine.pages + (other?.pages ?? 0);
    if (best === null || total < best.total) best = { kind: 'more', x, mine, total };
  }
  if (best !== null) return best;
  // 3. many categories: they stand across the slide with the paragraphs under them, then the funds in columns on slides of their own
  const columns = Math.max(own.columnsLeast(own.funds, 2), pair?.columnsLeast(pair.funds, 2) ?? 0);
  return { kind: 'apart', c: own.across(), columns, fundPages: Math.min(own.funds.length, own.pagesLeast(own.funds, columns)) };
}
/** The slides of a choice: of the two sides, but where the tables stand apart, each side for itself. */
const slidesOf = (c: Choice, sides: number): number => (c.kind === 'one' ? sides : c.kind === 'more' ? c.total : 1000 + c.c.pages.length + c.fundPages);
/**
 * CR-0071: the sentence on what the plan breaks takes no slide more. Where the two slides of the plan would take more with it than without it,
 * the first paragraph gives its place (the number of funds, which the tiles print with the number before), then the others, never the sentence.
 */
function laidOut(inp: C54Input, measure: Measure): { inp: C54Input; own: Sizing; pair: Sizing | null; choice: Choice } {
  const sides = inp.pair ? 2 : 1, has = (x: C54Input | null | undefined): boolean => !!x && x.paragraphs.some((p) => p.id === BREAKS_ID);
  const made = (x: C54Input) => { const own = sizing(x, measure), pair = x.pair ? sizing(x.pair, measure) : null; return { inp: x, own, pair, choice: choose(own, pair) }; };
  const full = made(inp);
  if ((!has(inp) && !has(inp.pair)) || full.choice.kind === 'one') return full;
  const change = (f: (ps: readonly Paragraph[]) => readonly Paragraph[]): C54Input => { const of = (x: C54Input): C54Input => (has(x) ? { ...x, paragraphs: f(x.paragraphs) } : x); return { ...of(inp), ...(inp.pair ? { pair: of(inp.pair) } : {}) }; };
  const least = slidesOf(made(change((ps) => ps.filter((p) => p.id !== BREAKS_ID))).choice, sides);
  const others = (has(inp) ? inp : inp.pair!).paragraphs.length - 1;
  let out = full;
  for (let n = 1; n <= others && slidesOf(out.choice, sides) > least; n++) out = made(change((ps) => ps.slice(n)));
  return out;
}

export function renderC54(pptx: PptxPresentation, asked: C54Input, opts: { logo: Logo | null; previewMarker: string | null; measure: Measure }): C54Result {
  const { measure } = opts;
  const L = C54_LAYOUT, width = CONTENT_AREA.w;
  const { inp, own, pair, choice } = laidOut(asked, measure);
  const { catHeads, fundHeads } = own;
  const foot = deckFootnote(c54Footnote(inp.side, inp.before, inp.asOnText, inp.extra, inp.paragraphs.some((p) => p.text.includes(SAME_FUND))), measure);
  const heading = own.when === 'post' ? C54_HEADS.after : C54_HEADS.now;
  const fundsTitle = c54FundHeading(own.funds, own.when);
  const draw = (slide: PptxSlide, t: Fit, page: Page, header: string[], x: number, y: number, name: string): void => addFittedTable(slide, t, { x, y, name }, [
    header.map((h): PptxTableCell => fittedCell(t, 'header', h)),
    ...page.rows.map((r) => r.cells.map((c, i): PptxTableCell => fittedCell(t, r.kind, c, { name: i === 0, negative: i > 1 && isRed(c) }))),
  ], pageHeights(page));
  const slideOf = (page: number, pages: number): PptxSlide => chromeSlide(pptx, { title: C54_TITLES[inp.id]!, page, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const text = (s: PptxSlide, y: number, w: number): number => drawParagraphs(s, inp.paragraphs, { x: CONTENT_AREA.x, y, w, h: BOTTOM - y }, heading, inp.id, 14, measure);
  const result = (layout: C54Result['layout'], pages: number, c: number, f: number, size: number): C54Result => ({ pages, layout, footnote: foot.text, sizes: { categories: c, funds: f, text: size }, charts: [] });
  /** The first slide: the tiles, the two tables under their headings, the paragraphs; `more`: its fund table goes on. Returns the type of the paragraphs. */
  const first = (x: Arrangement, t: { c: Fit; f: Fit }, pages: number, more?: { shown: number; all: number }): number => {
    const strip = stripHeight(x, own, pair, own), g = frame(x, strip), s = slideOf(1, pages);
    // over the categories alone a label may wrap: the figures of the tiles then stand level (addKpiStrip)
    if (strip > 0) addKpiStrip(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w: g.stripW, h: strip }, own.tiles, inp.id, true, x.kind === 'tall');
    goldHeading(s, { x: CONTENT_AREA.x, y: g.top, w: x.left, h: L.heading }, C54_HEADS.categories, `${inp.id} categories heading`);
    // the legend names the tints of this slide's rows: with further slides, of the rows it holds itself
    goldHeading(s, { x: g.fundX, y: g.fundsTop, w: g.fundW, h: L.heading }, fitHeading(pages > 1 ? c54FundHeading(t.f.pages[0]!.rows, own.when) : fundsTitle, g.fundW, measure), `${inp.id} funds heading`);
    draw(s, t.c, t.c.pages[0]!, catHeads, CONTENT_AREA.x, g.top + HEAD, `${inp.id} categories table`);
    draw(s, t.f, t.f.pages[0]!, fundHeads, g.fundX, g.fundsTop + HEAD, `${inp.id} funds table`);
    const c = heightOf(t.c.pages[0]!), f = heightOf(t.f.pages[0]!);
    if (more) continued(s, g.fundX, g.fundsTop + HEAD + f, g.fundW, more.shown, more.all, inp.id);
    return text(s, g.top + HEAD + (x.kind === 'beside' ? Math.max(c, f) : c) + L.gap, g.textW);
  };
  /** Slides of funds alone, in columns, from slide `from` of `pages`. Returns the type of their tables. */
  const fundSlides = (rows: readonly Line[], n: number, columns: number, from: number, pages: number, title: (rows: readonly Line[]) => string): number => {
    let size = 0, seen = own.funds.length - rows.length; // the lines a first slide holds
    own.inColumns(rows, n, columns).forEach((fitted, p) => {
      const s = slideOf(from + p, pages);
      goldHeading(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w: width, h: L.heading }, title(fitted.flatMap((t) => t.pages[0]!.rows)), `${inp.id} funds heading`);
      const least = fitted.reduce((a, t) => (t.size < a.size || (t.size === a.size && t.widths[0]! < a.widths[0]!) ? t : a));
      size = size === 0 ? least.size : Math.min(size, least.size);
      // the lines of the columns stand level: where every row of a column has one height, all take the least of them
      const parts = fitted.map((t) => t.pages[0]!), even = parts.every((x) => x.rowH.every((h) => Math.abs(h - x.rowH[0]!) < 0.01));
      const level = Math.min(...parts.map((x) => x.rowH[0]!)), headerH = Math.max(...parts.map((x) => x.headerH));
      let tallest = 0;
      fitted.forEach((x, i) => {
        const t: Fit = { ...x, size: least.size, margin: least.margin, widths: least.widths }, page = parts[i]!, drawn = even ? { ...page, headerH, rowH: page.rowH.map(() => level) } : page;
        draw(s, t, drawn, fundHeads, CONTENT_AREA.x + i * (own.colW(columns) + L.between), CONTENT_AREA.y + HEAD, `${inp.id} funds table ${i + 1}`);
        tallest = Math.max(tallest, heightOf(drawn));
        seen += page.rows.filter((r) => r.kind !== 'grandTotal').length;
      });
      if (p < n - 1) continued(s, CONTENT_AREA.x, CONTENT_AREA.y + HEAD + tallest, width, seen, own.funds.length - 1, inp.id);
    });
    return size;
  };

  if (choice.kind === 'one') return result(choice.x.kind, 1, choice.t.c.size, choice.t.f.size, first(choice.x, choice.t, 1));
  if (choice.kind === 'more') {
    const { x, mine } = choice, textSize = first(x, mine, mine.pages, mine.rest.length > 0 ? { shown: mine.f.pages[0]!.rows.length, all: own.funds.length - 1 } : undefined);
    const rest = mine.rest.length === 0 ? mine.f.size : fundSlides(mine.rest, mine.pages - 1, mine.columns, 2, mine.pages, (rows) => c54FundHeading(rows, own.when));
    return result(x.kind, mine.pages, mine.c.size, Math.min(mine.f.size, rest), textSize);
  }
  const { c, columns, fundPages } = choice;
  const pages = c.pages.length + fundPages;
  let textSize = 0;
  c.pages.forEach((page, i) => {
    const s = slideOf(i + 1, pages);
    const strip = i === 0 && own.tiles.length > 0;
    if (strip) addKpiStrip(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w: width, h: KPI_STRIP_LAYOUT.hSub }, own.tiles, inp.id, true);
    const y0 = strip ? CONTENT_AREA.y + KPI_STRIP_LAYOUT.hSub + L.gap : CONTENT_AREA.y;
    goldHeading(s, { x: CONTENT_AREA.x, y: y0, w: width, h: L.heading }, C54_HEADS.categories, `${inp.id} categories heading`);
    draw(s, c, page, catHeads, CONTENT_AREA.x, y0 + HEAD, `${inp.id} categories table`);
    if (i === c.pages.length - 1) textSize = text(s, y0 + HEAD + heightOf(page) + L.gap, width);
  });
  return result('apart', pages, c.size, fundSlides(own.funds, fundPages, columns, c.pages.length + 1, pages, () => fundsTitle), textSize);
}

export function c54Renderer(inp: C54Input, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== inp.id) throw new Error(`the ${inp.id} renderer cannot draw ${slide.id}`);
    const r = renderC54(pptx, inp, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
