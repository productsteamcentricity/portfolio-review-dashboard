// The debt look-through of one scope (parity rows E-33, E-36, E-37, E-115, E-116; KI-129; contract I-33 DebtLookthrough).
// Pure: the holdings of the scope and their look-through records come in.
//
// Each holding's exposure is its market value times the debt weight of its record: 100 for a debt scheme, the debt sleeve
// for a hybrid (hybrid.ts). Sectors, ratings and issuers are shares of that sleeve. The source lists at most 30 issuers of
// a scheme; what it leaves out is a line of its own, as a share of the whole debt exposure (KI-039: the issuers are never
// scaled up to 100).
//
// CR-0076 (D490): an arbitrage fund split in its two parts (arbitrage.ts) is here with its debt part alone, without its cash. The
// yield and the duration keep the weights they had (the owner's ruling of 17 Dec 2026): they read the holdings as held (`held`).

import type { DebtAverage, DebtLookthrough, WeightRow } from '../../model/lookthrough.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { Provenance, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { blockOf, exposureOf, publicBlock, type Item } from './block.ts';
import { addAmount, buildSeries, DEBT_OTHERS_THRESHOLD_PCT, underLabel, type Amount } from './others-rule.ts';
import { BESIDE, GROUP_ORDER, NOT_RATINGS, groupAmounts, ratingBuckets, ratingOf, type RatingMap } from './ratings.ts';

/** The rating group of cash and cash equivalents (GROUP_ORDER's last). */
const CASH_GROUP = 'Cash & Equivalents';
import { isCommodityHolding, type Block } from './provider.ts';
import { debtSleeveWeight, SUM_TOLERANCE } from './hybrid.ts';
import { issuerKey, notAnIssuer } from './issuer-lines.ts';

export const REST_ISSUERS = 'Issuers the source does not list';
export const REST_DEBT = 'Not classified by the source';
/** CR-0040: the line beside the issuers, and the line beside the credit ratings (ratings.ts). */
export const NOT_ISSUERS = 'Cash, repo and other lines that are not issuers';
export { NOT_RATINGS } from './ratings.ts';

/** E-33: a pure debt mutual fund by its category and name (the live page's reNotPureDebt, 07_engine.js). */
const NOT_PURE_DEBT = /arbitrage|hybrid|equity savings|balanced|multi[ -]?asset|dynamic asset|asset alloc|conservative|aggressive|solution|retirement|children|fund of fund|\bfof\b/i;

type DebtFigures = { YTM?: unknown; ModDur?: unknown };

/**
 * The debt share a hybrid mutual fund has in the averages, in Cr: the live page's, from the two weights its record states (the
 * owner's ruling of 17 Dec 2026, "same as live page for arbitrage funds"). It differs from the debt block's exposure where the
 * scheme's negative rows rule its look-through: an arbitrage fund's sleeve is near 100 there (what stands against its short
 * futures), while its yield describes the paper it holds.
 */
function averagedDebtCr(x: Item): number {
  const s = x.lt.sleeveSum;
  return s === null ? exposureOf(x, 'debt') : ((debtSleeveWeight(s.statedEquityPct, s.statedDebtPct)?.weightPct ?? 0) / 100) * x.cmv;
}

/**
 * The weighted yield to maturity and modified duration (E-33; CR-0017). Pure debt mutual funds count at their market value;
 * hybrid mutual funds (read from their hybrid record) at their debt share (averagedDebtCr). A fund whose figure the MF Monitor
 * does not give is left out of that figure.
 */
