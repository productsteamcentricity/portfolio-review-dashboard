// C-24 fund-irr, contributors and laggards (deck-design-system.md §4, §2.3, §6 section 6; parity row E-61; Q-77,
// Q-48; KI-090): for one scope of the returns view-model (views/returns.ts: the family, a client or a distributor), every
// list the view-model gives for the scope, in its order (contributors, laggards, drags), each line's allocation, XIRR
// and contribution in percentage points as the screen's section 4 shows them (allocation x XIRR, an approximation, not an
// attribution: the method is in the footnote). The slide never shows fewer lists than the screen: a line in two lists
// (a contributor that is also a drag) is drawn in both, as the screen draws it. A list with no line shows the screen's
// sentence for it ("<title>: <empty sentence>", ui/components/contributions-table.tsx). Lists that do not fit one slide
// continue on further slides, "(n/N)" in the title and "(continued)" on the list's label; no list or line is dropped.
// W-186 (D213 (5); W184-4): each line's market value in the review's unit, as the live slide; without a transactions file
// the slide is drawn from the base file's XIRRs (views/returns.ts contributorsVMOf), its source sentence saying so. Every figure
// is a Figure of the view-model; nothing here computes a value. The Annexure tree page (C-24:tree, Q-48) is not built:
// the renderer refuses it. Not wired to a screen: A31 wires the deck.

