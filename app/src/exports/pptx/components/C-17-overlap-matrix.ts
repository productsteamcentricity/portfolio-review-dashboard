// C-17 overlap-matrix (deck-design-system.md §4, §2.1 "Overlap heat", §2.3; parity rows E-59, DA-14; KI-002; deck A slide
// 14): the fund overlap of ONE scope as section 4 shows it (views/overlap.ts buildOverlapVM for the funds ticked and the
// threshold set on screen): a native table, the funds numbered (a row label "n. name", the columns by number), each pair's
// figure as the view-model prints it, the diagonal 100.00% by definition; the count of pairs at or above the threshold and
// the largest of them; the index overlap line, not computed in this version. A matrix wider than COLS funds continues on
// further slides by blocks of columns, and rows that do not fit continue on further slides; no fund or pair is dropped.
//
// Heat fills: the DECK DESIGN SYSTEM's fills (§2.1; diagonal on white) on the cut-offs the owner ruled on 7 Dec 2026, "15 /
// 35 / 50 everywhere" (KI-401): the screen, this slide and the Overlap sheet read them from one place (views/overlap.ts
// HEAT_BAND_FROM_PCT) and judge a figure by one function (overlapHeatBandOf), on the figure AS PRINTED (two decimals), so the
// fill never contradicts the text: a pair at 34.996% prints 35.00% and takes the 35 to under 50 fill (that basis is a default
// awaiting the owner, W-85 question 1). A legend under the matrix prints the bands' limits. A pair the engine gives no figure
// for prints the dash on white; a pair at 0.00% says "No company in common" when it has none, as the screen does. Every
// figure is the view-model's; nothing is computed. W-85, W-98: the list of the hybrid funds ticked ("This applies to: ...",
// KI-402) follows the measure sentence on the slide, by name or, when the names do not fit, by count with the names in the
// notes under the slide.

import type { OverlapCellVM, OverlapFundVM, OverlapVM } from '../../../views/overlap-vm.ts';
import { HEAT_BAND_FROM_PCT, overlapCountSentence, overlapHeatBandOf } from '../../../views/overlap.ts';
import { displayPct } from '../../../views/format.ts';
import { SAME_PORTFOLIO_PCT } from '../../../engine/overlap.ts';
import type { PptxPresentation, PptxSlide, PptxTableCell } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, contrastRatio, FONT, NO_MARGIN, normaliseColour, typeSize, type Logo } from '../chrome.ts';
import { INSIGHT_PLACE, placeInsight, sectionLabel } from '../blocks.ts';
import { INSIGHT_LABEL } from '../../../views/insights.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import {
  addOverflow, C21_LAYOUT, displayText, headerCell, measuredRowHeight, noteBoxHeight, splitFootnote, statusSentences, tableBorders, xmlSafeCopy,
} from './C-21-holdings-sheet.ts';
import { MAX_NOTE_BOX, MIN_TABLE_ROOM, placeLevel, sentence, type Detail, type PostVariant } from './C-15-analytics-equity.ts';
import { uploadLevels, uploadPageDetails, type UploadItem } from '../../upload-marks.ts';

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
  { band: 'very-high', from: HEAT_BAND_FROM_PCT['very-high'], fill: '#A87B45', label: '50% and above' },
] as const;
export const C17_DIAGONAL = '#B98C5A';
/** W-62b follow-up 3: the legend's swatches: the bands, then the diagonal's fill. */
export const C17_LEGEND: ReadonlyArray<{ fill: string; label: string }> = [...C17_BANDS, { fill: C17_DIAGONAL, label: 'The same fund' }];
/** The line on index overlap (moderator's addition 5): the engine exists, no screen view-model carries its figures yet.
 * W-115c (D122 (10), D126; the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them): a
 * client slide does not say "in this version". */
export const C17_INDEX_LINE = 'Overlap with an index is not shown.';
/** The id of the view-model's note that defines the overlap (views/overlap.ts). */
export const C17_OVERLAP_DEF_ID = 'overlap-def';
/** W-115c (amendment c1 of the ticket check TC-21; D122 (10), D126; the Moderator's decisions under the owner's delegation of
 * 10 Dec 2026, he can overturn them): the deck's form of that note, chosen here by the note's id (the screen keeps "the engine
 * reads"): the same definition and line, without the program speaking. */
