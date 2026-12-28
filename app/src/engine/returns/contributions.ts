// Contributors and laggards (milestone M3a, NB-M3a; parity row E-29; contract I-31 Contributions; KI-006). A port of
// the legacy contribLag (index.html, 07_engine.js:2092):
//   - one line per instrument (the legacy grouped by holding name): its market value summed, its XIRR that of its one
//     holding, or the pooled XIRR of its holdings' transactions (the sleeve rule), else none (CR-0036: never an average);
//   - allocation = the line's market value over the scope's total market value (every holding of the scope, including
//     those without an XIRR, as the legacy totalCMV), contribution = allocation % x XIRR / 100, in percentage points:
//     an approximation, not an attribution (R-AN-10: the method is labelled);
//   - a holding without an XIRR, or without a positive market value, is left out of the lines and counted in the
//     coverage, never counted as 0% (KI-006);
//   - the legacy order and ties: contributors are the top five by contribution, then allocation, then market value;
//     drags every negative line, most negative first;
//   - laggards (CR-0036, item 6 of the owner's brief of 26 Dec 2026): the five lines furthest behind their benchmark, by XIRR
//     less benchmark XIRR, or where a line lacks either by its 3Y, else 1Y, return less its category benchmark's in the
//     Performance table; never by contribution; liquid and overnight funds are not ranked, nor index funds and ETFs (D312).
// One correction (E-29, "the all-negative guard"): when no line contributes positively, no line is called a
// contributor.
// W-144b (the Moderator's decisions D147 (2) and D149 under the owner's delegation of 10 Dec 2026): at a scope total of
// exactly 0 or below zero a share of it means nothing, so every line's allocation and contribution are NOT APPLICABLE
// (pctOf's reasons), no line is a contributor, laggard or drag, and `base` says which; the XIRRs and the coverage stay.
// Pure: no globals.

import type { Contributions, ContributionRow, LaggardRow, ReturnsCoverage } from '../../model/returns.ts';
import type { FolioLine } from '../../model/holding.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { rowsXirr, type RowsKind, type RowsOn } from './rows-xirr.ts';
import { moneyTotal } from '../aggregate/sum.ts';

export const TOP_N = 5;

/** One holding of the scope, with its market value (Crore) and its XIRR (percent number), either possibly missing. */
export type ContributionInput = {
  holdingId: HoldingId;
  /** The line the holding belongs to (one instrument): holdings with the same key are one line. */
  lineKey: string;
  label: string;
  cmvCr: Value<number>;
  xirrPct: Value<number>;
  /** CR-0036: the rate of the holding's contribution where its merged folios state no one XIRR (Holding.contributionRate). */
  ratePct?: Value<number>;
  bmXirrPct?: Value<number>;
  /** CR-0056: the base-file rows of the holding (itself when it is one row), and what its XIRR is when it is computed from them. */
  rows?: readonly FolioLine[];
  rowsKind?: RowsKind | null;
  /** The Performance table's 3Y (else 1Y) return less its category benchmark's (FundRow.excess). */
  excess?: { pct: number; tenor: '3Y' | '1Y' } | null;
  /** A liquid or overnight fund. */
  parked?: boolean;
  /** D312: an index fund or ETF, never a laggard for trailing its index. */
  indexFund?: boolean;
  /** CR-0044: it is a fund of funds that holds index funds or ETFs (then `indexFund` too). */
  indexFof?: boolean;
};

/** The pooled XIRR and benchmark XIRR of several holdings (engine/returns/sleeve-xirr.ts). */
export type PoolHook = (ids: readonly HoldingId[]) => { fund: Value<number>; bench: Value<number> };

/** CR-0036: liquid and overnight funds park money; they are not judged against a benchmark. */
export const isParked = (category: string | null, name: string): boolean => /\b(liquid|overnight)\b/i.test(`${category ?? ''} ${name}`);

type Line = { key: string; label: string; holdingIds: HoldingId[]; cmv: number; wx: number; alloc: number; contrib: number };
type Ranked = { key: string; label: string; ins: ContributionInput[]; cmv: number };

