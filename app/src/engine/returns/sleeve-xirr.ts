// The XIRR of a row of several holdings (CR-0028; the owner's rulings of 22 Dec 2026, "Compute a true XIRR" and "Covered
// part above 90%"; KI-535; both dashboards: the current dashboard's sleeveXirr in index.html, tools/patches/
// 2026-12-22-cr0028-sleeve-xirr.js, is the same rule):
//   - a sleeve (a client sheet's asset and product rows, a SWOT sleeve; not its Grand Total, the owner's ruling of 23 Dec 2026) of several holdings takes the XIRR of
//     the pooled IRR-file flows of its holdings that have transactions (those the holding join gives flows: the same test
//     that makes a holding's own XIRR the IRR file's, engine/returns/holding-returns.ts), each instrument once, as the
//     file writes them (its Closing rows are the terminal value on the file's date), actual/365 on the one solver
//     (xirr.ts); its benchmark XIRR the same over their benchmark flows;
//   - a holding counts as covered on a side only when its own flows on that side give a rate (round 2, V-217): an
//     instrument whose benchmark flows give no rate leaves the pooled benchmark (OD-4, D14), and one whose fund flows give
//     no rate (a purchase with no Closing row) leaves the pooled XIRR; each side has its own share;
//   - coverage = the market value of those holdings over the sleeve's market value, in whole paisa (exact at 90.00%):
//     100% gives the figure; at least 90%
//     gives the figure of the covered part, carrying the share as its coverage (the "p" marker and the row's note); under
//     90% no figure, NOT AVAILABLE with the reason; a market value below zero, or a sleeve value of zero or missing, gives
//     no share and so no figure (NOT COMPARABLE);
//   - a sleeve of one holding is that holding's own XIRR and benchmark XIRR;
//   - pooled flows with no rate (one sign, one day, no solution) give no figure, with the solver's reason.
// Flows of an instrument no holding is joined to are in no sleeve (the Fund IRR outputs keep them, since inception).
// Never a CMV-weighted average of the holdings' figures: that is totalXirr's (CR-0085), for the asset, product and Grand Total rows of a
// client's holdings only; the SWOT, the observations, the CIO pages and the AI Analyst read sleeveXirr. Pure: no globals.

import type { Holding } from '../../model/holding.ts';
import type { CashFlow } from '../../model/returns.ts';
import type { MissingValue, Value } from '../../model/value.ts';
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
  /** CR-0080: where the holdings of a fund each have the flows of their own distributor (own-distributor.ts), a key of `byHolding` is the instrument's
   *  part under one distributor: the instrument of each part, a sold-out distributor's too. Its whole flows are under its own key. */
  wholeOf?: Readonly<Record<string, string>>;
  /** CR-0087: by client, the transactions no holding has, so no row and no total of the holdings table; absent when there are none. */
  outside?: Readonly<Record<string, OutsideFlows>>;
};
/** Transactions in no holding, in Crore: of instruments no holding is joined to, and of the distributors of a fund still held that no holding of it
 *  is with. `out`: redemptions and closing values. */
export type OutsideFlows = Record<'instruments' | 'distributors', { n: number; in: number; out: number }>;

/** CR-0087: of these holdings, the ones that have transactions in common with another: they cannot be told apart, so each shows the XIRR of all of
 *  them (own-distributor.ts). */
export function sharedFlowHoldings(ids: readonly string[], flows: HoldingFlowIndex | null | undefined): Set<string> {
  const at = new Map<string, string[]>();
  for (const id of ids) for (const k of new Set(flows?.byHolding[id] ?? [])) at.set(k, [...(at.get(k) ?? []), id]);
  return new Set([...at.values()].filter((l) => l.length > 1).flat());
}

/** CR-0089: the index of a view of one distributor: a holding whose transactions are not in the view has none there. */
export function withoutFlowsOf(flows: HoldingFlowIndex, ids: readonly string[] | undefined): HoldingFlowIndex {
  return ids && ids.length > 0 ? { ...flows, byHolding: Object.fromEntries(Object.entries(flows.byHolding).filter(([id]) => !ids.includes(id))) } : flows;
}

export type SleeveXirr = {
  fund: Value<number>;
  bench: Value<number>;
  /** The covered share (0 to 1) when the figure rests on the sleeve's holdings with transactions; null for one holding
   *  or when no share can be measured. */
  coverage: number | null;
  /** The same share on the benchmark side (round 2: the holdings whose own benchmark flows give a rate). */
  benchCoverage: number | null;
  /** True for a sleeve of one holding (its own figures). */
  one: boolean;
};

