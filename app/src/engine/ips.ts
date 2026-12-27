// IPS Profile compliance (parity rows U-17, E-51; slide C-12): the live page's getIPSData (11_app_ui.js "renderIPS")
// ported rule for rule: the 28 rows, each row's actual and its deviation from the band.
// The owner's accepted correction OD-13 (KI-066, NEW-20): every share is measured on market value, the hybrid schemes'
// sleeves included. The live page's equity and debt were the look-through exposures (holdings with look-through data
// only) over the book; here they are the Equity (Debt) class's market value plus each Hybrid holding's equity (debt)
// sleeve, so every row that divided by the equity exposure divides by that. A family with no unlisted holding shows a
// dash on the three unlisted rows, not a breach. Rule 2b of the port: an input that is missing is a dash with its reason,
// never 0 (the BBB row, which the rating groups do not measure apart, is one). CR-0024 (both pages): the Single Scheme row
// reads a scheme's total in the scope, its plans, options, folios and holders added; schemes only (schemeLineKeys). CR-0027
// round 2 (both pages, D268): a hybrid with no split on file is on no allocation row and its value is stated
// (ipsUnsplitHybrid); a hybrid's debt sleeve is at most what its equity sleeve leaves. CR-0027 round 4 (both pages, the
// owner's rulings of 22 Dec 2026): an arbitrage fund counts on the Debt row but for the equity its portfolio data states is
// not hedged; with no hedge stated, the whole fund (ipsArbitrage states the amount). Everything else is the live page's.

import type { Holding } from '../model/holding.ts';
import type { HoldingId } from '../model/ids.ts';
import type { AssetAllocation, LiquidityAllocation, Totals } from '../model/review.ts';
import type { HoldingLookthrough, LookthroughSeries, ScopeLookthrough } from '../model/lookthrough.ts';
import type { CostResult } from './cost.ts';
import { costGroupOf } from './cost.ts';
import { assetKeyOf } from './aggregate/allocation.ts';
import { isIncluded } from './aggregate/totals.ts';
import { legacyDirectEquity } from './classify/direct-equity.ts';
import { IPS_ROW_SHAPES, parseIpsRange, type IpsKey, type IpsUnit } from './ips-rows.ts';
import { MODEL_PORTFOLIOS, PROFILE_INDEX_DEFAULT } from './ips-profiles.ts';
import { nameKey } from './match/normalize.ts';
import { holdingClass, parseProductClassRules } from './match/product-class.ts';
import { CLASSES_NOT_FUNDS } from './overlap.ts';
import { isArbitrageCategory } from './lookthrough/hybrid.ts';
import rawRules from '../../../data/refdata/PRODUCT_CLASS_RULES.json' with { type: 'json' };

// CR-0025: the profiles and their bands are data/owner/model-portfolios.json (engine/ips-profiles.ts reads and checks it):
// three profiles, Conservative, Balanced and Growth. Before CR-0025 the table had five (Conservative, Moderately Conservative,
// Balanced, Moderately Aggressive, Aggressive); the file carries the Conservative, Balanced and Aggressive bands, the last
// under the name Growth (the owner confirms the name). The row structure is engine/ips-rows.ts.
export type { IpsKey, IpsUnit } from './ips-rows.ts';
export { parseIpsRange, ipsBandText } from './ips-rows.ts';
/** The profile names, in the file's order (Conservative, Balanced, Growth). */
export const IPS_PROFILES: readonly string[] = MODEL_PORTFOLIOS.profiles.map((p) => p.name);
/** The starting profile of a family: the file's defaultProfile (Balanced, as the live page starts). */
export const IPS_DEFAULT_PROFILE = PROFILE_INDEX_DEFAULT;

/** [section, sub-type, particulars, each profile's band (the file's, before the analyst's overrides), the actual's key, its
 * unit]. A reader that must follow the analyst's overrides reads engine/ips-profiles.ts resolveIps instead of column 3. */
export type IpsRowDef = readonly [string | null, string | null, string, readonly string[], IpsKey, IpsUnit];

export const IPS_ROWS: readonly IpsRowDef[] = IPS_ROW_SHAPES.map((r): IpsRowDef => [r[0], r[1], r[2], MODEL_PORTFOLIOS.profiles.map((p) => p.limits[r[3]]), r[3], r[4]]);

/** CR-0024: one line of the Single Scheme row, a scheme's holdings in the scope added together. */
export type IpsSchemeLine = {
  key: string;
  /** The largest holding's name as written (the first in file order on a tie). */
  name: string;
  /** Crore: the sum of its holdings' market values. */
  cmv: number;
  holdings: Array<{ id: HoldingId; name: string; client: string | null; cmv: number }>;
};

