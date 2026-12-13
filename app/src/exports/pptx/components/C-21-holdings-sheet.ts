// C-21 holdings-sheet (deck-design-system.md §4, §2.3, §5 "Slide 25" and "Holding sheet sorted", §7; parity rows E-57,
// DA-23, BR-7.1, BR-9.5, BR-9.6; Q-34, D-031; KI-110, KI-122, KI-090): per client, the asset, product and instrument
// rows of section 5's holdings view-model (views/holdings.ts) with its columns, in its order (the engine sorts the
// instruments by market value within each product, Q-34), and the Grand Total. Every figure is the view-model's text;
// nothing here computes, sorts or rounds a value. On the slide only, adjacent instrument rows of one page with the same
// distributor label share one merged distributor cell (Q-34; never in Excel). The table runs over pages by measured row
// heights, the header row and the Grand Total on every page, "(n/N)" in the title per client, no page ending with a
// group header (KI-122), a continuation page opening with its asset and product rows repeated (text unchanged), and no
// row below the footnote line (KI-110). Not wired to a screen: A31 wires the deck.
//
// The helpers below the component (borders, row height, footnote, status sentences, the XML-safe copy) are shared by
// C-22 and C-24.

import type { CellDisplay } from '../../../views/format.ts';
import { STATUS_PHRASE } from '../../../views/format.ts';
import type { HoldingsColumnId, HoldingsRowVM, HoldingsVM } from '../../../views/holdings.ts';
import { CLIENT_NEGATIVE_TOTAL_NOTE } from '../../../views/holdings.ts';
import { ZERO_TOTAL_NOTE } from '../../../views/notes.ts';
import type { MissingStatus } from '../../../model/status.ts';
import { STATUS } from '../../../model/status.ts';
import { MISSING_MARKER, PARTIAL_MARKER, STALE_MARKER } from '../../../config/formats.ts';
import type { PptxBorder, PptxCellOptions, PptxPresentation, PptxTableCell, PptxTextRun } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, FOOTNOTE_LINES, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import { paginateTable, type Page } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { MORE_NOTES } from './C-08-asset-allocation.ts';

export const C21_ID = 'C-21';
/**
 * The slide title (the deck plan's name of the component); the client is named in the section label.
 * A default awaiting the owner (owner question: keep "Holdings" with the client in the section label, or the client
 * in the title).
 */
export const C21_TITLE = 'Holdings';

const n = (s: string): string => `${C21_ID} ${s}`;
export const C21_NAMES = { sectionLabel: n('section label'), table: n('table'), notes: n('notes') } as const;

type NumericId = Exclude<HoldingsColumnId, 'name' | 'purchaseDate' | 'distributor'>;

/**
 * Column widths in points over the content width (934 pt). Default awaiting the owner: the documents give the columns,
 * not their widths. The Instrument Name column takes what the other chosen columns leave.
 */
export const C21_COLUMN_WIDTH: Readonly<Record<Exclude<HoldingsColumnId, 'name'>, number>> = {
  purchaseDate: 62, distributor: 96, invested: 68, cmv: 74, gain: 68, allocation: 64, xirr: 56, bmXirr: 62, absReturn: 66,
};

export const C21_LAYOUT = {
  sectionLabel: { x: 13, y: 76, textW: 900 },
  table: {
    x: 13, y: 101.5, bottom: 495, width: 934,
    /** Line height of 9 pt Cambria (1.2 em) and the cell's top and bottom margins: row height = lines x 10.8 + 6. */
    lineHeight: 10.8,
    margin: [3, 5, 3, 5] as [number, number, number, number],
    /** Left margin of the Instrument Name cell by row level. Product 14 pt (§2.3); the instrument's 23 pt is a default awaiting the owner. */
    indent: { asset: 5, product: 14, item: 23, grand: 5 } as Record<HoldingsRowVM['level'], number>,
    border: 0.5,
  },
  /**
   * Text boxes per slide (§8 item 7): title, footnote, preview marker, section label and the notes box above the footnote
   * line (W-56c H1). Decision D39, the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn
   * it): raised from 4 to 5, the count the slide draws; nothing drawn changes.
   */
  textBoxBudget: 5,
  /** W-56c H1: the gap in points between the table and the on-slide notes box above the footnote line (default awaiting the owner). */
  noteBoxGap: 4,
  /** The Grand Total repeats on every page of a client's table (§8 item 7). */
  repeats: [{ rows: 'grand', reason: 'the Grand Total on every page of the paginated table' }],
} as const;

