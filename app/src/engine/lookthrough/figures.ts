// The small figures a look-through view must not compute itself (plan M4b, piece V1; contract I-33): the share of the first
// lines of a series, the total of a series, the kind of an exclusion, the hybrid records counted above their value, and the
// scope's market value split by look-through with net equity (the owner's ruling of 3 Dec 2026, "Show gross and net"). Pure.

import type {
  EquityAmount, HoldingLookthrough, LookthroughAllocation, LookthroughExclusionCode, LookthroughLine, LookthroughSeries,
  SleeveExcessTreatment,
} from '../../model/lookthrough.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { Provenance, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { exposureOf, type Item } from './block.ts';
import { SUM_TOLERANCE } from './hybrid.ts';

/** KI-342: with the owner, NOT decided. 'withheld' is the reviewer's condition until the owner answers, not an answer. */
export const SLEEVE_EXCESS_TREATMENT: SleeveExcessTreatment = 'withheld';

const seriesProv = (s: LookthroughSeries, method: string): Provenance => {
  const first = s.lines[0];
  const sources = first && first.pct.kind === 'value' ? first.pct.prov.sources : [];
  return { sources, method: `engine: ${method}` };
};

/** The share of the first `n` component lines of a series together, percent number of its basis (the top three sectors).
 * Missing when the series is empty. */
export function topShare(s: LookthroughSeries, n: number): Value<number> {
  const prov = seriesProv(s, `the ${n} largest ${s.dimension} lines together, unrounded`);
  const top = s.lines.filter((l) => l.kind === 'component').slice(0, n);
  if (top.length === 0) return missing(STATUS.NOT_APPLICABLE, 'the series has no line', prov);
  let sum = 0;
  for (const l of top) {
    if (l.pct.kind !== 'value') return missing(l.pct.status, l.pct.reason, prov);
    sum += l.pct.v;
  }
  return present(sum, 'pct', prov);
}

/** The total of a table: the sum of the unrounded lines, never of the printed figures (plan condition 2). */
export function seriesTotal(lines: readonly LookthroughLine[]): Value<number> {
  const first = lines[0];
  const prov: Provenance = { sources: first && first.pct.kind === 'value' ? first.pct.prov.sources : [], method: 'engine: sum of the unrounded lines' };
  if (lines.length === 0) return missing(STATUS.NOT_APPLICABLE, 'the series has no line', prov);
  let sum = 0;
  for (const l of lines) {
    if (l.pct.kind !== 'value') return missing(l.pct.status, l.pct.reason, prov);
    sum += l.pct.v;
  }
  return present(sum, 'pct', prov);
}

/** 'by-design': the holding is outside the look-through by a rule (a commodity, a value of zero or below); 'no-data': it
 * belongs to a sleeve and the data to look it through is missing. */
export type ExclusionKind = 'by-design' | 'no-data';
export function exclusionKind(code: LookthroughExclusionCode): ExclusionKind {
  return code === 'commodity' || code === 'value-not-positive' ? 'by-design' : 'no-data';
}

/** The records a rule does not cover whose two sleeves together count more than the value held (KI-342), and the treatment
 * in force. Empty when the vendor's rows rule every hybrid record. */
export function sleeveExcess(holdings: readonly HoldingLookthrough[]): { holdingIds: HoldingId[]; treatment: SleeveExcessTreatment } {
  const over = holdings.filter((x) => x.sleeveSum !== null && x.sleeveSum.rule !== 'vendor-rows'
    && (x.equity?.weightPct ?? 0) + (x.debt?.weightPct ?? 0) > 100 + SUM_TOLERANCE);
  return { holdingIds: over.map((x) => x.holdingId), treatment: SLEEVE_EXCESS_TREATMENT };
}

/** The legs of a record the rows rule, percent of the whole holding (0 or below each). */
function legsOf(lt: HoldingLookthrough): { fut: number; opt: number; other: number } {
  const s = lt.sleeveSum;
  if (s === null || s.rule !== 'vendor-rows') return { fut: 0, opt: 0, other: 0 };
  const netted = lt.equity?.hedgedFrom === 'rows';
  return { fut: netted ? s.shortFuturesPct ?? 0 : 0, opt: netted ? s.shortOptionsPct ?? 0 : 0, other: s.otherDerivativesPct ?? 0 };
}