/** An actual: a fraction (years for the duration), or null with the reason it is not computed. The Single Scheme row's
 * actual carries the line it reads (CR-0024). */
export type IpsActual = { v: number; why: null; line?: IpsSchemeLine } | { v: null; why: string };

export type IpsInput = {
  holdings: readonly Holding[];
  totals: Totals;
  assets: AssetAllocation;
  liquidity: LiquidityAllocation;
  /** The family scope's look-through (null: none computed), and each holding's record. */
  family: ScopeLookthrough | null;
  lookthroughs: ReadonlyMap<HoldingId, HoldingLookthrough> | null;
  /** engine/cost.ts on the whole book, each holding at its own plan (the Portfolio Cost row reads `fullWtdSum`). */
  cost: CostResult | null;
};

export const WHY = {
  noBook: 'the book has no market value',
  noEquity: 'the book holds no equity',
  noUnlisted: 'the family holds no unlisted equity',
  noEquityLt: 'no equity look-through for the book',
  noDebtLt: 'no debt look-through for the book',
  noLt: 'no equity or debt look-through for the book',
  bbb: 'not measured apart: the rating groups count BBB and below in AA & below',
  noDuration: 'no modified duration for the debt held',
  noIssuer: 'no issuer listed for the debt held',
  noSector: 'no sector ranked for the equity held',
  noStock: 'no company listed for the equity held',
  noAmc: 'the book holds no mutual fund with a fund house',
  noAmcLt: 'the fund houses are not computed for the book',
  noLiquidity: 'no liquidity category for the book',
  noCost: 'no holding of the book has an expense ratio',
} as const;

const val = (v: number): IpsActual => ({ v, why: null });
const no = (why: string): IpsActual => ({ v: null, why });
const cmvOf = (h: Holding): number => (h.cmv.kind === 'value' ? h.cmv.v : 0);
const num = (x: { kind: string; v?: unknown }): number => (x.kind === 'value' ? (x.v as number) : 0);

/** The share (a fraction of the series' basis) of the line of a label, 0 when the series has none. */
function lineShare(s: LookthroughSeries, label: string): number {
  const l = s.lines.find((x) => x.label === label || x.key === label);
  return l ? num(l.pct) / 100 : 0;
}
/** The largest line of a series that names something (the live page's first row of a list sorted largest first). */
function topShare(s: LookthroughSeries): number | null {
  let best: number | null = null;
  for (const l of s.lines) if (l.kind === 'component' && l.pct.kind === 'value' && (best === null || l.pct.v > best)) best = l.pct.v;
  return best === null ? null : best / 100;
}

/**
 * CR-0024 (KI-530, D246, round 2 D254): the Single Scheme row is about schemes. Its lines are the pooled products only:
 *   - a mutual fund (an ETF is class MF on both pages) or a SIF: its matched scheme whatever the plan or option, the
 *     normalised name of its vendor key (nameKey drops the plan and option words: Regular and Direct, Growth and IDCW of one
 *     scheme are one line; two schemes of one house stay two);
 *   - a PMS strategy or an AIF: its matched record, by its exact key (two strategies of one manager can share a normalised
 *     name, so the name is not used for them);
 *   - a pooled fund of a PRODUCT_CLASS_RULES class that is no security (GIFT City funds, Offshore funds: overlap.ts
 *     CLASSES_NOT_FUNDS lists the others), which has no record: by its name.
 * A fund the matcher did not identify joins a line when its name as written gives the same key the line already uses
 * (nameKey of the name for a mutual fund, SIF or pooled fund; the exact name for a PMS or AIF): the line of the one matched
 * scheme that name belongs to, else the other unmatched holdings of that key; never a fuzzy guess, and two different matched
 * schemes are never joined (a name two of them share joins neither). A directly held share or bond, a fixed deposit, a
 * REIT or InvIT and P2P lending are no scheme and are not on this row: the single-stock and single-issuer rows read them.
 * The live page's getIPSData keys its holdings the same way.
 */
type SchemeId = { cls: 'MF' | 'SIF' | 'PMS' | 'AIF' | 'FUND'; record: string | null; written: string };
const SHARED_RULES = parseProductClassRules(rawRules);

