// The XIRR of a row of several holdings (CR-0028; the owner's rulings of 22 Dec 2026, "Compute a true XIRR" and "Covered
// part above 90%"; KI-535; both dashboards: the current dashboard's sleeveXirr in index.html, tools/patches/
// 2026-12-22-cr0028-sleeve-xirr.js, is the same rule):
//   - a sleeve (a client sheet's asset, product and Grand Total rows, a SWOT sleeve) of several holdings takes the XIRR of
//     the pooled IRR-file flows of its holdings that have transactions (those the holding join gives flows: the same test
//     that makes a holding's own XIRR the IRR file's, engine/returns/holding-returns.ts), each instrument once, as the
//     file writes them (its Closing rows are the terminal value on the file's date), actual/365 on the one solver
//     (xirr.ts); its benchmark XIRR the same over their benchmark flows;
//   - coverage = the market value of those holdings over the sleeve's market value: 100% gives the figure; at least 90%
//     gives the figure of the covered part, carrying the share as its coverage (the "p" marker and the row's note); under
//     90% no figure, NOT AVAILABLE with the reason; a market value below zero, or a sleeve value of zero or missing, gives
//     no share and so no figure (NOT COMPARABLE);
//   - a sleeve of one holding is that holding's own XIRR and benchmark XIRR;
//   - pooled flows with no rate (one sign, one day, no solution) give no figure, with the solver's reason.
// Flows of an instrument no holding is joined to are in no sleeve (the Fund IRR outputs keep them, since inception).
// Never a CMV-weighted average of the holdings' figures. Pure: no globals.

import type { Holding } from '../../model/holding.ts';
import type { CashFlow } from '../../model/returns.ts';
import type { Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { xirr } from './xirr.ts';

/** The share of a sleeve's market value its holdings with transactions must hold for its XIRR to be shown. */
export const SLEEVE_MIN_COVERAGE = 0.9;

/** Each joined holding's instruments (keys into `fund` and `bench`) and every instrument's flows. Plain objects. */
export type HoldingFlowIndex = {
  byHolding: Readonly<Record<string, readonly string[]>>;
  fund: Readonly<Record<string, readonly CashFlow[]>>;
  bench: Readonly<Record<string, readonly CashFlow[]>>;
};

export type SleeveXirr = {
  fund: Value<number>;
  bench: Value<number>;
  /** The covered share (0 to 1) when the figure rests on the sleeve's holdings with transactions; null for one holding
   *  or when no share can be measured. */
  coverage: number | null;
  /** True for a sleeve of one holding (its own figures). */
  one: boolean;
};

export const SLEEVE_METHOD = "XIRR of the pooled transactions of the row's holdings that have them (IRR file), actual/365";
export const SLEEVE_BENCH_METHOD = "benchmark XIRR of the pooled benchmark flows of the row's holdings that have them (IRR file)";

/** The covered share as the notes print it: whole percent, rounded down, so a share under 100% never reads 100%. */
export function sleevePct(c: number): string {
  return `${Math.floor(c * 100 + 1e-9)}%`;
}

/** The sleeve rule over the members (included holdings of the row); `flows` null when no IRR file is loaded. */
export function sleeveXirr(members: readonly Holding[], flows: HoldingFlowIndex | null | undefined, opts: { deck?: boolean } = {}): SleeveXirr {
  const irrFile = opts.deck === true ? 'the transactions file' : 'the IRR file';
  if (members.length === 1) {
    const h = members[0]!;
    return { fund: h.xirr, bench: h.bmXirr, coverage: null, one: true };
  }
  const na = (status: typeof STATUS.NOT_AVAILABLE | typeof STATUS.NOT_COMPARABLE, reason: string, coverage: number | null): SleeveXirr => {
    const m = missing(status, reason);
    return { fund: m, bench: m, coverage, one: false };
  };
  let total = 0;
  let covered = 0;
  let measurable = true;
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const h of members) {
    if (h.cmv.kind !== 'value' || h.cmv.v < 0) { measurable = false; continue; }
    total += h.cmv.v;
    const ks = flows ? flows.byHolding[h.id as string] : undefined;
    if (!ks || ks.length === 0) continue;
    covered += h.cmv.v;
    for (const k of ks) if (!seen.has(k)) { seen.add(k); keys.push(k); }
  }
  if (!measurable || !(total > 0)) {
    return na(STATUS.NOT_COMPARABLE, "a holding on the row has a market value below zero or none, or the row's market value is zero, so the share its transactions cover cannot be measured", null);
  }
  if (keys.length === 0) {
    return na(STATUS.NOT_AVAILABLE, flows ? `none of its holdings has transactions in ${irrFile}` : `no ${irrFile === 'the IRR file' ? 'IRR file' : 'transactions file'} is loaded, so there are no transactions to pool`, 0);
  }
  const c = covered / total;
  if (c < SLEEVE_MIN_COVERAGE) return na(STATUS.NOT_AVAILABLE, `its holdings with transactions hold ${sleevePct(c)} of its value, under 90%`, c);
  const f: CashFlow[] = [];
  const b: CashFlow[] = [];
  for (const k of keys) {
    for (const x of flows!.fund[k] ?? []) f.push(x);
    for (const x of flows!.bench[k] ?? []) b.push(x);
  }
  const extra = c < 1 ? { coverage: c } : undefined;
  const fx = xirr(f, SLEEVE_METHOD).xirr;
  const bx = b.length === 0 ? missing(STATUS.NOT_AVAILABLE, 'its holdings have no benchmark flows') : xirr(b, SLEEVE_BENCH_METHOD).xirr;
  const withShare = (v: Value<number>, why: string): Value<number> =>
    (v.kind === 'value' ? present(v.v, 'pct', v.prov, extra) : missing(v.status, why));
  return {
    fund: withShare(fx, 'the pooled flows of its holdings give no rate of return'),
    bench: b.length === 0 ? bx : withShare(bx, 'the pooled benchmark flows of its holdings give no rate of return'),
    coverage: c, one: false,
  };
}