export const SLEEVE_METHOD = "XIRR of the pooled transactions of the row's holdings that have them (IRR file), actual/365";
export const SLEEVE_BENCH_METHOD = "benchmark XIRR of the pooled benchmark flows of the row's holdings that have them (IRR file)";

/** The covered share as the notes print it: whole percent, rounded down, so a share under 100% never reads 100%. Given
 *  the verdict (CR-0028 round 2), the printed share always agrees with it: a share shown reads 90% to 99% (100% only at
 *  the whole), a share refused reads 89% or less. */
export function sleevePct(c: number, shown?: boolean): string {
  const p = Math.floor(c * 100 + 1e-9);
  if (shown === true) return `${c >= 1 ? 100 : Math.max(90, Math.min(99, p))}%`;
  if (shown === false) return `${Math.min(89, p)}%`;
  return `${p}%`;
}

/** Market value in whole paisa (1 Crore = 10^9 paisa), so the 90% test is exact in integers: a share of exactly 90.00%
 *  is shown, 89.9991% is not. Exact for a row of up to 90,000 Crore. */
export const paisa = (cr: number): number => Math.round(cr * 1e9);
/** covered / total at least 90%, in integers (both in paisa). */
export function sleeveShareOk(coveredPaisa: number, totalPaisa: number): boolean {
  return coveredPaisa * 10 >= totalPaisa * 9;
}

/** The sleeve rule over the members (included holdings of the row); `flows` null when no IRR file is loaded. */
export function sleeveXirr(members: readonly Holding[], flows: HoldingFlowIndex | null | undefined, opts: { deck?: boolean; /** one holding is measured as several are (sleeveCover) */ evenOne?: boolean; /** CR-0080: a fund's own line: its flows over every distributor */ whole?: boolean } = {}): SleeveXirr {
  const irrFile = opts.deck === true ? 'the transactions file' : 'the IRR file';
  if (members.length === 1 && !opts.evenOne) {
    const h = members[0]!;
    return { fund: h.xirr, bench: h.bmXirr, coverage: null, benchCoverage: null, one: true };
  }
  const na = (status: typeof STATUS.NOT_AVAILABLE | typeof STATUS.NOT_COMPARABLE, reason: string, coverage: number | null): SleeveXirr => {
    const m = missing(status, reason);
    return { fund: m, bench: m, coverage, benchCoverage: coverage, one: false };
  };
  let measurable = true;
  for (const h of members) if (h.cmv.kind !== 'value' || h.cmv.v < 0) measurable = false;
  const total = measurable ? members.reduce((s, h) => s + paisa((h.cmv as { v: number }).v), 0) : 0;
  if (!measurable || !(total > 0)) {
    return na(STATUS.NOT_COMPARABLE, "a holding on the row has a negative market value or none, or the row's market value is zero, so the share its transactions cover cannot be measured", null);
  }
  /* round 2 (V-217 item 3): a holding counts as covered on a side only when its own flows on that side give a rate (the
     holding's own row is then a figure); an instrument whose benchmark flows give no rate leaves the pooled benchmark
     (OD-4, D14: engine/returns/scope.ts) */
  const rated = new Map<string, boolean>();
  const gives = (side: 'fund' | 'bench', ks: readonly string[]): boolean => {
    const id = `${side}|${ks.join('|')}`;
    let v = rated.get(id);
    if (v === undefined) {
      const fl = ks.flatMap((k) => flows![side][k] ?? []);
      v = fl.length > 0 && xirr(fl, side === 'fund' ? SLEEVE_METHOD : SLEEVE_BENCH_METHOD).xirr.kind === 'value';
      rated.set(id, v);
    }
    return v;
  };
  const side = (s: 'fund' | 'bench') => {
    let covered = 0; let withFlows = 0; let noRate = 0;
    const keys: string[] = []; const seen = new Set<string>();
    for (const h of members) {
      const ks = flows ? (flows.byHolding[h.id as string] ?? []).map((k) => (opts.whole ? flows.wholeOf?.[k] ?? k : k)).filter((k) => (flows[s][k] ?? []).length > 0) : [];
      if (ks.length === 0) continue;
      withFlows++;
      if (!gives(s, ks)) { noRate++; continue; }
      covered += paisa((h.cmv as { v: number }).v);
      for (const k of ks) if (!seen.has(k)) { seen.add(k); keys.push(k); }
    }
    return { covered, withFlows, noRate, keys };
  };
  if (!flows) return na(STATUS.NOT_AVAILABLE, `no ${irrFile === 'the IRR file' ? 'IRR file' : 'transactions file'} is loaded, so there are no transactions to pool`, 0);
  const F = side('fund');
  const B = side('bench');
  const noRateClause = (n: number, what: string): string => (n === 0 ? '' : `; the ${what} of ${n} of its holdings give no rate of return, so they do not count`);
  const one = (x: typeof F, s: 'fund' | 'bench'): { v: Value<number>; c: number | null } => {
    const what = s === 'fund' ? 'transactions' : 'benchmark flows';
    if (x.withFlows === 0) {
      return { v: missing(STATUS.NOT_AVAILABLE, s === 'fund' ? `none of its holdings has transactions in ${irrFile}` : 'its holdings have no benchmark flows'), c: 0 };
    }
    const c = x.covered / total;
    if (x.keys.length === 0 || !sleeveShareOk(x.covered, total)) {
      const lead = x.keys.length === 0 ? `the ${what} of its holdings give no rate of return, each on its own` : `its holdings with ${what} hold ${sleevePct(c, false)} of its value, under 90%`;
      return { v: missing(STATUS.NOT_AVAILABLE, x.keys.length === 0 ? lead : `${lead}${noRateClause(x.noRate, what)}`), c };
    }
    const fl = x.keys.flatMap((k) => flows[s][k] ?? []);
    const r = xirr(fl, s === 'fund' ? SLEEVE_METHOD : SLEEVE_BENCH_METHOD).xirr;
    if (r.kind !== 'value') return { v: missing(r.status, s === 'fund' ? 'the pooled flows of its holdings give no rate of return' : 'the pooled benchmark flows of its holdings give no rate of return'), c };
    return { v: present(r.v, 'pct', r.prov, x.covered < total ? { coverage: c } : undefined), c };
  };
  const f = one(F, 'fund');
  /* the same holdings on both sides (the usual case): the benchmark side's blank reads as the XIRR's, one note for both */
  const b = B.covered === F.covered && B.withFlows === F.withFlows && B.noRate === F.noRate && f.v.kind === 'missing' && F.keys.length > 0
    ? (() => { const r = one(B, 'bench'); return r.v.kind === 'missing' && r.v.status === f.v.status && /under 90%/.test(r.v.reason) ? { v: f.v, c: r.c } : r; })()
    : one(B, 'bench');
  return { fund: f.v, bench: b.v, coverage: f.c, benchCoverage: b.c, one: false };
}