/** The scheme identity of a holding, or null when it is no scheme (a share, a bond and the other securities). */
export function schemeIdOf(h: Holding): SchemeId | null {
  const ref = h.instrument;
  const cls = ref?.productClass ?? null;
  const key = ref?.vendorKey || null;
  const byName = (c: SchemeId['cls']): SchemeId => ({ cls: c, record: key === null ? null : nameKey(key), written: nameKey(h.instrumentName) });
  if (cls === 'MF' || cls === 'SIF') return byName(cls);
  if (cls === 'PMS' || cls === 'AIF') return { cls, record: key, written: h.instrumentName };
  if (cls === null && legacyDirectEquity(h.productLabel ?? h.product)) return null;
  const c = holdingClass(h.productLabel ?? h.product, SHARED_RULES, h.instrumentName);
  if (c.kind === 'other') return CLASSES_NOT_FUNDS.has(c.label) ? null : { cls: 'FUND', record: null, written: nameKey(h.instrumentName) };
  if (cls === null) return byName(c.productClass === 'SIF' ? 'SIF' : c.productClass === 'PMS' || c.productClass === 'AIF' ? c.productClass : 'MF');
  return null;
}

/** CR-0024: each holding's line key (null: no scheme), by the rule above. */
export function schemeLineKeys(holdings: readonly Holding[]): Array<string | null> {
  const ids = holdings.map(schemeIdOf);
  // the matched schemes a key belongs to: its record key, and the name as written of each of its holdings
  const owners = new Map<string, Set<string>>();
  const own = (k: string, rec: string): void => { const s = owners.get(k); if (s) s.add(rec); else owners.set(k, new Set([rec])); };
  for (const id of ids) {
    if (!id || id.record === null || !id.written && !id.record) continue;
    const rec = `${id.cls}:${id.record}`;
    own(rec, rec);
    if (id.written) own(`${id.cls}:${id.written}`, rec);
  }
  return ids.map((id, i) => {
    if (!id) return null;
    if (id.record !== null) return `${id.cls}:${id.record}`;
    if (!id.written) return `holding:${holdings[i]!.id}`;
    const k = `${id.cls}:${id.written}`;
    const o = owners.get(k);
    return o && o.size === 1 ? [...o][0]! : `name:${k}`;
  });
}

/** CR-0024: the lines of the holdings in scope (included schemes only), in the order each first appears. */
export function ipsSchemeLines(holdings: readonly Holding[]): IpsSchemeLine[] {
  const inc = holdings.filter(isIncluded);
  const keys = schemeLineKeys(inc);
  const by = new Map<string, IpsSchemeLine & { top: number }>();
  inc.forEach((h, i) => {
    const k = keys[i];
    if (k === null || k === undefined) return;
    const v = cmvOf(h);
    let l = by.get(k);
    if (!l) by.set(k, (l = { key: k, name: h.instrumentName, cmv: 0, holdings: [], top: v }));
    else if (v > l.top) { l.top = v; l.name = h.instrumentName; }
    l.cmv += v;
    l.holdings.push({ id: h.id, name: h.instrumentName, client: h.clientLabel, cmv: v });
  });
  return [...by.values()].map(({ top: _t, ...l }) => l);
}

/**
 * The classes' market values and the Hybrid holdings' sleeves on market value (OD-13), crore. CR-0027 round 2, the
 * Moderator's ruling D268:
 *   - B: a Hybrid holding's debt sleeve is min(the vendor's debt weight, 100 minus its equity weight), so that a holding
 *     never counts for more than its value (an arbitrage fund's debt rows, negative ones included, can add up to more than
 *     what its equity leaves);
 *   - A: a Hybrid holding with neither an equity nor a debt sleeve has no split on file: it is on no allocation row, and its
 *     market value is `unsplit`.
 * The live page's getIPSData measures the same (the sleeves of its analytics pass, capped alike).
 */
function allocationBasis(inp: IpsInput, holdings: readonly Holding[]): AllocationBasis & { roundThree: AllocationBasis } {
  const cls = { Equity: 0, Debt: 0, Hybrid: 0, 'REITs/InvITs': 0, Commodity: 0 } as Record<string, number>;
  for (const b of inp.assets.assets) if (b.asset in cls) cls[b.asset] = num(b.line.cmv);
  // CR-0027 round 4: the arbitrage funds apart; `all` keeps every Hybrid holding, for the measures of round 3 (the cash row)
  const splits: HybridSplit[] = [], all: HybridSplit[] = [];
  const arbitrage: ArbitrageFund[] = [];
  for (const h of holdings) {
    const a = assetKeyOf(h);
    const lt = inp.lookthroughs?.get(h.id);
    const arb = ARBITRAGE_CLASSES.has(a) && isArbitrageFund(h.categoryLabel, h.instrumentName);
    if (arb) arbitrage.push({ cls: a as ArbitrageFund['cls'], cmv: cmvOf(h), unhedgedEquityPct: statedUnhedgedEquityPct(lt) });
    if (a !== 'Hybrid') continue;
    const s: HybridSplit = { cmv: cmvOf(h), equityPct: lt?.equity ? lt.equity.weightPct : null, debtPct: lt?.debt ? lt.debt.weightPct : null };
    all.push(s);
    if (!arb) splits.push(s);
  }
  const c = { eqCMV: cls.Equity!, debtCMV: cls.Debt!, reitCMV: cls['REITs/InvITs']!, commodityCMV: cls.Commodity! };
  return { ...allocationBasisOf(c, splits, arbitrage), roundThree: allocationBasisOf(c, all) };
}

