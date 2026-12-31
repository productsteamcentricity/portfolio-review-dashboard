// C-17 overlap-matrix (CR-0038, to the client-ready deck's Fund Overlap Matrix; parity rows E-59, DA-14; KI-002): the overlap of
// every pair of equity funds of ONE scope on ONE slide, as section 4 shows it (views/overlap.ts buildOverlapVM for the funds ticked
// on screen): a dark panel with the legend once, and a native table whose rows read "n. Fund name" (cut with an ellipsis) and whose
// columns carry the numbers. Every pair's figure is the view-model's, as it prints it, but for the percent sign, which a crowded
// matrix leaves to its heading; the diagonal is 100.00% by definition.
//
// Equity funds only (CR-0038, the owner's client-ready deck: this replaces, for the deck alone, the hybrid rows of KI-402 and
// D-025's rider; the screen's matrix still lists the hybrid funds ticked). The funds are numbered from 1 in the order shown, so a
// number can differ from the screen's. A scope with fewer than two equity funds keeps every fund ticked, and the footnote says how a
// hybrid fund is measured. Arbitrage funds are in no overlap (CR-0076); where one is held, the footnote says so once. Where more funds are ticked than one slide holds at the least type size (c17Capacity), the slide shows
// the largest by value, always with the pair of the highest overlap, and the footnote gives the count of both.
//
// Heat fills: the cut-offs the owner ruled on 7 Dec 2026, "15 / 35 / 50 everywhere" (KI-401), read from views/overlap.ts and judged
// on the figure AS PRINTED (two decimals), so the fill never contradicts the text. A pair without a figure prints NA on white.

import type { OverlapCellVM, OverlapFundVM, OverlapVM } from '../../../views/overlap-vm.ts';
import { HEAT_BAND_FROM_PCT, overlapHeatBandOf } from '../../../views/overlap.ts';
import { SHAPE, type PptxBorder, type PptxPresentation, type PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, colour, contrastRatio, FONT, normaliseColour, typeSize, type Logo } from '../chrome.ts';
import { overlapInsight } from '../../../views/insights.ts';
import { cutToWidth, deckFootnote, plainFigure, proposedTitle, uploadSentence } from '../deck-notes.ts';
import { FIT } from '../fit.ts';
import type { Measure } from '../measure.ts';
import { inchBox, type Box } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';
import type { PostVariant } from './C-15-analytics-equity.ts';
import type { UploadItem } from '../../upload-marks.ts';

export const C17_ID = 'C-17';
/** The slide title (deck A's "Overlap matrix"): a default awaiting the owner. */
export const C17_TITLE = 'Overlap Matrix';

/** §2.1 "Overlap heat" (the colours are not in tokens.json yet): from each lower limit, percent. The lower limits are the
 * owner's ruling of 7 Dec 2026 (KI-401), read from views/overlap.ts; the fills and the label words stay defaults awaiting the
 * owner. */
export const C17_BANDS = [
  { band: 'low', from: HEAT_BAND_FROM_PCT.low, fill: '#F2E9DC', label: 'Under 15%' },
  { band: 'medium', from: HEAT_BAND_FROM_PCT.medium, fill: '#DCC4A5', label: '15% to under 35%' },
  { band: 'high', from: HEAT_BAND_FROM_PCT.high, fill: '#C49A66', label: '35% to under 50%' },
  { band: 'very-high', from: HEAT_BAND_FROM_PCT['very-high'], fill: '#8C6A43', label: '50% and above' },
] as const;
/** CR-0042: a grey (grey75), outside the scale: a fund against itself is no overlap. */
export const C17_DIAGONAL = '#BFBFBF';
/** W-62b follow-up 3: the legend's swatches: the bands, then the diagonal's fill. */
export const C17_LEGEND: ReadonlyArray<{ fill: string; label: string }> = [...C17_BANDS, { fill: C17_DIAGONAL, label: 'The same fund' }];
/** The dark panel's colours, measured on the client-ready deck (not in tokens.json). */
export const C17_DARK = { ground: '#233140', ink: '#EDE6DA', line: '#3E4C5B' } as const;

