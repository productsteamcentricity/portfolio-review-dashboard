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
import type { WorksheetVM } from '../../../views/worksheet-vm.ts';
import { STRIP, WS } from '../../../views/worksheet-vm.ts';
import { unitName } from '../../../views/format.ts';

export const REBALANCING_SHEET = 'Portfolio Rebalancing';
export const REBALANCING_HEADERS = ['Client', 'Instruments Name', 'Amount', '% Allocation', 'Actionables', 'Proposed Funds', 'Amount', '% Allocation', 'Rationale'] as const;
/** The live sheet's last note but one, with D69 W3's formula. */
export const REBALANCING_NOTE_FORMULA = `${WS.w3}. ${WS.w8} Proposed allocations are read as a share of the amount released from their own row.`;
/** CR-0070 (D467): what the sheet's first "% Allocation" is of. */
export const REBALANCING_NOTE_PERCENT = '% Allocation is a share of the holding for an Exit or a Partial Rebalance, and of the portfolio for a Top-Up or a New Addition: that of the client the row names, or of all clients together.';
export const REBALANCING_NO_ROWS = 'No instruments have been selected into the rebalancing plan. Open the Portfolio Rebalancing section and add instruments from the action boxes.';

export type RebalancingSheetInput =
  | { kind: 'plan'; vm: Extract<WorksheetVM, { kind: 'review' }>; asOnText: string | null }
  | { kind: 'not-in-file'; why: string };

const MONEY: StyleSpec = { fmt: 'money', align: 'right' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const num = (t: string): number | null => (t === '' || t === '—' ? null : Number(t.replace(/[,%]/g, '')));
const money = (t: string): CellSpec => { const n = num(t); return n === null || Number.isNaN(n) ? null : numCell(n, MONEY); };
const pct = (t: string): CellSpec => { const n = num(t); return n === null || Number.isNaN(n) ? null : numCell(n, PCT); };

/** The sheet's rows (nine columns), in the live order. */
export function rebalancingRows(input: RebalancingSheetInput): CellSpec[][] {
  if (input.kind === 'not-in-file') return [[strCell(`The plan is not in this workbook: ${input.why}`)]];
  const vm = input.vm;
  const u = unitName(vm.unit);
  const rows: CellSpec[][] = [];
  for (const r of vm.rows) {
    const amount = r.amount.kind === 'exit' ? r.amount.text : r.amount.kind === 'qty' || r.amount.kind === 'add' ? r.amount.amount : (r.ofText ?? '').replace(/^of /, '');
    const share = r.amount.kind === 'retain' ? '' : r.amount.pct;
    const dests = r.dests && r.dests.length > 0 ? r.dests : [null];
    dests.forEach((d, j) => {
      const fund = d ? [strCell(d.name), money(d.cell.amount), pct(d.cell.pct)] : [null, null, null];
      rows.push(j === 0
        ? [strCell(r.clientText), strCell(r.name), money(amount), pct(share), strCell(r.action), ...fund, strCell(r.rationale)]
        : [null, null, null, null, null, ...fund, null]);
    });
  }
  const strip = (id: string): string => vm.strip.find((s) => s.id === id)?.text ?? '';
  if (vm.rows.length > 0) {
    rows.push([null, strCell(`Total: ${STRIP[1]}`), money(strip('ws-strip-released')), null, null, strCell(`Total: ${STRIP[3]}`), money(strip('ws-strip-deployed')), null, null]);
  }
  rows.push([]);
  for (const s of vm.strip) rows.push([strCell(s.id === 'ws-strip-pct' ? s.label : `${s.label} (${u})`), null, s.id === 'ws-strip-pct' ? pct(s.text) : money(s.text)]);
  rows.push([]);
  if (vm.rows.length === 0) rows.push([strCell(REBALANCING_NO_ROWS)]);
  if (vm.line) rows.push([strCell(vm.line)]);
  rows.push([strCell(REBALANCING_NOTE_FORMULA)]);
  if (vm.rows.length > 0) rows.push([strCell(REBALANCING_NOTE_PERCENT)]);
  rows.push([strCell(`${WS.adviser}${input.asOnText ? ` Portfolio as on ${input.asOnText}.` : ''}`)]);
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