export const C17_OVERLAP_DEF_DECK = `The overlap of two funds is the sum, over the companies both hold, of the smaller of the two weights, each as a share of the whole fund. A pair from ${displayPct({ kind: 'value', v: SAME_PORTFOLIO_PCT, unit: 'pct', prov: { sources: [], method: 'the same-portfolio line' } }).text} up prints 100.00%: the two are taken as the same portfolio.`;
/** A note of the overlap view-model as this slide prints it (by id; the text of every other note unchanged). */
const deckNote = (n: { id: string; text: string }): string => (n.id === C17_OVERLAP_DEF_ID ? C17_OVERLAP_DEF_DECK : n.text);
/** W-85: the legend's lead (the cut-offs are the owner's ruling of 7 Dec 2026). W-115d1a (the Moderator's decisions D150 (M3)
 * and D151 under the owner's delegation of 10 Dec 2026; he can overturn them; ticket check 27 amendment 4): no pointer to the
 * screen; the four labels under it (C17_BANDS) state the cut-offs, and a test holds them equal to HEAT_BAND_FROM_PCT. W-163 (the
 * Moderator's decision D189 (2) U9, same delegation): "Colours on this slide:". */
export const C17_LEGEND_LEAD = 'Colours on this slide:';
/** W-115d1a (D151 (4), ticket check 27 amendment 5): the matrix's label on the deck; the screen keeps its own label. W-163
 * (D189 (2) U2): "these funds", as the count sentence under it says. */
export const C17_MATRIX_LABEL = 'Overlap of these funds';
/** W-85, W-98: the line that stands for the names of the hybrid funds when they do not fit on the slide (the words "This applies
 * to" are a default awaiting the owner, W-85 question 5); the names go to the notes under the slide. The measure sentence is
 * in the protected lead. */
export function hybridNotePointer(n: number): string {
  return `This applies to ${n === 1 ? '1 fund' : `${n} funds`} of the matrix, named in the notes under this slide.`;
}

export const C17_LAYOUT = {
  x: 13, top: 76, labelH: 25.5, bottom: 495, width: 934,
  /** Funds per block of columns, and the width of a number column. Defaults awaiting the owner. */
  cols: 10, colW: 60,
  legend: { gap: 6, swatchW: 100 },
  /**
   * Text boxes a slide (§8 item 7; decision D10, the Moderator's decision under the owner's delegation of 10 Dec 2026, he
   * can overturn it): the largest count in the AC-20 test decks (title, footnote, preview marker, notes, the label).
   */
  textBoxBudget: 6, // W-187: and the insight's text box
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
  /** W-177: the post-rebalancing variant (C-15's PostVariant). */
  post?: PostVariant;
  /** W-74: the funds read from an uploaded statement, by the engine's fund index (upload-marks.ts overlapUploadItems). */
  uploaded?: ReadonlyMap<number, UploadItem>;
  /** W-187: the live insight sentence (views/insights.ts overlapInsight); none on the post variant (live prints none there). */
  insight?: string | null;
};
export type C17Figure = { key: string; page: number; row: number; col: number; text: string };
export type C17Result = { pages: number; overflowNotes: string[]; figures: C17Figure[]; charts: []; fills: Array<{ key: string; fill: string | null }>; footnotes: string[]; insight?: { page: number } | 'left-out' | null };

// W-62b C-B2: XML-safe whatever the view-model held.
const cellText = (c: OverlapCellVM): string => xmlSafe(c.kind === 'self' ? c.text : `${displayText(c.figure!.display)}${c.commonShown && c.commonText ? ` ${c.commonText}` : ''}`);

/** W-62b F-B1: the funds left out of the matrix, by name, and why that is not a 0% overlap (the view-model's note). */
export function notCoveredSentence(vm: Pick<OverlapVM, 'notCovered' | 'notes'>): string {
  const why = vm.notes.find((n) => n.id === 'not-covered')?.text ?? '';
  return `Not in the matrix, no company list: ${vm.notCovered.map((x) => x.label).join('; ')}. ${why}`.trim();
}

