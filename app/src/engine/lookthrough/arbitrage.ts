// An arbitrage fund in two parts: its shares and its cash, which the equity analytics count as cash, and the rest, which is debt
// (CR-0076). Pure. The one place that decides it: the equity block, the debt block and the allocation of a scope read the parts
// worked out here (review-lookthrough.ts), and no view, slide or sheet works them out again. A holding's own record
// (HoldingLookthrough) keeps the shares as held.
//
// The owner's words, 30 Dec 2026: "For arbitrage fund, the gross equity + Cash should be counted as cash as part of equity
// analytics and rest as debt" (D490).
//   debt part = the debt and cash the record lists, less its cash: the lines of its rating mix that the house rating map files
//               under "Cash & Equivalents" (ratings.ts; debt.ts cashByHolding reads the same lines);
//   cash part = 100 less the debt part, which is the shares held plus that cash.
// The cash is a net figure. Where the source lists the short futures, it also puts what stands against them into the cash line
// (shares 60, short futures -60, a cash line of 65 and 35 of debt papers: the cash part is 65, never 125).
//
// No guess: a record without a rating split, or whose parts do not add up to 100 (within SUM_TOLERANCE), is not split. It counts
// as it did before the rule, and ArbitrageParts.notSplit says why.

import type { HoldingId } from '../../model/ids.ts';
import type { ArbitrageParts, HoldingLookthrough, RatingGroupId, WeightRow } from '../../model/lookthrough.ts';
import type { Item } from './block.ts';
import { isHedgedScheme, SUM_TOLERANCE } from './hybrid.ts';
import { notAnIssuer } from './issuer-lines.ts';
import { ratingOf, type RatingMap } from './ratings.ts';

/** The house map's group of cash, also the name of the one line the cash part is in the market caps and in the sectors. */
export const CASH_LINE: RatingGroupId = 'Cash & Equivalents';

/** An arbitrage fund, by the owner's test of 4 Dec 2026 (its category or its name: hybrid.ts isHedgedScheme). A fund of funds is
 * none ("Income Plus Arbitrage": provider.ts looks through no fund of funds), and neither is a share held directly. (engine/ips.ts has a
 * test of its own for the IPS allocation rows, isArbitrageFund: the category alone.) */
export const isArbitrageHolding = (x: Pick<Item, 'h' | 'lt'>): boolean => x.lt.provider !== 'direct-equity'
  && isHedgedScheme(x.h.categoryLabel, x.h.instrumentName, x.lt.sourceKey ?? '') && !x.lt.exclusions.some((e) => e.code === 'fund-of-funds');

/** The two parts of one arbitrage fund, percent numbers of the holding; they add up to 100. */
export type ArbitrageSplit = {
  /** Its shares and its cash. */
  cashPct: number;
  /** Its debt papers and its units of debt funds. */
  debtPct: number;
  /** The debt part as the debt block reads it: the mixes without the cash, as shares of the part; null when there is none. */
  debt: HoldingLookthrough['debt'];
};

export const NO_SHARES = 'the source lists no shares for it';
export const NO_RATING_SPLIT = 'the source gives no rating split of its debt and cash, so its cash is not known';
export const NOT_A_HUNDRED = 'its shares, short futures, debt and cash do not add up to 100% in the source';

/** The source's weights have four decimals: a difference of this size, in percent of the fund, is its rounding. */
const ROUNDING = 0.001;
const same = (a: number, b: number): boolean => Math.abs(a - b) <= ROUNDING;

/** One line of a mix, as percent of the whole fund. */
type Line = { label: string; a: number };
const linesOf = (rows: readonly WeightRow[], weightPct: number): Line[] => rows.map((r) => ({ label: r.label, a: (r.pct * weightPct) / 100 }));
const rowsOf = (lines: readonly Line[], weightPct: number): WeightRow[] => lines.map((l) => ({ label: l.label, pct: (l.a / weightPct) * 100 }));
const sumOf = (lines: readonly Line[]): number => lines.reduce((s, l) => s + l.a, 0);

