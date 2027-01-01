// C-21 holdings-sheet (deck-design-system.md §4, §2.3, §5 "Slide 25" and "Holding sheet sorted", §7; parity rows E-57,
// DA-23, BR-7.1, BR-9.5, BR-9.6; Q-34, D-031; KI-110, KI-122, KI-090; CR-0039): per client, the asset, product and instrument
// rows of section 5's holdings view-model (views/holdings.ts) with its columns, in its order (the engine sorts the
// instruments by market value within each product, Q-34), and the Grand Total. Every figure is the view-model's text;
// nothing here computes, sorts or rounds a value. On the slide only, adjacent instrument rows of one page with the same
// distributor label share one merged distributor cell (Q-34; never in Excel). The table fills its page (fit.ts); a long one
// runs over pages with the header row and the Grand Total on every page, "(n/N)" in the title, no page ending with a group
// header (KI-122), no fund's folios parted by a page's end where that costs no slide (CR-0072) and no row below the footnote line
// (KI-110).
//
// The helpers below the component (borders, row height, footnote, status sentences, the XML-safe copy) are shared by
// C-22 and C-24.

import type { CellDisplay } from '../../../views/format.ts';
import { plural, STATUS_PHRASE } from '../../../views/format.ts';
import type { HoldingsColumnId, HoldingsRowVM, HoldingsVM } from '../../../views/holdings.ts';
import { AVERAGE_KIND, AVERAGE_PART_LEAD, CLIENT_NEGATIVE_TOTAL_NOTE, leanCaption, shortCaption, UNITS_SOLD } from '../../../views/holdings.ts';
import { noted, notesOf, PARTIAL_NOTE, STALE_NOTE, unnamed, withMark, withoutImplied } from '../../../views/note-mark.ts';
import { ZERO_TOTAL_NOTE } from '../../../views/notes.ts';
import type { MissingStatus } from '../../../model/status.ts';
import { STATUS } from '../../../model/status.ts';
import { MISSING_MARKER, PARTIAL_MARKER, STALE_MARKER } from '../../../config/formats.ts';
import type { PptxBorder, PptxCellOptions, PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { chromeSlide, CHROME, colour, FOOTNOTE_LINES, slideTitle, typeSize, type Logo } from '../chrome.ts';
import { addFittedTable, clientFootnote, deckText, figureText, fittedCell, headText, NA_NOTE, pageHeights } from '../client-table.ts';
import { DECK_EMPTY } from '../deck-format.ts';
import { CONTENT_AREA, fitTable, type FitTable } from '../fit.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import type { TableRowKind } from '../table-style.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { MORE_NOTES } from './C-08-asset-allocation.ts';

export const C21_ID = 'C-21';
/** The slide title, before the name (CR-0037). */
export const C21_TITLE = 'Portfolio Holdings';
const n = (s: string): string => `${C21_ID} ${s}`;
/** The slide draws the table alone. The two other names stay because this object is part of the current dashboard's insights bundle,
 * whose bytes this file must not change (scripts/build-insights-legacy.mjs --check). */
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
  table: {
    x: 13, y: 101.5, bottom: 495, width: 934,
    /** Line height of 9 pt Cambria (1.2 em) and the cell's top and bottom margins: row height = lines x 10.8 + 6. */
    lineHeight: 10.8,
    margin: [3, 5, 3, 5] as [number, number, number, number],
    /** Left margin of the Instrument Name cell by row level. Product 14 pt (§2.3); the instrument's 23 pt is a default awaiting the owner. */
    indent: { asset: 7.2, product: 14, item: 21.6, grand: 7.2 } as Record<HoldingsRowVM['level'], number>,
    border: 0.5,
  },
  /** Text boxes per slide (§8 item 7): title, footnote, preview marker. */
  textBoxBudget: 3,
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

/** A cell's text with the mark of its note, as measured and as printed (CR-0086). */
export const displayText = (d: CellDisplay): string => withMark(d.text, d.marker);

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
  if (status === STATUS.PARTIAL) return PARTIAL_NOTE;
  if (status === STATUS.STALE) return STALE_NOTE;
  return `A dash marks a figure that is missing: ${STATUS_PHRASE[status]}.`;
}