/** CR-0027 round 4: the asset classes whose arbitrage funds the rule counts (a fund in any other class keeps its class). */
export const ARBITRAGE_CLASSES: ReadonlySet<string> = new Set(['Equity', 'Debt', 'Hybrid']);
/** A fund of funds by its name or category (both pages' look-through test, 07_engine.js and lookthrough/provider.ts). */
const FUND_OF_FUNDS = /\bfofs?\b|fund of funds?/i;
/**
 * CR-0027 round 4: an arbitrage fund for the IPS allocation rows. Its category, the base file's category column that both
 * pages already read for a fund's category (the look-through's routing test, 07_engine.js "arbitrage treated as HYBRID for
 * ANALYTICS" and lookthrough/hybrid.ts isArbitrageCategory), names arbitrage, and it is no fund of funds (an "income plus
 * arbitrage" fund of funds keeps its class). Never by the name alone.
 */
export function isArbitrageFund(category: string | null, name: string): boolean {
  return isArbitrageCategory(category) && !FUND_OF_FUNDS.test(`${name} ${category ?? ''}`);
}
/** CR-0027 round 4: the equity of an arbitrage fund that is not hedged, percent of the fund, where its portfolio data states
 * the hedge: the vendor's short futures legs and sold options (the look-through's hedged share 'rows', lookthrough/hybrid.ts),
 * gross equity less the legs, at least 0 (legs larger than the shares hedge all of them). Null when no hedge is stated (no
 * legs listed: the arbitrage flag only, or no equity record). */
export function statedUnhedgedEquityPct(lt: HoldingLookthrough | null | undefined): number | null {
  const e = lt?.equity;
  if (!e || e.hedgedFrom !== 'rows' || !(e.hedgedPct > 0)) return null;
  return Math.max(0, e.weightPct * (1 - e.hedgedPct / 100));
}

/** CR-0020 (W-235): one Hybrid holding as the allocation rows read it: its market value (crore) and its equity and debt
 * sleeves, percent of that value (null: no such sleeve on file). */
export type HybridSplit = { cmv: number; equityPct: number | null; debtPct: number | null };
/** CR-0027 round 4: one arbitrage fund (isArbitrageFund) as the allocation rows read it: its asset class, its market value
 * (crore) and the equity its portfolio data states is not hedged, percent of that value (null: no hedge stated). */
export type ArbitrageFund = { cls: 'Equity' | 'Debt' | 'Hybrid'; cmv: number; unhedgedEquityPct: number | null };
/** The classes' market values and the Hybrid sleeves (crore) the four allocation rows are measured on. CR-0027 round 4: the
 * arbitrage funds apart (their values are in eqCMV, debtCMV and the Hybrid sleeves of none): `arbOut` the Equity class and
 * `arbDebtOut` the Debt class values taken out, `arbEq` the unhedged equity stated, `arbDebt` the rest of each fund, counted
 * on Debt, of which `arbByHedge` funds that state a hedge and `arbWhole` funds that state none. */
export type AllocationBasis = { eqCMV: number; debtCMV: number; reitCMV: number; commodityCMV: number; hyEq: number; hyDebt: number; unsplit: number;
  arbOut: number; arbDebtOut: number; arbEq: number; arbDebt: number; arbByHedge: number; arbWhole: number };

/**
 * CR-0020 (W-235): the one rule of the four IPS allocation rows, shared by both dashboards (the new dashboard's IPS table
 * through allocationBasis above; the current dashboard's CIO pages through app/src/insights/legacy-adapter.ts, on its own
 * holdings and the sleeves its IPS tab reads), so that the rule is written once. The rule of CR-0027 rounds 1 and 2 (OD-13,
 * D268): each Hybrid holding adds its equity sleeve to Equity and its debt sleeve, at most what its equity sleeve leaves,
 * to Debt; a Hybrid holding with neither sleeve has no split on file and is `unsplit`, on no row.
 */