import type { Figure, Note } from '../../../views/overview-vm.ts';
import type { ReturnsContributionRow, ReturnsList, ReturnsListId, ReturnsScopeVM, ReturnsVM } from '../../../views/returns-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import {
  deckNoteText, printedOnDeck, HOLDINGS_WITHOUT_FLOWS_NOTE, holdingsWithoutFlowsLargestFirst, holdingsWithoutFlowsNames, holdingsWithoutFlowsText,
  contributionFormOf, REFUSED_JOINS_NOTE, refusedJoinsText, type HoldingsWithoutFlowsForm, type RefusedJoinsNote,
  NO_CONTRIBUTOR_DECK_TEXT, NO_CONTRIBUTOR_TEXT,
} from '../../../views/returns.ts';
import { chromeSlide, CHROME, colour, FONT, FOOTNOTE_LINES, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import {
  addOverflow, C21_LAYOUT, displayText, fitFootnote, headerCell, markedRuns, measuredRowHeight, statusSentences, tableBorders, xmlSafeCopy,
} from './C-21-holdings-sheet.ts';
import { MORE_NOTES } from './C-08-asset-allocation.ts';
import { STATUS } from '../../../model/status.ts';
import { missing } from '../../../engine/value.ts';

export const C24_ID = 'C-24';
export const C24_TITLE = 'Contributors and Laggards';

/**
 * The lists the slide shows: every list of the scope's view-model, in its order. §4 names contributors and laggards
 * only; the drags are drawn too because the screen lists them and the slide never shows fewer lists than the screen
 * (review F1). Drawing the drags is a default awaiting the owner (owner question: leave the drags out / keep them).
 */
export const C24_LISTS: readonly ReturnsListId[] = ['contributors', 'laggards', 'drags'];

/** The column heads of section 4's contributions table (ui/components/contributions-table.tsx); W-186 (W184-4): with the
 * live slide's Market Value column in the review's unit, the second. */
export const C24_HEADERS = ['Instrument', 'Market Value (Cr.)', 'Allocation', 'XIRR', 'Contribution'] as const;
/** The heads for a scope: the market value headed in its unit (C24_HEADERS for Crore). */
export const c24Headers = (scope: Pick<ReturnsScopeVM, 'unitHeader'>, list?: Pick<ReturnsList, 'lastHead'>): string[] => C24_HEADERS.map((h, i) => (i === 4 && list?.lastHead ? list.lastHead : i === 1 ? `Market Value ${scope.unitHeader ?? '(Cr.)'}` : h));

const n = (s: string): string => `${C24_ID} ${s}`;
export const C24_NAMES = {
  sectionLabel: (id: ReturnsListId): string => n(`${id} label`),
  table: (id: ReturnsListId): string => n(`${id} table`),
  empty: (id: ReturnsListId): string => n(`${id} empty`),
} as const;

const FIELDS = ['cmv', 'allocation', 'xirr', 'contribution'] as const;
/** A line's figure of a column; a view-model made by hand may leave out the market value (a dash). */
const NO_CMV: Figure['value'] = missing(STATUS.NOT_AVAILABLE, 'not given');
const BLANK_CMV: Figure = { key: '', value: NO_CMV, shown: NO_CMV, display: { text: '', marker: null, footnoteStatus: null, negative: false }, notes: [] };
/* CR-0036: a laggard's last column is its return against its benchmark (views/returns-vm.ts `against`) */
const fieldOf = (r: ReturnsContributionRow, f: (typeof FIELDS)[number], id: ReturnsListId): Figure => (f === 'cmv' ? r.cmv ?? BLANK_CMV : f === 'contribution' && id === 'laggards' && r.against ? r.against : r[f]);

export const C24_LAYOUT = {
  /**
   * The two columns of the analytics grid (§1: 13 to 466 and 486 to 947): the lists two by two, side by side, in bands
   * from the top (contributors beside laggards, then the drags under them). Column widths and the band layout: defaults
   * awaiting the owner.
   */
  panels: [
    { x: 13, colW: [203, 55, 60, 55, 80] },
    { x: 486, colW: [211, 55, 60, 55, 80] },
  ],
  /** A band's section labels at its top; its tables 25.5 pt lower (the C-08 and C-21 spacing). */
  top: 76,
  labelH: 25.5,
  labelTextW: 430,
  /** Space between one band's lowest table and the next band's labels. */
  bandGap: 12,
  bottom: 495,
  /** The empty sentence of a list: body type, at the label's place, at least this high. */
  emptyH: 30,
  /** Text boxes per slide (§8 item 7): title, footnote, preview marker, a label or an empty sentence per list (three). */
  textBoxBudget: 6,
} as const;

export type C24Figure = { key: string; page: number; cell: string; list: ReturnsListId; text: string };
export type C24Result = { pages: number; overflowNotes: string[]; figures: C24Figure[]; charts: [] };

/** Whether the slide exists: IRR data present, a returns view-model with at least one scope. */
export function c24Included(vm: ReturnsVM | null | undefined): boolean {
  return !!vm && vm.scopes.length > 0;
}

function rowCells(r: ReturnsContributionRow, marked: boolean, id: ReturnsListId): PptxTableCell[] {
  const base = { color: colour('textBody'), fill: { color: colour('white') }, valign: 'middle' as const, border: tableBorders() };
  const m = C21_LAYOUT.table.margin;
  return [
    { text: r.label, options: { ...base, align: 'left', margin: [m[0] as number, m[1] as number, m[2] as number, m[3] as number] } },
    ...FIELDS.map((f): PptxTableCell => {
      const d = fieldOf(r, f, id).display;
      const ms = [...(d.marker ? [d.marker] : []), ...(marked && f === 'xirr' ? [C24_BASE_MARKER] : [])];
      // §2.3, KI-090: a negative figure red (no black row here).
      return { text: markedRuns(d.text, ms), options: { ...base, color: d.negative ? colour('negative') : colour('textBody'), align: 'center' } };
    }),
  ];
}

/** The screen's sentence for a list with no line (contributions-table.tsx: the title in bold, then the sentence). */
export function c24EmptyText(list: ReturnsList): string {
  // W-141 (D102; D111): the slide leaves out the parity id "(E-29)" of the contributors' empty sentence; the screen keeps it.
  return `${list.title}: ${list.emptyText === NO_CONTRIBUTOR_TEXT ? NO_CONTRIBUTOR_DECK_TEXT : list.emptyText}`;
}

export type C24Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null;
  /**
   * W-56c N1: name on each slide where its XIRR figures come from, from the lines it prints (each line's xirrSource);
   * the screen's deck sets it.
   */
  sourceSentence?: boolean;
  /** W-56c F6: the review's as-on date, the footnote's first sentence (protected); the screen's deck passes it. */
  asOnText?: string | null;
};

