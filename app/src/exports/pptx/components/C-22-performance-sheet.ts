// C-22 performance-sheet (deck-design-system.md §4, §2.3, §5 "Performance: centre all but Instrument Name", §7; parity
// rows E-71, E-127, DA-24, BR-7.3; Q-45; KI-034, KI-073; AC-11): per bucket of section 5's performance view-model
// (views/performance.ts), in its order, its groups in its order (the engine places ELSS, Dividend Yield, Contra and Value
// inside Diversified, Global and FoF last, hybrid and debt by risk, Q-45) and its columns (no 2Y on Debt MF only), the
// fund rows with their markers and the benchmark rows in the §2.3 style (honey fill, italic, brown text). Every column is
// centred except Instrument Name. Each page's section label is the bucket's title, as the screen heads its table, so it
// says which plan's returns it shows ("Equity MF, Direct plans, as on ..."). The footnote opens with the bucket's caption, which names its plan (Regular or Direct)
// and the date of that plan's own data (KI-034), then the bucket's notes in the view-model's order (the returns note,
// missing benchmark series, KI-073) and the status of every dash the page prints. Every figure is the view-model's text;
// nothing here computes a value, and a benchmark series not in the data is the view-model's note, never an all-dash row.
// The Direct Equity bucket is drawn as the view-model gives it (W-187, D214: in the family deck, as the live deck prints it);
// its figures are the screen's: the 1Y, 3Y and 5Y CAGR of D-023 point 4 is not in the view-model. A31 wires the deck.

import type { CellDisplay } from '../../../views/format.ts';
import type { PerformanceBucketVM, PerformanceRowVM, PerformanceVM } from '../../../views/performance.ts';
import { DIRECT_HOLDING_MARKER } from '../../../views/performance.ts';
import type { Tenor } from '../../../engine/returns/performance.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { addChrome, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import { paginateTable } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import {
  addOverflow, C21_LAYOUT, displayText, fitFootnote, headerCell, markedRuns, markerNotes, measuredRowHeight, notesForPage, statusSentences, tableBorders, xmlSafeCopy,
} from './C-21-holdings-sheet.ts';

export const C22_ID = 'C-22';
export const C22_TITLE = 'Performance';
/**
 * The first column's header. Default awaiting the owner: the brief and the design system name the column "Instrument
 * Name" (§2.3, §5); section 5's table heads it "Scheme".
 */
export const C22_NAME_HEADER = 'Instrument Name';

const n = (s: string): string => `${C22_ID} ${s}`;
export const C22_NAMES = { sectionLabel: n('section label'), table: n('table'), notes: n('notes') } as const;

export const C22_LAYOUT = {
  sectionLabel: { x: 13, y: 76, textW: 900 },
  table: {
    x: 13, y: 101.5, bottom: 495, width: 934,
    /** Width of each return column in points; Instrument Name takes the rest. Default awaiting the owner. */
    tenorW: 60,
    /** D212: with the scheme's facts beside the returns the figures share the width: each return and fact 50, Inception 62. */
    withFacts: { tenorW: 50, inceptionW: 62, factW: 50 },
    /**
     * W-191: the narrowest Instrument Name column (points) a table keeps; default awaiting the owner. Below it the figure
     * columns give up width, each down to its widest word (header or cell) and its margins, so no figure is cut; the font
     * stays the table's own size; a name that still does not fit on one line wraps (the row grows, nothing is cut).
     */
    nameMinW: 180,
    /** Left margin of the name cell: group rows 5 pt, fund and benchmark rows 14 pt (as a product row, §2.3). */
    indent: { group: 5, fund: 14, bench: 14 } as Record<PerformanceRowVM['kind'], number>,
  },
  /**
   * D107 and D110 (the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn them): a page
   * with no table prints its bucket's notes in one text box where the table would be, at body size; its line height is
   * C-13's for the same size (1.2 x 9 pt).
   */
  notes: { lineHeight: 10.8 },
  /**
   * Text boxes per slide (§8 item 7), by page (W-115a2): a page WITH a table draws 4 (title, footnote, preview marker,
   * section label; the table is not a text box); a page with NO table draws 5 (the same and the notes box, D107). AC-20
   * checks each C-22 page against its own kind, so a table page cannot carry a fifth text box unnoticed.
   */
  textBoxes: { table: 4, noTable: 5 },
  /** The per-component budget (D10) AC-20's generic check reads: the larger of the two above. */
  textBoxBudget: 5,
} as const;

/**
 * The sizes built, declared (D9; D110, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
 * overturn it): the notes box of a page with no table is body text (9 pt), not a footnote, although its name ends in
 * "notes".
 */