/** The two parts of a record, or why it is not split. */
export function arbitrageSplit(lt: Pick<HoldingLookthrough, 'equity' | 'debt' | 'sleeveSum'>, map: RatingMap): ArbitrageSplit | { notSplit: string } {
  if (lt.equity === null) return { notSplit: NO_SHARES };
  const d = lt.debt;
  if (d === null || Math.abs(d.ratings.reduce((s, r) => s + r.pct, 0) - 100) > SUM_TOLERANCE) return { notSplit: NO_RATING_SPLIT };
  const s = lt.sleeveSum;
  const negative = s === null ? 0 : (s.shortFuturesPct ?? 0) + (s.shortOptionsPct ?? 0) + (s.otherDerivativesPct ?? 0);
  const whole = lt.equity.weightPct + negative + d.weightPct;
  /* 'complement': the source gives no weight of its debt and cash that adds up, so 100 less the shares was taken for it */
  if (d.weightFrom === 'complement' || Math.abs(whole - 100) > SUM_TOLERANCE) return { notSplit: NOT_A_HUNDRED };
  const isCash = (r: { label: string }): boolean => ratingOf(map, r.label)?.group === CASH_LINE;
  const ratings = linesOf(d.ratings, d.weightPct);
  const cash = sumOf(ratings.filter(isCash));
  const rest = d.weightPct - cash;
  if (rest < -ROUNDING) return { notSplit: NOT_A_HUNDRED };
  const debtPct = rest > ROUNDING ? rest : 0;
  if (debtPct === 0) return { cashPct: 100, debtPct, debt: null };
  const issuers = linesOf(d.issuers, d.weightPct);
  const off = cashLines(issuers, cash);
  return {
    cashPct: 100 - debtPct, debtPct,
    debt: {
      weightPct: debtPct, weightFrom: d.weightFrom, ratings: rowsOf(ratings.filter((r) => !isCash(r)), debtPct),
      issuers: rowsOf(issuersLeft(issuers, off, cash, d.weightPct), debtPct),
      sectors: rowsOf(sectorsLeft(linesOf(d.sectors, d.weightPct), off, cash) ?? [], debtPct),
    },
  };
}

/** The kind of a line of the issuer list that is no issuer (issuer-lines.ts); null for an issuer. */
const kindOf = (l: Line): string | null => notAnIssuer(l.label)?.mapLabel ?? null;

/**
 * The lines of the issuer list that are the fund's cash, with the amounts to take off them. The rating mix says how much cash
 * there is; the issuer list names it, line by line (tri-party repo, the clearing corporation, the net current asset, which is
 * below 0 where the source lists negative cash). Two cases differ in the data: a line named like cash that the source rates as
 * something else stays (a small deposit at the clearing corporation), and a line of another name can be cash to the source (a derivative position):
 * the line of exactly that size.
 */
function cashLines(issuers: readonly Line[], cash: number): Line[] {
  const off = issuers.filter((l) => kindOf(l) === 'Cash & Equivalent').map((l) => ({ ...l }));
  let gap = cash - sumOf(off);
  if (gap < -ROUNDING) {
    const over = -gap;
    for (const l of [...off].sort((x, y) => Number(same(y.a, over)) - Number(same(x.a, over)) || y.a - x.a)) {
      const stays = Math.min(Math.max(l.a, 0), Math.max(-gap, 0));
      l.a -= stays;
      gap += stays;
    }
  }
  if (gap > ROUNDING) {
    const others = issuers.filter((l) => { const k = kindOf(l); return k !== null && k !== 'Cash & Equivalent' && (same(l.a, gap) || k === 'Derivatives'); });
    for (const l of others.sort((x, y) => Number(same(y.a, gap)) - Number(same(x.a, gap)))) {
      const a = Math.min(Math.max(l.a, 0), Math.max(gap, 0));
      if (a > 0) off.push({ label: l.label, a });
      gap -= a;
    }
  }
  return off;
}

/** The issuer list without the cash. Cash the list does not name is in what it leaves out, where that is large enough; where it is
 * not, no line can be told from it and the whole part is "Issuers the source does not list" (an empty list). */
function issuersLeft(issuers: readonly Line[], off: readonly Line[], cash: number, weightPct: number): Line[] {
  if (cash - sumOf(off) > weightPct - sumOf(issuers) + ROUNDING) return [];
  return issuers.flatMap((l) => {
    const t = off.filter((o) => o.label === l.label);
    const a = l.a - sumOf(t);
    return t.length > 0 && Math.abs(a) <= ROUNDING ? [] : [{ label: l.label, a }];
  });
}