export function allocationBasisOf(cls: { eqCMV: number; debtCMV: number; reitCMV: number; commodityCMV: number }, hybrids: readonly HybridSplit[],
  arbitrage: readonly ArbitrageFund[] = []): AllocationBasis {
  let hyEq = 0, hyDebt = 0, unsplit = 0;
  // CR-0027 round 4 (the owner's rulings of 22 Dec 2026, "Count as debt", "Whole fund as debt", "Arbitrage funds only"): an
  // arbitrage fund counts on the Debt row for its whole value but the equity its portfolio data states is not hedged, which
  // stays on Equity; a Debt-class fund was on Debt already and stays whole there. The caller leaves a Hybrid arbitrage fund
  // out of `hybrids`; its Equity or Debt class value is taken out here, so no fund counts for more than its value.
  let arbOut = 0, arbDebtOut = 0, arbEq = 0, arbDebt = 0, arbByHedge = 0, arbWhole = 0;
  for (const a of arbitrage) {
    if (a.cls === 'Equity') arbOut += a.cmv;
    if (a.cls === 'Debt') arbDebtOut += a.cmv;
    const e = a.cls !== 'Debt' && a.unhedgedEquityPct !== null ? (a.cmv * Math.min(100, a.unhedgedEquityPct)) / 100 : 0;
    arbEq += e;
    arbDebt += a.cmv - e;
    if (a.unhedgedEquityPct !== null && a.cls !== 'Debt') arbByHedge += a.cmv - e; else arbWhole += a.cmv;
  }
  for (const s of hybrids) {
    const v = s.cmv;
    if (s.equityPct === null && s.debtPct === null) { unsplit += v; continue; }
    const e = s.equityPct !== null ? s.equityPct : 0;
    hyEq += v * e / 100;
    if (s.debtPct !== null) hyDebt += v * Math.min(s.debtPct, Math.max(0, 100 - e)) / 100;
  }
  return { eqCMV: cls.eqCMV, debtCMV: cls.debtCMV, reitCMV: cls.reitCMV, commodityCMV: cls.commodityCMV, hyEq, hyDebt, unsplit, arbOut, arbDebtOut, arbEq, arbDebt, arbByHedge, arbWhole };
}

/** CR-0020 (W-235): the four allocation rows' actuals (fractions of the book) and the equity and debt measures (crore) the
 * other rows divide by, from the basis; REITs/InvITs and Commodities are their classes' market values (D268 A). */
export function allocationShares(b: AllocationBasis, total: number): { eqExp: number; debtExp: number; effEq: number; effDebt: number; reit: number; commodity: number } {
  const eqExp = b.eqCMV - b.arbOut + b.hyEq + b.arbEq;
  const debtExp = b.debtCMV - b.arbDebtOut + b.hyDebt + b.arbDebt;
  return { eqExp, debtExp, effEq: eqExp / total, effDebt: debtExp / total, reit: b.reitCMV / total, commodity: b.commodityCMV / total };
}

/**
 * CR-0027 round 3: the cash share of the debt look-through on the debt the Debt row counts. Each holding of the debt block
 * weighs its own cash share by its debt exposure, except that a Hybrid holding weighs it by its capped debt sleeve
 * (allocationBasis B: min(the vendor's debt weight, 100 minus its equity weight)), so that the cash of a fund never rests
 * on more debt than the Debt row counts for it. With no Hybrid holding capped this is the block's own "Cash & Equivalents"
 * share. The live page's getIPSData measures the same (its debt analytics' cash by holding, capped alike).
 */
function debtCashShare(inp: IpsInput, holdings: readonly Holding[], debt: NonNullable<ScopeLookthrough['debt']>): number {
  const byId = new Map(holdings.map((h) => [h.id, h] as const));
  let cash = 0, weight = 0;
  for (const c of debt.cashByHolding) {
    if (!(c.exposureCr > 0)) continue;
    const h = byId.get(c.holdingId);
    let w = c.exposureCr;
    if (h && assetKeyOf(h) === 'Hybrid') {
      const lt = inp.lookthroughs?.get(h.id);
      const e = lt?.equity ? lt.equity.weightPct : 0;
      if (lt?.debt) w = Math.min(c.exposureCr, (cmvOf(h) * Math.max(0, 100 - e)) / 100);
    }
    cash += (c.cashCr / c.exposureCr) * w;
    weight += w;
  }
  return weight > 0 ? cash / weight : 0;
}

/** CR-0027 round 2 (D268 A): the Hybrid holdings with no equity and debt split on file, which no allocation row counts: their
 * market value (crore) and its share of the book; null when there are none (nothing is printed then). */
