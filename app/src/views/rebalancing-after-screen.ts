// W-177: the view-model of what section 6 shows below the plan table (ui/components/rebalancing-after.tsx), and the post
// view-models the slides share. Built from the store's AfterPlan with the merged view-models (views/lookthrough.ts equityVM
// and debtVM, views/overlap.ts buildOverlapVM, views/performance.ts buildPerformanceVM); nothing is computed twice.

import type { DisplayUnit, Review } from '../model/review.ts';
import type { DayNumber, Value } from '../model/value.ts';
import type { HoldingId } from '../model/ids.ts';
import type { ScopeLookthrough } from '../model/lookthrough.ts';
import type { DebtVM, EquityVM } from './lookthrough-vm.ts';
import type { OverlapVM } from './overlap-vm.ts';
import { debtVM, equityVM, type LookthroughViewOptions } from './lookthrough.ts';
import { buildOverlapVM } from './overlap.ts';
import { selectOverlap } from '../engine/overlap.ts';
import { buildPerformanceVM } from './performance.ts';
import { plainText } from './format.ts';
import {
  allocationCompareVM, cashNote, holdSheetVM, houseCompareVM, impactVM, missNoteOf, proposedPerfVM,
  type AfterPlan, type CompareRowVM, type HoldSheetVM, type ImpactVM, type ProposedPerfVM,
} from './rebalancing-after.ts';

export type PostVMs = { equity: EquityVM | null; debt: DebtVM | null; why: string | null };
export type AfterPlanScreenVM =
  | { kind: 'none'; why: string | null }
  | {
      kind: 'after'; sheet: HoldSheetVM | null; cashNote: string | null; allocation: CompareRowVM[]; houses: CompareRowVM[]; housesWhy: string;
      post: PostVMs; overlap: { vm: OverlapVM | null; why: string }; impact: ImpactVM; impactWhy: string; proposed: ProposedPerfVM; miss: string;
    };

export const POST_NONE = 'This page carries no look-through data, so the analytics after the plan are not shown.';
export const POST_FAILED = 'The look-through after the plan could not be computed:';
export const OVERLAP_POST_NONE = 'Fewer than two funds after the plan have a company list, so there is no overlap.';
export const IMPACT_NONE = 'Neither the equity nor the debt is looked through both before and after the plan, so there is no comparison.';
export const HOUSES_NONE = 'No mutual fund is held before or after the plan, so there is no fund-house share.';

const has = (vm: EquityVM | DebtVM | null): boolean => !!vm && vm.exposure.value.kind === 'value' && vm.exposure.value.v > 0;

/** The view options of the after-list: the names of every holding of the review and of the plan's new holdings. */
export function postViewOptions(after: AfterPlan, review: Pick<Review, 'holdings' | 'displayUnit'>, mfAsOn: Value<DayNumber> | undefined, deck = false): LookthroughViewOptions {
  const names = new Map<string, string>([...review.holdings, ...after.outcome.after].map((h) => [h.id, h.instrumentName]));
  return { unit: review.displayUnit, holdingLabel: (id: HoldingId) => names.get(id) ?? 'Holding without a name', ...(mfAsOn ? { mfAsOn } : {}), ...(deck ? { deck: true } : {}) };
}

/** The equity and debt view-models of a scope, each only when its sleeve is looked through above 0. */
export function scopeVMs(scope: ScopeLookthrough | null, opts: LookthroughViewOptions): { equity: EquityVM | null; debt: DebtVM | null } {
  if (!scope) return { equity: null, debt: null };
  const e = equityVM(scope, opts);
  const d = debtVM(scope, opts);
  return { equity: has(e) ? e : null, debt: has(d) ? d : null };
}

/** The overlap after the plan: every fund after the plan, at the threshold set in section 4 (the live page's post panel). */
export function postOverlapVM(after: AfterPlan, review: Pick<Review, 'holdings'>, unit: DisplayUnit, thresholdPct: number): OverlapVM | null {
  const s = after.postScope;
  if (!s || s.overlap.unavailable !== null || s.overlap.funds.length < 2) return null;
  const selection = selectOverlap(s.overlap, { selected: s.overlap.funds.map((f) => f.index), thresholdPct });
  return buildOverlapVM({ result: s.overlap, selection, holdings: [...review.holdings, ...after.outcome.after.filter((h) => !review.holdings.some((x) => x.id === h.id))], unit });
}

