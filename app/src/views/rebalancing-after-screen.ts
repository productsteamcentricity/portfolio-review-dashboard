// W-177: the view-model of what section 6 shows below the plan table (ui/components/rebalancing-after.tsx), and the post
// view-models the slides share. Built from the store's AfterPlan with the merged view-models (views/lookthrough.ts equityVM
// and debtVM, views/overlap.ts buildOverlapVM, views/performance.ts buildPerformanceVM); nothing is computed twice.

import type { DisplayUnit, Review } from '../model/review.ts';
import type { DayNumber, Value } from '../model/value.ts';
import type { HoldingId } from '../model/ids.ts';
import type { OverlapResult, ScopeLookthrough } from '../model/lookthrough.ts';
import type { DebtVM, EquityVM } from './lookthrough-vm.ts';
import type { OverlapVM } from './overlap-vm.ts';
import { debtVM, equityVM, type LookthroughViewOptions } from './lookthrough.ts';
import { buildOverlapVM } from './overlap.ts';
import { comparedFunds, selectOverlap, tickedFunds } from '../engine/overlap.ts';
import { buildPerformanceVM } from './performance.ts';
import { plainText } from './format.ts';
import {
  allocationCompareVM, cashNote, holdSheetVM, houseCompareVM, impactVM, missNoteOf, proposedPerfVM,
  type AfterPlan, type CompareRowVM, type HoldSheetVM, type ImpactVM, type ProposedPerfVM,
} from './rebalancing-after.ts';
import { fundBookKnownOf, housesNotKnown } from '../commentary/net-equity.ts';

export type PostVMs = { equity: EquityVM | null; debt: DebtVM | null; why: string | null };
/** Section 4's overlap choice, as the matrix after the plan reads it. */
export type OverlapChosen = { thresholdPct: number; selected: readonly number[] | null };
/** The choice as the plan reads it: section 4's ticks are of the scope on screen, and the plan is the family's. */
export const planOverlapChoice = (scopeKey: string, choice: OverlapChosen): OverlapChosen => ({ thresholdPct: choice.thresholdPct, selected: scopeKey === 'family' ? choice.selected : null });
export type AfterPlanScreenVM =
  | { kind: 'none'; why: string | null }
  | {
      kind: 'after'; sheet: HoldSheetVM | null; cashNote: string | null; allocation: CompareRowVM[]; houses: CompareRowVM[]; housesWhy: string; /** CR-0059: why the shares after the plan are empty; null where they are given. */ housesNote: string | null;
      post: PostVMs; overlap: { vm: OverlapVM | null; why: string }; impact: ImpactVM; impactWhy: string; proposed: ProposedPerfVM; miss: string;
    };

export const POST_NONE = 'This page carries no look-through data, so the analytics after the plan are not shown.';
export const POST_FAILED = 'The look-through after the plan could not be computed:';
export const OVERLAP_POST_NONE = 'Fewer than two funds after the plan have a company list, so there is no overlap.';
/** The funds are there, and fewer than two are of those the current matrix compares. */
export const OVERLAP_POST_FEW = 'Fewer than two of the funds compared are held after the plan, so there is no overlap.';
/** CR-0076 (D491): an arbitrage fund held after the plan has a company list and is left out by rule. */
export const OVERLAP_POST_ARBITRAGE = 'Fewer than two funds after the plan are left to compare once arbitrage funds are left out, so there is no overlap.';
export function overlapPostWhy(after: AfterPlan): string {
  const o = after.postScope?.overlap;
  if ((o?.funds.length ?? 0) >= 2) return OVERLAP_POST_FEW;
  return o?.notCovered.some((x) => x.code === 'arbitrage-fund') ? OVERLAP_POST_ARBITRAGE : OVERLAP_POST_NONE;
}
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

/** CR-0047 (D366): the funds a matrix after the plan compares, so that it and the current one are over the same set: the funds the current
 * matrix shows (`selected`: the analyst's ticks, as engine/overlap.ts tickedFunds reads them) as far as they are still held, and a fund the
 * plan buys when it is of a kind that matrix compares. */