/**
 * W-56c N1: the source sentences of C-24, chosen per slide from the lines it prints. A line's XIRR comes from the IRR
 * file's transactions, except the holdings without flows (D11), whose XIRR is the base file's. When a scope has both
 * kinds, the lines using the base file's XIRR (in whole or in part) carry the marker on their XIRR, named by the
 * sentence. The wording and the marker letter: defaults awaiting the owner.
 */
export const C24_BASE_MARKER = 'b';
// W-163 (the Moderator's decision D189 (2) U6 under the owner's delegation of 10 Dec 2026; he can overturn it): "transactions
// file" for the IRR file, "portfolio file" for the base file; D191 (1): "computed from the transactions file"
export const C24_SOURCE_IRR = "XIRR: computed from the transactions file.";
export const C24_SOURCE_BASE = 'XIRR: as given in the portfolio file.';
// W-141, D111 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it; D102): no
// decision id on a client slide, so "(D11)" is no longer at the end of this sentence.
export const C24_SOURCE_MIXED = `XIRR: computed from the transactions file, except a figure marked ${C24_BASE_MARKER}, which uses the portfolio file's XIRR for its holdings without flows.`;
/** W-152 (the ticket's b variant; D147, D149): the same sentence where the scope has a holding whose join the guard refused. */
export const C24_SOURCE_MIXED_REFUSED = `XIRR: computed from the transactions file, except a figure marked ${C24_BASE_MARKER}, which uses the portfolio file's XIRR for its holdings without flows or not matched to flows under a similar name.`;
const D11_NOTE = HOLDINGS_WITHOUT_FLOWS_NOTE;

/** One list's piece on one slide: its panel, its top, its rows (none: the empty sentence) and whether it continues. */
type Piece = { list: ReturnsList; panel: number; y: number; rows: ReturnsContributionRow[]; continued: boolean };

type Measured = {
  list: ReturnsList;
  panel: number;
  colW: readonly number[];
  headerH: number;
  heights: Map<ReturnsContributionRow, number>;
  emptyH: number;
};

/**
 * Lays the lists out over slides: bands of two lists side by side, from the top; a band whose rows do not all fit
 * continues on the next slide (its lists with lines left, in their own panels), and the later bands wait for it.
 * `fits(rows)` says whether a slide's rows can be printed together (its footnote); a list's next row goes on the slide
 * only when it does. A slide always takes at least one row of the first list it holds.
 */
