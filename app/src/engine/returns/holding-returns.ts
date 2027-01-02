// Each holding's XIRR and BMXIRR (W-186; the Moderator's decision D213, which replaces D206; KI-100; the live page's
// 07_engine.js "a holding that resolves to IRR transactions shows their XIRR / BMXIRR, and a blank (footnoted) when they
// give no rate"). The ONE place that decides which figure a holding carries; every reader reads holding.xirr / bmXirr:
//   - a holding joined by the guarded join (scope.ts matcherJoin, unchanged) to instruments of the IRR file takes the
//     XIRR of those instruments' fund flows and the XIRR of their benchmark flows, over the family's flows (the base-file
//     clients', OD-4), as the holding's own flows in scope.ts; a side that gives no rate is missing with its reason,
//     never the base file's figure in its place. CR-0080: a fund that one client holds through several distributors: each holding
//     the flows of its own, where own-distributor.ts says so, else all of the fund's;
//   - a holding not joined, or no IRR file: the base file's figures, as loaded; one whose merged rows state different XIRRs takes
//     the XIRR computed from those rows (rows-xirr.ts, CR-0056), else it has none and is listed row by row.
// applyHoldingReturns writes the decision into a review's holdings and keeps the base file's figures in
// `returnsAsLoaded`; it always starts from the figures as loaded, so the order of loading never matters (a base file,
// then an IRR file, the IRR file removed, a new base file, an undo) and applying twice changes nothing. Pure.

import type { FolioLine, Holding } from '../../model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../model/ids.ts';
import type { CashFlow } from '../../model/returns.ts';
import type { IrrFileImport, Transaction } from '../../model/transactions.ts';
import type { Value } from '../../model/value.ts';
import type { HoldingJoin } from './irr-tree.ts';
import type { HoldingFlowIndex, OutsideFlows } from './sleeve-xirr.ts';
import { STATUS } from '../../model/status.ts';
import { keyOf, normaliseLabel } from '../ids.ts';
import { missing } from '../value.ts';
import { partsByDistributor, type DistributorPart } from './own-distributor.ts';
import { rowsXirr, type RowsKind, type RowsOn } from './rows-xirr.ts';
import { matcherJoin } from './scope.ts';
import { xirr } from './xirr.ts';

/** Where a holding's XIRR and BMXIRR come from. */
export type HoldingReturnsSource = 'irr-file' | 'base-file';

export type HoldingReturns = { source: HoldingReturnsSource; xirr: Value<number>; bmXirr: Value<number> };

export const HOLDING_FUND_METHOD = "transaction XIRR of the holding's instrument (IRR file)";
export const HOLDING_BENCH_METHOD = "benchmark XIRR of the holding's instrument (IRR file)";
/** The reason of a joined holding's BMXIRR when its instruments have no benchmark flow. */
export const NO_BENCH_FLOWS = "there are no benchmark flows for this holding's instrument";

const RUPEES_PER_CRORE = 1e7;
const flowsOf = (ts: readonly Transaction[]): CashFlow[] => ts.map((t) => ({ day: t.day, amount: t.amountRupees }));
const instrumentKey = (clientId: ClientId | null, name: string | null): string => keyOf([clientId, normaliseLabel(name)]);
/** The key of an instrument's flows under one distributor (own-distributor.ts distributorKey). */
export const partKey = (instrument: string, distributor: string): string => keyOf([instrument, distributor]);

/** The fund XIRR of a joined holding's own flows (also scope.ts's contributions, so both read one rule). */
export function holdingFundXirr(fund: readonly Transaction[], sourceId: SourceFileId): Value<number> {
  return xirr(flowsOf(fund), HOLDING_FUND_METHOD, [sourceId]).xirr;
}

/** The benchmark XIRR of a joined holding's own benchmark flows; missing with its reason when there is none. */
export function holdingBenchXirr(bench: readonly Transaction[], sourceId: SourceFileId): Value<number> {
  return bench.length === 0 ? missing(STATUS.NOT_AVAILABLE, NO_BENCH_FLOWS) : xirr(flowsOf(bench), HOLDING_BENCH_METHOD, [sourceId]).xirr;
}

/** An instrument of the IRR file (client and instrument name) that the join gives to holdings, over the base-file clients' flows (OD-4): its flows, and
 *  those by distributor where each of its holdings takes its own (CR-0080; null: they share the instrument's). */
export type JoinedInstrument = { key: string; held: Holding[]; fund: Transaction[]; bench: Transaction[]; parts: DistributorPart[] | null };

/** `baseDay`: the day the base file is valued on (rowsOnOf), for the rule that shares a fund out by distributor. An instrument the join gives to no
 *  holding is in the list with none (CR-0087). */
