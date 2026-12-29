// CR-0063 (D457): Cost and Tax Impact (C-39), straight after Portfolio Actions: what the sales of the plan realise and the tax
// on it, one line an investor and the total, and under it how the estimate is made and what it leaves out. Every amount is the
// view-model's (views/plan-tax-vm.ts, the engine's figures); this file prints them in ₹ Lakh, the unit named once in the
// table's heading, and computes none. The rows add up as printed (the rule of CR-0055): see c39Printed.
// One native table and one text box, sized to the page with the deck's own helpers (fit.ts, client-table.ts), as C-55.

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, type Logo } from '../chrome.ts';
import { addFittedTable, fittedCell, pageHeights } from '../client-table.ts';
import { DECK_EMPTY, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, fitTable } from '../fit.ts';
import { deckFootnote } from '../deck-notes.ts';
import { slideProse } from '../prose.ts';
import type { TableRowKind } from '../table-style.ts';
import { displayRounded, formatIndian } from '../../../views/format.ts';
import { PLAN_TAX, type PlanTaxRow, type PlanTaxVM } from '../../../views/plan-tax-vm.ts';
import { C54_LAYOUT, drawParagraphs, goldHeading, textNeed } from './C-54-weighted-analytics.ts';

export const C39_ID = 'C-39';
export const C39_TITLE = PLAN_TAX.title;
/** A tax of nothing, as a client reads it. */
export const C39_NIL = 'Nil';
/** Title, two headings, the paragraphs, the footnote, the preview marker. */
export const C39_LAYOUT = { textBoxBudget: 6, rowMax: 30, /** The type the paragraphs are measured at for the room they keep. */ textSize: 12, textMax: 14 } as const;

type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;
export type C39Line = { key: string; kind: TableRowKind; cells: string[] };

/** The table's heading, with the one unit of its amounts. */
export const C39_TABLE_HEAD = `${PLAN_TAX.tableHead} (${deckUnitName('lakh').toUpperCase()})`;

const MONEY = ['redeemed', 'ltGains', 'stGains', 'lossUsed', 'exemptionUsed', 'slabGain', 'tax', 'extra', 'taxTotal'] as const;
type Money = typeof MONEY[number];
/** A row's amounts as printed, in hundredths of a ₹ Lakh; null: not known. */
export type C39Printed = { row: PlanTaxRow; at: Record<Money, number | null> };

/**
 * The amounts as the table prints them: each the view-model's own figure in ₹ Lakh, rounded as the deck rounds. Two things make
 * the table add up as printed (the rule of CR-0055): where the investors' rounded figures miss their total by a hundredth or two,
 * the miss stands on the largest of them, the total keeping its own figure; and "Surcharge and cess" is the printed tax with them
 * less the printed tax before them. A column with a figure not known is left as it is.
 */
export function c39Printed(vm: TaxOn): C39Printed[] {
  const cents = (v: number | null): number | null => (v === null ? null : Math.round(displayRounded(v / 1e5) * 100));
  const of = (row: PlanTaxRow): C39Printed => ({ row, at: Object.fromEntries(MONEY.map((k) => [k, cents(row[k])])) as Record<Money, number | null> });
  const rows = vm.rows.map(of), total = vm.all.total ? of(vm.all) : null;
  if (total) for (const k of MONEY) {
    if (k === 'extra') continue;
    // an investor whose every gain is at the slab rate has no tax figure and adds none to the total
    const own = rows.filter((r) => !(r.row.noRate && (k === 'tax' || k === 'taxTotal')));
    const sum = total.at[k];
    if (sum === null || own.length === 0 || own.some((r) => r.at[k] === null)) continue;
    const miss = sum - own.reduce((a, r) => a + (r.at[k] as number), 0);
    if (miss === 0 || Math.abs(miss) > Math.ceil(own.length / 2)) continue; // more than rounding explains (half a hundredth a row): nothing is moved
    const largest = own.reduce((a, r) => (Math.abs(r.at[k] as number) > Math.abs(a.at[k] as number) ? r : a));
    largest.at[k] = (largest.at[k] as number) + miss;
  }
  const all = total ? [...rows, total] : rows;
  for (const r of all) if (r.at.tax !== null && r.at.taxTotal !== null) r.at.extra = r.at.taxTotal - r.at.tax;
  return all;
}