export function ipsUnsplitHybrid(inp: IpsInput): { cr: number; share: number } | null {
  const holdings = inp.holdings.filter(isIncluded);
  const total = inp.totals.cmv.kind === 'value' ? inp.totals.cmv.v : 0;
  if (!(total > 0)) return null;
  const { unsplit } = allocationBasis(inp, holdings);
  return unsplit > 0 ? { cr: unsplit, share: unsplit / total } : null;
}

/** CR-0027 round 4: the arbitrage funds' value counted on the Debt row (crore) and its share of the book, with the part of it
 * from funds whose portfolio data states the hedge (`byHedge`) and from funds that state none, counted whole (`whole`); null
 * when there are none (nothing is printed then). */
export function ipsArbitrage(inp: IpsInput): { cr: number; share: number; byHedge: number; whole: number } | null {
  const holdings = inp.holdings.filter(isIncluded);
  const total = inp.totals.cmv.kind === 'value' ? inp.totals.cmv.v : 0;
  if (!(total > 0)) return null;
  const b = allocationBasis(inp, holdings);
  return b.arbDebt !== 0 ? { cr: b.arbDebt, share: b.arbDebt / total, byHedge: b.arbByHedge, whole: b.arbWhole } : null;
}

/** The asset classes the IPS allocation rows read (Equity and Debt with the Hybrid sleeves, REITs/InvITs, Commodities). */
export const IPS_CLASSES: ReadonlySet<string> = new Set(['Equity', 'Debt', 'Hybrid', 'REITs/InvITs', 'Commodity']);

/** CR-0027 round 3 (R2-2): the holdings in no asset class the IPS rows read (an AIF under "Others", a label that is no class
 * name: Unknown), which no allocation row counts: their market value (crore) and its share of the book; null when it is
 * zero (nothing is printed then). */
export function ipsUnclassed(inp: IpsInput): { cr: number; share: number } | null {
  const total = inp.totals.cmv.kind === 'value' ? inp.totals.cmv.v : 0;
  if (!(total > 0)) return null;
  const cr = inp.holdings.filter(isIncluded).filter((h) => !IPS_CLASSES.has(assetKeyOf(h))).reduce((s, h) => s + cmvOf(h), 0);
  return cr !== 0 ? { cr, share: cr / total } : null;
}

