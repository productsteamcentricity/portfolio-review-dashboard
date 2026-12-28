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
//   - the date `on`: the file's Valuation Date column, else the date its own rows imply (impliedDay), else the review's as-on
//     date (holding-returns.ts rowsOnOf). It is used for this computation only.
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

/** The rows agree on a date when they are within this many days of their median. */
export const ROWS_DATE_SPREAD = 3;
/** A row whose two-decimal XIRR leaves its date open by more days than this (a tiny return, a very old purchase) is not asked. */
export const ROWS_DATE_LOOSE = 2;

const num = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);

type Amounts = Pick<FolioLine, 'cmv' | 'invested' | 'rupees'>;
/** The rupee columns where the file has them: the Crore ones may be rounded. */
const paidOf = (l: Amounts): number => l.rupees?.invested ?? (num(l.invested) ?? 0) * 1e7;
const worthOf = (l: Amounts): number => l.rupees?.cmv ?? (num(l.cmv) ?? 0) * 1e7;

/**
 * The day a base file without a Valuation Date column was valued to, read from its own rows (as written, before any merge); the
 * live page's rowsImpliedDay. A plain purchase gives its days as 365 x ln(market value / invested) / ln(1 + XIRR). The rows
 * agree when more than half of those asked are within ROWS_DATE_SPREAD days of their median, with purchase dates further apart
 * than twice that (absolute returns all imply 365 days, so one purchase date proves nothing). The day is then the one within
 * that spread at which most of them give the file's XIRR, and most nearly. Null when they do not agree.
 */
export function impliedDay(rows: readonly Pick<FolioLine, 'cmv' | 'invested' | 'rupees' | 'purchaseDate' | 'xirr'>[]): number | null {
  const R: Array<{ pd: number; on: number; g: number; x: number }> = [];
  for (const l of rows) {
    const pd = num(l.purchaseDate as Value<number>);
    const pct = num(l.xirr);
    const paid = paidOf(l);
    const worth = worthOf(l);
    if (pd === null || pct === null || !(paid > 0) || !(worth > 0) || !(pct > -100) || pct === 0) continue;
    const x = pct / 100;
    const g = Math.log(worth / paid);
    const k = Math.log(1 + x);
    const n = (DAYS_PER_YEAR * g) / k;
    if (!(n > 0) || (DAYS_PER_YEAR * Math.abs(g) * 0.00005) / (k * k * (1 + x)) > ROWS_DATE_LOOSE) continue;
    R.push({ pd, on: pd + n, g, x });
  }
  if (R.length < 2) return null;
  const o = R.map((r) => r.on).sort((a, b) => a - b);
  const h = o.length >> 1;
  const mid = o.length % 2 ? o[h]! : (o[h - 1]! + o[h]!) / 2;
  const agree = R.filter((r) => Math.abs(r.on - mid) <= ROWS_DATE_SPREAD);
  if (agree.length * 2 <= R.length) return null;
  const first = agree.reduce((m, r) => Math.min(m, r.pd), Infinity);
  const last = agree.reduce((m, r) => Math.max(m, r.pd), -Infinity);
  if (!(last - first > 2 * ROWS_DATE_SPREAD)) return null;
  let best: { d: number; hit: number; sum: number } | null = null;
  for (let d = Math.round(mid) - ROWS_DATE_SPREAD; d <= Math.round(mid) + ROWS_DATE_SPREAD; d++) {
    let hit = 0;
    let sum = 0;
    for (const r of agree) {
      const e = r.pd < d ? Math.abs(Math.exp((r.g * DAYS_PER_YEAR) / (d - r.pd)) - 1 - r.x) * 100 : 1e9;
      if (e <= ROWS_XIRR_TOL) hit++;
      sum += e;
    }
    if (best === null || hit > best.hit || (hit === best.hit && sum < best.sum - 1e-9)) best = { d, hit, sum };
  }
  return best!.d;
}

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
    const paid = paidOf(l);
    const worth = worthOf(l);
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
