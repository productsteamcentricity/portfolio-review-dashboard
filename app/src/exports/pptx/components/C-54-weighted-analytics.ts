// CR-0052: Portfolio Analytics (C-54), Pre-Rebalancing Portfolio Analytics (C-54:pre) and Post-Rebalancing Portfolio Analytics
// (C-54:post): one slide design for the portfolio now and after the plan. A KPI strip; the categories with their weighted analytics; every
// fund with its share, shaded by what the plan does with it; two or three paragraphs (commentary/rebalancing-analytics.ts). Native
// tables and text. Every figure is views/weighted-analytics.ts'; nothing is computed here. A figure that is not known is "-", never zero.
//
// The page: the two tables side by side with the paragraphs under both; with more funds the fund table takes the whole height of its
// column and the paragraphs stand under the categories; with more than that, or many categories, the fund table has slides of its own.
// One arrangement for the two slides of a plan: `pair` is the other one, and both take the first arrangement that holds them both.

import type { PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, colour, FONT, type Logo } from '../chrome.ts';
import { addKpiStrip, KPI_STRIP_LAYOUT, type KpiStripItem } from '../native-objects.ts';
import { addFittedTable, fittedCell, pageHeights } from '../client-table.ts';
import { DECK_EMPTY, deckAmount, deckDate, deckPct, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, FIT, fitTable, type FitTable } from '../fit.ts';
import { cutToWidth, deckFootnote, type FootSentence } from '../deck-notes.ts';
import { inchBox, type Box } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { TableRowKind } from '../table-style.ts';
import { formatIndian } from '../../../views/format.ts';
import { drawBullets, fitBullets, type RichBullet } from './C-44-portfolio-observations.ts';
import type { Paragraph } from '../../../commentary/rebalancing-analytics.ts';
import { BROAD_INDEX, RETURN_LABEL, SHARPE_LABEL, type AnalyticsFund, type AnalyticsRow, type AnalyticsSide, type FundMove, type WeightedFigure, type WeightedMetric } from '../../../views/weighted-analytics.ts';

export const C54_ID = 'C-54';
export const C54_PRE_ID = 'C-54:pre';
export const C54_POST_ID = 'C-54:post';
export const C54_TITLES: Readonly<Record<string, string>> = { [C54_ID]: 'Portfolio Analytics', [C54_PRE_ID]: 'Pre-Rebalancing Portfolio Analytics', [C54_POST_ID]: 'Post-Rebalancing Portfolio Analytics' };
export const C54_HEADS = { categories: 'CATEGORY ALLOCATION AND WEIGHTED ANALYTICS', funds: 'FUND ALLOCATION', now: 'WHAT THE CURRENT PORTFOLIO LOOKS LIKE', after: 'WHAT CHANGES AFTER REBALANCING' } as const;

export const C54_LAYOUT = {
  gap: 7.2, /** Kept free over the footnote. */ under: 5, heading: 15, /** Cell margins left and right of the two tables: 5 or 4 pt, and 2 pt where fifteen columns take it. */ sides: [5, 4], side: 2,
  /** Widths of the two tables side by side. */
  left: [600, 650], between: 9, rowMax: 26, /** The type the paragraphs are tried in: the first that keeps the piece on fewest slides. */ textSizes: [13, 12, 11], /** Columns of funds on a slide of their own. */ columns: 3, /** Title, three headings, paragraphs, footnote, preview marker. */ textBoxBudget: 7, /** The widest a name may be at the least type: two lines of the narrowest column. */ nameMax: 300,
} as const;