export function ipsActuals(inp: IpsInput): Record<IpsKey, IpsActual> {
  const holdings = inp.holdings.filter(isIncluded);
  const total = inp.totals.cmv.kind === 'value' ? inp.totals.cmv.v : 0;
  const out = {} as Record<IpsKey, IpsActual>;
  if (!(total > 0)) {
    for (const r of IPS_ROWS) out[r[4]] = no(WHY.noBook);
    return out;
  }
  const basis = allocationBasis(inp, holdings);
  const { hyEq } = basis;
  // CR-0027 round 2 (D268 A): REITs/InvITs and Commodities are their classes' market values; a hybrid with no split on file
  // is on no row (ipsUnsplitHybrid states its value). CR-0020 (W-235): allocationShares is the one rule both dashboards call
  const sh = allocationShares(basis, total);
  const { eqExp, debtExp } = sh;
  out.effEq = val(sh.effEq);
  out.effDebt = val(sh.effDebt);
  out.reit = val(sh.reit);
  out.commodity = val(sh.commodity);

  // listed and unlisted equity
  let listedCMV = 0, unlistedCMV = 0, intlCMV = 0, dirUnlistedCMV = 0, fundUnlistedCMV = 0;
  for (const h of holdings) {
    const cat = (h.categoryLabel ?? '').toLowerCase(), prod = (h.productLabel ?? h.product ?? '').toLowerCase(), nm = h.instrumentName.toLowerCase();
    const v = cmvOf(h);
    // CR-0027 round 4: an Equity-class arbitrage fund is listed equity only for its unhedged equity (basis.arbEq, below)
    if (assetKeyOf(h) === 'Equity' && isArbitrageFund(h.categoryLabel, h.instrumentName)) continue;
    if (assetKeyOf(h) === 'Equity') {
      const isUnlisted = /unlisted|pre.?ipo/i.test(cat) || /unlisted|pre.?ipo/i.test(prod);
      if (isUnlisted) {
        unlistedCMV += v;
        if (legacyDirectEquity(h.productLabel ?? h.product) || /direct/i.test(prod)) dirUnlistedCMV += v;
        else fundUnlistedCMV += v;
      } else listedCMV += v;
      if (!isUnlisted && (/international|global|overseas|us equity|world/i.test(nm) || /international|global|overseas/i.test(prod) || /international|global/i.test(cat))) intlCMV += v;
    } else {
      // unlisted AIF and private-equity funds are economically unlisted equity, through funds
      const pe = /private.?equity|pe.?fund|pe.?opport|venture.?fund/i;
      if (costGroupOf(h) === 'AIF' || pe.test(prod) || pe.test(cat) || /private.?equity|pe.?fund|pe.?opport/i.test(nm)) { fundUnlistedCMV += v; unlistedCMV += v; }
    }
  }
  const effListedEq = listedCMV + hyEq + basis.arbEq;
  out.listedOfEq = eqExp > 0 ? val(effListedEq / eqExp) : no(WHY.noEquity);
  out.unlistedOfEq = unlistedCMV > 0 ? (eqExp > 0 ? val(unlistedCMV / eqExp) : no(WHY.noEquity)) : no(WHY.noUnlisted);
  out.dirUnlisted = unlistedCMV > 0 ? val(dirUnlistedCMV / unlistedCMV) : no(WHY.noUnlisted);
  out.fundUnlisted = unlistedCMV > 0 ? val(fundUnlistedCMV / unlistedCMV) : no(WHY.noUnlisted);
  out.intlEq = eqExp > 0 ? val(intlCMV / eqExp) : no(WHY.noEquity);

  // the look-through: market cap, ratings, concentration (shares of the looked-through equity or debt)
  const eq = inp.family?.equity ?? null, debt = inp.family?.debt ?? null;
  const hasEq = !!eq && eq.exposure.kind === 'value' && eq.exposure.v > 0;
  const hasDebt = !!debt && debt.exposure.kind === 'value' && debt.exposure.v > 0;
  out.lgCap = hasEq ? val(lineShare(eq!.marketCap, 'Large Cap')) : no(WHY.noEquityLt);
  out.mdCap = hasEq ? val(lineShare(eq!.marketCap, 'Mid Cap')) : no(WHY.noEquityLt);
  out.smCap = hasEq ? val(lineShare(eq!.marketCap, 'Small Cap')) : no(WHY.noEquityLt);
  const g = (k: string): number => (hasDebt ? lineShare(debt!.ratingGroups, k) : 0);
  out.rtSOV = hasDebt ? val(g('SOV')) : no(WHY.noDebtLt);
  out.rtAAA = hasDebt ? val(g('AAA/A1+') + g('Cash & Equivalents')) : no(WHY.noDebtLt);
  out.rtAAp = hasDebt ? val(g('AA+')) : no(WHY.noDebtLt);
  out.rtAA = hasDebt ? val(g('AA & Below')) : no(WHY.noDebtLt);
  out.rtBBB = hasDebt ? no(WHY.bbb) : no(WHY.noDebtLt);
  out.rtUR = hasDebt ? val(g('UNRATED')) : no(WHY.noDebtLt);
  const md = debt?.modifiedDuration.value;
  out.modDur = md && md.kind === 'value' ? val(md.v) : no(hasDebt ? WHY.noDuration : WHY.noDebtLt);

  // CR-0040 (item 4): the issuer rows hold the bonds held directly, also where no debt fund is looked through
  const base = debt?.issuerBase.exposure;
  const hasIssuers = hasDebt || (!!base && base.kind === 'value' && base.v > 0);
  const issuer = hasIssuers ? topShare(debt!.issuers) : null;
  out.snIssuer = issuer !== null ? val(issuer) : no(hasDebt ? WHY.noIssuer : WHY.noDebtLt);
  const sector = hasEq ? topShare(eq!.sectors) : null;
  out.snSector = sector !== null ? val(sector) : no(hasEq ? WHY.noSector : WHY.noEquityLt);
  const stock = hasEq ? topShare(eq!.companies) : null;
  out.snStock = stock !== null ? val(stock) : no(hasEq ? WHY.noStock : WHY.noEquityLt);
  // CR-0024: the largest scheme in scope, its holdings added together (the first in file order on a tie); 0 with no line
  // above zero, as before
  let top: IpsSchemeLine | null = null;
  for (const l of ipsSchemeLines(holdings)) if (l.cmv > (top?.cmv ?? 0)) top = l;
  out.snScheme = top ? { v: top.cmv / total, why: null, line: top } : val(0);
  const house = inp.family?.amc.houses[0];
  out.snAMC = house && house.pct.kind === 'value' ? val(house.pct.v / 100) : no(inp.family ? WHY.noAmc : WHY.noAmcLt);

  // closed-ended: the liquidity lines whose name says closed
  out.closedEnded = inp.liquidity.lines.length
    ? val(inp.liquidity.lines.filter((l) => /clos/i.test(l.label)).reduce((s, l) => s + num(l.pct), 0) / 100)
    : no(WHY.noLiquidity);

  // real-estate funds (not the listed REITs and InvITs)
  let reEstateCMV = 0;
  for (const h of holdings) {
    const prod = (h.productLabel ?? h.product ?? '').toLowerCase(), cat = (h.categoryLabel ?? '').toLowerCase(), nm = h.instrumentName.toLowerCase();
    if ((/real.?estate|reif/i.test(prod) || /real.?estate/i.test(cat) || /real.?estate|real.?asset/i.test(nm)) && !/reit|invit/i.test(h.assetLabel ?? h.assetClass ?? '')) reEstateCMV += cmvOf(h);
  }
  out.reEstate = val(reEstateCMV / total);

  // cash: the equity look-through's "Others" market cap and the debt look-through's cash group, on the OD-13 basis
  const eqOthers = hasEq ? lineShare(eq!.marketCap, 'Others') : 0;
  const debtCash = hasDebt ? debtCashShare(inp, holdings, debt!) : 0;
  // CR-0027 round 4: an arbitrage fund's equity counted on Debt is not cash: the cash row reads the funds' cash on the measures
  // of round 3 (each fund's sleeves as before), so this rule moves no cash
  const r3 = allocationShares(basis.roundThree, total);
  out.cashEq = hasEq || hasDebt ? val((eqOthers * r3.eqExp + debtCash * r3.debtExp) / total) : no(WHY.noLt);

  out.portCost = inp.cost && inp.cost.covCmv > 0 ? val(inp.cost.fullWtdSum) : no(WHY.noCost);
  return out;
}