export type TotalXirr = SleeveXirr & {
  /** The side is an average by market value, which a page marks and explains; its share is in coverage or benchCoverage. */
  fundAverage: boolean;
  benchAverage: boolean;
  /** Why an averaged side is not the transactions' figure; null where there is nothing to say (one holding, no report). */
  fundWhy: string | null;
  benchWhy: string | null;
};

export const AVERAGE_METHOD = "the XIRR of the row's holdings that have one, averaged by market value (CR-0085)";

/**
 * CR-0085 (the owner, 31 Dec 2026: "if no cashflow statement is shared, then do a sumproduct average of Xirr and Bmxirr mentioned in
 * the base file and if cashflow statement is shared then calculate"; both dashboards: index.html totalXirr): an asset, product or Grand
 * Total row of a client's holdings. The transactions' figure (sleeveXirr) first; a side they give none is sum(XIRR x market value) /
 * sum(market value) over what has one. A holding joined to transactions counts with the figure they give it, any other with each of its
 * rows in the base file (D550, D552); a market value of zero or less has no weight. Missing only where nothing with a market value above
 * zero has a figure (D551).
 */
export function totalXirr(members: readonly Holding[], flows: HoldingFlowIndex | null | undefined, opts: { deck?: boolean } = {}): TotalXirr {
  const s = sleeveXirr(members, flows, opts);
  const out: TotalXirr = { ...s, fundAverage: false, benchAverage: false, fundWhy: null, benchWhy: null };
  const f = s.fund;
  const b = s.bench;
  if (f.kind === 'value' && b.kind === 'value') return out;
  const lines: ReadonlyArray<Pick<Holding, 'cmv' | 'xirr' | 'bmXirr'>> = members.flatMap((h) => (h.folioLines && !h.returnsAsLoaded ? [...h.folioLines] : [h]));
  const worth = (l: { cmv: Value<number> }): number => (l.cmv.kind === 'value' ? paisa(l.cmv.v) : 0);
  const all = lines.reduce((a, l) => a + Math.abs(worth(l)), 0);
  const average = (k: 'xirr' | 'bmXirr'): { v: Value<number>; c: number } | null => {
    let sum = 0; let held = 0;
    for (const l of lines) { const x = l[k]; const w = worth(l); if (x.kind === 'value' && w > 0) { sum += x.v * w; held += w; } }
    if (held === 0) return null;
    return { v: present(sum / held, 'pct', { sources: [...new Set(members.map((h) => h.sourceId))], method: AVERAGE_METHOD }, held < all ? { coverage: held / all } : undefined), c: held / all };
  };
  const x = f.kind === 'missing' ? average('xirr') : null;
  const y = b.kind === 'missing' ? average('bmXirr') : null;
  if (s.one && !x && !y) return out;
  /* with no transactions at all the two sides have one reason, the XIRR's */
  const pooled = !!flows && !s.one;
  const noFlows = pooled && members.every((h) => (flows.byHolding[h.id as string] ?? []).length === 0);
  const fWhy = pooled && f.kind === 'missing' ? f.reason : null;
  const bWhy = pooled && b.kind === 'missing' ? (noFlows ? fWhy : b.reason) : null;
  if (x) { out.fund = x.v; out.coverage = x.c; out.fundAverage = true; out.fundWhy = fWhy; out.one = false; }
  if (y) { out.bench = y.v; out.benchCoverage = y.c; out.benchAverage = true; out.benchWhy = bWhy; out.one = false; }
  /* a column whose unit waits for the analyst's answer (OD-3) has figures: its own reason, not "no holding has one" (a holding the
     transactions give no rate is no such case) */
  const waits = (k: 'xirr' | 'bmXirr'): MissingValue | null => {
    for (const h of members) { const m = h[k]; if (!h.returnsAsLoaded && m.kind === 'missing' && m.status === STATUS.INSUFFICIENT_EVIDENCE && worth(h) > 0) return missing(m.status, m.reason); }
    return null;
  };
  const xWaits = f.kind === 'missing' && !x ? waits('xirr') : null;
  const yWaits = b.kind === 'missing' && !y ? waits('bmXirr') : null;
  const none = (m: MissingValue, why: string | null, what: string): MissingValue => {
    const t = `no holding on it with a market value above zero has ${what}`;
    return why !== null ? missing(m.status, `${why}, and ${t}`) : missing(STATUS.NOT_AVAILABLE, flows ? t : `${t} in the ${opts.deck === true ? 'portfolio' : 'base'} file`);
  };
  const bm = opts.deck === true ? 'a benchmark XIRR' : 'a BMXIRR';
  if (xWaits || yWaits) { if (xWaits) out.fund = xWaits; if (yWaits) out.bench = yWaits; }
  if (f.kind === 'missing' && !x && !xWaits && b.kind === 'missing' && !y && !yWaits) out.fund = out.bench = none(f, fWhy, `an XIRR or ${bm}`);
  else if (f.kind === 'missing' && !x && !xWaits) out.fund = none(f, fWhy, 'an XIRR');
  else if (b.kind === 'missing' && !y && !yWaits) out.bench = none(b, bWhy, bm);
  return out;
}

/** CR-0036 (item 8): why a total taken over flows (the Fund IRR tree and its scope's headline, redeemed schemes included) prints no
 * XIRR on a side: the holdings it stands for have transactions for under 90% of their market value, as the client sheet's rows.
 * Null on a side whose share is enough, and on both when it stands for no present holding. */
export function sleeveCover(members: readonly Holding[], flows: HoldingFlowIndex): { fund: MissingValue | null; bench: MissingValue | null } {
  if (members.length === 0) return { fund: null, bench: null };
  const s = sleeveXirr(members, flows, { evenOne: true });
  const gap = (v: Value<number>, c: number | null): MissingValue | null => (v.kind === 'missing' && (c === null || c < SLEEVE_MIN_COVERAGE) ? v : null);
  return { fund: gap(s.fund, s.coverage), bench: gap(s.bench, s.benchCoverage) };
}