/** The columns of the category table after its name; the score's only with a pack. */
export const C54_METRICS: ReadonlyArray<readonly [WeightedMetric, string]> = [
  ['score', 'Score %'], ['r1y', '1Y %'], ['r3y', '3Y %'], ['r5y', '5Y %'], ['beta', 'Beta'], ['sd', 'SD %'], ['alpha', 'Alpha %'], ['sortino', 'Sortino'], ['sharpe', 'Sharpe'], ['dc', 'Down Cap. %'], ['roll3y', '3Y Roll %'],
];
/** Beside a figure that rests on a part of its line's value only; C54_NOTE says so. */
export const PART_MARK = '*';
/** D442: a fund the plan buys may be a mutual fund, and it is not on record: the footnotes of C-54:post and C-55. */
export const FUNDS_NOT_KNOWN = `${DECK_EMPTY.unknown}: whether a fund the plan buys is a mutual fund is not on record.`;
export const isPart = (f: WeightedFigure): boolean => formatIndian(f.covered * 100) !== '100.00';
export const figureText = (f: WeightedFigure | null): string => (f === null ? DECK_EMPTY.none : `${formatIndian(f.v)}${isPart(f) ? PART_MARK : ''}`);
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
/** The tiles: a figure that is not known has none. After the plan each carries the figure before it; a weighted one what it covers, on both sides. */
export function c54Tiles(side: AnalyticsSide, before: AnalyticsSide | null): KpiStripItem[] {
  const out: KpiStripItem[] = [];
  const add = (label: string, now: string | null, was: string | null, sub: string, cover = ''): void => {
    if (now !== null) out.push({ value: now, label, negative: isRed(now), ...(before ? { sub: cover ? (was?.endsWith(` ${cover}`) ? `Before: ${was.slice(0, -cover.length - 1)}; both ${cover}` : `${cover} (${was === null ? 'before: not available' : `was ${was}`})`) : `Before: ${was ?? 'not available'}` } : sub ? { sub } : {}) });
  };
  const t = side.a.total, b = before?.a.total ?? null;
  const others = side.a.funds.filter((f) => !f.fund).length;
  add('Mutual funds held', t.funds === null ? null : String(t.funds), b && b.funds !== null ? String(b.funds) : null, others > 0 ? `and ${others} other ${others === 1 ? 'holding' : 'holdings'}` : 'each scheme once');
  const fig = (k: WeightedMetric, label: string, show: (v: number) => string): void => { const x = t.m[k], y = b?.m[k] ?? null; add(label, x ? show(x.v) : null, y ? `${show(y.v)} ${covers(y)}` : null, x ? `${covers(x)} of the value` : '', x ? covers(x) : ''); };
  if (side.a.hasScore) fig('score', 'Score (weighted)', deckPct);
  fig('r3y', RETURN_LABEL.r3y, deckPct);
  fig('sharpe', SHARPE_LABEL, formatIndian);
  fig('alpha', '3Y alpha (weighted)', deckPct);
  add(`Equity overlap with ${BROAD_INDEX}`, side.indexOverlap === null ? null : deckPct(side.indexOverlap), before?.indexOverlap == null ? null : deckPct(before.indexOverlap), 'by weight in common');
  return out;
}

/** How the figures are read: printed over the footnote, never left out. */
/** Two lines under every slide of the piece: first what the figures are, then their dates and what is missing. The sheet has the definitions in full. */
export function c54Footnote(side: AnalyticsSide, before: AnalyticsSide | null, asOnText: string | null, extra: readonly FootSentence[] = []): FootSentence[] {
  const a = side.a, m = [a.total.m, ...(before ? [before.a.total.m] : [])];
  const has = (k: WeightedMetric): boolean => m.some((x) => x[k] !== null);
  const dates = a.returnDates.map(deckDate).join(' and ');
  const risk = a.total.m.alpha ?? a.total.m.sharpe;
  return [
    C54_METRICS.some(([k]) => has(k)) ? `Weighted: the funds' figures averaged by market value, not the portfolio's own figure; ${PART_MARK} rests on a part of the line's value.` : null,
    has('beta') || has('alpha') || has('dc') ? 'Beta, alpha and down capture are measured against the index of each fund\'s category, so an average mixes benchmarks.' : null,
    [...(asOnText ? [`Portfolio as on ${asOnText}`] : []), ...(dates ? [`returns to ${dates}, 3Y and 5Y a year`] : []), ...(risk && a.riskDate ? [`risk ratios over 3Y to ${a.riskDate}, equity funds only`] : [])].join('; ').replace(/^./, (c) => c.toUpperCase()).concat('.'),
    ...extra, // the money a plan leaves unplaced is said before anything that may be dropped
    a.total.funds === null ? FUNDS_NOT_KNOWN : null,
    before ? ['Past record of the funds held after the plan, not a forecast.', 'Past record, not a forecast.'] : null,
    a.planSwitched ? 'A switch between two plans of one scheme is no change of fund.' : null,
    a.directUnscored ? 'A Direct plan has no score: the score is given to the Regular plan.' : null,
    '"-": not available.',
    a.directRatios ? 'The ratios of a Direct plan are the scheme\'s.' : null,
    side.indexOverlap === null ? null : `${BROAD_INDEX}: read through its largest index fund.`,
  ];
}

