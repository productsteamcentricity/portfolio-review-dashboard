// Gross, hedged and net equity of one holding: the one source of the equity screen's effective equity (equity.ts) and of the
// scope allocation (figures.ts). Pure.
//
// The owner's ruling of 3 Dec 2026 on arbitrage schemes: "take net equity as 0 when it is negative and whatever the number is
// when it is positive". An arbitrage scheme whose short legs are larger than the shares it holds has its net equity floored
// at 0. The amount the floor adds is taken off the scheme's debt and cash in the allocation, so the scheme still adds up to
// its value: that offset is NOT part of the owner's ruling, it is a DEFAULT AWAITING THE OWNER (W-29). The figure before the
// floor is kept beside it. A scheme that is not arbitrage is never floored: its net equity
// below 0 is kept and flagged (`belowZero`).

import type { Item } from './block.ts';
import { exposureOf } from './block.ts';
import { isHedgedScheme } from './hybrid.ts';

/** The floor of an arbitrage scheme's net equity, percent of the holding (the owner's ruling of 3 Dec 2026). */
export const ARBITRAGE_NET_FLOOR_PCT = 0;

/**
 * Which schemes the floor applies to. The owner named eight funds; applying the ruling to every scheme the arbitrage flag
 * calls arbitrage (hybrid.ts isHedgedScheme: by category, own name or the analytics record's name) is the Moderator's
 * DEFAULT AWAITING THE OWNER.
 */
export const isFlooredScheme = (x: Item): boolean => isHedgedScheme(x.h.categoryLabel, x.h.instrumentName, x.lt.sourceKey ?? '');

/** One holding's equity, Crore. */
export type HoldingNet = {
  /** Look-through equity, gross (the shares held; an equity scheme whole). */
  gross: number;
  /** Short futures and sold options the vendor's rows list (0 or below); 0 when the record takes its hedge from the flag. */
  shortFutures: number;
  soldOptions: number;
  /** The equity of a scheme the arbitrage flag hedges, no legs listed (0 or above). */
  flagHedged: number;
  /** gross + shortFutures + soldOptions - flagHedged: net equity before the floor. */
  netUnfloored: number;
  /** Net equity after the floor; equal to `netUnfloored` for any scheme that is not arbitrage or not below the floor. */
  net: number;
  /** net - netUnfloored, 0 or above: what the floor added, taken off the holding's debt and cash in the allocation (that
   * offset is a default awaiting the owner, not the ruling). */
  floor: number;
  /** Net equity below 0 after the floor: the one definition of "net below zero" (a scheme that is not arbitrage whose legs are
   * larger than its shares). */
  belowZero: boolean;
};

export function holdingNet(x: Item): HoldingNet {
  const gross = exposureOf(x, 'equity');
  const e = x.lt.equity;
  const s = x.lt.sleeveSum;
  const rows = e?.hedgedFrom === 'rows' && s !== null && s.rule === 'vendor-rows';
  const shortFutures = rows ? ((s.shortFuturesPct ?? 0) / 100) * x.cmv : 0;
  const soldOptions = rows ? ((s.shortOptionsPct ?? 0) / 100) * x.cmv : 0;
  const flagHedged = e?.hedgedFrom === 'flag' && gross > 0 ? (e.hedgedPct / 100) * gross : 0;
  const netUnfloored = gross + shortFutures + soldOptions - flagHedged;
  const floorCr = (ARBITRAGE_NET_FLOOR_PCT / 100) * x.cmv;
  const net = netUnfloored < floorCr && gross > 0 && isFlooredScheme(x) ? floorCr : netUnfloored;
  return { gross, shortFutures, soldOptions, flagHedged, netUnfloored, net, floor: net - netUnfloored, belowZero: net < 0 };
}
