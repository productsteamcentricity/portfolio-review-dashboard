// The small figures a look-through view must not compute itself (plan M4b, piece V1; contract I-33): the share of the first
// lines of a series, the total of a series, the kind of an exclusion, the hybrid records counted above their value, and the
// scope's market value split by look-through with net equity (the owner's ruling of 3 Dec 2026, "Show gross and net"). Pure.

import type {
  EquityAmount, HoldingLookthrough, LookthroughAllocation, LookthroughExclusion, LookthroughExclusionCode, LookthroughLine,
  LookthroughSeries, NotRankedWhy, SleeveExcessTreatment,
} from '../../model/lookthrough.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { Provenance, Value } from '../../model/value.ts';
import type { ArbitrageSplit } from './arbitrage.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { moneyTotal } from '../aggregate/sum.ts';
import { exposureOf, type Item } from './block.ts';
import { SUM_TOLERANCE } from './hybrid.ts';
import { holdingNet } from './net.ts';
import { namesNoCompany } from './company.ts';
import { BLANK_SECTOR, exclusionReason } from './provider.ts';

/** KI-342: with the owner, NOT decided. 'withheld' is the reviewer's condition until the owner answers, not an answer. */
export const SLEEVE_EXCESS_TREATMENT: SleeveExcessTreatment = 'withheld';

const seriesProv = (s: LookthroughSeries, method: string): Provenance => {
  const first = s.lines[0];
  const sources = first && first.pct.kind === 'value' ? first.pct.prov.sources : [];
  return { sources, method: `engine: ${method}` };
};

/** The share of the first `n` component lines of a series together, percent number of its basis (the top three sectors).
 * Missing when the series is empty. `ranked` (W-38b) narrows the lines that may be one of the largest; without it every
 * component line may (the screen's figures). One sum for the screen and the observation figures (review V-34 F4). */
export function topShare(s: LookthroughSeries, n: number, ranked?: (l: LookthroughLine) => boolean): Value<number> {
  const prov = seriesProv(s, `the ${n} largest ${s.dimension} lines together, unrounded`);
  const top = topLines(s, n, ranked);
  if (top.length === 0) return missing(STATUS.NOT_APPLICABLE, 'the series has no line', prov);
  let sum = 0;
  for (const l of top) {
    if (l.pct.kind !== 'value') return missing(l.pct.status, l.pct.reason, prov);
    sum += l.pct.v;
  }
  return present(sum, 'pct', prov);
}

/** The first `n` component lines of a series, in its order (largest first), of those `ranked` lets through. */
export function topLines(s: LookthroughSeries, n: number, ranked?: (l: LookthroughLine) => boolean): LookthroughLine[] {
  return s.lines.filter((l) => l.kind === 'component' && (ranked === undefined || ranked(l))).slice(0, n);
}

/**
 * W-38b (review V-34 B1): the source's catch-all sector lines. The vendor's own "Others" (also the label a blank sector of
 * its analytics rows takes, ingest/vendor/analytics.ts) and "Miscellaneous" (the October 2026 EQUITY_ANALYTICS, HYBRID_ANALYTICS
 * and STOCK_INFO sector labels). They are a part of the exposure, not one sector: in the base, never ranked as one of the
 * largest sectors. The owner's ruling of 4 Dec 2026, "Never rank it" (W-42).
 */
export const CATCH_ALL_SECTORS: readonly string[] = ['Others', 'Miscellaneous'];
/** W-42: the engine's line for a share whose sector the stock reference leaves blank (provider.ts BLANK_SECTOR) is treated
 * like a catch-all line: in the base, never ranked. The owner's ruling of 4 Dec 2026 ("Yes, never rank those either") settles it. */
export const NOT_GIVEN_SECTORS: readonly string[] = [BLANK_SECTOR];

/**
 * Why a component line is never one of the largest of its series (the observation figures' top N, CON-04, CON-06), or null
 * when it may be: 'catch-all' (a sector of CATCH_ALL_SECTORS, the owner's ruling of 4 Dec 2026; a company line that names no
 * company, company.ts, still a DEFAULT awaiting the owner), 'not-given' (a sector of NOT_GIVEN_SECTORS) and 'not-positive' (a line of
 * 0 or below: a short position is no holding of size): both the owner's ruling of 4 Dec 2026, "Yes, never rank those either". All
 * stay in the base. The one rule: equity.ts topOf applies it and returns its result (EquityTopShare.notRanked) for the screens.
 */
