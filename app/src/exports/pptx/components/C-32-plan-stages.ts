// CR-0067 (D465, D470, D471): What to Sell, and When (C-32, the "Redemption plan" of the catalogue), straight after Cost and Tax
// Impact: each sale of the plan in units, at the review's value per unit, on the date each unit is sold; its gain, its tax by
// financial year and the reason. The columns are the owner's brief's (docs/new-build/00-owner-brief.md, phase 9): instrument,
// units, NAV, estimated value, timing, rationale; a gold outline marks each date (Q-37); where the money goes is on Portfolio
// Actions. Every figure is the view-model's (views/plan-stages-vm.ts), printed here and never worked out.
// One native table and one text box, sized to the page with the deck's own helpers. A plan of many sales keeps to one page as
// long as the least type allows: first the note on the dates gives way, then the names shorten to the fund's own, then the
// rationale keeps to the reason for the timing. Units and values never give way. Past that the table runs on.

import type { PptxBorder, PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, colour, type Logo } from '../chrome.ts';
import { addFittedTable, deckText, fittedCell } from '../client-table.ts';
import { DECK_EMPTY, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, FIT, fitTable, type FitTable } from '../fit.ts';
import { deckFootnote } from '../deck-notes.ts';
import { slideProse } from '../prose.ts';
import type { TableRowKind } from '../table-style.ts';
import { formatIndian } from '../../../views/format.ts';
import { schemeName } from '../../../engine/match/scheme-key.ts';
import { PLAN_STAGES, type Cents, type PlanStagesVM, type StageRow, type StageTaxCell } from '../../../views/plan-stages-vm.ts';
import { C39_NIL } from './C-39-plan-tax.ts';
import { richLines } from './C-04-market-update.ts';
import { C54_LAYOUT, drawParagraphs, goldHeading } from './C-54-weighted-analytics.ts';

export const C32_ID = 'C-32';
export const C32_TITLE = PLAN_STAGES.title;
export const C32_LAYOUT = {
  /** Title, two headings, the paragraphs, the footnote, the preview marker. */
  textBoxBudget: 6, rowMax: 30, textMax: 13,
  /** The type the paragraphs are measured at for the room they keep, and the cell margins left and right: the wider first. */
  textSizes: [12, 11], sides: [5, 4, 3], /** The paragraphs' indent, and the least room between two of them in ems (C-44, C-54). */ indent: 12, between: 0.35,
  /** The outline of a date's columns, points. */
  outline: 1,
  /** The least width of the names and of the rationale, points: without it the type shrinks for the sake of their lines. */
  name: 150, why: 130,
} as const;
/** A gain at the slab rate has no tax figure: the word stands in its place. */
export const C32_SLAB = 'Slab rate';

type On = Extract<PlanStagesVM, { kind: 'stages' }>;
export type C32Line = { key: string; kind: TableRowKind; cells: string[] };
/** What a table of the slide keeps: the full names or the funds' own, the plan's reason beside the reason for the timing. */
export type C32Form = { fullNames: boolean; reasons: boolean };

/** The table's heading, with the unit of its amounts. */
export const c32TableHead = (vm: On): string => `${vm.dates.length > 1 ? PLAN_STAGES.tableHead : PLAN_STAGES.tableHeadOnce} (VALUE, GAIN AND TAX IN ${deckUnitName('lakh').toUpperCase()})`;

/** The heading of the text under it. */
export const c32TextHead = (vm: On): string => PLAN_STAGES.textHead[vm.dates.length > 1 ? 'dates' : vm.dates[0]!.key === 'now' ? 'now' : 'date'];

/** A head of one column in at most two lines, broken where it reads: "Tax 2027-28," / "at today's rates"; "NAV or" / "price (\u20b9)". By no-break spaces: a head with a line break of its own could not take the one line fit.ts asks for first. */
const yearHead = (label: string): string => (label.includes(', ') ? label.split(', ').map((x) => x.replace(/ /g, () => '\u00a0')).join(', ') : label);
const unitHead = (word: string): string => `${word.replace(' ', () => '\u00a0')}\u00a0(\u20b9)`;

