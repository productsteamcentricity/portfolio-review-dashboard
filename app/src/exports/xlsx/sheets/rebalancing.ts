// W-177: the Portfolio Rebalancing sheet of the live workbook (08_exporters.js, sheet 13), in a With Rebalancing workbook only.
// One row per plan row, a continuation row for each further proposed fund (the live template's form), the totals, the strip's
// five figures, then the live notes. Every figure is the worksheet's own (views/worksheet-vm.ts, the screen's view-model):
// money in the display unit as numbers, percents as numbers. When the plan is not in the file (a check of the mode is not met,
// D68 M10) the sheet carries why, and no plan row.
//
// Departures from the live sheet (each the Moderator's decision under the owner's delegation of 10 Dec 2026): the header
// "Actionables" (D69 W2; the live "Actioanables" is a misspelling); "Amount Being Rebalanced = Exit + Partial Rebalance" (D68
// M2, D69 W3); Proposed for Redeployment counts New Additions (D74); a New Addition names its client (M3).

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import type { UnitMoveVM, WorksheetVM } from '../../../views/worksheet-vm.ts';
import { STRIP, WHOLE_UNITS, WS } from '../../../views/worksheet-vm.ts';
import { displayRounded, unitName } from '../../../views/format.ts';
import { PLAN_BREAKS, type PlanBreaks } from '../../../views/plan-breaks.ts'; // CR-0071

export const REBALANCING_SHEET = 'Portfolio Rebalancing';
export const REBALANCING_HEADERS = ['Client', 'Instruments Name', 'Amount', '% Allocation', 'Actionables', 'Proposed Funds', 'Amount', '% Allocation', 'Rationale'] as const;
/** The live sheet's last note but one, with D69 W3's formula. */
export const REBALANCING_NOTE_FORMULA = `${WS.w3}. ${WS.w8} Proposed allocations are read as a share of the amount released from their own row.`;
/** CR-0070 (D467): what the sheet's first "% Allocation" is of. */
export const REBALANCING_NOTE_PERCENT = '% Allocation is a share of the holding; for a New Addition, of the portfolio of the client it names.';
/** CR-0070 (the owner, 30 Dec 2026: "the back calculation ... should show the units accordingly"): the plan in units, one line a holding,
 * below the plan. The sheet's columns are shared, so each heading stands over the plan's column of a like width. */
export const REBALANCING_UNITS_HEADERS = ['Client', 'Instruments Name', 'Units held', 'Value per unit (₹)', 'Folio', 'Units sold', 'Units bought', 'Units left', 'Note'] as const;
export const REBALANCING_NOTE_UNITS = 'Value per unit: the market value of the holding over its units in the portfolio file. A sale is worked in units, to three decimals: its amount is the units sold times the value per unit, so it can differ from the amount entered by less than the value of 0.001 unit.';
/** The same where a holding of the plan goes in whole units, whose sale can differ by more (D487): the screen's own sentence on those follows it. */
export const REBALANCING_NOTE_WHOLE = 'Value per unit: the market value of the holding over its units in the portfolio file. A sale is worked in units: its amount is the units sold times the value per unit. A fund\'s units have three decimals, so its amount can differ from the one entered by less than the value of 0.001 unit.';
export const REBALANCING_NO_ROWS = 'No instruments have been selected into the rebalancing plan. Open the Portfolio Rebalancing section and add instruments from the action boxes.';

export type RebalancingSheetInput =
  | { kind: 'plan'; vm: Extract<WorksheetVM, { kind: 'review' }>; asOnText: string | null; /** CR-0071: what the plan breaks; left out: nothing. */ breaks?: PlanBreaks }
  | { kind: 'not-in-file'; why: string };