/** The sector line the source files its cash under when it has no line of its own for it. */
const OTHERS = 'Others';
/**
 * The sector line the source files a cash line of the issuer list under, by that line's name. Measured on every hybrid and debt
 * record of the reference data (December 2026), wherever one sector line has the very size of the cash line: tri-party repo is
 * "Miscellaneous" each of 445 times, the clearing corporation "Finance" 56 of 57 times, the net current asset, call money and the
 * other cash lines "Others" each time; a derivative position is "Miscellaneous".
 */
const SECTOR_OF: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bclearing\s+corporation\s+of\s+india\b/i, 'Finance'],
  [/\btri[\s-]?party\b|\btreps\b|\brepo\s+instruments\b|\bderivat/i, 'Miscellaneous'],
];
const sectorOfCash = (label: string): string => SECTOR_OF.find(([re]) => re.test(label))?.[1] ?? OTHERS;

/**
 * The sector mix without the cash: each cash line off the sector line its name is filed under; what does not fit there, and the
 * cash no line names, off "Others", if it fits. Null when it does not: the sectors of the debt part are then not known, and the
 * whole part reads "Not classified by the source" (debt.ts REST_DEBT), never a guess.
 */
function sectorsLeft(sectors: readonly Line[], off: readonly Line[], cash: number): Line[] | null {
  const left = new Map<string, number>();
  for (const l of sectors) left.set(l.label, (left.get(l.label) ?? 0) + l.a);
  const want = new Map<string, number>();
  for (const l of off) want.set(sectorOfCash(l.label), (want.get(sectorOfCash(l.label)) ?? 0) + l.a);
  let others = (want.get(OTHERS) ?? 0) + (cash - sumOf(off));
  want.delete(OTHERS);
  const cut = new Set<string>();
  const take = (label: string, a: number): boolean => {
    const now = (left.get(label) ?? 0) - a;
    if (now < -ROUNDING) return false;
    left.set(label, now);
    cut.add(label);
    return true;
  };
  for (const [label, a] of want) if (!take(label, a)) others += a;
  if (!take(OTHERS, others)) return null;
  return [...left].filter(([label, a]) => !(cut.has(label) && Math.abs(a) <= ROUNDING)).map(([label, a]) => ({ label, a }));
}

/** The holdings of a scope as each block counts them. */
export type ArbitrageItems = {
  /** By holding: the arbitrage funds split. Empty when there is none: the two lists below are then `items` itself. */
  splits: ReadonlyMap<HoldingId, ArbitrageSplit>;
  /** For the equity block: a split fund is its cash part, with no market cap, sector or company. */
  equityItems: readonly Item[];
  /** For the debt block: a split fund is its debt part, without its cash; one without a debt part does not belong to the block. */
  debtItems: readonly Item[];
  /** The scope's funds split and not split; null when it has no arbitrage fund with a record. */
  parts: Pick<ArbitrageParts, 'funds' | 'notSplit'> | null;
};

/** The arbitrage funds of a scope's holdings, split. A fund without a look-through record is not here: it is left out of both
 * blocks with its own reason, as before. */
export function arbitrageItems(items: readonly Item[], map: RatingMap): ArbitrageItems {
  const splits = new Map<HoldingId, ArbitrageSplit>();
  const funds: ArbitrageParts['funds'] = [];
  const notSplit: ArbitrageParts['notSplit'] = [];
  for (const x of items) {
    if (!isArbitrageHolding(x) || (x.lt.equity === null && x.lt.debt === null)) continue;
    const s = arbitrageSplit(x.lt, map);
    if ('notSplit' in s) { notSplit.push({ holdingId: x.h.id, reason: s.notSplit }); continue; }
    splits.set(x.h.id, s);
    funds.push({ holdingId: x.h.id, cashPct: s.cashPct, debtPct: s.debtPct });
  }
  if (splits.size === 0) return { splits, equityItems: items, debtItems: items, parts: notSplit.length > 0 ? { funds, notSplit } : null };
  const as = (f: (x: Item, s: ArbitrageSplit) => Item['lt']): Item[] => items.map((x) => { const s = splits.get(x.h.id); return s ? { ...x, lt: f(x, s) } : x; });
  return {
    splits, parts: { funds, notSplit },
    equityItems: as((x, s) => ({ ...x.lt, equity: { weightPct: s.cashPct, marketCap: [], sectors: [], companies: [], hedgedPct: 0 } })),
    debtItems: as((x, s) => ({ ...x.lt, debt: s.debt, expected: s.debt === null ? x.lt.expected.filter((e) => e !== 'debt') : x.lt.expected })),
  };
}