/** Points. */
export const C17_LAYOUT = {
  panel: { x: 13, y: 72, w: 934, h: 423 } as Box,
  pad: 6,
  legendH: 18,
  /** A number column at its widest, the tallest header and fund row (CR-0043: a few funds do not stretch over the whole panel; CR-0049: two of them still use most of it), and the name column's least and greatest share of the width. */
  colMax: 160, headMax: 40, rowMax: 145, name: { min: 190, max: 0.45 },
  /** Cell margins [top, right, bottom, left]. */
  margin: [1.5, 1, 1.5, 1] as [number, number, number, number],
  nameMargin: [1.5, 3, 1.5, 6] as [number, number, number, number],
  /** Title, footnote, preview marker, the legend. */
  textBoxBudget: 4,
  layering: [{ under: 'C-17 panel', over: ['C-17 legend', 'C-17 matrix'], contained: true }],
} as const;

/** The fill of a pair cell, from its figure as printed ("35.00%"); null for white (no figure, a dash). */
export function c17Fill(cell: Pick<OverlapCellVM, 'kind' | 'figure'>): string | null {
  if (cell.kind === 'self') return C17_DIAGONAL;
  const f = cell.figure;
  if (!f || f.value.kind !== 'value') return null;
  const printed = Number(f.display.text.replace(/[%,]/g, () => ''));
  if (!Number.isFinite(printed)) return null;
  const band = overlapHeatBandOf(printed);
  return C17_BANDS.find((b) => b.band === band)!.fill;
}

/** Whether the slide exists: two or more funds ticked and the engine gives the overlap. */
export function c17Included(vm: OverlapVM | null | undefined): boolean {
  return !!vm && vm.unavailable === null && vm.matrix.fundIndexes.length >= 2;
}

export type C17Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string;
  /** W-177: the post-rebalancing variant (C-15 has the type). */
  post?: PostVariant;
  /** W-74: the funds read from an uploaded statement, by the engine's fund index (upload-marks.ts overlapUploadItems). */
  uploaded?: ReadonlyMap<number, UploadItem>;
  /** W-187: the live insight sentence (views/insights.ts overlapInsight); the footnote carries it, worked out on the funds shown. */
  insight?: string | null;
};
export type C17Figure = { key: string; page: number; row: number; col: number; text: string };
export type C17Result = { pages: number; /** The equity funds the matrix shows, and all of them. */ shown: number; of: number; overflowNotes: string[]; figures: C17Figure[]; charts: []; fills: Array<{ key: string; fill: string | null }>; footnotes: string[]; insight: null };

/** The table's place in the panel. */
const TABLE: Box = (() => {
  const { panel, pad, legendH } = C17_LAYOUT;
  return { x: panel.x + pad, y: panel.y + 4 + legendH, w: panel.w - 2 * pad, h: panel.h - 4 - legendH - pad };
})();
const [MT, MR, MB, ML] = C17_LAYOUT.margin;

/** CR-0042: points of air beside "100.00%", kept where a size at most two points smaller gives it and cuts no further name. */
const AIR = 5;