/** The scope's market value split by look-through (contract I-33 LookthroughAllocation). `treatment` is for the tests of both
 * renderings; the engine uses the one in force. */
export function scopeAllocation(items: readonly Item[], scopeCmv: Value<number>, treatment: SleeveExcessTreatment = SLEEVE_EXCESS_TREATMENT): LookthroughAllocation {
  const excess = { ...sleeveExcess(items.map((x) => x.lt)), treatment };
  const inExcess = new Set(excess.holdingIds);
  const negative = items.some((x) => x.cmv < 0);
  const t = { gross: 0, fut: 0, opt: 0, flag: 0, debt: 0, other: 0, rest: 0, excess: 0, total: 0 };
  const flagIds: HoldingId[] = [];
  const belowZero: HoldingId[] = [];
  for (const x of items) {
    const gross = exposureOf(x, 'equity');
    const debt = exposureOf(x, 'debt');
    const l = legsOf(x.lt);
    const fut = (l.fut / 100) * x.cmv;
    const opt = (l.opt / 100) * x.cmv;
    const other = (l.other / 100) * x.cmv;
    const flagged = x.lt.equity?.hedgedFrom === 'flag' && gross > 0;
    const flag = flagged ? ((x.lt.equity!.hedgedPct / 100) * gross) : 0;
    if (flagged) flagIds.push(x.h.id);
    if ((x.lt.equity?.hedgedPct ?? 0) > 100) belowZero.push(x.h.id);
    const residual = x.cmv - gross - debt - fut - opt - other;
    t.gross += gross; t.fut += fut; t.opt += opt; t.flag += flag; t.debt += debt; t.other += other; t.total += x.cmv;
    if (inExcess.has(x.h.id)) t.excess += residual;
    else t.rest += residual;
  }
  const withheld = excess.holdingIds.length > 0 && excess.treatment === 'withheld';
  const prov = (what: string): Provenance => ({ sources: [], method: `engine: ${what}, over the scope's included holdings; an equity scheme counted whole, its cash included` });
  const amount = (cr: number, what: string): EquityAmount => {
    const p = prov(what);
    return {
      cr: present(cr, 'cr', p),
      pctOfCmv: negative ? missing(STATUS.INSUFFICIENT_EVIDENCE, 'a holding of the scope has a negative market value, so the market value is not a base for a share', p)
        : withheld ? missing(STATUS.INSUFFICIENT_EVIDENCE, 'a hybrid record of the scope counts its two sleeves above its value (KI-342): with the owner', p)
        : scopeCmv.kind === 'value' && scopeCmv.v > 0 ? present((cr / scopeCmv.v) * 100, 'pct', p)
        : missing(STATUS.NOT_APPLICABLE, 'the scope has no market value', p),
    };
  };
  return {
    netEquity: amount(t.gross + t.fut + t.opt - t.flag, 'gross equity less the short futures, the sold options and the equity the arbitrage flag hedges'),
    flagHedged: { ...amount(t.flag, 'the equity of schemes hedged by the arbitrage flag, no legs listed'), holdingIds: flagIds },
    debt: amount(t.debt, 'the debt and cash sleeve, net of negative cash where the vendor rows rule'),
    otherDerivatives: amount(t.other, 'interest-rate swaps and other negative derivative rows, not an equity hedge'),
    notLookedThrough: amount(t.rest, 'market value in no sleeve: excluded holdings and parts not explained'),
    excess: { ...amount(t.excess, 'what records with two stated weights above 100 count above their value'), ...excess },
    total: amount(t.total, 'the market value of the scope\'s included holdings'),
    grossEquity: amount(t.gross, 'look-through equity, gross'),
    shortFutures: amount(t.fut, 'short futures legs listed by the vendor'),
    soldOptions: amount(t.opt, 'sold options listed by the vendor'),
    netBelowZero: belowZero,
  };
}