// ---------------------------------------------------------------------------------------------------------------
// Shared table helpers (C-21, C-22, C-24)

/** 0.5 pt grey85 on every cell edge (§2.3; D-031, the "slide 25" item). */
export function tableBorders(): [PptxBorder, PptxBorder, PptxBorder, PptxBorder] {
  const b: PptxBorder = { type: 'solid', pt: C21_LAYOUT.table.border, color: colour('grey85') };
  return [b, b, b, b];
}

/** A cell's text with its marker, as measured and as printed. */
export function displayText(d: CellDisplay): string {
  return d.text + (d.marker ?? '');
}

/** The runs of a text followed by superscript markers (a figure's "s" or "p", a name's dagger). */
export function markedRuns(text: string, markers: readonly string[]): string | PptxTextRun[] {
  const m = markers.join('');
  return m === '' ? text : [{ text }, { text: m, options: { superscript: true } }];
}

/**
 * Height in points of a table row: the most lines any cell's text takes in its column (9 pt Cambria, wrapped at
 * words), times the line height, plus the top and bottom margins. `lefts` is each cell's left margin.
 */
export function measuredRowHeight(
  texts: readonly string[], widths: readonly number[], lefts: readonly number[], bold: boolean, measure: Measure,
): number {
  const t = C21_LAYOUT.table;
  const lines = texts.reduce((most, text, c) => {
    const box = (widths[c] as number) - (lefts[c] as number) - (t.margin[1] as number);
    return Math.max(most, measure.lines(text, typeSize('table'), bold, box));
  }, 1);
  return lines * t.lineHeight + (t.margin[0] as number) + (t.margin[2] as number);
}

/** The sentence that names a status of the page's cells, in the words of views/notes.ts (the overview's notes). */
export function statusSentence(status: MissingStatus): string {
  if (status === STATUS.PARTIAL) return `${PARTIAL_MARKER} marks a figure with partial coverage.`;
  if (status === STATUS.STALE) return `${STALE_MARKER} marks a figure from stale data.`;
  return `A dash marks a figure that is missing: ${STATUS_PHRASE[status]}.`;
}

/**
 * The status sentences of the cells a page prints, in first-seen order: a dash names its status (OD-13, OD-29); a
 * marked figure names "s" or "p" unless a view-model note on the page already explains that marker (`explained`).
 */