export type C54Input = { id: string; side: AnalyticsSide; /** After the plan: the portfolio now. */ before: AnalyticsSide | null; unit: DisplayUnit; paragraphs: readonly Paragraph[]; asOnText: string | null; extra?: readonly FootSentence[]; /** The other slide of the plan: the two have one arrangement. */ pair?: C54Input | null };
export type C54Result = { pages: number; layout: 'beside' | 'column' | 'apart'; footnote: string; sizes: { categories: number; funds: number; text: number }; charts: [] };

const kinds = { isTotal: (r: Line) => r.kind === 'grandTotal', isGroupHeader: (r: Line) => r.kind === 'sleeve', totalOnce: true };

/** A gold band with a heading in it, one text box. */
export function goldHeading(slide: PptxSlide, box: Box, text: string, name: string): void {
  slide.addText(xmlSafe(text), { ...inchBox(box), fontFace: FONT, fontSize: 9.5, bold: true, color: colour('ink'), fill: { color: colour('tan') }, align: 'left', valign: 'middle', margin: [4, 4, 0, 0], objectName: name });
}
const bulletsOf = (ps: readonly Paragraph[]): RichBullet[] => ps.map((p) => [{ text: `${xmlSafe(p.lead)} `, bold: true }, { text: xmlSafe(p.text) }]);
const INDENT = 12;
/** The height the paragraphs take at this type, in a box of this width. */
export function textNeed(ps: readonly Paragraph[], w: number, size: number, measure: Measure): number {
  let lo = 0, hi = 600;
  for (let i = 0; i < 14; i++) { const h = (lo + hi) / 2, p = fitBullets(bulletsOf(ps), { x: 0, y: 0, w, h }, size, INDENT, measure, size); if (p.length === 1 && p[0]!.size >= size) hi = h; else lo = h; }
  return hi;
}
export function drawParagraphs(slide: PptxSlide, ps: readonly Paragraph[], box: Box, heading: string, id: string, max: number, measure: Measure): number {
  goldHeading(slide, { ...box, h: C54_LAYOUT.heading }, heading, `${id} text heading`);
  const own = { x: box.x, y: box.y + C54_LAYOUT.heading + 4, w: box.w, h: box.h - C54_LAYOUT.heading - 4 };
  const page = fitBullets(bulletsOf(ps), own, max, INDENT, measure, Math.min(...C54_LAYOUT.textSizes))[0]!;
  drawBullets(slide, page, own, INDENT, `${id} text`);
  return page.size;
}