function layOut(ms: readonly Measured[], fits: (rows: readonly ReturnsContributionRow[]) => boolean): Piece[][] {
  const L = C24_LAYOUT;
  const bands: Measured[][] = [];
  ms.forEach((m, i) => { if (i % 2 === 0) bands.push([m]); else (bands[bands.length - 1] as Measured[]).push(m); });
  const next = new Map<ReturnsList, number>(ms.map((m) => [m.list, 0]));
  const started = new Set<ReturnsList>();
  const slides: Piece[][] = [];
  let b = 0;
  while (b < bands.length) {
    const pieces: Piece[] = [];
    const onSlide: ReturnsContributionRow[] = [];
    let y: number = L.top;
    while (b < bands.length) {
      const band = (bands[b] as Measured[]).filter((m) => !started.has(m.list) || (next.get(m.list) as number) < m.list.rows.length);
      const tableTop = y + L.labelH;
      const placed: Piece[] = [];
      let bandBottom = y;
      let tooLow = false;
      for (const m of band) {
        if (m.list.rows.length === 0) {
          if (y + m.emptyH > L.bottom + 1e-9 && pieces.length > 0) { tooLow = true; break; }
          placed.push({ list: m.list, panel: m.panel, y, rows: [], continued: false });
          bandBottom = Math.max(bandBottom, y + m.emptyH);
          continue;
        }
        const from = next.get(m.list) as number;
        let used = m.headerH;
        const rows: ReturnsContributionRow[] = [];
        for (let i = from; i < m.list.rows.length; i++) {
          const r = m.list.rows[i] as ReturnsContributionRow;
          const h = m.heights.get(r) as number;
          const first = pieces.length === 0 && placed.every((x) => x.rows.length === 0) && rows.length === 0;
          if (!first && (tableTop + used + h > L.bottom + 1e-9 || !fits([...onSlide, ...rows, r]))) break;
          rows.push(r);
          used += h;
        }
        if (rows.length === 0) continue;
        placed.push({ list: m.list, panel: m.panel, y, rows, continued: started.has(m.list) });
        bandBottom = Math.max(bandBottom, tableTop + used);
      }
      // A band that places no list's row (while one has rows left) waits for the next slide.
      if (tooLow || (placed.every((x) => x.rows.length === 0) && band.some((m) => m.list.rows.length > 0))) {
        if (pieces.length === 0) throw new Error('C-24: a list line fits no slide');
        break;
      }
      for (const p of placed) {
        pieces.push(p);
        onSlide.push(...p.rows);
        started.add(p.list);
        next.set(p.list, (next.get(p.list) as number) + p.rows.length);
      }
      const left = band.some((m) => (next.get(m.list) as number) < m.list.rows.length);
      if (left) break; // the band continues on the next slide; later bands wait
      b += 1;
      y = bandBottom + L.bandGap;
      if (y + L.labelH >= L.bottom) break;
    }
    slides.push(pieces);
  }
  return slides;
}