export type NotRanked = NotRankedWhy;
export function notRankedWhy(dimension: LookthroughSeries['dimension'], label: string, pct: number | null): NotRanked | null {
  const is = (list: readonly string[]): boolean => list.some((c) => c.toLowerCase() === label.trim().toLowerCase());
  if (dimension === 'equity-sector' && is(CATCH_ALL_SECTORS)) return 'catch-all';
  if (dimension === 'equity-sector' && is(NOT_GIVEN_SECTORS)) return 'not-given';
  if (dimension === 'company' && namesNoCompany(label)) return 'catch-all';
  if (pct !== null && !(pct > 0)) return 'not-positive';
  return null;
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

/** 'by-design': the holding is outside the look-through by a rule (a commodity, a value of zero or below, an arbitrage fund in the
 * overlap); 'no-data': it
 * belongs to a sleeve and the data to look it through is missing, a market value that is not given included (W-29b, review
 * F2: code 'value-not-positive' with a missing value is a data gap, not a rule). Give the exclusion's `cmv` to tell them apart. */
export type ExclusionKind = 'by-design' | 'no-data';
export function exclusionKind(code: LookthroughExclusionCode, cmv?: Value<number>): ExclusionKind {
  if (code === 'value-not-positive') return cmv !== undefined && cmv.kind === 'missing' ? 'no-data' : 'by-design';
  return code === 'commodity' || code === 'arbitrage-fund' ? 'by-design' : 'no-data';
}

/** The records a rule does not cover whose two sleeves together count more than the value held (KI-342), and the treatment
 * in force. Empty when the vendor's rows rule every hybrid record. */
export function sleeveExcess(holdings: readonly HoldingLookthrough[]): { holdingIds: HoldingId[]; treatment: SleeveExcessTreatment } {
  const over = holdings.filter((x) => x.sleeveSum !== null && x.sleeveSum.rule !== 'vendor-rows'
    && (x.equity?.weightPct ?? 0) + (x.debt?.weightPct ?? 0) > 100 + SUM_TOLERANCE);
  return { holdingIds: over.map((x) => x.holdingId), treatment: SLEEVE_EXCESS_TREATMENT };
}

/** W-32 (part 1 f; the engine review of W-29): how the debt look-through's exposure (the debt and cash sleeve the source lists,
 * net of negative cash where the vendor rows rule) becomes the allocation's "Debt and cash" line: less what the floor of
 * arbitrage schemes takes off (the owner's ruling of 4 Dec 2026, "Yes, all arbitrage funds"), plus the equity the arbitrage flag hedges (the owner's ruling of
 * 3 Dec 2026, "As debt and cash"), plus the debt sleeve of holdings outside the debt block (a holding of negative value adds
 * to the line but not to the exposure). The four parts add up to the line, Crore; `other` is 0 within NOISE_CR when nothing
 * is outside the block. Missing parts give missing figures, never 0. CR-0076: `cash` is a fifth part, the shares and the cash of the
 * arbitrage funds, which the debt look-through leaves out and the line holds; absent when no such fund is split. */
export type DebtToAllocation = { exposure: Value<number>; floor: Value<number>; flag: Value<number>; cash?: Value<number>; other: Value<number>; line: Value<number> };
export function debtToAllocation(exposure: Value<number>, a: LookthroughAllocation): DebtToAllocation {
  const prov: Provenance = { sources: [], method: 'engine: the allocation\'s Debt and cash line less the debt exposure, the equity the arbitrage flag hedges, plus the floor of arbitrage schemes' };
  /* a block with no debt exposure adds nothing to the line: its missing exposure counts 0 here only */
  const parts = [exposure.kind === 'value' ? exposure : present(0, 'cr', prov), a.debt.cr, a.flagHedged.cr, a.arbitrageFloor.cr, ...(a.arbitrageCash ? [a.arbitrageCash.cr] : [])];
  const gap = parts.find((p) => p.kind === 'missing');
  let other: Value<number>;
  if (gap) other = gap;
  else {
    const [x, line, flag, floor, cash = 0] = parts.map((p) => (p as { v: number }).v) as [number, number, number, number, number?];
    const rest = line - x - flag + floor - cash;
    other = present(Math.abs(rest) <= NOISE_CR ? 0 : rest, 'cr', prov);
  }
  return { exposure, floor: a.arbitrageFloor.cr, flag: a.flagHedged.cr, ...(a.arbitrageCash ? { cash: a.arbitrageCash.cr } : {}), other, line: a.debt.cr };
}

/** W-29b: a looked-through record's part in no sleeve at or below this many Crore (a thousandth of a paisa) is floating-point
 * noise of the weights times the value, not a part its weights leave unexplained; it stays in the line, unnamed. */
export const NOISE_CR = 1e-12;

/** The scope's market value split by look-through (contract I-33 LookthroughAllocation). Each holding's gross, hedged and net
 * equity come from net.ts holdingNet, the source the equity screen uses too. The owner's rulings of 3 Dec 2026: an arbitrage
 * scheme's net equity below 0 is floored at 0; the equity the arbitrage flag hedges (no legs listed) is shown "As debt and cash"
 * (in `debt`; `flagHedged` keeps the amount as a detail). The floor covers every arbitrage scheme, and the amount it adds is
 * taken off that scheme's own debt and cash, so the scheme still adds up to its value: the owner's ruling of 4 Dec 2026, "Yes,
 * all arbitrage funds" (W-42; a default of W-29 until then). `treatment` is for the tests of both renderings; the engine uses
 * the one in force.
 *
 * CR-0076 (D490): an arbitrage fund of `splits` (arbitrage.ts) has no net equity, also where its shares are more than its short
 * futures: its whole value is debt and cash, its shares and cash named in `arbitrageCash`, and it is in no other figure. The items
 * are the holdings as held. */
export function scopeAllocation(items: readonly Item[], scopeCmv: Value<number>, treatment: SleeveExcessTreatment = SLEEVE_EXCESS_TREATMENT, splits?: ReadonlyMap<HoldingId, ArbitrageSplit>): LookthroughAllocation {
  const excess = { ...sleeveExcess(items.map((x) => x.lt)), treatment };
  const inExcess = new Set(excess.holdingIds);
  const negative = items.some((x) => x.cmv < 0);
  const t = { gross: 0, fut: 0, opt: 0, flag: 0, net: 0, unfloored: 0, floor: 0, debt: 0, other: 0, rest: 0, excess: 0, total: 0 };
  const flagIds: HoldingId[] = [];
  const flooredIds: HoldingId[] = [];
  const belowZero: HoldingId[] = [];
  /* W-29b (review B1): the line "Not looked through" holding by holding: the holdings left out of a sleeve, and the rest */
  const leftOut: { x: Item; cr: number }[] = [];
  const unexplainedIds: HoldingId[] = [];
  let leftOutCr = 0;
  let arbitrageCash = 0;
  const arbitrageIds: HoldingId[] = [];
  for (const x of items) {
    const split = splits?.get(x.h.id);
    if (split) {
      arbitrageIds.push(x.h.id);
      arbitrageCash += (split.cashPct / 100) * x.cmv;
      t.debt += x.cmv; t.total += x.cmv;
      continue;
    }
    const n = holdingNet(x);
    const debt = exposureOf(x, 'debt');
    const s = x.lt.sleeveSum;
    const other = s !== null && s.rule === 'vendor-rows' ? ((s.otherDerivativesPct ?? 0) / 100) * x.cmv : 0;
    if (n.flagHedged > 0) flagIds.push(x.h.id);
    if (n.floor > 0) flooredIds.push(x.h.id);
    if (n.belowZero) belowZero.push(x.h.id);
    const residual = x.cmv - n.gross - debt - n.shortFutures - n.soldOptions - other;
    t.gross += n.gross; t.fut += n.shortFutures; t.opt += n.soldOptions; t.flag += n.flagHedged; t.net += n.net; t.unfloored += n.netUnfloored;
    t.floor += n.floor; t.debt += debt + n.flagHedged - n.floor; t.other += other; t.total += x.cmv;
    if (inExcess.has(x.h.id)) t.excess += residual;
    else {
      t.rest += residual;
      if (x.lt.exclusions.length > 0) {
        leftOut.push({ x, cr: residual });
        leftOutCr += residual;
      } else if (Math.abs(residual) > NOISE_CR) unexplainedIds.push(x.h.id);
    }
  }
  const withheld = excess.holdingIds.length > 0 && excess.treatment === 'withheld';
  const prov = (what: string): Provenance => ({ sources: [], method: `engine: ${what}, over the scope's included holdings; an equity scheme counted whole, its cash included` });
  const amount = (cr: number, what: string): EquityAmount => {
    const p = prov(what);
    return {
      cr: present(cr, 'cr', p),
      pctOfCmv: negative ? missing(STATUS.INSUFFICIENT_EVIDENCE, 'a holding of the scope has a negative market value, so the market value is not a base for a share', p)
        : withheld ? missing(STATUS.INSUFFICIENT_EVIDENCE, 'a hybrid record of the scope counts its two sleeves above its value', p)
        : scopeCmv.kind === 'value' && scopeCmv.v > 0 ? present((cr / scopeCmv.v) * 100, 'pct', p)
        : missing(STATUS.NOT_APPLICABLE, 'the scope has no market value', p),
    };
  };
  return {
    netEquity: amount(t.net, `gross equity less the short futures, the sold options and the equity the arbitrage flag hedges; an arbitrage scheme's net below 0 taken as 0`),
    netEquityUnfloored: amount(t.unfloored, 'gross equity less the short futures, the sold options and the equity the arbitrage flag hedges, before the floor of arbitrage schemes'),
    arbitrageFloor: { ...amount(t.floor, `what the floor at 0 adds to the net equity of arbitrage schemes whose legs are larger than their shares, taken off their debt and cash`), holdingIds: flooredIds },
    flagHedged: { ...amount(t.flag, `the equity of schemes hedged by the arbitrage flag, no legs listed: counted in debt and cash`), holdingIds: flagIds },
    debt: amount(t.debt, `the debt and cash sleeve (net of negative cash where the vendor rows rule), the equity the arbitrage flag hedges, less the floor of arbitrage schemes${arbitrageIds.length > 0 ? '; an arbitrage fund split in its two parts counted whole' : ''}`),
    ...(arbitrageIds.length > 0 ? { arbitrageCash: { ...amount(arbitrageCash, 'the shares and the cash of the arbitrage funds, counted as cash'), holdingIds: arbitrageIds } } : {}),
    otherDerivatives: amount(t.other, 'interest-rate swaps and other negative derivative rows, not an equity hedge'),
    notLookedThrough: amount(t.rest, 'market value in no sleeve: excluded holdings and parts not explained'),
    notLookedThroughBy: {
      leftOut: {
        ...amount(leftOutCr, 'the part of "Not looked through" of the holdings left out of a sleeve, by design or for want of data'),
        holdings: leftOut.sort((a, b) => b.cr - a.cr).map(({ x, cr }) => {
          const a = amount(cr, 'the part of the holding in no sleeve');
          const seen = new Set<string>();
          const exclusions: LookthroughExclusion[] = [];
          for (const e of x.lt.exclusions) {
            const reason = exclusionReason(e.code, e.sleeve, e.detail);
            if (seen.has(`${e.code}|${reason}`)) continue;
            seen.add(`${e.code}|${reason}`);
            exclusions.push({ holdingId: x.h.id, code: e.code, reason, cmv: x.h.cmv });
          }
          /* a value that is not given stays missing, never 0 (the holding counts 0 in the scope's value) */
          return { holdingId: x.h.id, exclusions, ...(x.h.cmv.kind === 'value' ? a : { cr: x.h.cmv, pctOfCmv: x.h.cmv }) };
        }),
      },
      unexplained: { ...amount(t.rest - leftOutCr, 'the part of looked-through records their weights do not explain (weights that do not add up to 100)'), holdingIds: unexplainedIds },
    },
    excess: { ...amount(t.excess, 'what records with two stated weights above 100 count above their value'), ...excess },
    /* W-153 fix round (D160, the Moderator's decision under the owner's delegation of 10 Dec 2026): the scope's total is
       decided at the paisa, as every total of signed money (a residue of either sign is 0) */
    total: amount(moneyTotal(t.total, items.map((x) => x.cmv)), `the market value of the scope's included holdings`),
    grossEquity: amount(t.gross, 'look-through equity, gross'),
    shortFutures: amount(t.fut, 'short futures legs listed by the vendor'),
    soldOptions: amount(t.opt, 'sold options listed by the vendor'),
    netBelowZero: belowZero,
  };
}