type Fit = FitTable<Line>;
type Page = Fit['pages'][number];
const ONE_PAGE = ['beside', 'column'] as const;
/** One arrangement of the two tables and the text on one slide. */
type Arrangement = { kind: (typeof ONE_PAGE)[number]; left: number; size: number };
/** In the order of preference; the fifteen columns with a score take the wider place first. */
const arrangements = (score: boolean): Arrangement[] => [...C54_LAYOUT.left].sort((a, b) => (score ? b - a : a - b)).flatMap((left) => ONE_PAGE.flatMap((kind) => C54_LAYOUT.textSizes.map((size) => ({ kind, left, size }))));
const heightOf = (p: Page): number => pageHeights(p).reduce((a, h) => a + h, 0);
const one = (t: Fit | null): t is Fit => t !== null && t.fits && t.pages.length === 1;
const HEAD = C54_LAYOUT.heading + 3, TEXT_HEAD = C54_LAYOUT.heading + 4;
const TOP = CONTENT_AREA.y + KPI_STRIP_LAYOUT.hSub + C54_LAYOUT.gap;
const BOTTOM = CONTENT_AREA.y + CONTENT_AREA.h - C54_LAYOUT.under;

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
    // figures of neighbouring columns stand apart: the narrow margin only when no wider one holds the table at 9.5 pt
    for (const side of L.sides) try { const t = at(side); if (one(t) && t.size >= 9.5) return t; } catch (e) { if (!(e instanceof RangeError)) throw e; }
    return at(L.side);
  };
  /** Null when the columns are too many for the width: another arrangement is wider. */
  const tried = (...a: Parameters<typeof fit>): Fit | null => { try { return a[1] < 60 ? null : fit(...a); } catch (e) { if (e instanceof RangeError) return null; throw e; } };
  const onOne = (x: Arrangement): { c: Fit; f: Fit } | null => {
    const room = BOTTOM - TOP - HEAD, text = textNeed(inp.paragraphs, x.kind === 'beside' ? width : x.left, x.size, measure) + TEXT_HEAD + L.gap;
    const c = tried(x.left, room - text, catHeads, cats, catShares, L.rowMax);
    if (!one(c)) return null;
    const f = tried(width - x.left - L.between, x.kind === 'beside' ? room - text : room, fundHeads, funds, fundShares, L.rowMax);
    return one(f) ? { c, f } : null;
  };
  // the categories across the slide with the paragraphs under them: on one slide in the first type that allows it
  const room = CONTENT_AREA.h - L.under - HEAD, strip = KPI_STRIP_LAYOUT.hSub + L.gap;
  const across = (): Fit => {
    const at = (size: number): Fit => {
      const need = textNeed(inp.paragraphs, width, size, measure) + TEXT_HEAD + L.gap;
      return fit(width, room, catHeads, cats, catShares, L.rowMax, (rows) => (rows.includes(cats[0]!) ? strip : 0) + (rows.includes(cats[cats.length - 1]!) ? need : 0));
    };
    return L.textSizes.map(at).reduce((a, t) => (t.pages.length < a.pages.length ? t : a));
  };
  // the funds in columns on slides of their own
  const columnsLeast = Math.min(L.columns, Math.max(2, Math.ceil((funds.length * 15.5) / (room - 16))));
  const colW = (columns: number): number => (width - L.between * (columns - 1)) / columns;
  const split = (n: number, columns: number): Line[][][] => Array.from({ length: n }, (_x, p) => {
    const own = funds.slice(Math.round((funds.length * p) / n), Math.round((funds.length * (p + 1)) / n)), rows = Math.ceil(own.length / columns);
    return Array.from({ length: columns }, (_y, k) => own.slice(k * rows, (k + 1) * rows)).filter((x) => x.length > 0);
  });
  // every column is sized with the Total in it, the widest figures of the list, so that all take one type and one set of widths
  const sum = funds[funds.length - 1]!;
  const inColumns = (n: number, columns: number): Fit[][] => split(n, columns).map((parts) => parts.map((x) => {
    if (x.includes(sum)) return fit(colW(columns), room, fundHeads, x, fundShares, 32);
    const t = fit(colW(columns), room, fundHeads, [...x, sum], fundShares, 32);
    return { ...t, pages: t.pages.map((p) => (p.rows.includes(sum) ? { ...p, rows: p.rows.slice(0, -1), rowH: p.rowH.slice(0, -1) } : p)) };
  }));
  /** As few slides as hold every fund: one more while a column of one of them is too tall (long names take two lines). */
  const fundPagesLeast = (columns: number): number => {
    let n = Math.max(1, Math.ceil(funds.length / (columns * Math.floor((room - 28) / 13.2))));
    while (n < funds.length && inColumns(n, columns).some((ts) => ts.some((x) => !one(x)))) n++;
    return n;
  };
  return { when, score, catHeads, fundHeads, funds, onOne, across, columnsLeast, colW, inColumns, fundPagesLeast } as const;
}

