// The holdings that are an index fund or an ETF (own-index.ts isIndexFund, the one rule). D312 (the Moderator's decision of 26 Dec
// 2026 under CR-0036, for the owner to overturn): such a fund gets no laggard verdict, review or count for trailing a benchmark:
// its gap to its own total return index is its cost and tracking difference by construction. The gap stays in the tables that
// print it. The live page's rule is 07_engine.js isIndexHolding. Pure.

import type { Holding } from '../../model/holding.ts';
import type { HoldingId } from '../../model/ids.ts';
import { readDirectEquity } from '../classify/direct-equity.ts';
import { holdingClass, parseProductClassRules } from '../match/product-class.ts';
import rawRules from '../../../../data/refdata/PRODUCT_CLASS_RULES.json' with { type: 'json' };
import type { PerformanceResult } from './performance.ts';
import { isIndexFund } from './own-index.ts';

const RULES = parseProductClassRules(rawRules);
/** By its category and name; a share, bond, PMS or AIF with the word in its name is none. */
export function isIndexHolding(h: Holding): boolean {
  if (!isIndexFund(h.categoryLabel, h.instrumentName) || readDirectEquity(h.product, h.isin).directEquity) return false;
  const c = holdingClass(h.product, RULES, h.instrumentName);
  return c.kind === 'fund' && c.productClass === 'MF';
}
/** The holdings the returns table files on its "Index" sheet (the Performance tables read it), whatever their names. */
export function indexFundIds(p: PerformanceResult | null): ReadonlySet<HoldingId> {
  const out = new Set<HoldingId>();
  for (const b of p?.regular ?? []) for (const g of b.groups) for (const f of g.funds) if (f.indexFund) for (const id of f.holdingIds) out.add(id);
  return out;
}