export function comparedAfter(now: Pick<OverlapResult, 'funds'> | null, then: Pick<OverlapResult, 'funds'>, selected: readonly number[] | null): number[] {
  if (now === null) return tickedFunds(then, null);
  const ticked = new Set(tickedFunds(now, selected)), shown = new Map(now.funds.map((f) => [f.sourceKey, ticked.has(f.index)]));
  const kinds = new Set(comparedFunds(then));
  // fewer than two mutual funds held now: the current matrix takes every fund, and so does this one
  const every = selected === null && comparedFunds(now).length < 2;
  return then.funds.filter((f) => shown.get(f.sourceKey) ?? (every || kinds.has(f.index))).map((f) => f.index);
}

/** The overlap after the plan, at the threshold set in section 4, over the funds the current matrix compares (D366, D367: the screen's
 * panel, the slide and the line of the Review Snapshot; `selected`: the analyst's ticks on the family's own matrix, null for none). */
export function postOverlapVM(after: AfterPlan, review: Pick<Review, 'holdings'>, unit: DisplayUnit, choice: OverlapChosen): OverlapVM | null {
  const s = after.postScope;
  if (!s || s.overlap.unavailable !== null) return null;
  const thresholdPct = choice.thresholdPct, selected = comparedAfter(after.curScope?.overlap ?? null, s.overlap, choice.selected);
  if (selected.length < 2) return null;
  const selection = selectOverlap(s.overlap, { selected, thresholdPct });
  return buildOverlapVM({ result: s.overlap, selection, holdings: [...review.holdings, ...after.outcome.after.filter((h) => !review.holdings.some((x) => x.id === h.id))], unit });
}

export function afterPlanScreenVM(after: AfterPlan | null, review: Pick<Review, 'holdings' | 'clients' | 'displayUnit' | 'assets'> | null, opts: OverlapChosen & { mfAsOn?: Value<DayNumber>; why?: string | null }): AfterPlanScreenVM {
  if (!after || !review) return { kind: 'none', why: opts.why ?? null };
  const unit = review.displayUnit;
  const o = postViewOptions(after, review, opts.mfAsOn);
  const post = scopeVMs(after.postScope, o);
  const cur = scopeVMs(after.curScope, { ...o });
  const why = after.ltError !== null ? `${POST_FAILED} ${after.ltError}` : after.postScope === null ? POST_NONE : null;
  const miss = missNoteOf(after, unit);
  const ov = postOverlapVM(after, review, unit, opts);
  const t = after.outcome.totals;
  const perf = after.proposedPerformance ? buildPerformanceVM(after.proposedPerformance, 'regular') : null;
  const known = fundBookKnownOf(after.outcome.after).houses, houses = houseCompareVM(after.curScope, after.postScope, known);
  return {
    kind: 'after',
    sheet: holdSheetVM(review, after.plan, after.outcome),
    cashNote: t.keptAsCash > 0 ? cashNote(t.keptAsCash, unit) : null,
    allocation: allocationCompareVM(review.assets, after.assets),
    houses, housesWhy: HOUSES_NONE, housesNote: houses.length === 0 ? null : housesNotKnown(after.outcome.after),
    post: { ...post, why },
    overlap: { vm: ov, why: why ?? overlapPostWhy(after) },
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
export function rbDeckVMs(inp: { review: Pick<Review, 'holdings' | 'clients' | 'displayUnit' | 'assets'>; mfAsOn: Value<DayNumber> | null; overlap: OverlapChosen }, after: AfterPlan): RbDeckVMs {
  const key = [inp.review, inp.mfAsOn, inp.overlap.thresholdPct, inp.overlap.selected];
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
    post: { ...post, why }, overlap: postOverlapVM(after, review, unit, inp.overlap),
    impact: impactVM(cur, post, miss, { cur: after.curScope, post: after.postScope }), proposed, sheet: holdSheetVM(review, after.plan, after.outcome), miss,
  };
  deckMemo.set(after, { key, out });
  return out;
}

export { plainText };