export function debtAverages(items: readonly Item[], mfPerf: Block | null, lookedThrough: ReadonlySet<HoldingId> = new Set()): { ytm: DebtAverage; modifiedDuration: DebtAverage } {
  const mf = (x: Item): boolean => x.cmv > 0 && x.h.instrument?.productClass === 'MF';
  const hybrids = items.filter((x) => mf(x) && x.lt.provider === 'hybrid-vendor' && averagedDebtCr(x) > 0);
  const pure = items.filter((x) => mf(x) && x.h.assetClass === 'Debt' && x.lt.provider !== 'hybrid-vendor'
    && !isCommodityHolding(x.h) && !NOT_PURE_DEBT.test(`${x.h.categoryLabel ?? ''} ${x.h.instrumentName}`));
  const prov = (what: string) => ({ sources: ['MF_PERF'], method: `engine: ${what}, weighted by debt exposure (a pure debt mutual fund's market value, a hybrid mutual fund's debt share) over the funds that have it` });
  const average = (field: keyof DebtFigures, unit: 'pct' | 'years', what: string): DebtAverage => {
    let num = 0;
    let den = 0;
    let all = 0;
    let out = 0;
    const n = { pure: 0, hybrid: 0 };
    const outIds: HoldingId[] = [];
    for (const [kind, list] of [['pure', pure], ['hybrid', hybrids]] as const) {
      for (const x of list) {
        const w = kind === 'pure' ? x.cmv : averagedDebtCr(x);
        all += w;
        const key = x.h.instrument?.vendorKey;
        const rec = key !== undefined && mfPerf && Object.hasOwn(mfPerf, key) ? (mfPerf[key] as { debt?: DebtFigures | null }) : null;
        const v = rec?.debt?.[field];
        if (typeof v !== 'number' || !Number.isFinite(v)) continue;
        num += v * w;
        den += w;
        n[kind]++;
        /* W-33 (review V-26 F1): a fund with the figure that the debt look-through leaves out */
        if (!lookedThrough.has(x.h.id)) {
          out += w;
          outIds.push(x.h.id);
        }
      }
    }
    const none0 = pure.length + hybrids.length === 0;
    const value = den > 0 ? present(num / den, unit, prov(what), den < all ? { coverage: den / all } : undefined)
      : missing(none0 ? STATUS.NOT_APPLICABLE : STATUS.NOT_AVAILABLE, none0 ? 'the scope holds no pure debt or hybrid mutual fund' : `no pure debt or hybrid mutual fund of the scope has a ${what}`, prov(what));
    const none = missing(STATUS.NOT_APPLICABLE, 'no pure debt or hybrid mutual fund of the scope has the figure', prov(what));
    const baseProv = { sources: ['MF_PERF'], method: `engine: debt exposure of the pure debt and hybrid mutual funds that have a ${what}` };
    return {
      value, included: n.pure, excluded: pure.length - n.pure, hybridIncluded: n.hybrid, hybridExcluded: hybrids.length - n.hybrid,
      base: den > 0 ? present(den, 'cr', baseProv) : none,
      outside: {
        holdingIds: outIds,
        cr: den > 0 ? present(out, 'cr', baseProv) : none,
        lookedThrough: den > 0 ? present((den - out) / den, 'ratio', { ...baseProv, method: `engine: the part of that exposure whose funds the debt look-through covers` }) : none,
      },
    };
  };
  return { ytm: average('YTM', 'pct', 'yield to maturity'), modifiedDuration: average('ModDur', 'years', 'modified duration') };
}

export const ISSUER_SHARES_EXCEED_TEXT = "issuer shares exceed the scheme's debt";
const ISSUER_PROV: Provenance = { sources: [], method: "engine: the issuers' shares over the scheme's debt as its record states it (its rating mix)" };

/**
 * KI-039 (Q-80 c default): the share of one scheme's debt its issuer list covers, 'pct'. The list is the source's top 30
 * (ingest/vendor/analytics.ts); the total is the sum of the record's rating mix, which the source gives over every paper of
 * the same debt, cash included. Issuers adding to the total within SUM_TOLERANCE (the engine's rounding tolerance, in
 * percentage points): 100, whatever their number; less: their sum over the total (a short list is never assumed
 * complete); more: not available, never capped. A total not stated or zero: not available, never 100.
 */
