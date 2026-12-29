// The one XIRR of base-file rows that state different ones (CR-0056, the Moderator's decision D384; the live page's
// rowsXirr in index.html, tools/patches/2026-12-28-w282-1-base-file-irr.js, is the same rule):
//   - never an average: the rows are the cash flows. Each row's invested value is paid in on its purchase date, and the sum
//     of the rows' market values is the value on the day `on`; the rate is the one solver's (xirr.ts, actual/365);
//   - the guard: every row must have its purchase date before `on`, both amounts above zero and an XIRR, and the row's XIRR
//     computed the same way must be the file's to ROWS_XIRR_TOL. A row held under 365 days may state its absolute return
//     instead, but only where the date is the file's own (its column, or implied by its rows), as that test holds no date.
//     A row that is itself several purchases, or had a redemption or a payout, fails, and then no figure is computed: the
//     rows are listed one by one;
//   - the benchmark XIRR, when every row states one: the same flows, a row's end value its invested value grown at its own
//     benchmark XIRR over days/365, or by it once where the row's return is absolute. A row that fits both follows what the
//     file's rows under a year state (`short`); without that, and where a row states none, the benchmark is missing;
//   - a holding wholly under a year (its oldest row) follows `short` too: its absolute return, the sum of market value over
//     the sum invested, less 1, with its benchmark the same way, or its XIRR; with neither settled, the rows are listed;
//   - a side on which every row states the same figure keeps that figure;
//   - the date `on`: the file's Valuation Date column, else the date its own rows imply (impliedDay, decided before any row
//     is checked against it), else the review's as-on date (holding-returns.ts rowsOnOf). For this computation only.
// Pure: no globals, no clock.

import type { FolioLine } from '../../model/holding.ts';
import type { CashFlow } from '../../model/returns.ts';
import type { Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { DAYS_PER_YEAR, xirr } from './xirr.ts';

/** The largest difference, in percentage points, between a row's return in the file and the one computed from the row. The
 *  file prints two decimals (0.005); the rest is about one day's difference of date on a holding of a year. */
export const ROWS_XIRR_TOL = 0.05;
/** Two stated figures are the same within this, in percentage points (the live page's 1e-8 on fractions). */
const SAME = 1e-6;
/** The rows agree on a date when they are within this many days of their median. */
export const ROWS_DATE_SPREAD = 3;
/** A row whose two-decimal XIRR leaves its date open by more days than this (a tiny return, a very old purchase) is not asked. */
export const ROWS_DATE_LOOSE = 1;
/** The date is used only when at least ROWS_DATE_MIN rows are asked and ROWS_DATE_SHARE of them agree, or all of ROWS_DATE_FEW. */
export const ROWS_DATE_MIN = 5;
export const ROWS_DATE_SHARE = 0.8;
export const ROWS_DATE_FEW = 3;

export const ROWS_XIRR_METHOD = "XIRR computed from the base file's purchase rows, actual/365";
export const ROWS_BENCH_METHOD = "benchmark XIRR computed from the base file's purchase rows, each row's invested value grown at its own benchmark XIRR, actual/365";
export const NO_ROWS_BENCH = 'not every base-file row of the holding states a benchmark XIRR';

export const ROWS_ABSOLUTE_METHOD = "absolute return (held under one year) computed from the base file's purchase rows: market value over invested value, less 1";
export const NO_BENCH_CONVENTION = 'the base file does not show whether the benchmark figure of a row under one year is annualised';

/** What the figure is: an XIRR (annualised), or the absolute return of a holding wholly under a year. */
export type RowsKind = 'annual' | 'absolute';
/** The date the rows run to; whether it is the file's own; and what the file's rows under a year state. */
export type RowsOn = { day: number | null; file: boolean; short: RowsKind | null };
/** `kind` null: the XIRR is the one every row states, not a computed figure. */
export type RowsXirr = { xirr: Value<number>; bmXirr: Value<number>; kind: RowsKind | null };
/** The mark a page prints at a computed figure, and what it means (the live page's rowsMark, rowsNote). */
export const ROWS_MARK: Readonly<Record<RowsKind, string>> = { annual: 'c', absolute: 'a' };
export const rowsMarkNote = (kind: RowsKind, on: string): string => (kind === 'annual'
  ? `c: XIRR (annualised) computed from the base file's purchase rows, to ${on}.`
  : `a: absolute return (held under one year), and its benchmark the same way, computed from the base file's purchase rows, to ${on}.`);

const num = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);
type Amounts = Pick<FolioLine, 'cmv' | 'invested' | 'rupees'>;
/** The rupee columns where the file has them: the Crore ones may be rounded. */
const paidOf = (l: Amounts): number => l.rupees?.invested ?? (num(l.invested) ?? 0) * 1e7;
const worthOf = (l: Amounts): number => l.rupees?.cmv ?? (num(l.cmv) ?? 0) * 1e7;