export function joinedInstruments(holdings: readonly Holding[], irr: IrrFileImport, join: HoldingJoin, baseDay: number | null): JoinedInstrument[] {
  const at = new Map(holdings.map((h) => [h.id, h]));
  const baseClients = new Set(holdings.map((h) => h.clientId).filter((x): x is ClientId => x !== null));
  const fundBy = new Map<string, Transaction[]>();
  let last: number | null = null; // the day the IRR file is valued on: its last fund flow's
  for (const t of irr.fund) {
    if (last === null || t.day > last) last = t.day;
    if (!baseClients.has(t.clientId)) continue;
    const k = instrumentKey(t.clientId, t.instrumentName);
    const l = fundBy.get(k);
    if (l) l.push(t); else fundBy.set(k, [t]);
  }
  const benchBy = new Map<string, Transaction[]>();
  for (const t of irr.bench) {
    const k = instrumentKey(t.clientId, t.instrumentName);
    const l = benchBy.get(k);
    if (l) l.push(t); else benchBy.set(k, [t]);
  }
  const out: JoinedInstrument[] = [];
  for (const [key, fund] of fundBy) {
    const held = join(fund[0]!.clientId, fund[0]!.instrumentName).map((id) => at.get(id)).filter((h): h is Holding => h !== undefined);
    const bench = benchBy.get(key) ?? [];
    out.push({ key, held, fund, bench, parts: held.length === 0 ? null : partsByDistributor(held, fund, bench, { base: baseDay, irr: last }) });
  }
  return out;
}

/**
 * The fund and benchmark flows of each joined holding: the flows of every IRR instrument (client and instrument name)
 * the join gives it, over the base-file clients' flows (OD-4), or its own distributor's of them (CR-0080). A holding the join
 * gives nothing is not in the map.
 */
export function holdingFlowsOf(holdings: readonly Holding[], irr: IrrFileImport, join: HoldingJoin = matcherJoin(holdings, irr.fund), baseDay: number | null = null): Map<HoldingId, { fund: Transaction[]; bench: Transaction[] }> {
  return flowsByHolding(joinedInstruments(holdings, irr, join, baseDay));
}

export function flowsByHolding(joined: readonly JoinedInstrument[]): Map<HoldingId, { fund: Transaction[]; bench: Transaction[] }> {
  const out = new Map<HoldingId, { fund: Transaction[]; bench: Transaction[] }>();
  for (const x of joined) {
    for (const h of x.held) {
      const own = x.parts?.find((p) => p.holdingId === h.id) ?? x;
      const e = out.get(h.id) ?? { fund: [], bench: [] };
      e.fund.push(...own.fund);
      e.bench.push(...own.bench);
      out.set(h.id, e);
    }
  }
  return out;
}

/**
 * CR-0028: the same join as holdingFlowsOf, kept by instrument so a row of several holdings pools each instrument's flows
 * once (engine/returns/sleeve-xirr.ts): each joined holding's instrument keys, and every joined instrument's fund and
 * benchmark flows. CR-0080: a holding with its own distributor's flows has that part's key, and `wholeOf` the instrument's.
 * A holding the join gives nothing is not in `byHolding`.
 */
export function holdingFlowIndexOf(holdings: readonly Holding[], irr: IrrFileImport, join: HoldingJoin = matcherJoin(holdings, irr.fund), baseDay: number | null = null): HoldingFlowIndex {
  const byHolding: Record<string, string[]> = {};
  const fund: Record<string, CashFlow[]> = {};
  const bench: Record<string, CashFlow[]> = {};
  const wholeOf: Record<string, string> = {};
  const outside: Record<string, OutsideFlows> = {};
  const leave = (kind: keyof OutsideFlows, ts: readonly Transaction[]): void => {
    const o = (outside[ts[0]!.clientId as string] ??= { instruments: { n: 0, in: 0, out: 0 }, distributors: { n: 0, in: 0, out: 0 } })[kind];
    o.n += 1;
    for (const t of ts) if (t.amountRupees < 0) o.in -= t.amountRupees / RUPEES_PER_CRORE; else o.out += t.amountRupees / RUPEES_PER_CRORE;
  };
  const put = (key: string, x: { fund: readonly Transaction[]; bench: readonly Transaction[] }): void => {
    fund[key] = flowsOf(x.fund);
    if (x.bench.length > 0) bench[key] = flowsOf(x.bench);
  };
  for (const x of joinedInstruments(holdings, irr, join, baseDay)) {
    if (x.held.length === 0) { leave('instruments', x.fund); continue; }
    put(x.key, x);
    for (const p of x.parts ?? []) if (p.holdingId === null) leave('distributors', p.fund);
    for (const p of x.parts ?? []) { put(partKey(x.key, p.key), p); wholeOf[partKey(x.key, p.key)] = x.key; }
    for (const h of x.held) {
      const own = x.parts?.find((p) => p.holdingId === h.id);
      (byHolding[h.id as string] ??= []).push(own ? partKey(x.key, own.key) : x.key);
    }
  }
  return { byHolding, fund, bench, ...(Object.keys(wholeOf).length > 0 ? { wholeOf } : {}), ...(Object.keys(outside).length > 0 ? { outside } : {}) };
}

