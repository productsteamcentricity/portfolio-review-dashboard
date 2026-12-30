// CR-0063 (D457): Cost and Tax Impact (C-39), straight after Portfolio Actions: what the sales of the plan realise and the tax
// on it, one line an investor and the total, and under it how the estimate is made and what it leaves out. Every amount is the
// view-model's (views/plan-tax-vm.ts, the engine's figures); this file prints them in ₹ Lakh, the unit named once in the
// table's heading, and computes none. The rows add up as printed (the rule of CR-0055): see planTaxPrinted (views/plan-tax-detail.ts).
// One native table and one text box, sized to the page with the deck's own helpers (fit.ts, client-table.ts), as C-55.
// No paragraph of the text is ever left off: it stands under the table while every paragraph has room there, the type going down to
// the least of a dense table before a slide is added; where it has no room even then, the table keeps its page whole and the text
// follows on a slide of its own.

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, type Logo } from '../chrome.ts';
import { addFittedTable, fittedCell, pageHeights } from '../client-table.ts';
import { DECK_EMPTY, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, fitTable, type FitTable } from '../fit.ts';
import { deckFootnote } from '../deck-notes.ts';
import { xmlSafe } from '../postprocess.ts';
import { slideProse } from '../prose.ts';
import type { Box } from '../units.ts';
import type { TableRowKind } from '../table-style.ts';
import { PLAN_TAX, type PlanTaxVM } from '../../../views/plan-tax-vm.ts';
import { planTaxLines, planTaxPrinted, type PlanTaxPrinted } from '../../../views/plan-tax-detail.ts';
import { drawBullets, fitBullets, type BulletPage, type RichBullet } from './C-44-portfolio-observations.ts';
import { C54_LAYOUT, goldHeading, textNeed } from './C-54-weighted-analytics.ts';

export const C39_ID = 'C-39';
export const C39_TITLE = PLAN_TAX.title;
/** A tax of nothing, as a client reads it. */
export const C39_NIL = 'Nil';
/** Title, two headings, the paragraphs, the footnote, the preview marker. */
export const C39_LAYOUT = {
  textBoxBudget: 6, rowMax: 30, textMax: 14,
  /** The types the paragraphs are measured at, in turn, for the room the table keeps under it: 12 pt as designed, then smaller, down
   * to the least type of a dense table (FIT.table.denseMin). The first that holds every paragraph under the whole table is taken. */
  textSizes: [12, 11, 10, 9],
  /** The least type the paragraphs are drawn at while they were measured at 11 pt or more (as C-54 draws its own). */
  textMin: 11,
} as const;

type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;
export type C39Line = { key: string; kind: TableRowKind; cells: string[] };

/** The table's heading, with the one unit of its amounts. */
export const C39_TABLE_HEAD = `${PLAN_TAX.tableHead} (${deckUnitName('lakh').toUpperCase()})`;

/**
 * The amounts as the table prints them, in hundredths of a ₹ Lakh, and the table's lines: the view-model's own (CR-0066:
 * views/plan-tax-detail.ts, one function for this slide, the block of section 6 and the workbook's sheet). Here: the deck's
 * words for an amount not known ("NA"), an amount of nothing ("-") and a tax of nothing ("Nil"), and the slide's prose.
 */
export type C39Printed = PlanTaxPrinted;
export const c39Printed = planTaxPrinted;
export function c39Lines(vm: TaxOn): C39Line[] {
  return planTaxLines(vm, { unknown: DECK_EMPTY.unknown, none: DECK_EMPTY.none, nil: C39_NIL }).map((l): C39Line => ({ key: l.key, kind: l.total ? 'grandTotal' : 'body', cells: l.cells.map(slideProse) }));
}

/** The paragraphs as the deck draws them (C-54's drawParagraphs): the lead bold, the same indent. */
const bulletsOf = (ps: ReadonlyArray<{ lead: string; text: string }>): RichBullet[] => ps.map((p) => [{ text: `${xmlSafe(p.lead)} `, bold: true }, { text: xmlSafe(p.text) }]);
const INDENT = 12;

/** `pages`: every slide of the piece; `textPages`: the slides the text has of its own, 0 where it stands under the table;
 * `paragraphs`: how many paragraphs were drawn, which is every paragraph of the view-model. */