/** The columns: the instrument and its NAV, units and value on each date (and on all of them, where there are more), the gain, the tax of each year, the rationale. `block`: the date a column belongs to. */
export function c32Columns(vm: On): Array<{ head: string; block: number | null; share: number }> {
  const H = PLAN_STAGES.heads, pair = (block: number) => [{ head: H.units, block, share: 1.15 }, { head: H.value, block, share: 0.85 }];
  return [
    { head: H.name, block: null, share: 4 }, { head: unitHead(vm.oneUnit), block: null, share: 1 },
    ...vm.dates.flatMap((_d, k) => pair(k)), ...(vm.dates.length > 1 ? pair(vm.dates.length) : []),
    { head: H.gain, block: null, share: 0.9 }, ...vm.years.map((y) => ({ head: yearHead(y.label), block: null, share: 1 })), { head: H.why, block: null, share: 2.6 },
  ];
}
/** The words over each block of units and value: the dates, then all of them. */
export const c32Blocks = (vm: On): string[] => [...vm.dates.map((d) => d.label), ...(vm.dates.length > 1 ? [PLAN_STAGES.heads.all] : [])];

const amount = (c: Cents | null): string => (c === null ? DECK_EMPTY.unknown : formatIndian(c / 100));
const TAX_WORD: Readonly<Record<Exclude<StageTaxCell, number>, string>> = { nil: C39_NIL, none: DECK_EMPTY.none, slab: C32_SLAB, unknown: DECK_EMPTY.unknown };
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The funds' own names, where two of them under one investor do not read the same. */
function shortNames(rows: readonly StageRow[]): Map<string, string> {
  const out = new Map<string, string>();
  let own: StageRow[] = [];
  const close = (): void => { for (const r of own) { const s = schemeName(r.name); if (own.every((x) => x === r || schemeName(x.name) !== s)) out.set(r.key, s); } own = []; };
  for (const r of rows) if (r.kind === 'sale') own.push(r); else close();
  close();
  return out;
}

/** The table's lines. `reasonOf`: the plan's own short reason of a row, as Portfolio Actions prints it. */
export function c32Lines(vm: On, reasonOf: (rowId: string) => string | null, form: C32Form = { fullNames: true, reasons: true }): C32Line[] {
  const short = form.fullNames ? new Map<string, string>() : shortNames(vm.rows), many = vm.dates.length > 1;
  return vm.rows.map((r) => {
    const sale = r.kind === 'sale';
    // units of several funds are no sum: a line over them leaves the cell empty; where every unit is in a lock-in nothing is sold on any date
    const locked = r.at.every((x) => x === null), sold = (c: Cents | null): string => (locked ? DECK_EMPTY.none : amount(c));
    const units = (u: number | null): string => (!sale ? '' : locked ? DECK_EMPTY.none : u === null ? DECK_EMPTY.unknown : formatIndian(u, 3));
    const reason = form.reasons ? r.rowIds.map(reasonOf).find((x) => x !== null) ?? null : null;
    return {
      key: r.key, kind: r.kind === 'investor' ? 'sleeve' : r.kind === 'total' ? 'grandTotal' : 'body',
      cells: [
        deckText(short.get(r.key) ?? r.name), r.nav === null ? (sale ? DECK_EMPTY.unknown : '') : formatIndian(r.nav, 4),
        ...r.at.flatMap((x) => (x === null ? [sale ? DECK_EMPTY.none : '', DECK_EMPTY.none] : [units(x.units), amount(x.value)])),
        ...(many ? [units(r.units), sold(r.value)] : []),
        sold(r.gain), ...r.tax.map((t) => (typeof t === 'number' ? amount(t) : TAX_WORD[t])),
        capital([reason, r.timing].filter((t): t is string => t !== null && t !== '').join('; ')),
      ].map(slideProse),
    };
  });
}

type Table = FitTable<C32Line>;
/** A one-line row of the header: the dates over their columns. */
const lineH = (t: Pick<Table, 'size' | 'margin'>): number => t.size * FIT.leading + t.margin[0] + t.margin[2];
/** The two rows of the header: a line for the dates, and under it the height of the longest head alone. A head beside the dates spans both rows, and LibreOffice gives the second row the whole height of a cell that starts in the first: a lower row grew there, and the table ran into the text. */
const headRows = (t: Table, headerH: number): [number, number] => [lineH(t), headerH - t.size * FIT.leading];