export function issuerCoverageOf(sleeve: { ratings: readonly WeightRow[]; issuers: readonly WeightRow[] }): Value<number> {
  const total = sleeve.ratings.reduce((s, r) => s + r.pct, 0);
  if (sleeve.ratings.length === 0) return missing(STATUS.NOT_AVAILABLE, "the scheme's record states no total for its debt (no rating mix)", ISSUER_PROV);
  if (!(total > 0)) return missing(STATUS.NOT_AVAILABLE, "the scheme's record states a debt total of zero", ISSUER_PROV);
  const sum = sleeve.issuers.reduce((s, r) => s + r.pct, 0);
  if (sum > total + SUM_TOLERANCE) return missing(STATUS.NOT_AVAILABLE, ISSUER_SHARES_EXCEED_TEXT, ISSUER_PROV);
  return present(Math.abs(sum - total) <= SUM_TOLERANCE ? 100 : (sum / total) * 100, 'pct', ISSUER_PROV);
}

/** KI-039: the issuer coverage of the block's members, value-weighted by debt exposure. */
type IssuerCoverage = DebtLookthrough['issuerCoverage'];
function issuerCoverage(members: readonly Item[]): IssuerCoverage {
  let num = 0;
  let den = 0;
  let all = 0;
  const schemes: IssuerCoverage['schemes'] = [];
  const without: HoldingId[] = [];
  for (const x of members) {
    const pct = issuerCoverageOf(x.lt.debt!);
    const exp = exposureOf(x, 'debt');
    all += exp;
    schemes.push({ holdingId: x.h.id, sourceKey: x.lt.sourceKey, pct });
    if (pct.kind === 'value') { num += pct.v * exp; den += exp; } else without.push(x.h.id);
  }
  const prov = { sources: [], method: 'engine: the issuer coverage of each debt scheme, weighted by its debt exposure, over the schemes that have one' };
  const pct: Value<number> = den > 0 ? present(num / den, 'pct', prov, den < all ? { coverage: den / all } : undefined)
    : missing(members.length > 0 ? STATUS.NOT_AVAILABLE : STATUS.NOT_APPLICABLE, members.length > 0 ? 'no debt scheme of the scope has an issuer coverage' : 'the scope has no debt look-through', prov);
  return { pct, schemes, without };
}

const sumOf = (xs: readonly Amount[]): number => xs.reduce((s, a) => s + a.cr, 0);
const besideLine = (key: string, label: string, xs: readonly Amount[]): Amount[] => (xs.length > 0 ? [{ key, label, cr: sumOf(xs) }] : []);

/** CR-0040 (item 4): the bonds held directly without a record join the issuer their name gives: the look-through's own line of
 * that issuer (its largest, when it is spelled in two ways), else a line of their own. */
function addDirectBonds(issuer: Map<string, Amount>, items: readonly Item[]): Item[] {
  const bonds = items.filter((x) => x.lt.bondIssuer !== undefined && x.cmv > 0);
  const fromFunds = [...issuer.values()].sort((a, b) => b.cr - a.cr || (a.label < b.label ? -1 : 1));
  const lineOf = new Map<string, string>();
  for (const a of fromFunds) if (!lineOf.has(issuerKey(a.label))) lineOf.set(issuerKey(a.label), a.key);
  for (const x of bonds) {
    const name = x.lt.bondIssuer!;
    const k = issuerKey(name);
    if (!lineOf.has(k)) lineOf.set(k, name);
    addAmount(issuer, lineOf.get(k)!, name, x.cmv);
  }
  return bonds;
}