export function renderC54(pptx: PptxPresentation, inp: C54Input, opts: { logo: Logo | null; previewMarker: string | null; measure: Measure }): C54Result {
  const { measure } = opts;
  const L = C54_LAYOUT, width = CONTENT_AREA.w;
  const own = sizing(inp, measure), pair = inp.pair ? sizing(inp.pair, measure) : null;
  const { catHeads, fundHeads } = own;
  const foot = deckFootnote(c54Footnote(inp.side, inp.before, inp.asOnText, inp.extra), measure);
  const heading = own.when === 'post' ? C54_HEADS.after : C54_HEADS.now;
  const fundsTitle = c54FundHeading(own.funds, own.when);
  const draw = (slide: PptxSlide, t: Fit, page: Page, header: string[], x: number, y: number, name: string): void => addFittedTable(slide, t, { x, y, name }, [
    header.map((h): PptxTableCell => fittedCell(t, 'header', h)),
    ...page.rows.map((r) => r.cells.map((c, i): PptxTableCell => fittedCell(t, r.kind, c, { name: i === 0, negative: i > 1 && isRed(c) }))),
  ], pageHeights(page));
  const slideOf = (page: number, pages: number): PptxSlide => chromeSlide(pptx, { title: C54_TITLES[inp.id]!, page, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const first = (pages: number): PptxSlide => {
    const s = slideOf(1, pages);
    addKpiStrip(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w: width, h: KPI_STRIP_LAYOUT.hSub }, c54Tiles(inp.side, inp.before), inp.id, true);
    return s;
  };
  const text = (s: PptxSlide, y: number, w: number): number => drawParagraphs(s, inp.paragraphs, { x: CONTENT_AREA.x, y, w, h: BOTTOM - y }, heading, inp.id, 14, measure);
  const result = (layout: C54Result['layout'], pages: number, c: number, f: number, size: number): C54Result => ({ pages, layout, footnote: foot.text, sizes: { categories: c, funds: f, text: size }, charts: [] });

  // 1. one slide: the first arrangement that holds this side and the other side of the plan
  for (const x of arrangements(own.score)) {
    const t = own.onOne(x);
    if (t === null || (pair && pair.onOne(x) === null)) continue;
    const s = first(1), rightX = CONTENT_AREA.x + x.left + L.between;
    goldHeading(s, { x: CONTENT_AREA.x, y: TOP, w: x.left, h: L.heading }, C54_HEADS.categories, `${inp.id} categories heading`);
    goldHeading(s, { x: rightX, y: TOP, w: width - x.left - L.between, h: L.heading }, fitHeading(fundsTitle, width - x.left - L.between, measure), `${inp.id} funds heading`);
    draw(s, t.c, t.c.pages[0]!, catHeads, CONTENT_AREA.x, TOP + HEAD, `${inp.id} categories table`);
    draw(s, t.f, t.f.pages[0]!, fundHeads, rightX, TOP + HEAD, `${inp.id} funds table`);
    const c = heightOf(t.c.pages[0]!), f = heightOf(t.f.pages[0]!);
    return result(x.kind, 1, t.c.size, t.f.size, text(s, TOP + HEAD + (x.kind === 'beside' ? Math.max(c, f) : c) + L.gap, x.kind === 'beside' ? width : x.left));
  }
  // 2. the categories across the slide with the paragraphs under them, then the funds in columns: as many slides on both sides
  const c = own.across();
  const columns = Math.max(own.columnsLeast, pair?.columnsLeast ?? 0);
  const fundPages = Math.min(own.funds.length, Math.max(own.fundPagesLeast(columns), pair?.fundPagesLeast(columns) ?? 0));
  const pages = c.pages.length + fundPages;
  let textSize = 0;
  c.pages.forEach((page, i) => {
    const s = i === 0 ? first(pages) : slideOf(i + 1, pages);
    const y0 = i === 0 ? TOP : CONTENT_AREA.y;
    goldHeading(s, { x: CONTENT_AREA.x, y: y0, w: width, h: L.heading }, C54_HEADS.categories, `${inp.id} categories heading`);
    draw(s, c, page, catHeads, CONTENT_AREA.x, y0 + HEAD, `${inp.id} categories table`);
    if (i === c.pages.length - 1) textSize = text(s, y0 + HEAD + heightOf(page) + L.gap, width);
  });
  let size = 0;
  own.inColumns(fundPages, columns).forEach((fitted, p) => {
    const s = slideOf(c.pages.length + p + 1, pages);
    goldHeading(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w: width, h: L.heading }, fundsTitle, `${inp.id} funds heading`);
    const least = fitted.reduce((a, t) => (t.size < a.size || (t.size === a.size && t.widths[0]! < a.widths[0]!) ? t : a));
    size = least.size;
    // the lines of the columns stand level: where every row of a column has one height, all take the least of them
    const parts = fitted.map((t) => t.pages[0]!), even = parts.every((x) => x.rowH.every((h) => Math.abs(h - x.rowH[0]!) < 0.01));
    const level = Math.min(...parts.map((x) => x.rowH[0]!)), headerH = Math.max(...parts.map((x) => x.headerH));
    fitted.forEach((x, i) => {
      const t: Fit = { ...x, size: least.size, margin: least.margin, widths: least.widths }, page = parts[i]!;
      draw(s, t, even ? { ...page, headerH, rowH: page.rowH.map(() => level) } : page, fundHeads, CONTENT_AREA.x + i * (own.colW(columns) + L.between), CONTENT_AREA.y + HEAD, `${inp.id} funds table ${i + 1}`);
    });
  });
  return result('apart', pages, c.size, size, textSize);
}

export function c54Renderer(inp: C54Input, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== inp.id) throw new Error(`the ${inp.id} renderer cannot draw ${slide.id}`);
    const r = renderC54(pptx, inp, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