/** W-62c: the line that stands for the names of the funds left out: their count and why, the names in the notes under the slide. */
export function notCoveredPointer(vm: Pick<OverlapVM, 'notCovered' | 'notes'>): string {
  const why = vm.notes.find((n) => n.id === 'not-covered')?.text ?? '';
  const n = vm.notCovered.length;
  return `Not in the matrix, no company list: ${n === 1 ? '1 fund' : `${n} funds`}; their names are in the notes under this slide. ${why}`.trim();
}

export function renderC17(pptx: PptxPresentation, source: OverlapVM, opts: C17Options): C17Result {
  if (!c17Included(source)) throw new Error('C-17: fewer than two funds with an overlap');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C17_LAYOUT;
  const margin = C21_LAYOUT.table.margin[3] as number;
  const idx = vm.matrix.fundIndexes;
  // W-62b follow-up 4: lookups built once (300 funds took 118 s with a search per cell).
  const byIndex = new Map<number, OverlapFundVM>(vm.funds.map((f) => [f.index, f]));
  const fundOf = (i: number): OverlapFundVM => byIndex.get(i) as OverlapFundVM;
  const label = (f: OverlapFundVM): string => `${f.number}. ${f.label}${f.listedMark ? ` (${f.listedMark})` : ''}`;
  const largest = vm.pairs[0];
  const lead = [
    ...(opts.post?.lead ?? []), sentence(xmlSafe(opts.scopeLabel)), sentence(vm.asOn),
    // W-115d1a (D148 (6), D151; ticket item A4): no pointer to the screen; the sentence already says "selected"
    `${overlapCountSentence(vm, true)}.`,
    ...(largest ? [`Largest pair: funds ${fundOf(largest.a).number} and ${fundOf(largest.b).number}, ${displayText(largest.figure.display)}.`] : []),
    ...vm.notes.filter((n) => n.id === C17_OVERLAP_DEF_ID).map(deckNote),
    C17_INDEX_LINE,
    // W-62b F-B1: the basis of the pair figures (how a hybrid or arbitrage fund is measured, the owner's sentence) and
    // what the matrix covers (the funds left out for lack of a company list) are protected: never only in the slide notes.
    vm.measureNote,
  ];
  // W-74, W-74b: the funds of the matrix read from an uploaded statement: the matrix numbers of all of them, the first five by
  // number and name with section 4's mark (the rest named in the notes under the slide), or the count alone when that does not
  // fit; and the dates sentence. On every page (a row label is on the pages of its row only, a column shows a number).
  const marked = idx.filter((i) => opts.uploaded?.has(i));
  const upload = uploadPageDetails('overlapSlide', marked.map((i) => ({ ...opts.uploaded!.get(i)!, label: xmlSafe(fundOf(i).label), prefix: `${fundOf(i).number}. ` })), marked.map((i) => fundOf(i).number));
  // W-62c: the funds left out stay on the slide: by name, or (when the names do not fit) by count behind a pointer.
  // W-85, W-98 (KI-402): the list of the hybrid funds ticked, first, so it follows the measure sentence: by name, or by count
  // when the names would grow the protected note box over the matrix.
  const details: Detail[] = [
    ...(vm.hybridNote ? [{ full: vm.hybridNote, pointer: hybridNotePointer(vm.hybridFundIndexes.length) }] : []),
    ...(vm.notCovered.length ? [{ full: notCoveredSentence(vm), pointer: notCoveredPointer(vm) }] : []),
  ];
  const levels = uploadLevels(upload);
  let level = levels[0]!;
  const general: string[] = [];
  let cap: number = MAX_NOTE_BOX;
  const footOf = (cells: readonly OverlapCellVM[], funds: readonly OverlapFundVM[]) => {
    const ids = new Set([...cells.flatMap((c) => c.figure?.notes ?? []), ...funds.filter((f) => f.listedInPart).flatMap((f) => f.listedPct.notes)]);
    const explaining = [...lead, ...vm.notes.filter((n) => ids.has(n.id)).map(deckNote), ...statusSentences(cells.flatMap((c) => (c.figure ? [c.figure.display] : [])))];
    return placeLevel(explaining, details, level, [...general, ...vm.notes.map(deckNote)], measure, cap);
  };
  const lw = [L.width - C17_LEGEND.length * L.legend.swatchW, ...C17_LEGEND.map(() => L.legend.swatchW)];
  const lh = measuredRowHeight([C17_LEGEND_LEAD, ...C17_LEGEND.map((b) => b.label)], lw, lw.map(() => margin), false, measure);
  const legendH = L.legend.gap + lh;
  // W-74b: the first form of the upload line (uploadLevels; form 1 is part of placeNotes' own rule here) that leaves room
  const reserveOf = (): number => { cap = MAX_NOTE_BOX; return noteBoxHeight(footOf(vm.matrix.cells.flat(), idx.map(fundOf)).box, measure); };
  let reserve = reserveOf();
  for (const next of levels.slice(2)) {
    if (L.bottom - reserve - legendH - (L.top + L.labelH) >= MIN_TABLE_ROOM) break;
    level = next;
    reserve = reserveOf();
  }
  cap = Math.min(MAX_NOTE_BOX, reserve);
  const room = { top: L.top + L.labelH, bottom: L.bottom - reserve - legendH };
  if (room.bottom - room.top < MIN_TABLE_ROOM) throw new Error('C-17: the notes that must stay on the slide leave no room for the matrix');
  // Blocks of columns; in each, the rows paginated by their measured heights.
  const blocks: number[][] = [];
  for (let i = 0; i < idx.length; i += L.cols) blocks.push(idx.slice(i, i + L.cols).map((_x, k) => i + k));
  type Page = { cols: number[]; rows: number[]; headerH: number; heights: number[]; colW: number[] };
  const pages: Page[] = [];
  for (const cols of blocks) {
    const colW = [L.width - cols.length * L.colW, ...cols.map(() => L.colW)];
    const headerH = measuredRowHeight(['Fund', ...cols.map((c) => String(fundOf(idx[c] as number).number))], colW, colW.map(() => margin), true, measure);
    const heights = idx.map((ri, r) => measuredRowHeight([label(fundOf(ri)), ...cols.map((c) => cellText((vm.matrix.cells[r] as OverlapCellVM[])[c] as OverlapCellVM))], colW, colW.map(() => margin), false, measure));
    const split = paginateTable(idx.map((_x, r) => r), heights, room, room, headerH, { isTotal: () => false, isGroupHeader: () => false });
    for (const p of split) pages.push({ cols, rows: p.rows, headerH, heights: p.rows.map((r) => heights[r] as number), colW });
  }
  const figures: C17Figure[] = [];
  const fills: C17Result['fills'] = [];
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  // W-187: each page's slide and the bottom of its legend, for the insight
  const drawn: Array<{ slide: PptxSlide; low: number }> = [];
  pages.forEach((pg, p) => {
    const page = p + 1;
    const cells = pg.rows.flatMap((r) => pg.cols.map((c) => (vm.matrix.cells[r] as OverlapCellVM[])[c] as OverlapCellVM));
    const foot = footOf(cells, pg.rows.map((r) => fundOf(idx[r] as number)));
    const slide = pptx.addSlide();
    addChrome(slide, { title: opts.post?.title ?? C17_TITLE, page, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    footnotes.push(foot.text);
    if (foot.box.length > 0) {
      const h = noteBoxHeight(foot.box, measure) - C21_LAYOUT.noteBoxGap;
      slide.addText(foot.box.join(' '), {
        ...inchBox({ x: CHROME.footnote.x, y: L.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
        color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${C17_ID} notes`,
      });
    }
    const first = idx[pg.cols[0] as number] as number;
    const last = idx[pg.cols[pg.cols.length - 1] as number] as number;
    const more = pages.length > 1 ? ` (funds ${fundOf(first).number} to ${fundOf(last).number} across${p > 0 && pages[p - 1]!.cols === pg.cols ? ', continued' : ''})` : '';
    sectionLabel(slide, L.x, L.top, L.width - 13, { text: `${C17_MATRIX_LABEL}${more}`, name: `${C17_ID} label` });
    const m = C21_LAYOUT.table.margin;
    const base = { valign: 'middle' as const, border: tableBorders(), margin: [m[0], m[1], m[2], m[3]] as [number, number, number, number] };
    const rows: PptxTableCell[][] = [
      ['Fund', ...pg.cols.map((c) => String(fundOf(idx[c] as number).number))].map(headerCell),
      ...pg.rows.map((r) => [
        { text: label(fundOf(idx[r] as number)), options: { ...base, color: colour('textBody'), fill: { color: colour('white') }, align: 'left' as const } },
        ...pg.cols.map((c): PptxTableCell => {
          const cell = (vm.matrix.cells[r] as OverlapCellVM[])[c] as OverlapCellVM;
          const fill = c17Fill(cell);
          fills.push({ key: cell.key, fill });
          const bg = fill ?? colour('white');
          const ink = contrastRatio(colour('textBody'), bg) >= 4.5 ? colour('textBody') : colour('white');
          if (cell.figure) figures.push({ key: cell.figure.key, page, row: r + 1, col: c + 1, text: displayText(cell.figure.display) });
          return { text: cellText(cell), options: { ...base, color: ink, fill: { color: normaliseColour(bg) }, align: 'center' } };
        }),
      ]),
    ];
    const rowH = [pg.headerH, ...pg.heights];
    const h = rowH.reduce((a, b) => a + b, 0);
    slide.addTable(rows, {
      ...inchBox({ x: L.x, y: room.top, w: L.width, h }), colW: pg.colW.map((c) => c / 72), rowH: rowH.map((x) => x / 72),
      fontFace: FONT, fontSize: typeSize('table'), margin: C21_LAYOUT.table.margin, autoPage: false, objectName: `${C17_ID} matrix`,
    });
    // The legend under the matrix: the band limits of this slide's fills.
    const ly = room.top + h + L.legend.gap;
    const legend: PptxTableCell[] = [
      { text: C17_LEGEND_LEAD, options: { ...base, color: colour('textBody'), fill: { color: colour('white') }, align: 'left' } },
      ...C17_LEGEND.map((b): PptxTableCell => ({ text: b.label, options: { ...base, color: contrastRatio(colour('textBody'), b.fill) >= 4.5 ? colour('textBody') : colour('white'), fill: { color: normaliseColour(b.fill) }, align: 'center' } })),
    ];
    slide.addTable([legend], {
      ...inchBox({ x: L.x, y: ly, w: L.width, h: lh }), colW: lw.map((c) => c / 72), rowH: [lh / 72],
      fontFace: FONT, fontSize: typeSize('table'), margin: C21_LAYOUT.table.margin, autoPage: false, objectName: `${C17_ID} legend`,
    });
    drawn.push({ slide, low: ly + lh });
  });
  // W-187: the live insight (in live, the overlap slide's footer) in its box under the legend, the last page first; left out
  // when no page has room above the notes kept.
  let insight: C17Result['insight'] = opts.insight ? 'left-out' : null;
  if (opts.insight) {
    for (let p = drawn.length - 1; p >= 0 && insight === 'left-out'; p--) {
      const d = drawn[p]!;
      const y = d.low + INSIGHT_PLACE.gap;
      if (placeInsight(d.slide, [{ x: L.x, y, w: L.width, h: L.bottom - reserve - y }], { label: INSIGHT_LABEL, text: xmlSafe(opts.insight), name: `${C17_ID} insight` }, measure)) insight = { page: p + 1 };
    }
  }
  return { pages: pages.length, overflowNotes, figures, charts: [], fills, footnotes, insight };
}

/** C-17 for one scope's overlap view-model (the screen's selection and threshold); the post-rebalancing variant is refused. */
export function c17Renderer(vm: OverlapVM, scopeLabel: string, measure: Measure, uploaded?: ReadonlyMap<number, UploadItem>, post?: PostVariant, insight: string | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== (post ? 'C-17:post' : 'C-17:current')) throw new Error(`the C-17 renderer cannot draw ${slide.id}`);
    const r = renderC17(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, ...(uploaded ? { uploaded } : {}), ...(post ? { post } : { insight }) });
    return { pages: r.pages, charts: r.charts };
  };
}