export type C39Result = { pages: number; textPages: number; paragraphs: number; footnote: string; size: number; textSize: number; lines: C39Line[]; charts: [] };
export function renderC39(pptx: PptxPresentation, vm: TaxOn, opts: { logo: Logo | null; previewMarker: string | null; measure: Measure }): C39Result {
  const { measure } = opts;
  const L = C54_LAYOUT;
  const header = PLAN_TAX.heads.map(slideProse), rows = c39Lines(vm);
  const paragraphs = vm.paragraphs.map((p) => ({ id: p.id, lead: slideProse(p.lead), text: slideProse(p.text) }));
  const head = L.heading + 3, w = CONTENT_AREA.w;
  const foot = deckFootnote(vm.foot.map(slideProse), measure);
  const last = rows[rows.length - 1]!;
  /** The table, with this much room kept under the rows of its last page. */
  const fit = (keep: number): FitTable<C39Line> => fitTable<C39Line>({
    box: { x: CONTENT_AREA.x, y: 0, w, h: CONTENT_AREA.h - L.under - head }, header, rows, cells: (r) => ({ texts: r.cells, bold: r.kind !== 'body' }), wrap: [0], shares: [2.2, 1.1, 1.1, 1.1, 1, 1, 1.2, 1.2, 1.1, 1.2], dense: true, onePage: true, rowMax: C39_LAYOUT.rowMax,
    kinds: { isTotal: (r) => r.kind === 'grandTotal', isGroupHeader: () => false, totalOnce: true }, measure, ...(keep > 0 ? { reserve: (own: readonly C39Line[]) => (own.includes(last) ? keep : 0) } : {}),
  });
  let alone: FitTable<C39Line> | null = null;
  /** The table laid out for itself. */
  const bare = (): FitTable<C39Line> => (alone ??= fit(0));
  const bottom = CONTENT_AREA.y + CONTENT_AREA.h - L.under;
  /** The room under the rows of a table's last page; and, of a box, the part the paragraphs have under their heading. */
  const under = (f: FitTable<C39Line>): Box => { const y = CONTENT_AREA.y + head + pageHeights(f.pages[f.pages.length - 1]!).reduce((a, h) => a + h, 0) + L.gap; return { x: CONTENT_AREA.x, y, w, h: bottom - y }; };
  const inside = (box: Box): Box => ({ x: box.x, y: box.y + L.heading + 4, w: box.w, h: box.h - L.heading - 4 });
  const bullets = bulletsOf(paragraphs);
  // Under the table: the first type at which the table, on no more slides than it needs for itself, leaves room for every paragraph.
  let kept: FitTable<C39Line> | null = null, below: BulletPage | null = null;
  for (const z of C39_LAYOUT.textSizes) {
    const f = fit(textNeed(paragraphs, w, z, measure) + L.heading + 4 + L.gap);
    if (f.pages.length > 1 && f.pages.length > bare().pages.length) continue; // the text may not cost the table a slide
    const fitted = fitBullets(bullets, inside(under(f)), C39_LAYOUT.textMax, INDENT, measure, Math.min(z, C39_LAYOUT.textMin));
    if (fitted.length === 1) { kept = f; below = fitted[0]!; break; }
  }
  // No room under the table at the least type: the table for itself, and the text on a slide of its own (on more, if it must).
  const t = kept ?? bare();
  const whole: Box = { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w, h: bottom - CONTENT_AREA.y };
  const own = below ? [] : fitBullets(bullets, inside(whole), C39_LAYOUT.textMax, INDENT, measure, Math.min(...C39_LAYOUT.textSizes));
  const pages = t.pages.length + own.length;
  const drawText = (s: ReturnType<typeof chromeSlide>, box: Box, page: BulletPage): void => {
    goldHeading(s, { ...box, h: L.heading }, PLAN_TAX.textHead, `${C39_ID} text heading`);
    drawBullets(s, page, inside(box), INDENT, `${C39_ID} text`);
  };
  t.pages.forEach((page, p) => {
    const s = chromeSlide(pptx, { title: C39_TITLE, page: p + 1, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    goldHeading(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w, h: L.heading }, slideProse(C39_TABLE_HEAD), `${C39_ID} table heading`);
    addFittedTable(s, t, { x: CONTENT_AREA.x, y: CONTENT_AREA.y + head, name: `${C39_ID} table` }, [
      header.map((h): PptxTableCell => fittedCell(t, 'header', h)),
      ...page.rows.map((r) => r.cells.map((c, i): PptxTableCell => fittedCell(t, r.kind, c, { name: i === 0, negative: i > 0 && /^-/.test(c) && c !== DECK_EMPTY.none }))),
    ], pageHeights(page));
    if (below && p === t.pages.length - 1) drawText(s, under(t), below);
  });
  own.forEach((page, i) => drawText(chromeSlide(pptx, { title: C39_TITLE, page: t.pages.length + i + 1, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text }), whole, page));
  // every paragraph is drawn, or no deck is made: a client's slide never says less than the estimate has to say
  const drawn = below ? below.bullets.length : own.reduce((n, page) => n + page.bullets.length, 0);
  if (drawn !== paragraphs.length) throw new Error(`${C39_ID}: ${drawn} of ${paragraphs.length} paragraphs drawn`);
  return { pages, textPages: own.length, paragraphs: drawn, footnote: foot.text, size: t.size, textSize: below?.size ?? own[0]?.size ?? 0, lines: rows, charts: [] };
}

export function c39Renderer(vm: PlanTaxVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C39_ID) throw new Error(`the C-39 renderer cannot draw ${slide.id}`);
    if (vm.kind !== 'tax') throw new Error(`${C39_ID}: ${vm.line}`);
    const r = renderC39(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