/** The base file's figures of a holding, as loaded (whatever applyHoldingReturns wrote). */
export function asLoadedReturns(h: Holding): { xirr: Value<number>; bmXirr: Value<number> } {
  return h.returnsAsLoaded ?? { xirr: h.xirr, bmXirr: h.bmXirr };
}

/** Where the figures a holding carries come from. */
export const holdingReturnsSource = (h: Holding): HoldingReturnsSource => (h.returnsAsLoaded ? 'irr-file' : 'base-file');

/** CR-0056: the base-file rows a holding is read by where its XIRR is printed or judged: its own rows when they state different
 * XIRRs and neither transactions nor the rows themselves give the holding one; else the holding itself. */
export const printedLinesOf = (h: Holding): readonly FolioLine[] => (h.folioLines && !h.returnsAsLoaded && !h.fromRows ? h.folioLines : [h]);

/** CR-0056: the date a figure computed from the base file's rows runs to: the file's own (`rowsOn`: its Valuation Date, else the day
 * its rows imply), else the review's as-on date. */
export const rowsOnOf = (review: { rowsOn?: number; rowsShort?: RowsKind; asOn?: Value<number> }): RowsOn => ({
  day: review.rowsOn ?? (review.asOn?.kind === 'value' ? review.asOn.v : null), file: review.rowsOn !== undefined, short: review.rowsShort ?? null,
});

/** The decision for every holding joined to transactions; a holding not in the map keeps the base file's figures. */
export function holdingReturnsOf(holdings: readonly Holding[], irr: IrrFileImport | null, baseDay: number | null = null): Map<HoldingId, HoldingReturns> {
  const out = new Map<HoldingId, HoldingReturns>();
  if (!irr || irr.fund.length === 0) return out;
  for (const [id, f] of holdingFlowsOf(holdings, irr, undefined, baseDay)) {
    out.set(id, { source: 'irr-file', xirr: holdingFundXirr(f.fund, irr.sourceId), bmXirr: holdingBenchXirr(f.bench, irr.sourceId) });
  }
  return out;
}

/**
 * The review with each holding's XIRR and BMXIRR decided (D213): the IRR file's for a joined holding, the base file's
 * otherwise (no IRR file: every holding's as loaded). The same object when nothing changes, so a memo on the review
 * holds; otherwise a new review whose holdings array is new and whose untouched holdings are the same objects.
 */
export function applyHoldingReturns<R extends { holdings: readonly Holding[]; rowsOn?: number; rowsShort?: RowsKind; asOn?: Value<number> }>(review: R, irr: IrrFileImport | null): R {
  const loaded = review.holdings.map((h) => {
    if (!h.returnsAsLoaded && !h.fromRows) return h;
    const { returnsAsLoaded, fromRows, ...rest } = h;
    const file = (returnsAsLoaded ?? fromRows)!;
    return { ...rest, xirr: file.xirr, bmXirr: file.bmXirr };
  });
  const on = rowsOnOf(review);
  const decided = holdingReturnsOf(loaded, irr, on.day);
  let changed = false;
  const holdings = loaded.map((h, i) => {
    const d = decided.get(h.id);
    const own = !d && h.folioLines ? rowsXirr(h.folioLines, on, [h.sourceId]) : null; // CR-0056
    const next = d ? { ...h, xirr: d.xirr, bmXirr: d.bmXirr, returnsAsLoaded: { xirr: h.xirr, bmXirr: h.bmXirr } }
      : own ? { ...h, xirr: own.xirr, bmXirr: own.bmXirr, fromRows: { xirr: h.xirr, bmXirr: h.bmXirr, kind: own.kind } } : h;
    const before = review.holdings[i]!;
    if (next === before || sameReturns(next, before)) return before;
    changed = true;
    return next;
  });
  return changed ? { ...review, holdings } : review;
}

function sameReturns(a: Holding, b: Holding): boolean {
  const s = (h: Holding): string => JSON.stringify([h.id, h.xirr, h.bmXirr, h.returnsAsLoaded ?? null, h.fromRows ?? null]);
  return s(a) === s(b);
}