type Grid = { size: number; headH: number; rowH: number; nameW: number; colW: number; percent: boolean };
/** The matrix of `n` funds at the largest type size that holds it, or null when the least size does not. */
export function c17Grid(n: number, names: readonly string[], measure: Measure): Grid | null {
  const L = C17_LAYOUT;
  const at = (size: number, percent: boolean, air = 0): Grid | null => {
    const least = Math.ceil(measure.width(percent ? '100.00%' : '100.00', size, false)) + ML + MR + air;
    const headH = Math.min(L.headMax, TABLE.h / (n + 1));
    const rowH = Math.min(L.rowMax, (TABLE.h - headH) / n);
    if (rowH < Math.max(FIT.table.rowTight, size * FIT.leading + MT + MB)) return null;
    const longest = Math.max(...names.map((t) => measure.width(t, size, false))) + 12;
    const nameW = Math.min(Math.max(L.name.min, Math.min(longest, TABLE.w * L.name.max)), TABLE.w - n * least);
    if (nameW < L.name.min) return null;
    // Columns share the room up to their widest; the names take what is left, so the table fills the panel's width.
    const colW = Math.min(L.colMax, (TABLE.w - nameW) / n);
    return { size, headH, rowH, nameW: TABLE.w - n * colW, colW, percent };
  };
  for (const percent of [true, false]) {
    for (let size: number = percent ? FIT.table.max : FIT.table.min; size >= (percent ? FIT.table.min : FIT.table.denseMin); size -= FIT.step) {
      const g = at(size, percent);
      if (!g) continue;
      const least = percent ? FIT.table.min : FIT.table.denseMin;
      const cut = (x: Grid): number => names.filter((t) => measure.width(t, x.size, false) > x.nameW - 11).length;
      const near = [0, 1, 2, 3, 4].map((k) => size - k * FIT.step).filter((s) => s >= least).flatMap((s) => at(s, percent, AIR) ?? []);
      // The names whole as well, where one of these sizes holds them.
      return near.find((x) => cut(x) === 0) ?? near.find((x) => cut(x) <= cut(g)) ?? g;
    }
  }
  return null;
}
/** The most funds one slide holds. */
export function c17Capacity(measure: Measure): number {
  let n = 2;
  while (c17Grid(n + 1, ['x'], measure)) n++;
  return n;
}

/** The view-model on the funds at these places of its matrix, renumbered from 1. */
function onFunds(vm: OverlapVM, at: readonly number[]): OverlapVM {
  const fundIndexes = at.map((r) => vm.matrix.fundIndexes[r] as number);
  const funds = fundIndexes.map((ix, k) => ({ ...(vm.funds.find((f) => f.index === ix) as OverlapFundVM), number: k + 1 }));
  return { ...vm, funds, matrix: { fundIndexes, cells: at.map((r) => at.map((c) => (vm.matrix.cells[r] as OverlapCellVM[])[c] as OverlapCellVM)) } };
}

/** The funds the slide shows: the equity funds, at most `most` of them, always with their closest pair; `hybridsOut`: the hybrid
 * funds left out. The deck's highest overlap is overlapInsight on `c17Shown(vm, most).vm` (D306: the equity funds' basis). */
export function c17Shown(vm: OverlapVM, most: number): { vm: OverlapVM; of: number; hybrids: boolean; hybridsOut: number; added: boolean } {
  const hybrid = new Set(vm.hybridFundIndexes);
  const all = vm.matrix.fundIndexes.map((_x, r) => r);
  const equity = all.filter((r) => !hybrid.has(vm.matrix.fundIndexes[r] as number));
  const hybrids = equity.length < 2;
  const use = hybrids ? all : equity;
  const hybridsOut = all.length - use.length;
  if (use.length <= most) return { vm: onFunds(vm, use), of: use.length, hybrids, hybridsOut, added: false };
  let best: { r: number; c: number; v: number } | null = null;
  for (const r of use) for (const c of use) {
    const f = c > r ? (vm.matrix.cells[r] as OverlapCellVM[])[c]?.figure : null;
    if (f && f.value.kind === 'value' && f.value.v > (best?.v ?? -1)) best = { r, c, v: f.value.v };
  }
  const cmv = new Map(vm.funds.map((f) => [f.index, f.cmv.value.kind === 'value' ? f.cmv.value.v : 0]));
  const size = (r: number): number => cmv.get(vm.matrix.fundIndexes[r] as number) ?? 0;
  const keep = new Set<number>(best ? [best.r, best.c] : []);
  const bySize = [...use].sort((a, b) => size(b) - size(a) || a - b);
  const added = [...keep].some((r) => bySize.indexOf(r) >= most);
  for (const r of bySize) if (keep.size < most) keep.add(r);
  return { vm: onFunds(vm, use.filter((r) => keep.has(r))), of: use.length, hybrids, hybridsOut, added };
}

