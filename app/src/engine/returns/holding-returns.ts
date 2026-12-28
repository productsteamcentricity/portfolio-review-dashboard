// Each holding's XIRR and BMXIRR (W-186; the Moderator's decision D213, which replaces D206; KI-100; the live page's
// 07_engine.js "a holding that resolves to IRR transactions shows their XIRR / BMXIRR, and a blank (footnoted) when they
// give no rate"). The ONE place that decides which figure a holding carries; every reader reads holding.xirr / bmXirr:
//   - a holding joined by the guarded join (scope.ts matcherJoin, unchanged) to instruments of the IRR file takes the
//     XIRR of those instruments' fund flows and the XIRR of their benchmark flows, over the family's flows (the base-file
//     clients', OD-4), as the holding's own flows in scope.ts; a side that gives no rate is missing with its reason,
//     never the base file's figure in its place;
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
import type { HoldingFlowIndex } from './sleeve-xirr.ts';
import { STATUS } from '../../model/status.ts';
import { keyOf, normaliseLabel } from '../ids.ts';
import { missing } from '../value.ts';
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

const flowsOf = (ts: readonly Transaction[]): CashFlow[] => ts.map((t) => ({ day: t.day, amount: t.amountRupees }));
const instrumentKey = (clientId: ClientId | null, name: string | null): string => keyOf([clientId, normaliseLabel(name)]);

/** The fund XIRR of a joined holding's own flows (also scope.ts's contributions, so both read one rule). */
export function holdingFundXirr(fund: readonly Transaction[], sourceId: SourceFileId): Value<number> {
  return xirr(flowsOf(fund), HOLDING_FUND_METHOD, [sourceId]).xirr;
}

/** The benchmark XIRR of a joined holding's own benchmark flows; missing with its reason when there is none. */
export function holdingBenchXirr(bench: readonly Transaction[], sourceId: SourceFileId): Value<number> {
  return bench.length === 0 ? missing(STATUS.NOT_AVAILABLE, NO_BENCH_FLOWS) : xirr(flowsOf(bench), HOLDING_BENCH_METHOD, [sourceId]).xirr;
}

/**
 * The fund and benchmark flows of each joined holding: the flows of every IRR instrument (client and instrument name)
 * the join gives it, over the base-file clients' flows (OD-4). A holding the join gives nothing is not in the map.
 */
export function holdingFlowsOf(holdings: readonly Holding[], irr: IrrFileImport, join: HoldingJoin = matcherJoin(holdings, irr.fund)): Map<HoldingId, { fund: Transaction[]; bench: Transaction[] }> {
  const baseClients = new Set(holdings.map((h) => h.clientId).filter((x): x is ClientId => x !== null));
  const fundBy = new Map<string, Transaction[]>();
  for (const t of irr.fund) {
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
  const out = new Map<HoldingId, { fund: Transaction[]; bench: Transaction[] }>();
  for (const [k, ts] of fundBy) {
    for (const id of join(ts[0]!.clientId, ts[0]!.instrumentName)) {
      const e = out.get(id) ?? { fund: [], bench: [] };
      e.fund.push(...ts);
      e.bench.push(...(benchBy.get(k) ?? []));
      out.set(id, e);
    }
  }
  return out;
}

/**
 * CR-0028: the same join as holdingFlowsOf, kept by instrument so a row of several holdings pools each instrument's flows
 * once (engine/returns/sleeve-xirr.ts): each joined holding's instrument keys, and every joined instrument's fund and
 * benchmark flows. A holding the join gives nothing is not in `byHolding`.
 */
export function holdingFlowIndexOf(holdings: readonly Holding[], irr: IrrFileImport, join: HoldingJoin = matcherJoin(holdings, irr.fund)): HoldingFlowIndex {
  const baseClients = new Set(holdings.map((h) => h.clientId).filter((x): x is ClientId => x !== null));
  const fundBy = new Map<string, Transaction[]>();
  for (const t of irr.fund) {
    if (!baseClients.has(t.clientId)) continue;
    const k = instrumentKey(t.clientId, t.instrumentName);
    const l = fundBy.get(k);
    if (l) l.push(t); else fundBy.set(k, [t]);
  }
  const benchBy = new Map<string, CashFlow[]>();
  for (const t of irr.bench) {
    const k = instrumentKey(t.clientId, t.instrumentName);
    const l = benchBy.get(k);
    if (l) l.push({ day: t.day, amount: t.amountRupees }); else benchBy.set(k, [{ day: t.day, amount: t.amountRupees }]);
  }
  const byHolding: Record<string, string[]> = {};
  const fund: Record<string, CashFlow[]> = {};
  const bench: Record<string, CashFlow[]> = {};
  for (const [k, ts] of fundBy) {
    const ids = join(ts[0]!.clientId, ts[0]!.instrumentName);
    if (ids.length === 0) continue;
    fund[k] = flowsOf(ts);
    const b = benchBy.get(k);
    if (b) bench[k] = b;
    for (const id of ids) (byHolding[id as string] ??= []).push(k);
  }
  return { byHolding, fund, bench };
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
export function holdingReturnsOf(holdings: readonly Holding[], irr: IrrFileImport | null): Map<HoldingId, HoldingReturns> {
  const out = new Map<HoldingId, HoldingReturns>();
  if (!irr || irr.fund.length === 0) return out;
  for (const [id, f] of holdingFlowsOf(holdings, irr)) {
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
  const decided = holdingReturnsOf(loaded, irr);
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