export type C32Options = { logo: Logo | null; previewMarker: string | null; measure: Measure; reasonOf?: (rowId: string) => string | null; /** The basis of the tax stands on this slide: the deck has no Cost and Tax Impact. */ basis?: boolean };
export type C32Result = { pages: number; footnote: string; dropped: string[]; size: number; textSize: number; form: C32Form; paragraphs: string[]; lines: C32Line[]; charts: [] };

export function renderC32(pptx: PptxPresentation, vm: On, opts: C32Options): C32Result {
  const { measure } = opts, L = C32_LAYOUT, w = CONTENT_AREA.w, head = C54_LAYOUT.heading + 3;
  const reasonOf = opts.reasonOf ?? ((): null => null);
  const columns = c32Columns(vm), blocks = c32Blocks(vm).map(slideProse);
  const at0 = columns.findIndex((c) => c.block !== null);
  // every head is measured under the line of the dates (headRows)
  const header = columns.map((c) => slideProse(c.head)), measured = header.map((h) => `\u00a0\n${h}`);
  const all = vm.paragraphs.filter((p) => p.id !== 'basis' || opts.basis === true).map((p) => ({ id: p.id, lead: slideProse(p.lead), text: slideProse(p.text) }));
  const must = all.filter((p) => p.id !== 'dates');
  const room = CONTENT_AREA.h - C54_LAYOUT.under - head - (FIT.margin[0] + FIT.margin[2]); // a header of two rows has one pair of margins more than it was measured with

  /** The height of the paragraphs at a type size: their lines and the least room between them, as C-44's fitBullets draws them. */
  const textH = (ps: typeof all, size: number): number => ps.reduce((n, p) => n + richLines([{ text: `${p.lead} `, bold: true }, { text: p.text }], size, w - L.indent - FIT.slack, measure), 0) * size * FIT.leading + L.between * size * (ps.length - 1);
  const why = columns.length - 1;
  const tableOf = (rows: readonly C32Line[], need: number, side: number, wrap: readonly number[], text: Record<number, number>): Table => {
    const last = rows[rows.length - 1]!;
    const fit = (least: Record<number, number>): Table => fitTable<C32Line>({
      box: { x: CONTENT_AREA.x, y: 0, w, h: room }, header: measured, rows, cells: (r) => ({ texts: r.cells, bold: r.kind !== 'body' }), wrap, shares: columns.map((c) => c.share), side, joined: true, dense: true, onePage: true, rowMax: L.rowMax, least,
      kinds: { isTotal: (r) => r.kind === 'grandTotal', isGroupHeader: (r) => r.kind === 'sleeve', totalOnce: true }, measure, reserve: (own) => (own.includes(last) ? need : 0),
    });
    // a date's words take one line over their two columns; wider columns can change the type, so they are read again until they hold
    const least: Record<number, number> = { ...text };
    let t = fit(least);
    for (let more = true, n = 0; more && n < 8; n++) {
      more = false;
      blocks.forEach((b, k) => {
        const c = at0 + 2 * k, wide = measure.width(b, t.size, true) + 2 * side + FIT.slack - t.widths[c]! - t.widths[c + 1]!;
        if (wide > 0.01) { more = true; for (const x of [c, c + 1]) least[x] = Math.max(least[x] ?? 0, t.widths[x]! + wide / 2); }
      });
      if (more) t = fit(least);
    }
    return t;
  };
  type Try = { form: C32Form; ps: typeof all; t: Table; rows: C32Line[] };
  const wide: Record<number, number> = { 0: L.name, [why]: L.why };
  /** The table beside this much text: the rationale gives way to the names or the names to it, whichever leaves fewer rows of several lines. */
  const tried = (form: C32Form, ps: typeof all, size: number, side: number, text = wide): Try | null => {
    const rows = c32Lines(vm, reasonOf, form), need = textH(ps, size) + C54_LAYOUT.heading + 4 + C54_LAYOUT.gap;
    let best: Try | null = null;
    for (const wrap of [[why, 0], [0, why]]) {
      try {
        const t = tableOf(rows, need, side, wrap, text);
        if (!best || (t.fits && !best.t.fits) || (t.fits === best.t.fits && (t.pages.length - best.t.pages.length || t.wrapped - best.t.wrapped || best.t.size - t.size) < 0)) best = { form, ps, rows, t };
      } catch (e) { if (!(e instanceof RangeError)) throw e; }
    }
    return best;
  };
  const forms: ReadonlyArray<readonly [C32Form, typeof all]> = [
    [{ fullNames: true, reasons: true }, all], [{ fullNames: true, reasons: true }, must], [{ fullNames: false, reasons: true }, must], [{ fullNames: false, reasons: false }, must],
  ];
  const pick = (): Try => {
    for (const [form, ps] of forms) for (const size of L.textSizes) for (const side of L.sides) {
      const x = tried(form, ps, size, side);
      if (x && x.t.fits && x.t.pages.length === 1) return x;
    }
    // over several pages; figures too wide for the least widths take them from the names and the rationale
    for (const text of [wide, {}]) for (const side of [...L.sides].reverse()) { const x = tried(forms[0]![0], all, L.textSizes[0], side, text); if (x) return x; }
    throw new RangeError(`${C32_ID}: the columns do not fit the slide`);
  };
  const { form, ps, rows, t } = pick();

  const gold: PptxBorder = { type: 'solid', pt: L.outline, color: colour('gold') };
  const dated = (c: number): boolean => c >= at0 && c < at0 + 2 * vm.dates.length;
  /** Whether the edge before a column is the side of a date's outline. */
  const edge = (c: number): boolean => c >= at0 && c <= at0 + 2 * vm.dates.length && (c - at0) % 2 === 0;
  const outlined = (cell: PptxTableCell, c: number, span: number, o: { top?: boolean; bottom?: boolean }): PptxTableCell => {
    const [top, right, bottom, left] = cell.options!.border!;
    return { ...cell, options: { ...cell.options, border: [o.top && dated(c) ? gold : top, edge(c + span) ? gold : right, o.bottom && dated(c) ? gold : bottom, edge(c) ? gold : left] } };
  };
  const foot = deckFootnote(vm.foot.map(slideProse), measure);
  let textSize = 0;
  t.pages.forEach((page, p) => {
    const s = chromeSlide(pptx, { title: C32_TITLE, page: p + 1, pages: t.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    goldHeading(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w, h: C54_LAYOUT.heading }, slideProse(c32TableHead(vm)), `${C32_ID} table heading`);
    const [first, second] = headRows(t, page.headerH);
    const band: PptxTableCell[] = [], under: PptxTableCell[] = [];
    columns.forEach((c, i) => {
      if (c.block === null) {
        const cell = outlined(fittedCell(t, 'header', header[i]!), i, 1, { top: true });
        band.push({ ...cell, options: { ...cell.options, rowspan: 2 } } as PptxTableCell);
        return;
      }
      if ((i - at0) % 2 === 0) band.push(outlined(fittedCell(t, 'header', blocks[c.block]!, { colspan: 2 }), i, 2, { top: true }));
      under.push(outlined(fittedCell(t, 'header', header[i]!), i, 1, {}));
    });
    addFittedTable(s, t, { x: CONTENT_AREA.x, y: CONTENT_AREA.y + head, name: `${C32_ID} table` }, [
      band, under,
      ...page.rows.map((r, k) => r.cells.map((text, i): PptxTableCell => outlined(fittedCell(t, r.kind, text, { name: i === 0 || i === columns.length - 1, negative: i > 0 && /^-\d/.test(text) }), i, 1, { bottom: k === page.rows.length - 1 }))),
    ], [first, second, ...page.rowH]);
    if (p < t.pages.length - 1) return;
    const y = CONTENT_AREA.y + head + first + second + page.rowH.reduce((a, h) => a + h, 0) + C54_LAYOUT.gap;
    textSize = drawParagraphs(s, ps, { x: CONTENT_AREA.x, y, w, h: CONTENT_AREA.y + CONTENT_AREA.h - C54_LAYOUT.under - y }, c32TextHead(vm), C32_ID, L.textMax, measure);
  });
  return { pages: t.pages.length, footnote: foot.text, dropped: foot.dropped, size: t.size, textSize, form, paragraphs: ps.map((x) => x.id), lines: rows, charts: [] };
}

export function c32Renderer(vm: PlanStagesVM, measure: Measure, o: Pick<C32Options, 'reasonOf' | 'basis'>): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C32_ID) throw new Error(`the C-32 renderer cannot draw ${slide.id}`);
    if (vm.kind !== 'stages') throw new Error(`${C32_ID}: ${vm.reason}`);
    const r = renderC32(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, ...o });
    return { pages: r.pages, charts: r.charts };
  };
}