export function computeContributions(inputs: readonly ContributionInput[], sources: readonly string[] = [], pool?: PoolHook, rowsOn: RowsOn = { day: null, file: false, short: null }): Contributions {
  const prov = (method: string) => ({ sources: [...sources], method });
  let total = 0;
  const parts: number[] = [];
  for (const h of inputs) if (h.cmvCr.kind === 'value') { total += h.cmvCr.v; parts.push(h.cmvCr.v); }
  // W-153 (the Moderator's decisions D149 (2) and D154 (1) under the owner's delegation of 10 Dec 2026): a total that is
  // zero to the paisa is exactly 0, so `base` is 'zero' for a rounding residue of either sign.
  total = moneyTotal(total, parts);
  const lines = new Map<string, Line>();
  let includedHoldings = 0;
  let coveredCmv = 0;
  const all = new Map<string, Ranked>();
  for (const h of inputs) {
    if (h.cmvCr.kind !== 'value' || !(h.cmvCr.v > 0)) continue;
    const a = all.get(h.lineKey) ?? { key: h.lineKey, label: h.label, ins: [], cmv: 0 };
    a.ins.push(h); a.cmv += h.cmvCr.v;
    all.set(h.lineKey, a);
    const rate = h.xirrPct.kind === 'value' ? h.xirrPct : h.ratePct;
    if (rate?.kind !== 'value') continue;
    includedHoldings++;
    coveredCmv += h.cmvCr.v;
    const l = lines.get(h.lineKey) ?? { key: h.lineKey, label: h.label, holdingIds: [], cmv: 0, wx: 0, alloc: 0, contrib: 0 };
    l.holdingIds.push(h.holdingId);
    l.cmv += h.cmvCr.v;
    l.wx += rate.v * h.cmvCr.v;
    lines.set(h.lineKey, l);
  }
  const base: Contributions['base'] = total > 0 ? 'positive' : total === 0 ? 'zero' : 'negative';
  const arr = [...lines.values()].map((l) => {
    const alloc = total ? (l.cmv / total) * 100 : 0;
    return { ...l, alloc, contrib: (alloc * (l.wx / l.cmv)) / 100 };
  });
  const desc = arr.slice().sort((a, b) => (b.contrib - a.contrib) || (b.alloc - a.alloc) || (b.cmv - a.cmv));
  const ranked = base === 'positive';
  const allNegative = ranked && !arr.some((x) => x.contrib > 0);
  const contributors = !ranked || allNegative ? [] : desc.slice(0, TOP_N).map((x) => x.key);
  const drags = !ranked ? [] : arr.filter((x) => x.contrib < 0).sort((a, b) => a.contrib - b.contrib).map((x) => x.key);
  const noShare = base === 'zero' ? 'the total market value is 0' : 'the total market value is below zero';

  /* a line's own XIRR: its one holding's, the pooled one of several, or the rate all of them state; else none */
  const returnsOf = (ins: readonly ContributionInput[]): { fund: Value<number>; bench: Value<number> } => {
    const none = (what: string): Value<number> => missing(STATUS.NOT_AVAILABLE, `the holdings of this line have different ${what} and no transactions to pool`);
    const one = (pick: (h: ContributionInput) => Value<number> | undefined, what: string): Value<number> => {
      const v0 = pick(ins[0]!) ?? missing(STATUS.NOT_AVAILABLE, `no ${what}`);
      if (ins.length === 1) return v0;
      const vs = ins.map(pick);
      return v0.kind === 'value' && vs.every((v) => v?.kind === 'value' && Math.abs(v.v - v0.v) <= 1e-6) ? v0 : none(what);
    };
    const own = { fund: one((h) => h.xirrPct, 'XIRRs'), bench: one((h) => h.bmXirrPct, 'benchmark XIRRs') };
    if (ins.length === 1 || !pool) return own;
    const p = pool(ins.map((h) => h.holdingId));
    return { fund: p.fund.kind === 'value' ? p.fund : own.fund, bench: p.bench.kind === 'value' ? p.bench : own.bench };
  };
  /* CR-0056: with no transactions, a line of several holdings takes the one XIRR of all their base-file rows (rows-xirr.ts) */
  const lineReturns = new Map([...all.values()].map((a): [string, { fund: Value<number>; bench: Value<number>; kind: RowsKind | null }] => {
    const r = returnsOf(a.ins);
    if (a.ins.length === 1) return [a.key, { ...r, kind: a.ins[0]!.rowsKind ?? null }];
    const own = pool || (r.fund.kind === 'value' && r.bench.kind === 'value') || !a.ins.every((h) => h.rows) ? null : rowsXirr(a.ins.flatMap((h) => h.rows!), rowsOn, sources);
    return [a.key, own ? { fund: own.xirr, bench: own.bmXirr, kind: r.fund.kind === 'value' ? null : own.kind } : { ...r, kind: null }];
  }));
  const allocationOf = (alloc: number): Value<number> => (ranked
    ? present(alloc, 'pct', prov('market value over the scope\'s total market value'))
    : missing(STATUS.NOT_APPLICABLE, noShare, prov('market value over the scope\'s total market value')));
  /* CR-0056: the live page's fundText: the different figures as printed, up to three, else the lowest and the highest */
  const textOf = (a: Ranked): { xirrText?: string; rowsKind?: RowsKind } => {
    const line = lineReturns.get(a.key)!;
    if (line.kind) return { rowsKind: line.kind };
    if (pool || line.fund.kind === 'value') return {};
    const all = a.ins.flatMap((h) => (h.xirrPct.kind !== 'value' && (h.rows ?? []).length > 1 ? h.rows!.map((l) => l.xirr) : [h.xirrPct]));
    const got = all.flatMap((v) => (v.kind === 'value' ? [v.v] : []));
    if (got.length === 0) return {};
    const pct = (v: number): string => `${v.toFixed(2)}%`;
    const each = [...new Set(got.map(pct))];
    const text = each.length > 3 ? `${pct(Math.min(...got))} to ${pct(Math.max(...got))}` : each.join(' / ');
    return { xirrText: got.length < all.length ? `${text} (${got.length} of ${all.length} rows)` : text };
  };
  let notRanked = 0;
  let parked = 0;
  let indexFunds = 0;
  let indexFofs = 0;
  const behind: Array<LaggardRow & { gap: number; mv: number }> = [];
  for (const a of ranked ? all.values() : []) {
    if (a.ins.some((h) => h.parked)) { parked++; continue; }
    if (a.ins.some((h) => h.indexFund)) { indexFunds++; if (a.ins.some((h) => h.indexFof)) indexFofs++; continue; }
    const r = lineReturns.get(a.key)!;
    const ex = a.ins.find((h) => h.excess)?.excess ?? null;
    const x = r.fund.kind === 'value' && r.bench.kind === 'value' ? { gap: r.fund.v - r.bench.v, basis: 'xirr' as const } : ex ? { gap: ex.pct, basis: ex.tenor } : null;
    if (!x) { notRanked++; continue; }
    if (!(Number(x.gap.toFixed(2)) < 0)) continue;
    behind.push({ key: a.key, label: a.label, holdingIds: a.ins.map((h) => h.holdingId), cmv: present(a.cmv, 'cr', prov('sum of the holdings\' market value')),
      allocationPct: allocationOf((a.cmv / total) * 100), xirr: r.fund, ...textOf(a), basis: x.basis, gap: x.gap, mv: a.cmv,
      againstPp: present(x.gap, 'pp', prov(x.basis === 'xirr' ? 'XIRR less benchmark XIRR' : `${x.basis} return less the category benchmark's ${x.basis} return (Performance table)`)) });
  }
  const laggards: LaggardRow[] = behind.sort((a, b) => (a.gap - b.gap) || (b.mv - a.mv)).slice(0, TOP_N).map(({ gap: _g, mv: _m, ...row }) => row);

  const rows: ContributionRow[] = desc.map((l) => ({
    key: l.key,
    label: l.label,
    holdingIds: l.holdingIds,
    cmv: present(l.cmv, 'cr', prov('sum of the holdings\' market value')),
    allocationPct: allocationOf(l.alloc),
    xirr: lineReturns.get(l.key)!.fund,
    ...textOf(all.get(l.key)!),
    contributionPp: ranked
      ? present(l.contrib, 'pp', prov('allocation x XIRR (an approximation, not an attribution)'))
      : missing(STATUS.NOT_APPLICABLE, noShare, prov('allocation x XIRR (an approximation, not an attribution)')),
  }));
  const coverage: ReturnsCoverage = {
    share: total > 0 ? Math.min(1, coveredCmv / total) : 0,
    basis: 'cmv',
    included: includedHoldings,
    excluded: inputs.length - includedHoldings,
  };
  return { method: 'allocation-x-xirr', rows, contributors, laggards, notRanked, parked, indexFunds, ...(indexFofs > 0 ? { indexFofs } : {}), drags, allNegative, base, coverage };
}