export const C22_SIZES = { dense: false, roles: { [C22_NAMES.notes]: 'body' } } as const satisfies SizeDeclaration;

export type C22Figure = { page: number; bucket: string; row: number; tenor: Tenor; cell: string; text: string };
export type C22Result = { pages: number; overflowNotes: string[]; figures: C22Figure[]; charts: [] };

type Style = { fill: string; text: string; bold: boolean; italic: boolean };

function rowStyle(kind: PerformanceRowVM['kind']): Style {
  // §2.3: a category row tan bold; a benchmark row honey, italic, brown.
  if (kind === 'group') return { fill: colour('tan'), text: colour('ink'), bold: true, italic: false };
  if (kind === 'bench') return { fill: colour('honey'), text: colour('brown'), bold: false, italic: true };
  return { fill: colour('white'), text: colour('ink'), bold: false, italic: false };
}

function cellOf(r: PerformanceRowVM, t: Tenor): CellDisplay | null {
  return r.kind === 'group' ? null : r.cells[t] ?? null;
}

function nameText(r: PerformanceRowVM): string {
  return r.kind === 'fund' && r.marker ? r.name + r.marker : r.name;
}

/** The scheme's facts of a row (D212), the ones before the returns or after them; nothing on a group or benchmark row. */
const facts = (r: PerformanceRowVM, side: 'lead' | 'tail'): CellDisplay[] => (r.kind === 'fund' ? r[side] : []);

function bodyRow(r: PerformanceRowVM, b: PerformanceBucketVM): PptxTableCell[] {
  const s = rowStyle(r.kind);
  const m = C21_LAYOUT.table.margin;
  const base = { bold: s.bold, italic: s.italic, color: s.text, fill: { color: s.fill }, valign: 'middle' as const, border: tableBorders() };
  const name: PptxTableCell = {
    text: markedRuns(r.name, r.kind === 'fund' && r.marker ? [r.marker] : []),
    options: { ...base, align: 'left', margin: [m[0] as number, m[1] as number, m[2] as number, C22_LAYOUT.table.indent[r.kind]] },
  };
  const draw = (d: CellDisplay | null): PptxTableCell => {
    if (d === null) return { text: '', options: { ...base, align: 'center' } };
    return { text: markedRuns(d.text, d.marker ? [d.marker] : []), options: { ...base, color: d.negative ? colour('negative') : s.text, align: 'center' } };
  };
  return [name, ...b.leadHeads.map((_h, i) => draw(facts(r, 'lead')[i] ?? null)), ...b.cols.map((t) => draw(cellOf(r, t))), ...b.tailHeads.map((_h, i) => draw(facts(r, 'tail')[i] ?? null))];
}

/**
 * W-191: the column widths of a bucket's table: the figure columns as declared and the name the rest; when the name would be
 * narrower than `nameMinW`, the figure columns give back the difference in proportion to what each can spare above its widest
 * word (measured as the row heights are), so no figure or head is cut and the font is unchanged.
 */
export function c22Widths(b: PerformanceBucketVM, figureW: readonly number[], measure: Measure): number[] {
  const t = C22_LAYOUT.table;
  const [, right, , left] = C21_LAYOUT.table.margin as [number, number, number, number];
  const heads = [...b.leadHeads, ...b.cols, ...b.tailHeads];
  const texts = (r: PerformanceRowVM): string[] => [...b.leadHeads.map((_h, i) => facts(r, 'lead')[i]?.text ?? ''), ...b.cols.map((c) => { const d = cellOf(r, c); return d ? displayText(d) : ''; }), ...b.tailHeads.map((_h, i) => facts(r, 'tail')[i]?.text ?? '')];
  const widest = (text: string, bold: boolean): number => Math.max(0, ...text.split(/\s+/).map((w) => measure.width(w, typeSize('table'), bold)));
  const floor = heads.map((h, i) => left + right + Math.max(widest(h, true), ...b.rows.map((r) => widest(texts(r)[i] ?? '', rowStyle(r.kind).bold))));
  const name = t.width - figureW.reduce((a, x) => a + x, 0);
  const need = t.nameMinW - name;
  if (need <= 0) return [name, ...figureW];
  const spare = figureW.map((w, i) => Math.max(0, w - (floor[i] as number)));
  const total = spare.reduce((a, x) => a + x, 0);
  const give = Math.min(need, total);
  const out = figureW.map((w, i) => (total > 0 ? w - (give * (spare[i] as number)) / total : w));
  return [t.width - out.reduce((a, x) => a + x, 0), ...out];
}