export function renderC24(pptx: PptxPresentation, source: ReturnsScopeVM, opts: C24Options): C24Result {
  const scope = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C24_LAYOUT;
  const lists = C24_LISTS.map((id) => scope.lists.find((l) => l.id === id)).filter((l): l is ReturnsList => l !== undefined);
  // A list the view-model gives that this file does not name is still drawn, after the named ones.
  for (const l of scope.lists) if (!lists.includes(l)) lists.push(l);
  const margin = C21_LAYOUT.table.margin[3] as number;
  // W-56c N1: a scope with both kinds of line marks the lines using the base file's XIRR.
  const allRows = lists.flatMap((l) => l.rows);
  const usesBase = (r: ReturnsContributionRow): boolean => r.xirrSource === 'base' || r.xirrSource === 'mixed';
  const marking = opts.sourceSentence === true
    && allRows.some((r) => r.xirrSource === 'mixed' || (usesBase(r) && allRows.some((x) => x.xirrSource === 'irr')));
  const isMarked = (r: ReturnsContributionRow): boolean => marking && usesBase(r);
  // W-152: the refused-joins note, read before the notes are reduced to their deck text (its lines and d11Lines).
  const refusedNote = scope.notes.find((x) => x.id === REFUSED_JOINS_NOTE) as RefusedJoinsNote | undefined;
  const mixedText = refusedNote ? C24_SOURCE_MIXED_REFUSED : C24_SOURCE_MIXED;
  const sourceOf = (rows: readonly ReturnsContributionRow[]): string[] => {
    if (opts.sourceSentence !== true || rows.length === 0 || rows.some((r) => r.xirrSource === undefined)) return [];
    if (rows.some(isMarked)) return [mixedText];
    if (rows.every((r) => r.xirrSource === 'irr')) return [C24_SOURCE_IRR];
    if (rows.every((r) => r.xirrSource === 'base')) return [C24_SOURCE_BASE];
    return [];
  };
  const measured: Measured[] = lists.map((list, i) => {
    const panel = i % 2;
    const colW = (L.panels[panel] as { colW: readonly number[] }).colW;
    const headerH = measuredRowHeight(c24Headers(scope, list), colW, colW.map(() => margin), true, measure);
    const heights = new Map(list.rows.map((r) => [r, measuredRowHeight([r.label, ...FIELDS.map((f) => displayText(fieldOf(r, f, list.id).display) + (f === 'xirr' && isMarked(r) ? C24_BASE_MARKER : ''))], colW, colW.map(() => margin), false, measure)]));
    const w = colW.reduce((a, x) => a + x, 0);
    const emptyH = Math.max(L.emptyH, measure.lines(c24EmptyText(list), typeSize('body'), false, w) * typeSize('body') * 1.2);
    return { list, panel, colW, headerH, heights, emptyH };
  });
  const asOn = opts.asOnText ? [`Portfolio as on ${opts.asOnText}.`] : [];
  // W-141, D108 as revised by D111 (the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn
  // them): the method sentence with its caveat "(an approximation, not an attribution)" stays on the face of every page
  // that shows a contribution (every page with a row): it is protected, so the shortened D11 note's k gives way to it.
  const methodText = `Contribution in percentage points: ${scope.method}.`;
  // The protected sentences of a page (F5; W-56c N1): the as-on date, the method sentence (W-141), the source sentence, the
  // notes the page's figures refer to (with the D11 note when a printed line uses the base file's XIRR) and the status
  // sentences of its figures.
  // W-152 fix round (the Moderator's decision D158 under the owner's delegation of 10 Dec 2026; he can overturn it): when a
  // scope has both notes and both would print in their count-only form, the "b" sentence alone explains the marked rows on
  // the face and neither note is protected (both go to the slide notes when the footnote is full), so the rows keep the
  // base's pages and the scope label stays on the face.
  let bothCountOnly = false;
  const explainingOf = (rows: readonly ReturnsContributionRow[]): string[] => {
    const shown: Figure[] = rows.flatMap((r) => FIELDS.map((f) => fieldOf(r, f, r.against ? 'laggards' : 'contributors')));
    const ids = new Set(shown.flatMap((f) => f.notes));
    const source = sourceOf(rows);
    // W-152 (amendment 4 of ticket check 26): with a refused-joins note, each of the two notes is protected when a printed
    // line holds one of its holdings; without one, the D11 note as before.
    if (source.length > 0 && rows.some(usesBase)) {
      if (!refusedNote) ids.add(D11_NOTE);
      else if (!bothCountOnly) {
        if (rows.some((r) => usesBase(r) && refusedNote.d11Lines.includes(r.key))) ids.add(D11_NOTE);
        if (rows.some((r) => usesBase(r) && refusedNote.lines.includes(r.key))) ids.add(REFUSED_JOINS_NOTE);
      }
    }
    return [
      ...asOn,
      ...(rows.length > 0 ? [methodText] : []),
      ...source,
      ...scope.notes.filter((x) => ids.has(x.id)).map((x) => x.text),
      // a figure whose own note names its status needs no other sentence
      ...statusSentences(shown.filter((f) => f.notes.length === 0).map((f) => f.display)),
    ];
  };
  // W-135, D89 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it; revises D88 and
  // D87 (2)), then W-141 (D104, and D108 as revised by D111, the Moderator's decisions under the same delegation; he can
  // overturn them): the D11 note keeps the scope's true count N and names the k largest holdings by current market value
  // (a missing value last, ties in the base file's order), then "and K other holdings" ("and 1 other holding"; K = N - k).
  // k is set once per scope: the largest k up to five whose note fits the footnote's two lines beside the scope's
  // worst-case protected sentences (every page's protected sentences at once, the method sentence with its caveat among
  // them, and "More notes in the slide notes."), never below one; N at most k prints the full list in the base file's
  // order. The note is swapped once, here, before any footnote is built, so every C-24 page of the scope carries the same
  // note and the full list never also reaches the slide notes; it stays protected on the slide's face (W-56c N1).
  // D111 (D102): every note this slide prints, on its face or in its slide notes, leaves out its decision or parity id
  // ("(D11)", "(D13)", "(OD-4)", "(E-142)"). The screen and the workbook keep the full note with its id (views/returns.ts).
  // W-115c (D126 (3)): the notes a client slide does not print are left out first, before the D11 note is found by its place
  // and before any footnote is built.
  scope.notes = scope.notes.filter((x) => printedOnDeck(x, scope));
  const d11 = scope.notes.findIndex((x) => x.id === D11_NOTE);
  const d11Names = d11 >= 0 ? holdingsWithoutFlowsNames(scope.notes[d11] as Note) : null;
  const d11Order = d11 >= 0 ? holdingsWithoutFlowsLargestFirst(scope.notes[d11] as Note) : null;
  // W-152 (amendment 4 of ticket check 26): the refused-joins note is shortened by the same k-largest and count-only rules,
  // with the same k as the D11 note (both set together against the worst case).
  const rj = scope.notes.findIndex((x) => x.id === REFUSED_JOINS_NOTE);
  const rjNames = rj >= 0 ? holdingsWithoutFlowsNames(scope.notes[rj] as Note) : null;
  const rjOrder = rj >= 0 ? holdingsWithoutFlowsLargestFirst(scope.notes[rj] as Note) : null;
  const short: Array<{ at: number; id: string; names: readonly string[]; form: HoldingsWithoutFlowsForm; text: typeof holdingsWithoutFlowsText }> = [];
  const shortens = sourceOf(allRows).length > 0 && allRows.some(usesBase);
  if (shortens && d11Names !== null && d11Order !== null && d11Names.length > 0) {
    short.push({ at: d11, id: D11_NOTE, names: d11Names, form: { order: d11Order, deck: true, ...contributionFormOf(scope.notes[d11] as Note) }, text: holdingsWithoutFlowsText });
  }
  if (shortens && rjNames !== null && rjOrder !== null && rjNames.length > 0) {
    short.push({ at: rj, id: REFUSED_JOINS_NOTE, names: rjNames, form: { order: rjOrder, deck: true, ...contributionFormOf(scope.notes[rj] as Note) }, text: refusedJoinsText });
  }
  scope.notes = scope.notes.map((x) => ({ id: x.id, text: deckNoteText(x) }));
  if (short.length > 0) {
    const withNotes = (k: number, countOnly: boolean): void => {
      for (const e of short) scope.notes[e.at] = { id: e.id, text: e.text(e.names, k, countOnly ? { ...e.form, countOnly: true } : e.form) };
    };
    const fitsWorst = (): boolean => {
      const unique: string[] = [];
      for (const s of explainingOf(allRows)) if (s !== '' && !unique.includes(s)) unique.push(s);
      return measure.lines([...unique, MORE_NOTES].join(' '), typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES;
    };
    let k = Math.min(5, Math.max(...short.map((e) => e.names.length)));
    for (; k > 1; k--) {
      withNotes(k, false);
      if (fitsWorst()) break;
    }
    // N at most k: the full list in the base file's order (without the id).
    withNotes(k, false);
    // W-141b, D114 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it; it revises
    // D89's "never fewer than one name"): when even one name does not fit (naming it would bring back pages of one row),
    // the note names no holding and keeps the count N; every such row stays marked on the table (or the page says
    // "XIRR: as given in the base file."). A note that fits is untouched.
    if (k === 1 && !fitsWorst()) {
      withNotes(k, true);
      if (short.length === 2) bothCountOnly = true;
    }
  }
  const general = scope.notes.filter((x) => !x.id.startsWith('missing-'));
  const footOf = (rows: readonly ReturnsContributionRow[]) => {
    // The notes the page's figures refer to and the status sentences explain figures of the page: never to the slide
    // notes (F5). W-56c N1: the source sentence and, when a printed line uses the base file's XIRR, the D11 note naming
    // those holdings are protected: they stay on the slide.
    const source = sourceOf(rows);
    const explaining = explainingOf(rows);
    return fitFootnote([
      // The scope ("Family.", "Client: <label>.") is named as the footnote's first sentence: a default awaiting the
      // owner (owner question: keep it in the footnote, or name it in the title or a label).
      // W-152 (D152, F4): the sentence that defines a contribution is not printed where no contribution prints.
      ...asOn, `${scope.pickerLabel}.`, ...(scope.contributionBase !== 'zero' && scope.contributionBase !== 'negative' ? [`Contribution in percentage points: ${scope.method}.`] : []), scope.coverageText, ...source,
      ...general.map((x) => x.text), ...explaining,
    ], measure, explaining);
  };
  const slides = layOut(measured, (rows) => footOf(rows).fits);
  const pages = slides.length;
  const figures: C24Figure[] = [];
  const overflowNotes: string[] = [];

  slides.forEach((pieces, p) => {
    const page = p + 1;
    const foot = footOf(pieces.flatMap((x) => x.rows));
    const slide = chromeSlide(pptx, { title: C24_TITLE, page, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    for (const piece of pieces) {
      const m = measured.find((x) => x.list === piece.list) as Measured;
      const x = (L.panels[m.panel] as { x: number }).x;
      const w = m.colW.reduce((a, c) => a + c, 0);
      if (piece.rows.length === 0) {
        slide.addText(c24EmptyText(piece.list), {
          ...inchBox({ x, y: piece.y, w, h: m.emptyH }), fontFace: FONT, fontSize: typeSize('body'),
          color: colour('textBody'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: C24_NAMES.empty(piece.list.id),
        });
        continue;
      }
      sectionLabel(slide, x, piece.y, L.labelTextW, {
        text: piece.continued ? `${piece.list.title} (continued)` : piece.list.title, name: C24_NAMES.sectionLabel(piece.list.id),
      });
      const rowH = [m.headerH, ...piece.rows.map((r) => m.heights.get(r) as number)];
      slide.addTable([c24Headers(scope, piece.list).map(headerCell), ...piece.rows.map((r) => rowCells(r, isMarked(r), piece.list.id))], {
        ...inchBox({ x, y: piece.y + L.labelH, w, h: rowH.reduce((a, b) => a + b, 0) }),
        colW: m.colW.map((c) => c / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
        margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C24_NAMES.table(piece.list.id),
      });
      piece.rows.forEach((r, i) => {
        FIELDS.forEach((f, c) => figures.push({ key: fieldOf(r, f, piece.list.id).key, page, cell: `${piece.list.id}:${i + 1}:${c + 1}`, list: piece.list.id, text: displayText(fieldOf(r, f, piece.list.id).display) + (f === 'xirr' && isMarked(r) ? C24_BASE_MARKER : '') }));
      });
    }
  });
  return { pages, overflowNotes, figures, charts: [] };
}

/** C-24 for one scope (by its key) as a content renderer of the frame builder; the tree page is refused. */
export function c24Renderer(vm: ReturnsVM, scopeKey: string, measure: Measure, extra: Pick<C24Options, 'sourceSentence' | 'asOnText'> = {}): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C24_ID) throw new Error(`the C-24 renderer cannot draw ${slide.id}: the Fund IRR tree page is not built`);
    const scope = vm.scopes.find((s) => s.key === scopeKey);
    if (!scope) throw new Error(`the returns view-model has no scope ${scopeKey}`);
    const r = renderC24(pptx, scope, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ...extra });
    return { pages: r.pages, charts: r.charts };
  };
}
