// The one XIRR of base-file rows that state different ones (CR-0056, the Moderator's decision D384; the live page's
// rowsXirr in index.html, tools/patches/2026-12-28-w282-1-base-file-irr.js, is the same rule):
//   - never an average: the rows are the cash flows. Each row's invested value is paid in on its purchase date, and the sum
//     of the rows' market values is the value on the day `on`; the rate is the one solver's (xirr.ts, actual/365);
//   - the guard: every row must have its purchase date before `on`, both amounts above zero and an XIRR, and the row's XIRR
//     computed the same way must be the file's to ROWS_XIRR_TOL. A row that is itself several purchases, had a redemption or
//     a payout, or states an absolute return fails it, and then no figure is computed: the rows are listed one by one;
//   - the benchmark XIRR: the same flows, a row's end value its invested value grown at its own benchmark XIRR over the
//     same days/365. It needs a benchmark XIRR on every row; where no row states one, the benchmark is missing and the XIRR
//     still stands;
//   - a side on which every row states the same figure keeps that figure.
// Pure: no globals, no clock.

import type { FolioLine } from '../../model/holding.ts';
import type { CashFlow } from '../../model/returns.ts';
import type { Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing } from '../value.ts';
import { DAYS_PER_YEAR, xirr } from './xirr.ts';

/** The largest difference, in percentage points, between a row's XIRR in the file and the one computed from the row. The
 *  file prints two decimals (0.005); the rest is about one day's difference of date on a holding of a year. */
export const ROWS_XIRR_TOL = 0.05;
/** Two stated figures are the same within this, in percentage points (the live page's 1e-8 on fractions). */
const SAME = 1e-6;

export const ROWS_XIRR_METHOD = "XIRR computed from the base file's purchase rows, actual/365";
export const ROWS_BENCH_METHOD = "benchmark XIRR computed from the base file's purchase rows, each row's invested value grown at its own benchmark XIRR, actual/365";

/** The words a page prints beside such a figure. */
export const ROWS_XIRR_LABEL = "XIRR computed from the base file's purchase rows";

export type RowsXirr = { xirr: Value<number>; bmXirr: Value<number> };

const num = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);

/** The rows' one XIRR and benchmark XIRR to the day `on`, in percent; null when the guard refuses or no figure exists. */
export function rowsXirr(rows: readonly FolioLine[], on: number | null, sources: readonly string[] = []): RowsXirr | null {
  const side = (pick: (l: FolioLine) => Value<number>) => {
    const vs = rows.map(pick);
    const got = vs.map(num).filter((x): x is number => x !== null);
    const all = got.length === rows.length;
    return { none: got.length === 0, all, same: all && got.every((x) => Math.abs(x - got[0]!) <= SAME) ? vs[0]! : null };
  };
  const X = side((l) => l.xirr);
  const B = side((l) => l.bmXirr);
  if (X.none) return null;

  type Row = { day: number; paid: number; worth: number; bench: number | null };
  const flows: Row[] = [];
  let ok = on !== null;
  for (const l of rows) {
    // the rupee columns where the file has them: the Crore ones may be rounded
    const paid = l.rupees?.invested ?? (num(l.invested) ?? 0) * 1e7;
    const worth = l.rupees?.cmv ?? (num(l.cmv) ?? 0) * 1e7;
    const day = num(l.purchaseDate as Value<number>);
    const stated = num(l.xirr);
    if (on === null || day === null || stated === null || !(day < on) || !(paid > 0) || !(worth > 0)) { ok = false; break; }
    const own = num(xirr([{ day, amount: -paid }, { day: on, amount: worth }]).xirr);
    if (own === null || Math.abs(own - stated) > ROWS_XIRR_TOL + 1e-9) { ok = false; break; }
    flows.push({ day, paid, worth, bench: num(l.bmXirr) });
  }
  const pool = (end: (r: Row) => number, method: string): Value<number> | null => {
    if (!ok || on === null) return null;
    const cf: CashFlow[] = [...flows.map((r) => ({ day: r.day, amount: -r.paid })), { day: on, amount: flows.reduce((s, r) => s + end(r), 0) }];
    const v = xirr(cf, method, sources).xirr;
    return v.kind === 'value' ? v : null;
  };

  const x = X.same ?? pool((r) => r.worth, ROWS_XIRR_METHOD);
  if (x === null) return null;
  if (B.none) return { xirr: x, bmXirr: missing(STATUS.NOT_AVAILABLE, 'the base file states no benchmark XIRR for these rows') };
  const b = B.same ?? (B.all && flows.every((r) => r.bench! > -100)
    ? pool((r) => r.paid * (1 + r.bench! / 100) ** ((on! - r.day) / DAYS_PER_YEAR), ROWS_BENCH_METHOD) : null);
  return b === null ? null : { xirr: x, bmXirr: b };
}