type Dated = Pick<FolioLine, 'cmv' | 'invested' | 'rupees' | 'purchaseDate' | 'xirr'>;
const near = (own: number | null, stated: number): boolean => own !== null && Math.abs(own - stated) <= ROWS_XIRR_TOL + 1e-9;

/** Does the figure `stated` fit the row's XIRR (`year`), its absolute return under a year (`whole`)? */
function fitOf(day: number, paid: number, worth: number, stated: number, on: number): { year: boolean; whole: boolean } {
  return {
    year: near(num(xirr([{ day, amount: -paid }, { day: on, amount: worth }]).xirr), stated),
    whole: on - day < DAYS_PER_YEAR && near((worth / paid - 1) * 100, stated),
  };
}

/** What the file's rows under a year state at the day `on`; null when none does clearly, or both kinds do. */
export function shortKind(rows: readonly Dated[], on: number): RowsKind | null {
  let a = 0;
  let y = 0;
  for (const l of rows) {
    const day = num(l.purchaseDate as Value<number>);
    const stated = num(l.xirr);
    const paid = paidOf(l);
    const worth = worthOf(l);
    if (day === null || stated === null || !(paid > 0) || !(worth > 0) || !(day < on) || on - day >= DAYS_PER_YEAR) continue;
    const f = fitOf(day, paid, worth, stated, on);
    if (f.whole && !f.year) a++;
    if (f.year && !f.whole) y++;
  }
  return a > 0 && y === 0 ? 'absolute' : y > 0 && a === 0 ? 'annual' : null;
}

/**
 * The day a base file without a Valuation Date column was valued to, read from its own rows as written (before any merge); the
 * live page's rowsImpliedDay. A plain purchase gives its days as 365 x ln(market value / invested) / ln(1 + XIRR). Not asked: a
 * row whose figure is its absolute return (it always gives 365 days), and one whose XIRR leaves the days open by more than
 * ROWS_DATE_LOOSE. The day is their median, when ROWS_DATE_SHARE of at least ROWS_DATE_MIN rows are within ROWS_DATE_SPREAD days
 * of it, or all of at least ROWS_DATE_FEW; 'several' when enough are asked and they do not agree; null when too few are asked.
 */
export function impliedDay(rows: readonly Dated[]): number | 'several' | null {
  const o: number[] = [];
  for (const l of rows) {
    const pd = num(l.purchaseDate as Value<number>);
    const pct = num(l.xirr);
    const paid = paidOf(l);
    const worth = worthOf(l);
    if (pd === null || pct === null || !(paid > 0) || !(worth > 0) || !(pct > -100) || pct === 0) continue;
    if (near((worth / paid - 1) * 100, pct)) continue;
    const x = pct / 100;
    const g = Math.log(worth / paid);
    const k = Math.log(1 + x);
    const n = (DAYS_PER_YEAR * g) / k;
    if (!(n > 0) || (DAYS_PER_YEAR * Math.abs(g) * 0.00005) / (k * k * (1 + x)) > ROWS_DATE_LOOSE) continue;
    o.push(pd + n);
  }
  if (o.length < ROWS_DATE_FEW) return null;
  o.sort((a, b) => a - b);
  const h = o.length >> 1;
  const mid = o.length % 2 ? o[h]! : (o[h - 1]! + o[h]!) / 2;
  const agree = o.filter((d) => Math.abs(d - mid) <= ROWS_DATE_SPREAD).length;
  return agree >= (o.length < ROWS_DATE_MIN ? 1 : ROWS_DATE_SHARE) * o.length - 1e-9 ? Math.round(mid) : 'several';
}