/** The value in the band's unit. */
export const inUnit = (v: number, unit: IpsUnit): number => (unit === 'yrs' ? v : unit === 'bps' ? v * 10000 : v * 100);

/** The live getDeviation: 0 inside the band, else the signed distance beyond it (in the band's unit); null without a band. */
export function ipsDeviation(v: number, band: string, unit: IpsUnit): number | null {
  const r = parseIpsRange(band);
  if (!r) return null;
  // years: "inside" is judged on the value as printed (2 decimals), so a limit met exactly is no breach (V-184 F1). A share
  // (KI-550, CR-0033, D274, D280; the owner's "Only above is a breach"): judged at four decimals of a percentage point
  // (roundShare4), so a share beyond either edge of its band is outside, and one on the edge is inside, as a sum of weights too.
  // The cost row (basis points): the owner's ruling of 23 Dec 2026 (KI-546), above the ceiling is a breach and exactly on it is
  // inside, judged on the cost at four decimals of a basis point (D273, roundBp4; the finest the row prints), so 75.2 against
  // Max 75 bps is above it, 75.00004 is inside and a weighted cost of ratios all on the ceiling is on it; its distance beyond the
  // band is from that figure. A share or years: beyond the band the distance is the exact one, as live (a share's distance that
  // two decimals print as nil prints from its four-decimal figure: views/ips-vm.ts shareTexts)
  const x = inUnit(v, unit);
  const shown = unit === 'bps' ? roundBp4(x, r.max) : unit === 'pct' ? roundShare4(x) : Number(x.toFixed(2));
  if (shown >= r.min && shown <= r.max) return 0;
  const at = unit === 'bps' ? shown : x;
  return at < r.min ? at - r.min : at - r.max;
}
/** KI-550 (CR-0033, D274, D280): a share in percent at four decimals of a percentage point, half away from zero, steady against
 * binary noise: the rounding of the cost row against a ceiling of up to 200 bps (roundBp4), and the current page's ipsRoundTo. */
export const roundShare4 = (pct: number): number => roundBp4(pct, 0);
/** W-251 round 2 (D273): basis points at four decimals, half away from zero, steady against binary noise: the rounding of
 * insights/language/format.ts roundTo (the current page's getIPSData ipsRoundTo is the same). KI-555: the allowance it adds is a
 * ten-millionth of the figure, which beside a high ceiling is a large part of the last decimal; so against a ceiling above 200 bps,
 * which only an analyst enters, it is held at a fifth of the last decimal (what it is at 200), and a cost on the ceiling is on it
 * up to 1000 bps. Against a ceiling of up to 200 bps, every profile's, the rounding is the current page's for every cost. */
export function roundBp4(x: number, ceiling: number): number {
  const y = Math.abs(x) * 10000;
  const allowance = 1e-7 * Math.max(1, y);
  return (Math.sign(x) * Math.round(y + (ceiling > 200 ? Math.min(0.2, allowance) : allowance))) / 10000;
}
