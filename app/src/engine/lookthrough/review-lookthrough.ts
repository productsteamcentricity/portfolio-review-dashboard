// The look-through, the overlap and the fund houses of a review, per scope (parity rows E-23, E-33 to E-40, E-115, E-116,
// E-134, U-25, U-58; AC-02; contracts I-33 ReviewLookthrough and I-45; Q-57). A pure function of the review, the look-through
// context and the two settings.
//
// Scopes in the order of the returns engine (engine/returns/review-returns.ts): the family, each client in review order, each
// distributor of the base file. An advisor is the base file's Distributor Name (Q-57: the Moderator's default, pending the
// owner). The advisor scopes need no transactions file here: holdings carry their distributor.
//
// One record per included holding is worked out once and every scope reads it, so a scope can never use another match than
// the family. Everything else is computed anew on the scope's own holdings: each percentage is a share of that scope's own
// exposure (or, where the figure says so, of its own market value or its own mutual-fund book), with the scope's own coverage.
// No figure of a scope is a share of the family's total, except ScopeBasis.sharePct, which says so.
//
// What has no client or no distributor is in no scope of that kind: `unassigned` lists it, and the scopes of a kind plus its
// unassigned holdings are the family, holding by holding and Crore by Crore.
//
// CR-0076: an arbitrage fund counts in the equity block by its shares and cash, as cash, and in the debt block by the rest
// (arbitrage.ts, worked out here once per scope). `arbitrage.asHeld` keeps the two blocks with the fund as held, `arbitrage.sharesAlone`
// the equity block without the fund, which every judgment on a size, a sector or a company reads (block.ts sharesOf).

import type { Holding } from '../../model/holding.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { HoldingLookthrough, ReviewLookthrough, ScopeLookthrough, UnassignedHoldings } from '../../model/lookthrough.ts';
import type { Review } from '../../model/review.ts';
import type { Scope } from '../../model/scope.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { amcHouseNames, computeAmc } from '../aggregate/amc.ts';
import { isIncluded, sourcesOf } from '../aggregate/totals.ts';
import { computeOverlap } from '../overlap.ts';
import { scopeBasisOf } from '../scope.ts';
import { arbitrageItems } from './arbitrage.ts';
import { itemsOf } from './block.ts';
import { computeDebt } from './debt.ts';
import { computeEquity, equityOnSharesAlone } from './equity.ts';
import { scopeAllocation } from './figures.ts';
import { lookthroughOf, type LookthroughContext } from './provider.ts';
import type { RatingMap } from './ratings.ts';

/** The parts of a review the look-through reads; its holdings are the resolved ones (engine/match). */
export type LookthroughReviewInput = Pick<Review, 'clients' | 'distributors' | 'holdings'>;

export type LookthroughSettings = {
  ratingMap: RatingMap;
  /** The cap for one fund house, % of the mutual-fund book (aggregate/amc.ts AMC_CAP_PCT), tested on the family scope only
   * (OD-1; the owner's ruling of 3 Dec 2026): a client's or an advisor's own book has the shares and no cap test. */
  amcCapPct: number;
};

/** What every scope of one review shares. */
export type LookthroughShared = LookthroughSettings & {
  review: LookthroughReviewInput;
  ctx: LookthroughContext;
  /** One per included holding, in review order. */
  holdings: HoldingLookthrough[];
  byId: ReadonlyMap<HoldingId, HoldingLookthrough>;
  houseNames: ReadonlyMap<string, string>;
};

export function shareLookthrough(review: LookthroughReviewInput, ctx: LookthroughContext, settings: LookthroughSettings): LookthroughShared {
  const holdings = review.holdings.filter(isIncluded).map((h) => lookthroughOf(h, ctx));
  return { ...settings, review, ctx, holdings, byId: new Map(holdings.map((x) => [x.holdingId, x])), houseNames: amcHouseNames(review.holdings) };
}

const EMPTY = 'the scope has no included holding';
/** Every figure of a block replaced by a missing one: a scope without a holding has no figures, not figures of 0 (Q-49). */
function withoutFigures<T>(x: T): T {
  if (Array.isArray(x)) return x.map(withoutFigures) as T;
  if (x === null || typeof x !== 'object') return x;
  const kind = (x as { kind?: unknown }).kind;
  if (kind === 'value' || kind === 'missing') return missing(STATUS.NOT_APPLICABLE, EMPTY) as T;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, withoutFigures(v)])) as T;
}

/** The four results of one scope: the family, one or more clients, or one or more distributors (I-45). */
export function scopeLookthrough(scope: Scope, s: LookthroughShared): ScopeLookthrough {
  const basis = scopeBasisOf(scope, s.review.holdings, s.review);
  const inScope = new Set(basis.holdingIds);
  const holdings = s.review.holdings.filter((h) => inScope.has(h.id));
  const items = itemsOf(holdings, s.byId);
  const perf = s.ctx.sources.MF_PERF;
  const arb = arbitrageItems(items, s.ratingMap);
  const split = arb.splits.size > 0;
  const equity = computeEquity(arb.equityItems, basis.cmv, arb.splits);
  const results = {
    equity,
    debt: computeDebt(arb.debtItems, s.ratingMap, perf, items),
    overlap: computeOverlap(items, basis.cmv),
    amc: computeAmc(holdings, scope.kind === 'family' ? s.amcCapPct : null, s.houseNames),
    allocation: scopeAllocation(items, basis.cmv, undefined, arb.splits),
    ...(arb.parts ? { arbitrage: {
      ...arb.parts, asHeld: split ? { equity: computeEquity(items, basis.cmv), debt: computeDebt(items, s.ratingMap, perf) } : null,
      sharesAlone: equityOnSharesAlone(items, basis.cmv, arb.splits, equity),
    } } : {}),
  };
  return { basis, ...(holdings.length === 0 ? withoutFigures(results) : results) };
}

function unassignedOf(all: readonly Holding[], scopes: readonly ScopeLookthrough[]): UnassignedHoldings {
  const covered = new Set(scopes.flatMap((x) => x.basis.holdingIds));
  const left = all.filter((h) => !covered.has(h.id));
  return {
    holdingIds: left.map((h) => h.id),
    cmv: present(left.reduce((s, h) => s + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0), 'cr', {
      sources: sourcesOf(left), method: 'engine: sum of the market values of the included holdings no scope of this kind covers',
    }),
  };
}

/** The look-through of every scope of a review (for Review.lookthrough, I-41). Pure. */
export function lookthroughForReview(review: LookthroughReviewInput, ctx: LookthroughContext, settings: LookthroughSettings): ReviewLookthrough {
  const s = shareLookthrough(review, ctx, settings);
  const clients = review.clients.map((c) => scopeLookthrough({ kind: 'client', clientIds: [c.id] }, s));
  const advisors = review.distributors.map((d) => scopeLookthrough({ kind: 'advisor', distributorIds: [d.id] }, s));
  const included = review.holdings.filter(isIncluded);
  return {
    scopes: [scopeLookthrough({ kind: 'family' }, s), ...clients, ...advisors],
    unassigned: { client: unassignedOf(included, clients), advisor: unassignedOf(included, advisors) },
    holdings: s.holdings,
  };
}
