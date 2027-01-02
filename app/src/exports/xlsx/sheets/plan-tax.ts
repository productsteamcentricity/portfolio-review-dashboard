// CR-0066: the sheet "Tax of the plan" of a With Rebalancing workbook whose plan sells something: what the slide Cost and Tax
// Impact prints, investor by investor, and behind it the back calculation the owner asked for on 30 Dec 2026 ("the back
// calculation and taxation sheet should show the units accordingly"): every sale with the units sold, and every purchase lot
// those units are taken from (bought on, units, cost and value of one unit, cost, value, gain, term, tax class); then each
// investor's gains by tax class after the set-off, the exemption, the tax, the surcharge and the cess; then what is left out,
// with the reason; then how the estimate is made, in the slide's own words. Where the plan sells and there is no figure (no
// transactions file, no lots, a tax year whose rules are not confirmed) the workbook has no such sheet and its Read Me says why
// ("Sheet left out"). Every figure is the view-model's
// (views/plan-tax-vm.ts, views/plan-tax-detail.ts): amounts in rupees to the paisa, and beside each line of an investor the
// figure the slide prints for it in ₹ Lakh. A figure that is not known is a blank cell, never zero.
// D539: a sale and the value redeemed are what can be sold, as on the slides. Units the plan names that are still inside their
// lock-in stand on lines of their own, outside the sale and the total: under the sale, each such purchase, and under the investor.
// CR-0082: where a sale of the plan has a later date, the two ways, "All now" beside "In stages" (views/plan-two-ways.ts): the lines
// as the slides print them, and behind them every sale, what it sells on each date, the purchases sold on that date, each with its
// units and its term on that date, and the tax that falls to the sale in each financial year; then the basis, in the slide's words.
// In the same columns, so that a sheet of a plan without a later date is as it was.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import { dayToExcelSerial } from '../../../engine/dates.ts';
import { displayRounded } from '../../../views/format.ts';
import type { PlanTaxVM } from '../../../views/plan-tax-vm.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_WORDS, planTaxDetail } from '../../../views/plan-tax-detail.ts';
import type { PlanStagesVM } from '../../../views/plan-stages-vm.ts';
import { PLAN_TWO_WAYS, planTwoWays, planTwoWaysSales, type TwoWaysLine } from '../../../views/plan-two-ways.ts';

/** Its own constant, as REBALANCING_ANALYTICS_SHEET: the current dashboard's insights bundle carries sheet-names.ts and must stay as it is. */
export const PLAN_TAX_SHEET = PLAN_TAX_DETAIL.sheet;
/** The plan's tax of a plan that sells something: with its figures (the sheet), or without (the Read Me's line of a sheet left out). */
export type PlanTaxSheetInput = { vm: PlanTaxVM; /** CR-0082: the same sales in stages; absent or without a later date: nothing of them on the sheet. */ stages?: PlanStagesVM | null };
type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;

export const PLAN_TAX_SHEET_HEADS = ['Table', 'Investor', 'Fund', 'Line', 'Bought on', 'Units', 'Cost a unit (₹)', 'Value a unit (₹)', 'Cost (₹)', 'Value (₹)', 'Gain (₹)', 'Term', 'Tax class',
  'Amount (₹)', 'On the slide (₹ Lakh)', 'Rate %', 'Note'] as const;
/** The tables of the sheet, by the word in its first column. */
export const PLAN_TAX_TABLES = { investor: 'By investor', pools: 'Gains by tax class', sales: 'Sales', leftOut: 'Not included', note: 'Note', ways: PLAN_TWO_WAYS.tables.ways, stages: PLAN_TWO_WAYS.tables.stages } as const;