/** The table's lines, in ₹ Lakh: an amount not known is "NA", an amount of nothing "-", a tax of nothing "Nil". */
export function c39Lines(vm: TaxOn): C39Line[] {
  const said = (c: number): string => formatIndian(c / 100);
  // an amount of exactly nothing has its word; one that only rounds to nothing prints as 0.00
  const nothing = (v: number | null): boolean => v !== null && Math.abs(v) < 0.005;
  const amount = (c: number | null, v: number | null): string => (c === null ? DECK_EMPTY.unknown : c === 0 && nothing(v) ? DECK_EMPTY.none : said(c));
  // every gain at the slab rate: the tax is not known here (its own column and the text say why), never the mark of nothing
  const tax = (c: number | null, v: number | null, r: PlanTaxRow): string => (r.noRate ? DECK_EMPTY.unknown : c === null ? DECK_EMPTY.unknown : c === 0 && nothing(v) ? C39_NIL : said(c));
  return c39Printed(vm).map(({ row: r, at }): C39Line => ({
    key: r.key, kind: r.total ? 'grandTotal' : 'body',
    cells: [r.label, amount(at.redeemed, r.redeemed), amount(at.ltGains, r.ltGains), amount(at.stGains, r.stGains), amount(at.lossUsed, r.lossUsed), amount(at.exemptionUsed, r.exemptionUsed), amount(at.slabGain, r.slabGain),
      tax(at.tax, r.tax, r), tax(at.extra, r.extra, r), tax(at.taxTotal, r.taxTotal, r)].map(slideProse),
  }));
}

export type C39Result = { pages: number; footnote: string; size: number; textSize: number; lines: C39Line[]; charts: [] };
export function renderC39(pptx: PptxPresentation, vm: TaxOn, opts: { logo: Logo | null; previewMarker: string | null; measure: Measure }): C39Result {
  const { measure } = opts;
  const L = C54_LAYOUT;
  const header = PLAN_TAX.heads.map(slideProse), rows = c39Lines(vm);
  const paragraphs = vm.paragraphs.map((p) => ({ id: p.id, lead: slideProse(p.lead), text: slideProse(p.text) }));
  const head = L.heading + 3, w = CONTENT_AREA.w;
  const foot = deckFootnote(vm.foot.map(slideProse), measure);
  const need = textNeed(paragraphs, w, C39_LAYOUT.textSize, measure) + L.heading + 4 + L.gap;
  const last = rows[rows.length - 1]!;
  const t = fitTable<C39Line>({
    box: { x: CONTENT_AREA.x, y: 0, w, h: CONTENT_AREA.h - L.under - head }, header, rows, cells: (r) => ({ texts: r.cells, bold: r.kind !== 'body' }), wrap: [0], shares: [2.2, 1.1, 1.1, 1.1, 1, 1, 1.2, 1.2, 1.1, 1.2], dense: true, onePage: true, rowMax: C39_LAYOUT.rowMax,
    kinds: { isTotal: (r) => r.kind === 'grandTotal', isGroupHeader: () => false, totalOnce: true }, measure, reserve: (own) => (own.includes(last) ? need : 0),
  });
  let textSize = 0;
  t.pages.forEach((page, p) => {
    const s = chromeSlide(pptx, { title: C39_TITLE, page: p + 1, pages: t.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    goldHeading(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w, h: L.heading }, slideProse(C39_TABLE_HEAD), `${C39_ID} table heading`);
    addFittedTable(s, t, { x: CONTENT_AREA.x, y: CONTENT_AREA.y + head, name: `${C39_ID} table` }, [
      header.map((h): PptxTableCell => fittedCell(t, 'header', h)),
      ...page.rows.map((r) => r.cells.map((c, i): PptxTableCell => fittedCell(t, r.kind, c, { name: i === 0, negative: i > 0 && /^-/.test(c) && c !== DECK_EMPTY.none }))),
    ], pageHeights(page));
    if (p < t.pages.length - 1) return;
    const y = CONTENT_AREA.y + head + pageHeights(page).reduce((a, h) => a + h, 0) + L.gap;
    textSize = drawParagraphs(s, paragraphs, { x: CONTENT_AREA.x, y, w, h: CONTENT_AREA.y + CONTENT_AREA.h - L.under - y }, PLAN_TAX.textHead, C39_ID, C39_LAYOUT.textMax, measure);
  });
  return { pages: t.pages.length, footnote: foot.text, size: t.size, textSize, lines: rows, charts: [] };
}

export function c39Renderer(vm: PlanTaxVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C39_ID) throw new Error(`the C-39 renderer cannot draw ${slide.id}`);
    if (vm.kind !== 'tax') throw new Error(`${C39_ID}: ${vm.line}`);
    const r = renderC39(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