/** W-177: `title`, C-23's own (the proposed funds' tables drawn as C-22 draws section 5's); absent: C-22's. */
export type C22Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; title?: string };

/** The figures a page's rows print. */
function pageCells(b: PerformanceBucketVM, rows: readonly PerformanceRowVM[]): CellDisplay[] {
  return rows.flatMap((r) => [...facts(r, 'lead'), ...b.cols.map((c) => cellOf(r, c)), ...facts(r, 'tail')].filter((d): d is CellDisplay => d !== null));
}

/**
 * A page's footnote: the bucket's caption (its plan and its own data's date, KI-034), its notes, the dashes' statuses;
 * the section's notes (holdings in no table) on the component's last page. The status sentences explain figures of the
 * page, so they never go to the slide notes (F5).
 */
function footOf(b: PerformanceBucketVM, rows: readonly PerformanceRowVM[], sectionNotes: readonly string[], measure: Measure) {
  const cells = pageCells(b, rows);
  const status = statusSentences(cells);
  // A31: the notes that explain a marker the page prints (a fund's dagger, a cell's "a" or "p") stay on the slide too.
  const markers = [...rows.map((r) => (r.kind === 'fund' ? r.marker ?? '' : '')), ...cells.map((c) => c.marker ?? '')];
  // W-56b F3: a marker note only on a page with its marker; W-150: the Direct-plan holding's "d" likewise (its note is
  // protected on a page that prints the mark and left off a page that does not)
  const dNote = (x: string): boolean => markerNotes([x], [DIRECT_HOLDING_MARKER]).length > 0;
  const notes = notesForPage(b.notes, markers).filter((x) => !dNote(x) || markers.includes(DIRECT_HOLDING_MARKER));
  return fitFootnote([`${b.title}.`, ...notes, ...status, ...sectionNotes], measure, [...markerNotes(notes, markers), ...status]);
}

/**
 * D107 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): a page with no table.
 * Its notes (no marker is printed, so no marker note: check TC-19 A2), word for word and in the view-model's order, go
 * in the body while whole notes fit (the first always prints); the rest follow the bucket's caption into the footnote as
 * unprotected sentences, so fitFootnote keeps them there while they fit and moves the others to the slide notes behind
 * "More notes in the slide notes." (TC-19 A3). No note is cut inside a sentence.
 */
function tableLessOf(b: PerformanceBucketVM, sectionNotes: readonly string[], measure: Measure) {
  const t = C22_LAYOUT.table;
  const notes = [...new Set(notesForPage(b.notes, []))];
  const maxH = t.bottom - t.y;
  const body: string[] = [];
  let h = 0;
  for (const note of notes) {
    const nh = measure.lines(note, typeSize('body'), false, t.width) * C22_LAYOUT.notes.lineHeight;
    if (body.length > 0 && h + nh > maxH) break;
    body.push(note);
    h += nh;
  }
  const rest = notes.slice(body.length);
  return { body, foot: fitFootnote([`${b.title}.`, ...rest, ...sectionNotes], measure, []) };
}

/** The pages of one bucket's table. */
function bucketPages(b: PerformanceBucketVM, widths: readonly number[], headerH: number, measure: Measure, sectionNotes: readonly string[]) {
  const t = C22_LAYOUT.table;
  const lefts = (r: PerformanceRowVM | null): number[] => widths.map((_w, i) => (i === 0 && r ? t.indent[r.kind] : C21_LAYOUT.table.margin[3] as number));
  const heights = b.rows.map((r) => measuredRowHeight(
    [nameText(r), ...b.leadHeads.map((_h, i) => facts(r, 'lead')[i]?.text ?? ''), ...b.cols.map((c) => { const d = cellOf(r, c); return d ? displayText(d) : ''; }), ...b.tailHeads.map((_h, i) => facts(r, 'tail')[i]?.text ?? '')], widths, lefts(r), rowStyle(r.kind).bold, measure,
  ));
  const room = { top: t.y, bottom: t.bottom };
  const pages = paginateTable(b.rows, heights, room, room, headerH, {
    // A continuation page repeats its group row above its first fund or benchmark row (review F4).
    isTotal: () => false, isGroupHeader: (r) => r.kind === 'group', groupDepth: () => 0,
    // the section's notes counted on every page: they move to the notes first, so they never make a page shorter
    fits: (rows) => footOf(b, rows, sectionNotes, measure).fits,
  });
  return { pages, heightOf: new Map(b.rows.map((r, i) => [r, heights[i] as number])) };
}