/**
 * The status sentences of the cells a page prints, in first-seen order: a dash names its status (OD-13, OD-29); a
 * marked figure has the note of its status unless a view-model note on the page already explains it (`explained`, the kinds).
 */
export function statusSentences(cells: readonly CellDisplay[], explained: readonly string[] = []): string[] {
  const out: string[] = [];
  for (const c of cells) {
    if (c.footnoteStatus === null) continue;
    if (c.text !== MISSING_MARKER && c.marker !== null && explained.includes(c.marker)) continue;
    // W-56b F3: a dash names its status as a dash, never as a mark the page does not print.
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

/** Prints nowhere (CR-0086): it is part of the current dashboard's insights bundle, whose bytes this file must not change
 * (scripts/build-insights-legacy.mjs --check), and goes when that bundle is next built. */
export const KNOWN_MARKERS: readonly string[] = [String.fromCharCode(0x2020), String.fromCharCode(0x2021), String.fromCharCode(0x00a7), PARTIAL_MARKER, STALE_MARKER, 'a', 'c'];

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

type Col = { id: HoldingsColumnId; label: string; width: number };

/** The columns drawn: the view-model's, in its order, those chosen (Instrument Name always), with their widths. */
export function c21Columns(vm: HoldingsVM, chosen?: readonly HoldingsColumnId[]): Col[] {
  const cols = vm.columns.filter((c) => c.locked || !chosen || chosen.includes(c.id));
  const others = cols.filter((c) => c.id !== 'name').reduce((a, c) => a + C21_COLUMN_WIDTH[c.id as Exclude<HoldingsColumnId, 'name'>], 0);
  return cols.map((c) => ({ id: c.id, label: c.label, width: c.id === 'name' ? C21_LAYOUT.table.width - others : C21_COLUMN_WIDTH[c.id as Exclude<HoldingsColumnId, 'name'>] }));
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

const KIND = { asset: 'assetClass', product: 'product', item: 'body', grand: 'grandTotal' } as const satisfies Record<HoldingsRowVM['level'], TableRowKind>;

/** A figure as the slide prints it: an average keeps its mark (CR-0085, CR-0086), any other figure its text alone. */
const cellText = (d: CellDisplay, averages: boolean): string => withMark(figureText(d), averages && d.marker === AVERAGE_KIND);

/** What the mark beside a total row's figure says where its note has no room: the caption before it says what the row otherwise is. */
const shortAverageNote = (): string => noted("Beside a total row's figure: its holdings' average, weighted by market value.");
/** What the mark after a total row's name says where its shares have no room; beside averages, of the figure that is not one. */
const pooledPart = (besideAverages: boolean): string =>
  noted(`Beside a total row's name: ${besideAverages ? 'the figure that is not an average is ' : ''}from its holdings with transactions only, 90% or more of its value.`);
/** One sentence for the two, after a name and beside an average, where two have no room. */
const bothParts = (besideName: boolean): string => noted(`Some figures count only part of their row${besideName ? '; beside a name, 90% or more of the value' : ''}.`);
/** A note in fewer words: what a date is implied by, and how many holdings a note counts, stay on the screen and in the workbook. */
const brief = (x: string): string => (x.startsWith('* Invested value') && x.includes(': ') ? `${x.slice(0, x.indexOf(': '))}.`
  : withoutImplied(x).replace('Absolute return (held under one year), and its benchmark the same way, computed from', () => 'Absolute returns (held under one year), from').replace("file's purchase rows", () => "file's rows"));
/** A note that names its rows, with their number in place of the names. */
const counted = (x: string, rows: readonly HoldingsRowVM[], kind: string): string => {
  const n = (of: readonly HoldingsRowVM[]): number => of.filter((y) => (y.markers as readonly string[]).includes(kind)).length;
  const items = n(rows.filter((y) => y.level === 'item')), totals = n(rows.filter((y) => y.level !== 'item'));
  return `${x.slice(0, x.indexOf(': '))}: ${[...(items > 0 ? [plural(items, 'holding', 'holdings')] : []), ...(totals > 0 ? [plural(totals, 'total row', 'total rows')] : [])].join(' and ')}.`;
};

/** A row's texts as the client deck prints them, column by column; `marks` are the kinds of note the slide prints. */
function deckTexts(r: HoldingsRowVM, cols: readonly Col[], marks: ReadonlySet<string>, averages: boolean): string[] {
  const item = r.level === 'item';
  return cols.map((c) => {
    if (c.id === 'name') return withMark(deckText(r.name), r.markers.some((m) => marks.has(m)));
    if (c.id === 'purchaseDate' || c.id === 'distributor') return deckText(r[c.id]) || (item ? DECK_EMPTY.unknown : '');
    return cellText(r.cells[c.id], averages);
  });
}

function bodyRow(r: HoldingsRowVM, cols: readonly Col[], span: number, table: Pick<FitTable<unknown>, 'size' | 'widths' | 'margin'>, marks: ReadonlySet<string>, averages: boolean): PptxTableCell[] {
  const texts = deckTexts(r, cols, marks, averages);
  const out: PptxTableCell[] = [];
  cols.forEach((c, i) => {
    if (c.id === 'distributor' && span === 0) return; // covered by the merged cell above
    const negative = c.id !== 'name' && c.id !== 'purchaseDate' && c.id !== 'distributor' && r.cells[c.id].negative;
    const cell = fittedCell(table, KIND[r.level], texts[i] as string, { name: c.id === 'name', negative, ...(c.id === 'name' ? { left: C21_LAYOUT.table.indent[r.level] } : {}) });
    if (c.id === 'distributor' && span > 1) cell.options = { ...cell.options, rowspan: span } as PptxCellOptions;
    out.push(cell);
  });
  return out;
}

export type C21Options = {
  /** CR-0037: the name chosen for the review, in the title in place of the client's; null: none chosen, the title names nobody. Left
   * out with several clients and in one scope's deck: each table's title names its own client. */
  name?: string | null;
  logo: Logo | null;
  measure: Measure;
  previewMarker: string | null;
  /** Columns chosen besides Instrument Name (the §4 "column choice"); all the view-model's when left out. */
  columns?: readonly HoldingsColumnId[];
  /** The review's as-on date as the overview view-model gives it ("30 Sep 2026"), opening each footnote; none when null. */
  asOnText?: string | null;
  /** Before CR-0039 the way the subtotals repeat, as screen-deck.ts still passes it. One rule now: a group row prints where its
   * group starts and the Grand Total closes every page. */
  subtotals?: 'every-page' | 'where-group-starts';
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

/** CR-0072: a fund of at most this many rows stands on one page; a longer one (a holding listed purchase by purchase) runs on. */
export const FUND_ROWS_KEPT = 8;
/** CR-0072: the rows followed by another row of the same fund, which a page does not end on: the page cutter moves them on with it, as it
 * moves a group's heading (paginateTable). */
export function rowsBeforeSameFund(rows: readonly HoldingsRowVM[]): ReadonlySet<HoldingsRowVM> {
  const out = new Set<HoldingsRowVM>();
  for (let i = 0, j = 0; i < rows.length; i = j) {
    for (j = i + 1; j < rows.length && rows[i]!.fund !== undefined && rows[j]!.fund === rows[i]!.fund;) j++;
    if (j - i <= FUND_ROWS_KEPT) for (const r of rows.slice(i, j - 1)) out.add(r);
  }
  return out;
}

/** CR-0037: the title with the name chosen for the review, or without one when none is chosen or it does not fit the title's line. */
function chosenTitle(name: string | null, pages: number, measure: Measure): string {
  const full = name === null ? C21_TITLE : `${C21_TITLE}: ${deckText(name)}`;
  return measure.width(slideTitle(full, pages, pages), typeSize('title'), true) <= CHROME.title.w ? full : C21_TITLE;
}

/** The slide's title: "Portfolio Holdings: <name>", its first word left out, then the name cut, when it does not fit the title's line. */
export function c21Title(name: string, pages: number, measure: Measure): string {
  const fits = (t: string): boolean => measure.width(slideTitle(t, pages, pages), typeSize('title'), true) <= CHROME.title.w;
  const own = deckText(name);
  const long = `${C21_TITLE}: ${own}`;
  if (fits(long)) return long;
  let cut = own;
  while (cut.length > 1 && !fits(`Holdings: ${cut === own ? own : `${cut.trimEnd()}...`}`)) cut = cut.slice(0, -1);
  return `Holdings: ${cut === own ? own : `${cut.trimEnd()}...`}`;
}

/**
 * CR-0039 (the owner's brief of 26 Dec 2026, rows 44 and 45): each client's holdings, headed by the client's name, in one table
 * sized to the page (fit.ts); a long list continues on the next slide with the Grand Total on every page. The footnote says the
 * date and where the XIRR comes from, then the notes there is room for; a mark is printed only beside a note that is.
 */
export function renderC21(pptx: PptxPresentation, source: HoldingsVM, opts: C21Options): C21Result {
  const vm = xmlSafeCopy({ columns: source.columns, clients: source.clients.map((c) => ({ key: c.key, title: c.title, caption: c.caption, rows: c.rows, notes: c.notes, outside: c.outside ?? [] })) });
  const { measure } = opts;
  const cols = c21Columns(vm as HoldingsVM, opts.columns);
  const header = cols.map((c) => headText(c.label));
  const numeric = cols.flatMap((c) => (c.id === 'name' || c.id === 'purchaseDate' || c.id === 'distributor' ? [] : [c.id]));
  const figures: C21Figure[] = [];
  const merges: C21Merge[] = [];
  let slideNo = 0;
  for (const client of vm.clients) {
    const notes = client.notes.map(deckText);
    const kinds = [...new Set(client.rows.flatMap((r) => r.markers))];
    const essential = notes.filter((x) => x === CLIENT_NEGATIVE_TOTAL_NOTE || x === ZERO_TOTAL_NOTE);
    // CR-0056: what a marked name's figure is (annualised or absolute) and from which file stands ahead of the other notes, so its mark is
    // never left out for room; the rows by name, else by their number
    const named = (['irr-file', 'shared', 'annual', 'absolute'] as const).filter((k) => kinds.includes(k)).map((k) => ({ k, x: notesOf(notes, [k]) })).filter((y) => y.x.length > 0);
    const byName = named.flatMap((y) => y.x), byNumber = named.flatMap((y) => y.x.map((x) => counted(x, client.rows, y.k)));
    // between the two: the longest list as the (other) marked names, where every other marked name is in another of these notes
    const longest = [...named].sort((a, b) => (b.x[0] ?? '').length - (a.x[0] ?? '').length)[0]?.k;
    const alone = client.rows.some((r) => r.markers.length > 0 && !r.markers.some((m) => named.some((y) => y.k === m)));
    const byRest = longest === undefined || alone ? byName : named.flatMap((y) => (y.k === longest ? y.x.map((x) => unnamed(x, 'names', named.length > 1)) : y.x));
    const missing = (rows: readonly HoldingsRowVM[]): boolean => rows.some((r) => numeric.some((id) => [MISSING_MARKER, DECK_EMPTY.unknown].includes(r.cells[id].text)) || (r.level === 'item' && (r.purchaseDate === '' || r.distributor === '')));
    // CR-0085, CR-0086: which figures are averages, and what one on part of a row's value counts, with the rows' shares where they fit. A mark is
    // never printed without its sentence, nor a figure of another kind without its mark: where the notes do not fit, shorter ones that say the
    // same stand, step by step (V-281, V-282)
    const averaged = notesOf(notes, ['average']), shortAverage = averaged.length > 0 ? [shortAverageNote()] : [];
    const parts = notesOf(notes, ['average-part']);
    const partRule = parts.length === 0 ? [] : [parts.some((x) => x.startsWith(`${AVERAGE_PART_LEAD} and`)) ? `${AVERAGE_PART_LEAD} and a market value above zero.` : `${AVERAGE_PART_LEAD}.`];
    const pooled = kinds.includes('part') ? notesOf(notes, ['part']) : [];
    const pooledRule = pooled.length === 0 ? [] : [pooledPart(averaged.length > 0)];
    const rest = kinds.includes('no-invested') ? notesOf(notes, ['no-invested']) : [];
    const both = pooled.length > 0 && parts.length > 0 ? [bothParts(true)] : [...pooledRule, ...partRule];
    const reasons = notes.filter((x) => x.startsWith('Not calculated from transactions for '));
    const naNote = missing(client.rows) ? [NA_NOTE] : [];
    const date = opts.asOnText ? `Portfolio as on ${xmlSafe(opts.asOnText)}.` : '';
    // CR-0072: the caption's two sentences are kept or left out each on its own, so the source never goes for want of room for the second; the
    // second goes only where no shorter form of the notes leaves room for it
    const hasUnits = client.caption.endsWith(` ${UNITS_SOLD}`);
    const source = hasUnits ? client.caption.slice(0, -UNITS_SOLD.length - 1) : client.caption;
    const units = hasUnits ? [UNITS_SOLD] : [];
    const caption = shortCaption(source), lean = averaged.length > 0 ? leanCaption(source) : caption;
    /** A form of the notes; `shares`: it prints the rows' shares of the averages. */
    type Form = { list: string[]; shares?: true };
    // CR-0087: the transactions that no row carries, in the words of the screen, else in fewer; left out only where a mark would lose its note for it
    const outside = client.outside.map(deckText);
    const triesWith = (second: readonly string[], own: readonly string[], out: readonly string[]): Form[] => {
      const bodies = (average: readonly string[]): Form[] => [
        { list: [...average, ...parts, ...naNote, ...pooled, ...rest], shares: true }, { list: [...average, ...partRule, ...naNote, ...pooled, ...rest] },
        { list: [...average, ...pooledRule, ...parts, ...naNote, ...rest], shares: true }, { list: [...average, ...pooledRule, ...partRule, ...naNote, ...rest] },
      ];
      const heads = [[source, averaged], [caption, averaged], [caption, shortAverage], [lean, shortAverage]] as const;
      const briefOwn = own.map(brief), briefRest = rest.map(brief), least = parts.length > 0 ? [bothParts(pooled.length > 0)] : both;
      return [
        ...heads.flatMap(([head, average]) => bodies(average).map((b) => ({ ...b, list: [date, ...essential, ...own, head, ...second, ...out, ...b.list, ...reasons] }))),
        { list: [date, ...essential, ...briefOwn, lean, ...second, ...out, ...shortAverage, ...pooledRule, ...partRule, ...naNote, ...briefRest, ...reasons] },
        { list: [date, ...essential, ...briefOwn, lean, ...second, ...out, ...shortAverage, ...both, ...naNote, ...briefRest, ...reasons] },
        { list: [...essential, ...briefOwn, lean, ...second, ...out, ...shortAverage, ...least, ...naNote, ...briefRest, date, ...reasons] },
      ];
    };
    type Foot = { kept: string[]; form: Form; own: readonly string[]; out: readonly string[] };
    const has = (f: Foot, xs: readonly string[]): boolean => xs.every((x) => f.kept.includes(x));
    const either = (f: Foot, xs: readonly string[]): boolean => has(f, xs) || has(f, xs.map(brief));
    const saysAverage = (f: Foot): boolean => averaged.length > 0 && (has(f, averaged) || has(f, shortAverage));
    const saysPooled = (f: Foot): boolean => pooled.length > 0 && (has(f, pooled) || has(f, pooledRule) || f.kept.includes(bothParts(true)));
    const saysPart = (f: Foot): boolean => has(f, parts) || has(f, partRule) || f.kept.includes(bothParts(true)) || f.kept.includes(bothParts(false));
    const says = (f: Foot): boolean => [source, caption, lean].some((x) => f.kept.includes(x)) && has(f, essential) && has(f, naNote) && has(f, f.out) && either(f, f.own) && either(f, rest)
      && (averaged.length === 0 || saysAverage(f)) && (pooled.length === 0 || saysPooled(f)) && (parts.length === 0 || (f.form.shares ? has(f, parts) : saysPart(f)));
    const feet = (second: readonly string[], after: readonly string[], outs: ReadonlyArray<readonly string[]>): Foot[] => (byName.length === 0 ? [[]] : [byName, byRest, byNumber])
      .flatMap((own) => outs.flatMap((out) => triesWith(second, own, out).map((form) => ({ kept: clientFootnote([...form.list, ...after], measure).kept, form, own, out }))));
    // V-284: the date goes last of all: a form that says everything with it stands before one that has the caption's second sentence without it
    const dated = (f: Foot): boolean => date === '' || f.kept.includes(date);
    const second = (f: Foot): boolean => has(f, units) && says(f);
    const choose = (outs: ReadonlyArray<readonly string[]>): { foot: Foot | undefined; last: Foot } => {
      const withUnits = units.length === 0 ? [] : feet(units, [], outs), without = feet([], units, outs);
      return { foot: withUnits.find((f) => dated(f) && second(f)) ?? without.find((f) => dated(f) && says(f)) ?? withUnits.find(second) ?? without.find(says), last: without[without.length - 1]! };
    };
    const told = outside.length === 0 ? undefined : choose(outside.slice(0, 2).map((x) => [x])).foot ?? choose(outside.slice(2).map((x) => [x])).foot;
    const plain = told ? null : choose([[]]);
    const foot = told ?? plain!.foot ?? plain!.last;
    const averages = saysAverage(foot);
    const marks = new Set<string>([...(rest.length > 0 && either(foot, rest) ? ['no-invested'] : []), ...(saysPooled(foot) ? ['part'] : []),
      ...named.filter((y) => foot.kept.some((x) => notesOf([x], [y.k]).length > 0)).map((y) => y.k)]);
    const kept = rowsBeforeSameFund(client.rows);
    const fitted = (together: boolean) => fitTable<HoldingsRowVM>({
      // CR-0062: a client's table of two pages stands on one when it fits there at the deck's floor for a table (9 pt, a point above and below a line)
      joined: true, box: CONTENT_AREA, header, rows: client.rows, dense: true, onePage: true, measure,
      shares: cols.map((c) => c.width), wrap: cols.flatMap((c, i) => (c.id === 'name' || c.id === 'distributor' ? [i] : [])),
      cells: (r) => ({ texts: deckTexts(r, cols, marks, averages), bold: r.level !== 'item', indent: C21_LAYOUT.table.indent[r.level] }),
      kinds: { isTotal: (r) => r.level === 'grand', isGroupHeader: (r) => r.level === 'asset' || r.level === 'product' || (together && kept.has(r)) },
    });
    // CR-0072: a fund's rows on one page, unless that takes one slide more
    let table = fitted(true);
    if (kept.size > 0 && table.pages.length > 1) { const free = fitted(false); if (free.pages.length < table.pages.length) table = free; }
    const title = opts.name === undefined ? c21Title(client.title, table.pages.length, measure) : chosenTitle(opts.name === null ? null : xmlSafe(opts.name), table.pages.length, measure);
    table.pages.forEach((page, p) => {
      slideNo += 1;
      // Merges only where the distributor column is drawn: without it the result lists none (code review).
      const spans = cols.some((c) => c.id === 'distributor') ? distributorSpans(page.rows) : page.rows.map(() => 1);
      const slide = chromeSlide(pptx, { title, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.kept.filter((s) => s !== NA_NOTE || missing(page.rows)).join(' ') });
      addFittedTable(slide, table, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, name: C21_NAMES.table }, [
        header.map((h) => fittedCell(table, 'header', h)), ...page.rows.map((r, i) => bodyRow(r, cols, spans[i] as number, table, marks, averages)),
      ], pageHeights(page));
      page.rows.forEach((r, i) => {
        const vmRow = client.rows.indexOf(r);
        cols.forEach((c, ci) => {
          if (c.id === 'name' || c.id === 'purchaseDate' || c.id === 'distributor') return;
          figures.push({ page: slideNo, client: client.key, row: vmRow, column: c.id, cell: `table:${i + 1}:${ci}`, text: cellText(r.cells[c.id], averages) });
        });
        if ((spans[i] as number) > 1) merges.push({ page: slideNo, client: client.key, row: i + 1, span: spans[i] as number, label: r.distributor });
      });
    });
  }
  return { pages: slideNo, overflowNotes: [], figures, merges, charts: [] };
}

/** C-21 as a content renderer of the frame builder (frame-build.ts): the deck's slide is C-21 itself. */
export function c21Renderer(vm: HoldingsVM, measure: Measure, extra: Pick<C21Options, 'columns' | 'asOnText' | 'subtotals' | 'name'> = {}): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C21_ID) throw new Error(`the C-21 renderer cannot draw ${slide.id}`);
    const r = renderC21(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ...extra });
    return { pages: r.pages, charts: r.charts };
  };
}