const NUM: StyleSpec = { fmt: 'money', align: 'right' };
const UNITS: StyleSpec = { fmt: 'units', align: 'right' };
const EACH: StyleSpec = { fmt: 'general', align: 'right' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const DATE: StyleSpec = { fmt: 'date', align: 'right' };

export function planTaxSheetRows(vm: TaxOn, stages: PlanStagesVM | null = null): CellSpec[][] {
  const T = PLAN_TAX_TABLES;
  const money = (v: number | null): CellSpec => (v === null ? null : numCell(displayRounded(v), NUM));
  // the cost and the value of one unit to four decimals, as the screen; units as on file (the format shows three decimals)
  const each = (v: number | null): CellSpec => (v === null ? null : numCell(displayRounded(v, 4), EACH));
  const units = (v: number | null): CellSpec => (v === null ? null : numCell(displayRounded(v, 6), UNITS));
  const pct = (v: number | null): CellSpec => (v === null ? null : numCell(displayRounded(v * 100), PCT));
  const text = (s: string | null): CellSpec => (s === null || s === '' ? null : strCell(s));
  const d = planTaxDetail(vm);
  const rows: CellSpec[][] = [];
  // 1. what the slide prints, investor by investor: the amount in rupees and the figure of the slide
  for (const who of d.investors) for (const l of who.lines) {
    rows.push([strCell(T.investor), strCell(who.label), null, strCell(l.label), null, null, null, null, null, null, null, null, null, money(l.amount), l.printed === null ? null : numCell(l.printed, NUM), pct(l.rate), text(l.note)]);
  }
  rows.push([]);
  // 2. each investor's gains by tax class and term: before losses, and what the set-off leaves to tax
  for (const who of d.investors) for (const p of who.pools) {
    rows.push([strCell(T.pools), strCell(who.label), null, strCell('Gains before losses, and what is left to tax after the set-off'), null, null, null, null, null, null, money(p.gains), strCell(p.term), strCell(p.cls), money(p.left), null, pct(p.rate), p.rate === null ? strCell(p.rateText) : null]);
  }
  rows.push([]);
  // 3. every sale: the units sold, then its long- and short-term parts, then the purchases the units are taken from
  for (const s of d.sales) {
    rows.push([strCell(T.sales), strCell(s.investor), strCell(s.name), strCell(PLAN_TAX_DETAIL.sale), null, units(s.units), null, each(s.unitValue), null, money(s.value), null, null, null, null, null, null, strCell(s.whole ? `${s.wayText}. ${PLAN_TAX_DETAIL.whole}` : s.wayText)]);
    if (s.way === 'left-out') continue;
    for (const p of s.parts) {
      rows.push([strCell(T.sales), strCell(s.investor), strCell(s.name), strCell(PLAN_TAX_DETAIL.part[p.term]), null, units(p.units), null, null, null, money(p.value), money(p.gain), strCell(p.termText), text(p.cls)]);
    }
    // D539: the units still inside their lock-in are no part of the sale: on a line of their own, and each such purchase under its own name
    if (s.locked) rows.push([strCell(T.sales), strCell(s.investor), strCell(s.name), strCell(PLAN_TAX_DETAIL.locked), null, units(s.locked.units), null, null, null, money(s.locked.value)]);
    for (const l of s.lots) {
      rows.push([strCell(T.sales), strCell(s.investor), strCell(s.name), strCell(l.term === 'locked' ? PLAN_TAX_DETAIL.lotLocked : PLAN_TAX_DETAIL.lot), numCell(dayToExcelSerial(l.boughtOn), DATE), units(l.units), each(l.unitCost), each(l.unitValue), money(l.cost), money(l.value), money(l.gain),
        strCell(l.termText), text(l.cls), null, null, null, l.old ? strCell(PLAN_TAX_DETAIL.old) : null]);
    }
  }
  rows.push([]);
  // CR-0082, only where a sale has a later date. 6. the two ways as the slides print them, a line a figure: of all investors (Cost
  // and Tax Impact's second table), then of each investor (his tax if sold now, his tax of each year in stages), under the names
  // the lines of all investors have; the investors' total is the line of all investors and is not said twice. As in the lines
  // "By investor": an amount of nothing is 0, whatever mark the slide prints for it; a figure the slide does not have ("NA", a tax
  // at the slab rate) is a blank cell, and the note gives the slide's word: "NA" is never a zero.
  const ways = planTwoWays(vm, stages), W = PLAN_TWO_WAYS;
  if (ways && stages && stages.kind === 'stages') {
    const way = (investor: string, label: string, l: TwoWaysLine, i: number, slideWord?: string): void => {
      const cell = l.cells[i + 1]!, figure = l.figures[i] ?? null;
      if (cell === '') return; // a side that has no figure of its kind
      rows.push([strCell(T.ways), strCell(investor), null, strCell(label), null, null, null, null, null, null, null, null, null, null, figure === null ? null : numCell(figure, NUM), null, figure === null ? strCell(W.printedAs(slideWord ?? cell)) : null]);
    };
    for (const l of ways.lines) W.way.forEach((w, i) => way(W.allInvestors, `${l.cells[0]}: ${w}`, l, i));
    if (ways.investors) for (const r of ways.investors.rows) if (!r.total) ways.investors.lines.forEach((name, i) => way(r.cells[0]!, name, r, i, i === 0 && r.cells[1] === W.slab ? PLAN_TAX_WORDS.unknown : undefined)); // CR-0088: the slide of the tax if sold now says "NA"
    rows.push([]);
    // 7. behind them, in rupees: every sale (as What to Sell, and When has it: why it goes when it goes); what it sells on each date,
    // the line named by the date; under it the purchases sold on that date, each with its units and its term on that date; and the
    // tax that falls to the sale in each financial year
    for (const s of planTwoWaysSales(vm, stages)) {
      rows.push([strCell(T.stages), strCell(s.investor), strCell(s.name), strCell(W.sale), null, units(s.units), null, each(s.unitValue), null, money(s.value), money(s.gain), null, null, null, null, null, text(s.note)]);
      for (const p of s.parts) {
        rows.push([strCell(T.stages), strCell(s.investor), strCell(s.name), strCell(p.sold), null, units(p.units), null, null, null, money(p.value), money(p.gain), null, null, null, null, null, text(p.note)]);
        for (const l of p.lots) {
          rows.push([strCell(T.stages), strCell(s.investor), strCell(s.name), strCell(W.lot(p.sold)), numCell(dayToExcelSerial(l.boughtOn), DATE), units(l.units), each(l.unitCost), each(l.unitValue), money(l.cost), money(l.value), money(l.gain),
            strCell(l.termText), text(l.cls), null, null, null, l.old ? strCell(PLAN_TAX_DETAIL.old) : null]);
        }
      }
      for (const t of s.taxes) rows.push([strCell(T.stages), strCell(s.investor), strCell(s.name), strCell(t.label), null, null, null, null, null, null, null, null, null, money(t.tax), null, null, text(t.note)]);
    }
    rows.push([]);
  }
  // 4. what the estimate leaves out, each thing once, in the slide's own sentence
  for (const x of vm.leftOut) rows.push([strCell(T.leftOut), strCell(x.long)]);
  if (vm.leftOut.length > 0) rows.push([]);
  // 5. how the estimate is made: the slide's paragraphs and its footnote
  for (const p of vm.paragraphs) rows.push([strCell(T.note), strCell(`${p.lead} ${p.text}`)]);
  for (const f of vm.foot) rows.push([strCell(T.note), strCell(f)]);
  rows.push([strCell(T.note), strCell('The lines "By investor" give each figure of the slide Cost and Tax Impact in rupees, and beside it the figure as the slide prints it. An investor\'s long-term gains are the long-term parts of his sales that close at a gain, added up, and his short-term gains the short-term parts; a part that closes at a loss stands under the losses.')]);
  // CR-0082: the basis of the two ways, in the words of What to Sell, and When, and how to read their lines
  if (ways) { for (const p of ways.notes) rows.push([strCell(T.note), strCell(`${p.lead} ${p.text}`)]); rows.push([strCell(T.note), strCell(W.sheetNote)]); }
  return rows;
}

export function planTaxSheet(vm: TaxOn, stages: PlanStagesVM | null = null): SheetSpec {
  const widths = [20, 24, 44, 40, 12, 14, 14, 14, 16, 16, 16, 24, 32, 16, 16, 9, 60];
  return {
    name: PLAN_TAX_SHEET, columns: PLAN_TAX_SHEET_HEADS.map((header, i) => ({ header, key: `c${i}`, width: widths[i]! })),
    rows: planTaxSheetRows(vm, stages).map((r) => (r.length === 0 ? [] : PLAN_TAX_SHEET_HEADS.map((_h, i) => r[i] ?? null))), freeze: { rows: 1, cols: 0 }, filter: false,
  };
}