/** The debt block of a scope. `held`: the same holdings as held, where an item of `items` is an arbitrage fund's debt part. */
export function computeDebt(items: readonly Item[], map: RatingMap, mfPerf: Block | null, held: readonly Item[] = items): DebtLookthrough {
  const b = blockOf(items, 'debt');
  const sector = new Map<string, Amount>();
  const rating = new Map<string, Amount>();
  const issuer = new Map<string, Amount>();
  const cashByHolding: DebtLookthrough['cashByHolding'] = [];
  for (const x of b.members) {
    const s = x.lt.debt!;
    const exp = exposureOf(x, 'debt');
    let cash = 0;
    for (const r of s.sectors) addAmount(sector, r.label, r.label, (r.pct / 100) * exp);
    for (const r of s.ratings) {
      addAmount(rating, r.label, r.label, (r.pct / 100) * exp);
      // CR-0027 round 3: the holding's own cash, by the rating map's group (as groupAmounts reads it)
      if (ratingOf(map, r.label)?.group === CASH_GROUP) cash += (r.pct / 100) * exp;
    }
    for (const r of s.issuers) addAmount(issuer, r.label, r.label, (r.pct / 100) * exp);
    cashByHolding.push({ holdingId: x.h.id, exposureCr: exp, cashCr: cash });
  }
  const ratings = [...rating.values()];
  const placeOf = (a: Amount): string | undefined => ratingOf(map, a.label)?.place;
  const notCredit = ratings.filter((a) => (BESIDE as readonly (string | undefined)[]).includes(placeOf(a)));
  const bonds = addDirectBonds(issuer, items);
  const issuerLines = [...issuer.values()];
  const notIssuers = issuerLines.filter((a) => notAnIssuer(a.label) !== null);
  const directCr = bonds.reduce((s, x) => s + x.cmv, 0);
  const issuerProv: Provenance = bonds.length === 0 ? b.prov : { ...b.prov, method: 'engine: the debt looked through and the market value of the bonds held directly without a look-through record' };
  const issuerCommon = { basis: 'debt-exposure' as const, exposure: b.total + directCr, prov: issuerProv };
  const common = { basis: 'debt-exposure' as const, exposure: b.total, prov: b.prov };
  const under = { kind: 'under' as const, thresholdPct: DEBT_OTHERS_THRESHOLD_PCT };
  const folded = (what: string): string => underLabel(what, DEBT_OTHERS_THRESHOLD_PCT);
  return {
    ...publicBlock(b),
    buckets: ratingBuckets(ratings, b.total, map, b.prov),
    ratingGroups: buildSeries({ ...common, dimension: 'rating-group', amounts: groupAmounts(ratings, map), order: GROUP_ORDER, rule: { kind: 'none' }, restLabel: REST_DEBT }),
    ratings: buildSeries({ ...common, dimension: 'credit-rating', amounts: ratings.filter((a) => !notCredit.includes(a)), beside: besideLine('not-credit', NOT_RATINGS, notCredit), foldSmallBeside: true, rule: under, foldedLabel: folded('ratings'), restLabel: REST_DEBT }),
    sectors: buildSeries({ ...common, dimension: 'debt-sector', amounts: [...sector.values()], rule: under, foldedLabel: folded('sectors'), restLabel: REST_DEBT }),
    issuers: buildSeries({ ...issuerCommon, dimension: 'issuer', amounts: issuerLines.filter((a) => !notIssuers.includes(a)), beside: besideLine('not-issuers', NOT_ISSUERS, notIssuers), rule: under, foldedLabel: folded('issuers'), restLabel: REST_ISSUERS }),
    notIssuers: buildSeries({ ...issuerCommon, dimension: 'issuer', amounts: notIssuers, beside: [{ key: 'issuers', label: 'The issuers and what the source does not list', cr: b.total + directCr - sumOf(notIssuers) }], rule: { kind: 'none' }, restLabel: REST_ISSUERS }),
    issuerBase: {
      exposure: directCr > 0 ? present(b.total + directCr, 'cr', issuerProv) : b.exposure,
      directBonds: { holdingIds: bonds.map((x) => x.h.id), cr: present(directCr, 'cr', issuerProv) },
    },
    ...debtAverages(held, mfPerf, new Set((held === items ? b.members : held.filter((x) => exposureOf(x, 'debt') > 0)).map((x) => x.h.id))),
    issuerCoverage: issuerCoverage(b.members),
    cashByHolding,
  };
}
