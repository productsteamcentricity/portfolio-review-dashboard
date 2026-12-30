// What the equity and the debt block share: exposure, coverage, contributors and exclusions (parity row E-39; contract
// I-33 LookthroughBlock). Pure.

import type { Holding } from '../../model/holding.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { EquityLookthrough, HoldingLookthrough, LookthroughBlock, LookthroughLine, LookthroughProvider, LookthroughSleeve, RatingGroupId, ScopeLookthrough } from '../../model/lookthrough.ts';
import type { Provenance, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { sourcesOf } from '../aggregate/totals.ts';
import { exclusionReason } from './provider.ts';

/** A holding with its look-through and its market value (a present number: only included holdings come here). */
export type Item = { h: Holding; lt: HoldingLookthrough; cmv: number };

/** The scope's included holdings with their look-through, in review order. */
export function itemsOf(holdings: readonly Holding[], byId: ReadonlyMap<HoldingId, HoldingLookthrough>): Item[] {
  const out: Item[] = [];
  for (const h of holdings) {
    const lt = byId.get(h.id);
    if (!lt) throw new Error('a holding of the scope has no look-through record');
    out.push({ h, lt, cmv: h.cmv.kind === 'value' ? h.cmv.v : 0 });
  }
  return out;
}

const BLOCK_OF: Readonly<Record<LookthroughProvider, string | null>> = {
  'equity-vendor': 'EQUITY_ANALYTICS', 'hybrid-vendor': 'HYBRID_ANALYTICS', 'debt-vendor': 'DEBT_ANALYTICS', 'direct-equity': 'STOCK_INFO',
  'soa-upload': 'uploaded statement', 'bonds-upload': 'uploaded bonds', fof: null, 'index-proxy': null, none: null,
};

/** A holding's exposure to a sleeve, Crore; 0 when it adds none. */
export function exposureOf(x: Item, sleeve: LookthroughSleeve): number {
  const s = x.lt[sleeve];
  return s ? (s.weightPct / 100) * x.cmv : 0;
}

export type BlockBase = LookthroughBlock & {
  /** The exposure as a number; 0 when there is none. */
  total: number;
  /** The holdings that added exposure, in review order. */
  members: Item[];
  prov: Provenance;
};

export function blockOf(items: readonly Item[], sleeve: LookthroughSleeve): BlockBase {
  const members = items.filter((x) => exposureOf(x, sleeve) > 0);
  const eligible = items.filter((x) => x.lt.expected.includes(sleeve));
  const blocks = [...new Set(members.map((x) => BLOCK_OF[x.lt.provider]).filter((b): b is string => b !== null))];
  const prov: Provenance = {
    sources: [...sourcesOf(eligible.map((x) => x.h)), ...blocks],
    method: `engine: ${sleeve} look-through, market value times the sleeve's weight in each holding`,
  };
  let total = 0;
  for (const x of members) total += exposureOf(x, sleeve);
  const sum = (xs: readonly Item[]): number => xs.reduce((s, x) => s + x.cmv, 0);
  /* A holding explained in part (a fund of funds, M12) covers that part of its value; unknown covers nothing. */
  const covered = members.reduce((s, x) => s + (x.lt.resolvedPct.kind === 'value' ? (x.lt.resolvedPct.v / 100) * x.cmv : 0), 0);
  /* A holding of zero or negative value is listed as excluded. A negative value cannot be a share of the market value, so
     the coverage is then by number of holdings (the rule of engine/aggregate/totals.ts). */
  const eligibleCr = sum(eligible.filter((x) => x.cmv > 0));
  const negative = eligible.some((x) => x.cmv < 0);
  const share: Value<number> = eligible.length > 0 && (negative || eligibleCr > 0)
    ? present(negative ? members.length / eligible.length : Math.min(1, covered / eligibleCr), 'ratio', { ...prov, method: negative
      ? `engine: holdings with ${sleeve} look-through over the holdings that belong to the sleeve, by number (one has a negative value)`
      : `engine: market value with ${sleeve} look-through over the market value of the holdings that belong to the sleeve` })
    : missing(STATUS.NOT_APPLICABLE, `no holding of the scope belongs to the ${sleeve} look-through`, prov);
  const exposure: Value<number> = total > 0 ? present(total, 'cr', prov)
    : eligible.length === 0
      ? missing(STATUS.NOT_APPLICABLE, `no holding of the scope belongs to the ${sleeve} look-through`, prov)
      : missing(STATUS.NOT_AVAILABLE, `no holding of the scope has ${sleeve} look-through data`, prov);
  return {
    exposure, total, members, prov,
    coverage: { by: negative ? 'holdings' : 'market-value', share, coveredCr: present(covered, 'cr', prov), eligibleCr: present(eligibleCr, 'cr', prov), included: members.length, excluded: eligible.length - members.length },
    contributors: members.map((x) => ({ x, cr: exposureOf(x, sleeve) })).sort((a, b) => b.cr - a.cr).map(({ x, cr }) => ({
      holdingId: x.h.id, provider: x.lt.provider, sourceKey: x.lt.sourceKey, asOn: x.lt.asOn,
      cr: present(cr, 'cr', prov), pct: present((cr / total) * 100, 'pct', prov),
    })),
    exclusions: items.flatMap((x) => x.lt.exclusions.filter((e) => e.sleeve === sleeve).map((e) => ({ x, e })))
      .sort((a, b) => b.x.cmv - a.x.cmv)
      .map(({ x, e }) => ({ holdingId: x.h.id, code: e.code, reason: exclusionReason(e.code, e.sleeve, e.detail), cmv: x.h.cmv })),
  };
}

/** CR-0076: the line of the arbitrage funds' shares and cash in the market caps and in the sectors of an equity block, by the name of the
 * house rating map's group; its key in a series is "beside:cash" (others-rule.ts `beside`: never folded, never ranked). */
export const ARBITRAGE_CASH: { key: string; label: RatingGroupId } = { key: 'cash', label: 'Cash & Equivalents' };
/** That line, from the market caps; null where the block counts no arbitrage fund by its two parts. */
export const arbitrageCashLine = (e: Partial<Pick<EquityLookthrough, 'marketCap'>>): LookthroughLine | null => e.marketCap?.lines.find((l) => l.key === `beside:${ARBITRAGE_CASH.key}`) ?? null;

/** CR-0076 (D527, D528, D530): the equity block a judgment reads, whatever is judged (a market cap, a sector, a company) and whoever judges it
 * (a limit, a finding, a sentence): the shares alone, without the cash of the arbitrage funds, so each share is the printed one / (100 less
 * that cash). The tables print `equity`, with that cash as a line of its own. The same block where the scope has no such cash. */
export const sharesOf = (x: Pick<ScopeLookthrough, 'equity' | 'arbitrage'>): EquityLookthrough => x.arbitrage?.sharesAlone ?? x.equity;

/** The contract's part of a block. */
export function publicBlock(b: BlockBase): LookthroughBlock {
  return { exposure: b.exposure, coverage: b.coverage, contributors: b.contributors, exclusions: b.exclusions };
}