/** The date of the company lists, when the view-model's sentence gives one date for all of them. */
function listsDate(asOn: string): string | null {
  const dates = [...new Set(asOn.match(/\b\d{1,2} [A-Z][a-z]{2} \d{4}\b/g) ?? [])];
  return dates.length === 1 ? `Company lists as on ${dates[0] as string}${/no date/.test(asOn) ? ', where the source gives a date' : ''}.` : null;
}

export function renderC17(pptx: PptxPresentation, source: OverlapVM, opts: C17Options): C17Result {
  if (!c17Included(source)) throw new Error('C-17: fewer than two funds with an overlap');
  const { measure } = opts;
  const L = C17_LAYOUT;
  const pick = c17Shown(xmlSafeCopy(source), c17Capacity(measure));
  const vm = pick.vm;
  const n = vm.funds.length;
  const names = vm.funds.map((f) => `${f.number}. ${f.label}`);
  const g = c17Grid(n, names, measure);
  if (!g) throw new Error(`C-17: ${n} funds do not fit one slide`);
  const short = (label: string): string => cutToWidth(label, 230, typeSize('footnote'), false, measure);
  const brief: OverlapVM = { ...vm, funds: vm.funds.map((f) => ({ ...f, label: short(f.label) })) };
  const mode = /Keeping one/.test(opts.insight ?? '') ? 'RB' : 'RO';
  const highest = [overlapInsight(vm, mode), overlapInsight(vm, 'RO'), overlapInsight(brief, 'RO')].filter((x): x is string => x !== null)
    .map((x) => (pick.hybrids ? x : x.replace(/^Highest overlap:/, () => 'Highest overlap among the equity funds:').replace(/^No fund pair /, () => 'No pair of the equity funds ')));
  const uploads = vm.funds.flatMap((f) => { const u = opts.uploaded?.get(f.index); return u ? [u] : []; });
  const left = vm.notCovered.length;
  const hybridsOut = pick.hybridsOut + (vm.hybridsNotTicked ?? 0);
  const sentences = [
    n < pick.of ? `Showing ${n} of ${pick.of} equity funds with a company list, ${pick.added ? 'the largest by value and the pair with the highest overlap' : 'the largest by value'}.` : null,
    highest,
    hybridsOut > 0 ? `${hybridsOut} hybrid ${hybridsOut === 1 ? 'fund is' : 'funds are'} not shown.` : null,
    ...(opts.post?.lead ?? []).map((x) => (x.includes(';') ? `${x.slice(0, x.indexOf(';'))}.` : x)),
    pick.hybrids && vm.hybridFundIndexes.length > 0 ? vm.measureNote : null,
    vm.arbitrageNote ?? null,
    left > 0 ? `${left} other ${left === 1 ? 'holding has' : 'holdings have'} no company list and ${left === 1 ? 'is' : 'are'} not shown.` : null,
    uploadSentence(uploads, ['fund', 'funds']),
    listsDate(vm.asOn),
  ];
  // One line; a second only where a limit of the matrix would otherwise go unsaid.
  const one = deckFootnote(sentences, measure, 1);
  const foot = one.dropped.length === 0 ? one : deckFootnote(sentences, measure);
  const slide = chromeSlide(pptx, { title: opts.post?.title ?? C17_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const tableH = g.headH + g.rowH * n;
  slide.addShape(SHAPE.rect, { ...inchBox({ ...L.panel, h: TABLE.y - L.panel.y + tableH + L.pad }), fill: { color: normaliseColour(C17_DARK.ground) }, line: { color: normaliseColour(C17_DARK.ground), width: 0.75 }, objectName: `${C17_ID} panel` });
  slide.addText([
    { text: `Overlap of each pair, % of the fund${g.percent ? '' : ' (figures in %)'}`, options: { bold: true } },
    ...C17_LEGEND.flatMap((b) => [{ text: '      \u25A0 ', options: { color: normaliseColour(b.fill) } }, { text: b.label }]),
  ], {
    ...inchBox({ x: TABLE.x, y: L.panel.y + 2, w: TABLE.w, h: L.legendH }), fontFace: FONT, fontSize: typeSize('insightText'), color: normaliseColour(C17_DARK.ink), align: 'left', valign: 'middle', margin: [6, 0, 0, 0], objectName: `${C17_ID} legend`,
  });
  const edge: PptxBorder = { type: 'solid', pt: 0.5, color: normaliseColour(C17_DARK.line) };
  const border: [PptxBorder, PptxBorder, PptxBorder, PptxBorder] = [edge, edge, edge, edge];
  const dark = (text: string, bold: boolean, align: 'left' | 'center'): PptxTableCell => ({ text, options: { bold, color: normaliseColour(C17_DARK.ink), fill: { color: normaliseColour(C17_DARK.ground) }, align, valign: 'middle', border, margin: align === 'left' ? [...L.nameMargin] : [...L.margin] } });
  const figures: C17Figure[] = [];
  const fills: C17Result['fills'] = [];
  const rows: PptxTableCell[][] = [
    [dark('Fund', true, 'left'), ...vm.funds.map((f) => dark(String(f.number), true, 'center'))],
    ...vm.matrix.cells.map((row, r) => [
      dark(cutToWidth(names[r] as string, g.nameW - 11, g.size, false, measure), false, 'left'),
      ...row.map((cell, c): PptxTableCell => {
        const fill = c17Fill(cell);
        fills.push({ key: cell.key, fill });
        const bg = fill ?? colour('white');
        const ink = contrastRatio(colour('textBody'), bg) >= 4.5 ? colour('textBody') : colour('white');
        const whole = cell.figure ? plainFigure(cell.figure) : cell.text;
        if (cell.figure) figures.push({ key: cell.figure.key, page: 1, row: r + 1, col: c + 1, text: whole });
        return { text: g.percent ? whole : whole.replace(/%$/, () => ''), options: { color: ink, fill: { color: normaliseColour(bg) }, align: 'center', valign: 'middle', border, margin: [...L.margin] } };
      }),
    ]),
  ];
  slide.addTable(rows, {
    ...inchBox({ x: TABLE.x, y: TABLE.y, w: TABLE.w, h: tableH }), colW: [g.nameW, ...vm.funds.map(() => g.colW)].map((w) => w / 72), rowH: rows.map((_r, i) => (i === 0 ? g.headH : g.rowH) / 72),
    fontFace: FONT, fontSize: g.size, margin: [...L.margin], autoPage: false, objectName: `${C17_ID} matrix`,
  });
  return { pages: 1, shown: n, of: pick.of, overflowNotes: foot.dropped, figures, charts: [], fills, footnotes: [foot.text], insight: null };
}

/** C-17 for one scope's overlap view-model (the screen's selection and threshold); the post-rebalancing variant is refused. */
export function c17Renderer(vm: OverlapVM, scopeLabel: string, measure: Measure, uploaded?: ReadonlyMap<number, UploadItem>, post?: PostVariant, insight: string | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== (post ? 'C-17:post' : 'C-17:current')) throw new Error(`the C-17 renderer cannot draw ${slide.id}`);
    const r = renderC17(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, ...(uploaded ? { uploaded } : {}), ...(post ? { post: { ...post, title: proposedTitle(C17_TITLE) } } : { insight }) });
    return { pages: r.pages, charts: r.charts };
  };
}