/** The rows' one XIRR and benchmark XIRR to the date `to`, in percent; null when the guard refuses or no figure exists. */
export function rowsXirr(rows: readonly FolioLine[], to: RowsOn, sources: readonly string[] = []): RowsXirr | null {
  const side = (pick: (l: FolioLine) => Value<number>) => {
    const vs = rows.map(pick);
    const got = vs.map(num).filter((x): x is number => x !== null);
    const all = got.length === rows.length;
    return { none: got.length === 0, all, same: all && got.every((x) => Math.abs(x - got[0]!) <= SAME) ? vs[0]! : null };
  };
  const X = side((l) => l.xirr);
  const B = side((l) => l.bmXirr);
  if (X.none) return null;

  /** `how`: what the row's own figure is; null when it fits both (a tiny return). */
  type Row = { day: number; paid: number; worth: number; bench: number | null; how: RowsKind | null };
  const on = to.day;
  const flows: Row[] = [];
  let ok = on !== null;
  let clear = false;
  for (const l of rows) {
    const paid = paidOf(l);
    const worth = worthOf(l);
    const day = num(l.purchaseDate as Value<number>);
    const stated = num(l.xirr);
    if (on === null || day === null || stated === null || !(day < on) || !(paid > 0) || !(worth > 0)) { ok = false; break; }
    const f = fitOf(day, paid, worth, stated, on);
    if (!f.year && !(to.file && f.whole)) { ok = false; break; }
    if (on - day < DAYS_PER_YEAR && f.year && !f.whole) clear = true;
    flows.push({ day, paid, worth, bench: num(l.bmXirr), how: f.year && f.whole ? null : f.year ? 'annual' : 'absolute' });
  }
  const short: RowsKind | null = to.file ? to.short : clear ? 'annual' : null;
  const young = ok && flows.every((r) => on! - r.day < DAYS_PER_YEAR);
  if (!X.same && young && short === null) return null;
  const whole = young && short === 'absolute';
  const pool = (end: (r: Row) => number, method: string): Value<number> | null => {
    if (!ok || on === null) return null;
    const t = flows.reduce((s, r) => s + end(r), 0);
    if (whole) return present((t / flows.reduce((s, r) => s + r.paid, 0) - 1) * 100, 'pct', { sources: [...sources], method: ROWS_ABSOLUTE_METHOD });
    const cf: CashFlow[] = [...flows.map((r) => ({ day: r.day, amount: -r.paid })), { day: on, amount: t }];
    const v = xirr(cf, method, sources).xirr;
    return v.kind === 'value' ? v : null;
  };

  const x = X.same ?? pool((r) => r.worth, ROWS_XIRR_METHOD);
  if (x === null) return null;
  const kind: RowsKind | null = X.same ? null : whole ? 'absolute' : 'annual';
  const without = (why: string): RowsXirr => ({ xirr: x, bmXirr: missing(STATUS.NOT_AVAILABLE, why), kind });
  if (B.same) return { xirr: x, bmXirr: B.same, kind };
  if (!B.all) return without(NO_ROWS_BENCH);
  if (!ok || rows.some((l) => !(num(l.bmXirr)! > -100))) return null;
  if (flows.some((r) => r.how === null && short === null)) return without(NO_BENCH_CONVENTION);
  const b = pool((r) => r.paid * (1 + r.bench! / 100) ** ((r.how ?? short) === 'absolute' ? 1 : (on! - r.day) / DAYS_PER_YEAR), ROWS_BENCH_METHOD);
  return b === null ? null : { xirr: x, bmXirr: b, kind };
}