const MONEY: StyleSpec = { fmt: 'money', align: 'right' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const num = (t: string): number | null => (t === '' || t === '—' ? null : Number(t.replace(/[,%]/g, '')));
const UNITS: StyleSpec = { fmt: 'units', align: 'right' };
const units = (n: number | null): CellSpec => (n === null ? null : numCell(n, UNITS));
const money = (t: string): CellSpec => { const n = num(t); return n === null || Number.isNaN(n) ? null : numCell(n, MONEY); };
const pct = (t: string): CellSpec => { const n = num(t); return n === null || Number.isNaN(n) ? null : numCell(n, PCT); };

/** The holdings the plan changes, in units, under a heading of their own; nothing for a plan that moves no money. */
function unitsRows(moves: readonly UnitMoveVM[]): CellSpec[][] {
  if (moves.length === 0) return [];
  return [
    [], REBALANCING_UNITS_HEADERS.map((h) => strCell(h, { font: 'bold' })),
    ...moves.map((m) => [strCell(m.client), strCell(m.name), units(m.held), units(m.perUnit), strCell(m.folio), units(m.sold), units(m.bought), units(m.left), m.note === null ? null : strCell(m.note)]),
    ...(moves.some((m) => m.note === WHOLE_UNITS) ? [[strCell(REBALANCING_NOTE_WHOLE)], [strCell(WS.unitsWhole)]] : [[strCell(REBALANCING_NOTE_UNITS)]]),
  ];
}

/** CR-0071: what the plan breaks, under a heading of its own: the lines of section 6's panel, the shares as numbers. */
function breaksRows(x: PlanBreaks | undefined): CellSpec[][] {
  if (!x) return [];
  const share = (v: number | null): CellSpec => (v === null ? null : numCell(displayRounded(v), PCT));
  return [
    [], [strCell(PLAN_BREAKS.title, { font: 'bold' })],
    ...(x.lines.length === 0 ? [[strCell(PLAN_BREAKS.none)]] : [
      [...PLAN_BREAKS.heads.slice(0, 2), ...PLAN_BREAKS.heads.slice(2, 4).map((h) => `${h} %`), ...PLAN_BREAKS.heads.slice(4), '', '', 'Note'].map((h) => strCell(h, { font: 'bold' })),
      ...x.lines.map((l) => [strCell(l.on), strCell(l.what), share(l.now), share(l.then), strCell(l.limit), strCell(l.result), null, null, l.beside === null ? null : strCell(l.beside)]),
    ]),
    ...(x.open === null ? [] : [[strCell(x.open)]]),
  ];
}

/** The sheet's rows (nine columns), in the live order. */
export function rebalancingRows(input: RebalancingSheetInput): CellSpec[][] {
  if (input.kind === 'not-in-file') return [[strCell(`The plan is not in this workbook: ${input.why}`)]];
  const vm = input.vm;
  const u = unitName(vm.unit);
  const rows: CellSpec[][] = [];
  for (const r of vm.rows) {
    // CR-0070: the money the plan moves (a sale's units at their value) with all its digits, so that the rows add up to the totals below, and
    // the percent that money is, never the one typed
    const amount = r.amount.kind === 'retain' ? (r.ofText ?? '').replace(/^of /, '') : r.worked;
    const dests = r.dests && r.dests.length > 0 ? r.dests : [null];
    dests.forEach((d, j) => {
      const fund = d ? [strCell(d.name), money(d.worked), pct(d.share)] : [null, null, null];
      rows.push(j === 0
        ? [strCell(r.clientText), strCell(r.name), money(amount), pct(r.share), strCell(r.action), ...fund, strCell(r.rationale)]
        : [null, null, null, null, null, ...fund, null]);
    });
  }
  const strip = (id: string): string => vm.strip.find((s) => s.id === id)?.full ?? '';
  if (vm.rows.length > 0) {
    rows.push([null, strCell(`Total: ${STRIP[1]}`), money(strip('ws-strip-released')), null, null, strCell(`Total: ${STRIP[3]}`), money(strip('ws-strip-deployed')), null, null]);
  }
  rows.push([]);
  for (const s of vm.strip) rows.push([strCell(s.id === 'ws-strip-pct' ? s.label : `${s.label} (${u})`), null, s.id === 'ws-strip-pct' ? pct(s.full) : money(s.full)]);
  rows.push([]);
  if (vm.rows.length === 0) rows.push([strCell(REBALANCING_NO_ROWS)]);
  if (vm.line) rows.push([strCell(vm.line)]);
  rows.push([strCell(REBALANCING_NOTE_FORMULA)]);
  if (vm.rows.length > 0) rows.push([strCell(REBALANCING_NOTE_PERCENT)]);
  rows.push([strCell(`${WS.adviser}${input.asOnText ? ` Portfolio as on ${input.asOnText}.` : ''}`)]);
  rows.push(...unitsRows(vm.moves), ...breaksRows(input.breaks));
  return rows;
}

export function rebalancingSheet(input: RebalancingSheetInput): SheetSpec {
  const widths = [26, 50, 14, 14, 20, 34, 14, 14, 60];
  const styles: Array<StyleSpec | undefined> = [undefined, undefined, MONEY, PCT, undefined, undefined, MONEY, PCT, undefined];
  return {
    name: REBALANCING_SHEET,
    columns: REBALANCING_HEADERS.map((header, i) => ({ header, key: `c${i}`, width: widths[i]!, ...(styles[i] ? { style: styles[i] } : {}) })),
    rows: rebalancingRows(input).map((r) => REBALANCING_HEADERS.map((_h, i) => r[i] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: false,
  };
}
