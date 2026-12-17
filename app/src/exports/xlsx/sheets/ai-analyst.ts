// W-178: the AI Analyst sheet of the live workbook (08_exporters.js 'AI Analyst'), in a With Rebalancing workbook only: the
// audit trail behind the slides, one row per holding with every signal's verdict and the sentence it rests on, the holdings not
// assessed, then the method and caveats. Every cell is views/ai-analyst-vm.ts aiaSheetRows: money in the review's unit as
// numbers, percents as numbers.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import type { AiaResult } from '../../../engine/ai-analyst/types.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import { aiaSheetRows } from '../../../views/ai-analyst-vm.ts';

export const AI_ANALYST_SHEET = 'AI Analyst';
export type AiAnalystSheetInput = { P: AiaResult; unit: DisplayUnit };

const MONEY: StyleSpec = { fmt: 'money', align: 'right' };
const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
/** The live sheet's number formats: CMV and release as money; weight, release % and target weight as percents. */
const STYLE: Readonly<Record<number, StyleSpec>> = { 5: MONEY, 6: PCT, 12: MONEY, 13: PCT, 14: PCT };
/** The live column widths, then the signals' pairs. */
const WIDTHS = [42, 16, 16, 14, 18, 10, 9, 10, 15, 5, 16, 18, 12, 10, 14, 44, 90];

export function aiAnalystSheet(input: AiAnalystSheetInput): SheetSpec {
  const [head, ...rest] = aiaSheetRows(input.P, input.unit);
  const heads = head!.map(String);
  const cell = (v: string | number | null | undefined, i: number): CellSpec =>
    v === null || v === undefined || v === '' ? null : typeof v === 'number' ? numCell(v, STYLE[i]) : strCell(v);
  return {
    name: AI_ANALYST_SHEET,
    columns: heads.map((header, i) => ({ header, key: `c${i}`, width: WIDTHS[i] ?? (i % 2 ? 60 : 12) })),
    rows: rest.map((r) => (r.length === 0 ? [] : heads.map((_h, i) => cell(r[i], i)))),
    freeze: { rows: 1, cols: 1 },
    filter: false,
  };
}