export function statusSentences(cells: readonly CellDisplay[], explained: readonly string[] = []): string[] {
  const out: string[] = [];
  for (const c of cells) {
    if (c.footnoteStatus === null) continue;
    if (c.text !== MISSING_MARKER && c.marker !== null && explained.includes(c.marker)) continue;
    // W-56b F3: a dash names its status as a dash, never as a marker the page does not print ("p marks ...").
    const s = c.text === MISSING_MARKER ? `A dash marks a figure that is missing: ${STATUS_PHRASE[c.footnoteStatus]}.` : statusSentence(c.footnoteStatus);
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

/**
 * The footnote of one page from its sentences, each once: what fits the footnote's two lines, else as many as fit
 * followed by "More notes in the slide notes.", the rest going to the slide notes (as C-08 does). The sentences in
 * `explaining` (those that explain a dash, a marker or a missing figure the page prints, review F5) never go to the slide
 * notes: they stay, in their place, and the other sentences move to the notes first. `fits` is false when the
 * explaining sentences alone (with the "More notes" sentence) do not fit the two lines: the caller then puts fewer rows
 * on the page (paginateTable's `fits`), so the page continues on a further slide.
 */
export function fitFootnote(
  sentences: readonly string[], measure: Measure, explaining: readonly string[] = [], fallback: string | null = null,
): { text: string; overflow: string[]; fits: boolean } {
  const unique: string[] = [];
  for (const s of sentences) if (s !== '' && !unique.includes(s)) unique.push(s);
  const fits = (text: string): boolean => measure.lines(text, typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES;
  const all = unique.join(' ');
  if (fits(all)) return { text: all, overflow: [], fits: true };
  const must = (s: string): boolean => explaining.includes(s);
  const kept = new Set(unique.filter(must));
  const text = (): string => [...unique.filter((s) => kept.has(s)), MORE_NOTES].join(' ');
  if (fallback !== null && !fits(text())) {
    // W-56c H1, H2 (bounded fallback, default awaiting the owner): the protected sentences alone do not fit the two lines.
    // They are kept in their priority order (the order of `explaining`) while they fit with `fallback`, which then closes
    // the footnote; the rest go to the slide notes. Nothing else is kept.
    const pri: string[] = [];
    for (const s of explaining) if (unique.includes(s) && !pri.includes(s)) pri.push(s);
    const keep = new Set<string>();
    const ftext = (): string => [...unique.filter((s) => keep.has(s)), fallback].join(' ');
    for (const s of pri) { keep.add(s); if (!fits(ftext())) { keep.delete(s); break; } }
    return { text: ftext(), overflow: unique.filter((s) => !keep.has(s)), fits: false };
  }
  for (const s of unique) {
    if (must(s)) continue;
    kept.add(s);
    if (!fits(text())) { kept.delete(s); break; }
  }
  return { text: text(), overflow: unique.filter((s) => !kept.has(s)), fits: fits(text()) };
}

/**
 * A31 (moderator's rule B): the notes of `notes` that explain a marker the page prints (`markers`: "p", "a", the
 * daggers): a note that opens with the marker ("† The rows marked ...", "a: 2 funds are ...") or names it ("A figure
 * marked p ..."). They are protected sentences, as the status sentences are: on overflow they stay on the slide, in
 * their place, and never move to the speaker notes alone.
 */
export function markerNotes(notes: readonly string[], markers: readonly string[]): string[] {
  const ms = [...new Set(markers.filter((m) => m !== ''))];
  const names = (n: string, m: string): boolean =>
    n.startsWith(`${m} `) || n.startsWith(`${m}:`) || [' ', ';', ',', '.'].some((end) => n.includes(`marked ${m}${end}`));
  return notes.filter((n) => ms.some((m) => names(n, m)));
}

/** W-56b F3: every marker a note may explain (the daggers, the section sign, "p", "s", "a"). */
export const KNOWN_MARKERS: readonly string[] = [String.fromCharCode(0x2020), String.fromCharCode(0x2021), String.fromCharCode(0x00a7), PARTIAL_MARKER, STALE_MARKER, 'a'];

/** W-56b F3: the notes a page prints: a note explaining a marker only when the page prints that marker; the others all. */
export function notesForPage(notes: readonly string[], pageMarkers: readonly string[]): string[] {
  const explains = new Set(markerNotes(notes, KNOWN_MARKERS));
  const mine = new Set(markerNotes(notes, pageMarkers));
  return notes.filter((n) => !explains.has(n) || mine.has(n));
}

/**
 * W-56b F3: the notes giving the reason of a dash the page prints: a note "<row path>: XIRR ... blank" whose path names a
 * row of the page with a dashed cell. Protected: the reason of a dash never goes to the speaker notes alone.
 */
export function dashReasonNotes(notes: readonly string[], dashedRows: readonly string[]): string[] {
  return notes.filter((n) => {
    const at = n.indexOf(': ');
    if (at < 0 || !/\b(blank|missing|not shown)\b/.test(n.slice(at))) return false;
    const path = n.slice(0, at);
    return dashedRows.some((name) => name !== '' && path.includes(name));
  });
}

/** A copy of a view-model whose strings XML can carry (postprocess.ts xmlSafe); registry keys stay as they are. */
export function xmlSafeCopy<T>(vm: T): T {
  const copy = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return key === 'key' ? v : xmlSafe(v);
    if (Array.isArray(v)) return v.map((x) => copy(x, ''));
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      for (const [k, x] of Object.entries(v)) out[k] = copy(x, k);
      return out;
    }
    return v;
  };
  return copy(vm, '') as T;
}

/** A header cell: ink fill, white bold, centred (§2.3). */
export function headerCell(text: string): PptxTableCell {
  return { text, options: { bold: true, color: colour('white'), fill: { color: colour('ink') }, align: 'center', valign: 'middle', border: tableBorders() } };
}

/** Writes the slide notes of a page and records them once in `all`. */
export function addOverflow(slide: { addNotes(s: string): unknown }, overflow: readonly string[], all: string[]): void {
  if (overflow.length === 0) return;
  slide.addNotes(overflow.join(' '));
  for (const s of overflow) if (!all.includes(s)) all.push(s);
}

// ---------------------------------------------------------------------------------------------------------------
// C-21

/** Where a figure is printed: page (1-based, across the component), client, view-model row and column, table cell. */
export type C21Figure = { page: number; client: string; row: number; column: NumericId; cell: string; text: string };
/** A merged distributor cell: its page, client, first table row (header = 0) and how many rows it spans. */
export type C21Merge = { page: number; client: string; row: number; span: number; label: string };
export type C21Result = { pages: number; overflowNotes: string[]; figures: C21Figure[]; merges: C21Merge[]; charts: [] };

type Style = { fill: string; text: string; bold: boolean };

function rowStyle(level: HoldingsRowVM['level']): Style {
  if (level === 'asset') return { fill: colour('grey75'), text: colour('ink'), bold: true };
  if (level === 'product') return { fill: colour('grey85'), text: colour('ink'), bold: true };
  if (level === 'grand') return { fill: colour('ink'), text: colour('white'), bold: true };
  return { fill: colour('white'), text: colour('ink'), bold: false };
}

type Col = { id: HoldingsColumnId; label: string; width: number };

/** The columns drawn: the view-model's, in its order, those chosen (Instrument Name always), with their widths. */
export function c21Columns(vm: HoldingsVM, chosen?: readonly HoldingsColumnId[]): Col[] {
  const cols = vm.columns.filter((c) => c.locked || !chosen || chosen.includes(c.id));
  const others = cols.filter((c) => c.id !== 'name').reduce((a, c) => a + C21_COLUMN_WIDTH[c.id as Exclude<HoldingsColumnId, 'name'>], 0);
  return cols.map((c) => ({ id: c.id, label: c.label, width: c.id === 'name' ? C21_LAYOUT.table.width - others : C21_COLUMN_WIDTH[c.id as Exclude<HoldingsColumnId, 'name'>] }));
}

function cellText(r: HoldingsRowVM, id: HoldingsColumnId): string {
  if (id === 'name') return r.name + r.markers.join('');
  if (id === 'purchaseDate') return r.purchaseDate;
  if (id === 'distributor') return r.distributor;
  return displayText(r.cells[id]);
}

function lefts(r: HoldingsRowVM | null, cols: readonly Col[]): number[] {
  const t = C21_LAYOUT.table;
  return cols.map((c) => (c.id === 'name' && r ? t.indent[r.level] : (t.margin[3] as number)));
}

/** The merge runs of one page: for each row index (in `rows`), the span of its distributor cell (0: covered). */
export function distributorSpans(rows: readonly HoldingsRowVM[]): number[] {
  const spans = rows.map(() => 1);
  let i = 0;
  while (i < rows.length) {
    const r = rows[i] as HoldingsRowVM;
    let j = i + 1;
    if (r.level === 'item' && r.distributor !== '') {
      while (j < rows.length && (rows[j] as HoldingsRowVM).level === 'item' && (rows[j] as HoldingsRowVM).distributor === r.distributor) j++;
    }
    spans[i] = j - i;
    for (let k = i + 1; k < j; k++) spans[k] = 0;
    i = j;
  }
  return spans;
}

function bodyRow(r: HoldingsRowVM, cols: readonly Col[], span: number, shown: { suffix: string; blank: boolean } = { suffix: '', blank: false }): PptxTableCell[] {
  const s = rowStyle(r.level);
  const t = C21_LAYOUT.table;
  const out: PptxTableCell[] = [];
  for (const c of cols) {
    if (c.id === 'distributor' && span === 0) continue; // covered by the merged cell above
    const base: PptxCellOptions & { rowspan?: number } = {
      bold: s.bold, color: s.text, fill: { color: s.fill }, valign: 'middle', border: tableBorders(),
    };
    if (c.id === 'name') {
      // W-56c H3: a row printed without figures prints no marker either (its note would explain nothing on the page).
      const runs = shown.blank ? r.name : markedRuns(r.name, r.markers);
      const named = shown.suffix === '' ? runs : typeof runs === 'string' ? `${runs}${shown.suffix}` : [...runs, { text: shown.suffix }];
      out.push({ text: named, options: { ...base, align: 'left', margin: [t.margin[0] as number, t.margin[1] as number, t.margin[2] as number, t.indent[r.level]] } });
    } else if (c.id === 'purchaseDate' || c.id === 'distributor') {
      const text = c.id === 'purchaseDate' ? r.purchaseDate : r.distributor;
      out.push({ text, options: { ...base, align: 'center', ...(c.id === 'distributor' && span > 1 ? { rowspan: span } : {}) } });
    } else {
      const d = r.cells[c.id];
      if (shown.blank) { out.push({ text: '', options: { ...base, align: 'center' } }); continue; }
      // §2.3, KI-090: red marks a negative; on the black Grand Total row it stays white and its minus sign shows it.
      const text = d.negative && r.level !== 'grand' ? colour('negative') : s.text;
      out.push({ text: markedRuns(d.text, d.marker ? [d.marker] : []), options: { ...base, color: text, align: 'center' } });
    }
  }
  return out;
}

export type C21Options = {
  logo: Logo | null;
  measure: Measure;
  previewMarker: string | null;
  /** Columns chosen besides Instrument Name (the §4 "column choice"); all the view-model's when left out. */
  columns?: readonly HoldingsColumnId[];
  /** The review's as-on date as the overview view-model gives it ("30 Sep 2026"), opening each footnote; none when null. */
  asOnText?: string | null;
  /**
   * A31 (moderator's rule B; W-56b B1, F1): the subtotals and the Grand Total. 'every-page' (left out): a continuation
   * page repeats the group rows with their figures, text unchanged (W-43b F4), and the Grand Total closes every page.
   * 'where-group-ends': a reader adding the printed figures down the pages counts each subtotal and the Grand Total once:
   * a group row prints its figures once, on the page where its group ends (blank on the others); a repeated group row reads
   * "<name> (continued)" without figures, or "<name> (continued): subtotal of the whole group" with them on the page where
   * the group ends; the Grand Total closes the last page only; every page of a table that runs over more than one page
   * carries SUBTOTAL_NOTE (protected). DEFAULT AWAITING THE OWNER (alternatives: the figures where the group starts, or on
   * every page).
   */
  subtotals?: 'every-page' | 'where-group-ends';
};

/**
 * W-56c H1 (d): the protected sentences of a page, in priority order, split between the footnote's two lines and an
 * on-slide notes box drawn just above the footnote line; the table's room on that page is what the box leaves
 * (`noteBoxHeight`), so a protected sentence is never only in the speaker notes. The other sentences go to the speaker
 * notes when they do not fit. Returns the footnote text, the box's sentences and the speaker notes' sentences.
 */
export function splitFootnote(sentences: readonly string[], measure: Measure, priority: readonly string[]): { text: string; box: string[]; overflow: string[] } {
  const r = fitFootnote(sentences, measure, priority);
  if (r.fits) return { text: r.text, box: [], overflow: r.overflow };
  const unique: string[] = [];
  for (const s of sentences) if (s !== '' && !unique.includes(s)) unique.push(s);
  const must = new Set(priority.filter((s) => unique.includes(s)));
  const others = unique.filter((s) => !must.has(s));
  const fits = (text: string): boolean => measure.lines(text, typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES;
  const keep = new Set<string>();
  const text = (): string => [...unique.filter((s) => keep.has(s)), ...(others.length ? [MORE_NOTES] : [])].join(' ');
  for (const s of priority) { if (!must.has(s) || keep.has(s)) continue; keep.add(s); if (!fits(text())) { keep.delete(s); break; } }
  return { text: text(), box: unique.filter((s) => must.has(s) && !keep.has(s)), overflow: others };
}

/** W-56c H1: the height in points of the on-slide notes box (footnote type, its line height), 0 when it is empty. */
export function noteBoxHeight(box: readonly string[], measure: Measure): number {
  if (box.length === 0) return 0;
  const lineH = CHROME.footnote.h / FOOTNOTE_LINES;
  return measure.lines(box.join(' '), typeSize('footnote'), false, CHROME.footnote.w) * lineH + C21_LAYOUT.noteBoxGap;
}

/** A31: the label suffix of a group row repeated on a continuation page (subtotals 'where-group-ends'). */
export const CONTINUED = ' (continued)';
/** A31: the footnote of a page with a group row printed without its figures. Default awaiting the owner (its wording). */
export const SUBTOTAL_NOTE = "A group's subtotal and the grand total are printed once: the subtotal on the page where the group ends, the grand total on the last page.";
/** W-56b F1: the suffix of a repeated group row on the page where its group ends, where it carries the group's figures. */
export const CONTINUED_WHOLE = ' (continued): subtotal of the whole group';

/** The index in `rows` of the last row of the group a group row opens (itself when the group has no row). */
function groupEnd(rows: readonly HoldingsRowVM[], at: number): number {
  const level = (rows[at] as HoldingsRowVM).level;
  const closes = (r: HoldingsRowVM): boolean => r.level === 'grand' || r.level === 'asset' || (level === 'product' && r.level === 'product');
  let end = at;
  for (let i = at + 1; i < rows.length && !closes(rows[i] as HoldingsRowVM); i++) end = i;
  return end;
}

export function renderC21(pptx: PptxPresentation, source: HoldingsVM, opts: C21Options): C21Result {
  const vm = xmlSafeCopy({ columns: source.columns, clients: source.clients.map((c) => ({ key: c.key, title: c.title, caption: c.caption, rows: c.rows, notes: c.notes })) });
  const asOn = opts.asOnText ? xmlSafe(opts.asOnText) : null;
  const { measure } = opts;
  const t = C21_LAYOUT.table;
  const cols = c21Columns(vm as HoldingsVM, opts.columns);
  const once = opts.subtotals === 'where-group-ends';
  const isGroup = (r: HoldingsRowVM): boolean => r.level === 'asset' || r.level === 'product';
  const widths = cols.map((c) => c.width);
  const headerH = measuredRowHeight(cols.map((c) => c.label), widths, cols.map(() => t.margin[3] as number), true, measure);

  type Client = (typeof vm.clients)[number];
  // A page's footnote: the as-on date, the caption, the view-model's notes, the status of every dash or marker the page
  // prints; the status sentences explain figures of the page, so they never go to the slide notes (F5).
  // `blank`: the table runs over more than one page in 'where-group-ends' mode, so SUBTOTAL_NOTE stands on the page.
  // W-56c H1, H3: `hidden` are the rows the page prints without figures (blank group rows): they feed no note. The
  // as-on date and the caption come first, then the notes of the markers and dashes printed, then SUBTOTAL_NOTE; the other
  // notes may go to the slide notes; past two lines the bounded fallback closes the footnote (C21_FALLBACK).
  const footOf = (client: Client, all: readonly HoldingsRowVM[], blank = false, hidden: ReadonlySet<HoldingsRowVM> = new Set()) => {
    const rows = all.filter((r) => !hidden.has(r));
    const cells = rows.flatMap((r) => cols.filter((c) => c.id !== 'name' && c.id !== 'purchaseDate' && c.id !== 'distributor').map((c) => r.cells[c.id as NumericId]));
    // A marker the view-model's notes already explain (the holdings notes explain "p") needs no status sentence.
    const explained = client.notes.some((s) => s.includes(`marked ${PARTIAL_MARKER} `)) ? [PARTIAL_MARKER] : [];
    const status = statusSentences(cells, explained);
    // A31: the notes that explain a marker the page prints stay on the slide, as the status sentences do; W-56b F3: a marker
    // note only on a page with its marker, and the reason of a printed dash protected too.
    const printed = [...rows.flatMap((r) => r.markers), ...cells.map((c) => c.marker ?? '')];
    // W-56c F7: the "p" note sends the reader to the dagger notes for the counts; a page printing "p" keeps them too.
    const markers = printed.includes(PARTIAL_MARKER) ? [...printed, String.fromCharCode(0x2020), String.fromCharCode(0x2021)] : printed;
    const notes = notesForPage(client.notes, markers);
    const numeric = cols.filter((c) => c.id !== 'name' && c.id !== 'purchaseDate' && c.id !== 'distributor');
    const dashedRows = rows.filter((r) => numeric.some((c) => r.cells[c.id as NumericId].text === MISSING_MARKER)).map((r) => r.name);
    const lead = [...(asOn ? [`Portfolio as on ${asOn}.`] : []), client.caption];
    const protectedNotes = [...lead, ...notes.filter((n) => n === CLIENT_NEGATIVE_TOTAL_NOTE || n === ZERO_TOTAL_NOTE), ...markerNotes(notes, markers), ...dashReasonNotes(notes, dashedRows), ...status, ...(blank ? [SUBTOTAL_NOTE] : [])];
    const sentences = [...lead, ...notes, ...(blank ? [SUBTOTAL_NOTE] : []), ...status];
    if (once) return splitFootnote(sentences, measure, protectedNotes);
    // The default mode (left out: 'every-page') keeps W-56 F5's rule: protected sentences in the footnote, fewer rows.
    const r = fitFootnote(sentences, measure, protectedNotes);
    return { text: r.text, box: [] as string[], overflow: r.overflow, fits: r.fits };
  };
  type Plan = { client: Client; pages: Page<HoldingsRowVM>[]; heights: Map<HoldingsRowVM, number> };
  const plans: Plan[] = vm.clients.map((client) => {
    // A group row is measured with " (continued)" when it may be repeated so (subtotals 'where-group-ends').
    const heights = client.rows.map((r) => measuredRowHeight(cols.map((c) => (once && c.id === 'name' && isGroup(r) ? `${cellText(r, c.id)}${CONTINUED_WHOLE}` : cellText(r, c.id))), widths, lefts(r, cols), rowStyle(r.level).bold, measure));
    const room = { top: t.y, bottom: t.bottom };
    const heightOf = new Map(client.rows.map((r, i) => [r, heights[i] as number]));
    const pages = paginateTable(client.rows, heights, room, room, headerH, {
      isTotal: (r) => r.level === 'grand',
      isGroupHeader: (r) => r.level === 'asset' || r.level === 'product',
      // A continuation page repeats its asset and product rows above its first row (review F4).
      groupDepth: (r) => (r.level === 'asset' ? 0 : 1),
      // With subtotals 'where-group-ends' any page may need SUBTOTAL_NOTE: counted on every page.
      // W-56c H1: a row breaks the page for the footnote only when the page fitted without it: when the protected
      // sentences overflow even so, the bounded fallback holds them and the rows keep coming (no page of one row each).
      // W-56c H1 (d): the rows' room on a page is what its on-slide notes box leaves.
      fits: (rows) => {
        if (!once) return (footOf(client, rows) as { fits?: boolean }).fits !== false;
        const used = headerH + rows.reduce((a, r) => a + (heightOf.get(r) as number), 0);
        return used + noteBoxHeight(footOf(client, rows, once).box, measure) <= t.bottom - t.y + 1e-9;
      },
      totalOnce: once,
    });
    return { client, pages, heights: new Map(client.rows.map((r, i) => [r, heights[i] as number])) };
  });

  const figures: C21Figure[] = [];
  const merges: C21Merge[] = [];
  const overflowNotes: string[] = [];
  let slideNo = 0;
  for (const { client, pages, heights } of plans) {
    // The page (index in `pages`) on which each group row's group ends: there, and only there, it prints its figures.
    const endPage = new Map<HoldingsRowVM, number>();
    if (once) {
      client.rows.forEach((r, i) => {
        if (!isGroup(r)) return;
        const last = client.rows[groupEnd(client.rows, i)] as HoldingsRowVM;
        endPage.set(r, pages.findIndex((pg) => pg.rows.slice(pg.repeated).includes(last)));
      });
    }
    pages.forEach((page, p) => {
      slideNo += 1;
      const shown = page.rows.map((r, i) => {
        const blank = once && isGroup(r) && endPage.get(r) !== p;
        return { suffix: once && i < page.repeated ? (blank ? CONTINUED : CONTINUED_WHOLE) : '', blank };
      });
      // Merges only where the distributor column is drawn: without it the result lists none (code review).
      const spans = cols.some((c) => c.id === 'distributor') ? distributorSpans(page.rows) : page.rows.map(() => 1);
      const foot = footOf(client, page.rows, once && pages.length > 1, new Set(page.rows.filter((_r, i) => shown[i]!.blank)));
      const slide = pptx.addSlide();
      addChrome(slide, { title: C21_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
      addOverflow(slide, foot.overflow, overflowNotes);
      if (foot.box.length > 0) {
        // W-56c H1: the protected sentences the footnote cannot hold, on the slide just above the footnote line.
        const h = noteBoxHeight(foot.box, measure) - C21_LAYOUT.noteBoxGap;
        slide.addText(foot.box.join(' '), {
          ...inchBox({ x: CHROME.footnote.x, y: t.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
          color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: C21_NAMES.notes,
        });
      }
      sectionLabel(slide, C21_LAYOUT.sectionLabel.x, C21_LAYOUT.sectionLabel.y, C21_LAYOUT.sectionLabel.textW, {
        text: page.continued ? `${client.title} (continued)` : client.title, name: C21_NAMES.sectionLabel,
      });
      const rows: PptxTableCell[][] = [cols.map((c) => headerCell(c.label)), ...page.rows.map((r, i) => bodyRow(r, cols, spans[i] as number, shown[i]))];
      const rowH = [headerH, ...page.rows.map((r) => heights.get(r) as number)];
      slide.addTable(rows, {
        ...inchBox({ x: t.x, y: t.y, w: t.width, h: rowH.reduce((a, b) => a + b, 0) }),
        colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
        margin: t.margin, autoPage: false, objectName: C21_NAMES.table,
      });
      page.rows.forEach((r, i) => {
        const vmRow = client.rows.indexOf(r);
        cols.forEach((c, ci) => {
          if (c.id === 'name' || c.id === 'purchaseDate' || c.id === 'distributor' || shown[i]!.blank) return;
          figures.push({ page: slideNo, client: client.key, row: vmRow, column: c.id, cell: `table:${i + 1}:${ci}`, text: displayText(r.cells[c.id]) });
        });
        if ((spans[i] as number) > 1) merges.push({ page: slideNo, client: client.key, row: i + 1, span: spans[i] as number, label: r.distributor });
      });
    });
  }
  return { pages: slideNo, overflowNotes, figures, merges, charts: [] };
}

/** C-21 as a content renderer of the frame builder (frame-build.ts): the deck's slide is C-21 itself. */
export function c21Renderer(vm: HoldingsVM, measure: Measure, extra: Pick<C21Options, 'columns' | 'asOnText' | 'subtotals'> = {}): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C21_ID) throw new Error(`the C-21 renderer cannot draw ${slide.id}`);
    const r = renderC21(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ...extra });
    return { pages: r.pages, charts: r.charts };
  };
}