export function afterPlanScreenVM(after: AfterPlan | null, review: Pick<Review, 'holdings' | 'clients' | 'displayUnit' | 'assets'> | null, opts: { mfAsOn?: Value<DayNumber>; thresholdPct: number; why?: string | null }): AfterPlanScreenVM {
  if (!after || !review) return { kind: 'none', why: opts.why ?? null };
  const unit = review.displayUnit;
  const o = postViewOptions(after, review, opts.mfAsOn);
  const post = scopeVMs(after.postScope, o);
  const cur = scopeVMs(after.curScope, { ...o });
  const why = after.ltError !== null ? `${POST_FAILED} ${after.ltError}` : after.postScope === null ? POST_NONE : null;
  const miss = missNoteOf(after, unit);
  const ov = postOverlapVM(after, review, unit, opts.thresholdPct);
  const t = after.outcome.totals;
  const perf = after.proposedPerformance ? buildPerformanceVM(after.proposedPerformance, 'regular') : null;
  const houses = houseCompareVM(after.curScope, after.postScope);
  return {
    kind: 'after',
    sheet: holdSheetVM(review, after.plan, after.outcome),
    cashNote: t.keptAsCash > 0 ? cashNote(t.keptAsCash, unit) : null,
    allocation: allocationCompareVM(review.assets, after.assets),
    houses, housesWhy: HOUSES_NONE,
    post: { ...post, why },
    overlap: { vm: ov, why: why ?? OVERLAP_POST_NONE },
    impact: impactVM(cur, post, miss, { cur: after.curScope, post: after.postScope }), impactWhy: why ?? IMPACT_NONE,
    proposed: proposedPerfVM(after.proposed, perf, after.proposedPerformance, unit),
    miss,
  };
}

/** W-191: the proposed funds' tables of the workbook's Proposed Funds sheet: the deck's sentences, the engine's own groups and columns. */
export function proposedDeckVM(after: Pick<AfterPlan, 'proposed' | 'proposedPerformance'>, unit: DisplayUnit): ProposedPerfVM {
  return proposedOf(after, unit, { deck: true, asGrouped: true });
}
/** CR-0043: the same tables as slide C-23 prints them: the 2Y returns of the debt funds, the headings of the performance sheet. */
export function proposedSlideVM(after: Pick<AfterPlan, 'proposed' | 'proposedPerformance'>, unit: DisplayUnit): ProposedPerfVM {
  return proposedOf(after, unit, { deck: true });
}
function proposedOf(after: Pick<AfterPlan, 'proposed' | 'proposedPerformance'>, unit: DisplayUnit, form: { deck: true; asGrouped?: true }): ProposedPerfVM {
  const perf = after.proposedPerformance ? buildPerformanceVM(after.proposedPerformance, 'regular', form) : null;
  return proposedPerfVM(after.proposed, perf, after.proposedPerformance, unit);
}

/** W-177: the view-models of the With Rebalancing slides, from the deck's inputs (the deck's own forms of the look-through
 * notes; the overlap at section 4's threshold), memoised on the after-plan and the inputs they read. */
export type RbDeckVMs = { post: PostVMs; overlap: OverlapVM | null; impact: ImpactVM; proposed: ProposedPerfVM; sheet: HoldSheetVM; miss: string };
const deckMemo = new WeakMap<AfterPlan, { key: unknown[]; out: RbDeckVMs }>();
export function rbDeckVMs(inp: { review: Pick<Review, 'holdings' | 'clients' | 'displayUnit' | 'assets'>; mfAsOn: Value<DayNumber> | null; overlap: { thresholdPct: number } }, after: AfterPlan): RbDeckVMs {
  const key = [inp.review, inp.mfAsOn, inp.overlap.thresholdPct];
  const hit = deckMemo.get(after);
  if (hit && hit.key.every((k, i) => k === key[i])) return hit.out;
  const review = inp.review;
  const unit = review.displayUnit;
  const o = postViewOptions(after, review, inp.mfAsOn ?? undefined, true);
  const post = scopeVMs(after.postScope, o);
  const cur = scopeVMs(after.curScope, o);
  const why = after.ltError !== null ? `${POST_FAILED} ${after.ltError}` : after.postScope === null ? POST_NONE : null;
  const miss = missNoteOf(after, unit);
  const proposed = proposedSlideVM(after, unit);
  const out: RbDeckVMs = {
    post: { ...post, why }, overlap: postOverlapVM(after, review, unit, inp.overlap.thresholdPct),
    impact: impactVM(cur, post, miss, { cur: after.curScope, post: after.postScope }), proposed, sheet: holdSheetVM(review, after.plan, after.outcome), miss,
  };
  deckMemo.set(after, { key, out });
  return out;
}

export { plainText };