export function renderC22(pptx: PptxPresentation, source: PerformanceVM, opts: C22Options): C22Result {
  const vm = xmlSafeCopy({ buckets: source.buckets, notes: source.notes });
  const { measure } = opts;
  const t = C22_LAYOUT.table;
  const figures: C22Figure[] = [];
  const overflowNotes: string[] = [];
  let slideNo = 0;
  const lastBucket = vm.buckets.length - 1;
  vm.buckets.forEach((b, bi) => {
    const f = t.withFacts;
    const dense = b.leadHeads.length + b.tailHeads.length > 0;
    const figureW = [...b.leadHeads.map((h) => (h === 'Inception' ? f.inceptionW : f.factW)), ...b.cols.map(() => (dense ? f.tenorW : t.tenorW)), ...b.tailHeads.map((h) => (h === 'Proposed' ? f.inceptionW : f.factW))];
    const widths = c22Widths(b, figureW, measure);
    const header = [C22_NAME_HEADER, ...b.leadHeads, ...b.cols, ...b.tailHeads];
    const headerH = measuredRowHeight(header, widths, widths.map(() => C21_LAYOUT.table.margin[3] as number), true, measure);
    const { pages, heightOf } = bucketPages(b, widths, headerH, measure, vm.notes);
    pages.forEach((page, p) => {
      slideNo += 1;
      const last = bi === lastBucket && p === pages.length - 1;
      // D107: a page with no table puts its notes in the body (tableLessOf); a page with a table is as before.
      const tableLess = page.rows.length === 0 ? tableLessOf(b, last ? vm.notes : [], measure) : null;
      const foot = tableLess ? tableLess.foot : footOf(b, page.rows, last ? vm.notes : [], measure);
      const slide = pptx.addSlide();
      addChrome(slide, { title: opts.title ?? C22_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
      addOverflow(slide, foot.overflow, overflowNotes);
      sectionLabel(slide, C22_LAYOUT.sectionLabel.x, C22_LAYOUT.sectionLabel.y, C22_LAYOUT.sectionLabel.textW, {
        // The bucket's title, as the screen heads its table: it names the plan (Regular or Direct plans) and its date.
        text: page.continued ? `${b.title} (continued)` : b.title, name: C22_NAMES.sectionLabel,
      });
      // D84 (b), the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it): a bucket with
      // no row draws no table (no header-only table); its title, its notes in the body (D107) and its footnote carry it.
      if (page.rows.length > 0) {
        const rows: PptxTableCell[][] = [header.map(headerCell), ...page.rows.map((r) => bodyRow(r, b))];
        const rowH = [headerH, ...page.rows.map((r) => heightOf.get(r) as number)];
        slide.addTable(rows, {
          ...inchBox({ x: t.x, y: t.y, w: t.width, h: rowH.reduce((a, x) => a + x, 0) }),
          colW: widths.map((w) => w / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
          margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C22_NAMES.table,
        });
      } else if (tableLess && tableLess.body.length > 0) {
        // D107 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the bucket's
        // notes where the table would be, at body size, one paragraph per note, so the slide does not look broken.
        const paras = tableLess.body.map((s, i) => ({ text: s, options: i < tableLess.body.length - 1 ? { breakLine: true } : {} }));
        slide.addText(paras, {
          ...inchBox({ x: t.x, y: t.y, w: t.width, h: t.bottom - t.y }), fontFace: FONT, fontSize: typeSize('body'), color: colour('textBody'),
          align: 'left', valign: 'top', margin: NO_MARGIN, objectName: C22_NAMES.notes,
        });
      }
      page.rows.forEach((r, i) => {
        b.cols.forEach((c, ci) => {
          const d = cellOf(r, c);
          if (d) figures.push({ page: slideNo, bucket: b.key, row: b.rows.indexOf(r), tenor: c, cell: `table:${i + 1}:${b.leadHeads.length + ci + 1}`, text: displayText(d) });
        });
      });
    });
  });
  return { pages: slideNo, overflowNotes, figures, charts: [] };
}

/** W-177: C-23, the proposed funds' performance (live `proposedperf`), drawn as C-22 from the proposed funds' tables. */
export const C23_ID = 'C-23';
export const C23_TITLE = 'Performance — Proposed Funds';
export function c23Renderer(vm: PerformanceVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C23_ID) throw new Error(`the C-23 renderer cannot draw ${slide.id}`);
    const r = renderC22(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, title: C23_TITLE });
    return { pages: r.pages, charts: r.charts };
  };
}

/** C-22 as a content renderer of the frame builder (frame-build.ts). */
export function c22Renderer(vm: PerformanceVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C22_ID) throw new Error(`the C-22 renderer cannot draw ${slide.id}`);
    const r = renderC22(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
