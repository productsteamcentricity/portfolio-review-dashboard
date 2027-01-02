// The tax of a rebalancing plan (CR-0063; D457): what the sales of a plan realise, and the tax on it, per client. It wires
// today's engine and adds two steps of its own, both small:
//   1. the part of each holding the plan sells, as a NUMBER OF UNITS (the owner's rule of 30 Dec 2026: the tax is worked on
//      the number of units), taken from the holding's open lots OLDEST FIRST (first in, first out). The plan gives an amount;
//      its units are that amount at the value of one unit, to the nearest 0.001 unit (the nearest whole unit of what trades on
//      an exchange, D487), never more than held, and a holding sold whole is every unit on file (engine/plan-units.ts); the
//      plan's own units are read where the plan gives them (CR-0070). A lot gives the units taken at the holding's value per unit
//      and at the lot's own cost per unit (lots.ts LotDetail: the value at the base file's price, the cost scaled to the
//      base file's invested value). A holding whose lots are kept in rupees (no units on file, or a purchase without a
//      price) is worked on value as before: the amount taken from its lots oldest first, said by the readers; so is a holding
//      the plan keeps in rupees because 0.001 of its unit is worth too much (D487): its lots are in units, and each is taken
//      by its own value, at its own gain. Each such sale carries its reason (valueWhy);
//   2. surcharge and cess on the tax (the cess, the cap and the bands of rules.ts): the surcharge of the band the client's gains of
//      the plan reach on their own, other income taken as nil, or (D469, CR-0066) the rate the analyst entered for the person
//      and the tax year; either way never above the cap that holds for capital gains; then cess on tax and surcharge.
//      Marginal relief is not applied (design section 10.7).
// Everything between the two is the engine's as it stands: the sold parts are records of the same form as the holdings'
// (lots.ts TaxPositionRecord), so holdings-rollup.ts pools them per client and class, and harvest.ts sets the plan's own
// losses off against its gains and applies the Sec 198 exemption, per client, never pooled across a family. The tax of
// the plan before surcharge and cess is that result's tax after set-off (HarvestLocal.taxAfter): a plan sells its
// losing lots too. A gain at the slab rate has no tax figure there (PD-07) and is carried apart, never as nil.
// Two tables stand behind the figure: the rate and the holding period of a class are the class table's (classify.ts,
// data/refdata/TAX_RULES.json: no years); the exemption, the cess, the cap and the bands are rules.ts'. A year rules.ts does
// not hold has no tax of a plan (planRulesOpen): the readers print no figure.
// What is not here (named by the readers of this file): the exit load of a sale (held nowhere), a sale in steps over two
// tax years, a loss booked and bought back, the gains already realised in the year and losses carried forward.
// Left out, each with its sale value and never silently: a holding whose lots are not split (not reconciled with the
// transaction history, no tax class, a PMS, an AIF), and units still inside a lock-in.
// Money in rupees, unrounded; a plan's amounts come in whole paise (model/scenario.ts). Pure: no global, no clock.

import type { ClientId, HoldingId } from '../../model/ids.ts';
import type { DayNumber, Provenance, Value } from '../../model/value.ts';
import type { TaxInputs } from '../../model/tax.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import type { LotBucket, LotDetail, TaxLotsResult, TaxPositionRecord, UnreconciledKind } from './lots.ts';
import { rollupHoldings } from './holdings-rollup.ts';
import type { HoldingFacts } from './holdings-rollup.ts';
import { buildHarvests, type RealisedLoss } from './harvest.ts';
import type { HarvestLocal, HarvestPool, StatementYears } from './harvest.ts';
import { TAX_RULES_V1, cessRateFor, exemptionFor, financialYearOf, surchargeBandFor, surchargeCapFor } from './rules.ts';
import type { SurchargeBandLookup, SurchargeCategory, TaxRuleTable } from './rules.ts';
import { roundUnits, rupeesWhy, unitsOfAmount, unitStep, valuePerUnit, type UnitHolding } from '../plan-units.ts';

const PAISE = 100;
const EPS = 1e-9;

/** One holding the plan changes, in paise, and its units before and after, as the scenario engine gives it (model/scenario.ts HoldingChange). */
export type PlanChange = { holdingId: HoldingId; before: number; after: number; units?: { before: number; after: number } | null };

/** A lot, or the part of one, that a sale takes. */
export type PlanSoldLot = {
  day: DayNumber;
  /** Units taken (rupees of cost on the rupee ledger). */
  units: number;
  /** The lot's own value and cost of one unit, rupees, for a sale worked on units (CR-0066: the back calculation shows them); null for
   * a sale worked on value, and the cost where it is not on file. */
  unitValue: number | null;
  unitCost: number | null;
  /** The share of the open lot taken, above 0 and at most 1. */
  share: number;
  term: LotBucket;
  /** The tax class of the lot's record, and which of the holding's records it is (a holding split at 1 Apr 2023 has two). */
  cls: string | null;
  record: number;
  /** Bought before 1 Feb 2018 in a class the grandfathering can cover: on actual cost, as the holdings' lots (TX-18). */
  grandfathered: boolean;
  value: number;
  /** Null when the holding has no invested value. */
  cost: number | null;
  gain: number | null;
};

/** Why a sale is not in the gains and the tax. */
export type PlanLeftOutKind = 'not-reconciled' | 'no-tax-class' | 'per-security' | 'pass-through' | 'fund-level' | 'no-record';

/** Why a sale is worked on value and not on units: the portfolio file gives no units for the holding; or its units are on file and a
 * purchase carries no price in the transactions, so the units of each purchase are not known (both: lots.ts, the rupee ledger); or
 * (D487) its units are on file and the plan keeps it in rupees, 0.001 of its unit being worth too much (plan-units.ts rupeesWhy
 * 'large-unit'): its purchases are known in units and are taken by their own values, in no step of a unit. */
export type PlanValueWhy = 'no-units' | 'no-price' | 'large-unit';

/** One holding the plan sells from. */
export type PlanSale = {
  holdingId: HoldingId;
  name: string;
  clientId: ClientId | null;
  /** The sale as the plan gives it, rupees; the whole holding when `whole`. */
  value: number;
  whole: boolean;
  /** The gains are worked on the number of units sold; false: on value (valueWhy says why; where the lots are kept in rupees their units are rupees of cost). */
  inUnits: boolean;
  /** CR-0074: the units of one purchase of the holding are the rest of the units on file (units-rest.ts); absent where they are not. */
  unitsRest?: true;
  /** The units the sale stands for (to 0.001, or whole units: unitStep; every unit on file when whole) and the value of one unit in rupees; null where the holding has no units on file or the plan keeps it in rupees (a large unit). */
  units: number | null;
  perUnit: number | null;
  /** Null when the sale is worked from the holding's lots; else why it is left out. */
  leftOut: PlanLeftOutKind | null;
  /** For a holding left out as not reconciled: the kind of the gap (lots.ts), so that a reader gives its true cause; else null. */
  gap: UnreconciledKind | null;
  /** For a sale worked on value: which of the reasons holds; null for a sale on units and for one left out. */
  valueWhy: PlanValueWhy | null;
  /** For a sale on units: the step its units go in, 1 (a whole unit) for what trades on an exchange, else 0.001 (D487, plan-units.ts
   * unitStep); null for a sale not on units. */
  unitStep: number | null;
  lots: PlanSoldLot[];
  /** The long- and short-term parts: value sold and gain (null: no invested value). */
  lt: { value: number; gain: number | null };
  st: { value: number; gain: number | null };
  /** The part in units still inside a lock-in, or with no holding period: in neither term, in no tax figure. */
  other: { value: number; locked: number };
};

/** The surcharge and cess step of one client (D457 point 2). */
export type PlanSurcharge = {
  /** The income the band is read at, rupees, other income nil: the client's gains of the plan after set-off, and `realised.gain`. */
  income: number;
  /** CR-0069 (D508): the gains he has already realised this tax year (the capital gains report), and the rate of the band they reach on
   * their own, at most the cap; absent without any. `lift`: what the plan adds to their OWN tax by taking them to a higher band, rupees,
   * with cess: it is in no figure of the plan; 0 where it adds nothing, null where it is not known whole. */
  realised?: { gain: number; rate: number; lift: number | null };
  /** The rate of the band that income reaches (0 below the first band). */
  bandRate: number;
  /** The rate applied to the gains the cap covers: the rate entered, else the band's, at most the cap on capital gains. */
  rate: number;
  cap: number;
  cessRate: number;
  /** D469: the surcharge rate the analyst entered for the person and the tax year (a fraction), which takes the band's place; null: none entered. */
  entered: number | null;
};

export type PlanTaxClient = {
  clientId: ClientId | null;
  clientLabel: string | null;
  /** What the plan sells of this client that can be sold, rupees (D539): the amount of each sale less its units still inside a lock-in,
   * so that every reader counts one value (Cost and Tax Impact in both its tables, and What to Sell, and When: plan-stages.ts). */
  redeemed: number;
  /** The value of the units the plan names that are still inside their lock-in: they cannot be sold yet and are in no figure, `redeemed` among them. */
  locked: number;
  /** The part of `redeemed` left out of the gains and the tax (holdings not split, a sale that comes to no unit, units with no holding period on file). */
  leftOutValue: number;
  sales: PlanSale[];
  /** The engine's own set-off of the sold lots (harvest.ts); null when no sale of the client is worked from lots. */
  setOff: HarvestLocal | null;
  /** Long- and short-term gains of the sold lots before any loss (the set-off's own figures); null where not known. */
  ltGains: number | null;
  stGains: number | null;
  /** Losses of the plan set against its gains. */
  lossUsed: number | null;
  /** Losses of the plan no gain of it takes (carried forward). */
  lossUnused: number | null;
  /** The Sec 198 exemption applied to the plan's gains. */
  exemptionUsed: number | null;
  /** Gains after set-off at the slab rate: no tax figure, shown apart. */
  slabGain: number | null;
  /** Tax after set-off and exemption, before surcharge and cess. */
  tax: Value<number>;
  surcharge: Value<number>;
  cess: Value<number>;
  /** Tax, surcharge and cess. */
  total: Value<number>;
  step: PlanSurcharge | null;
  /** D549: the rate of the surcharge band above the cap that the plan's gains at the slab rate take his gains at that rate already realised
   * this year to (bandAboveCap); absent where they move none. What it adds to their tax is in no figure: the other income and the tax
   * regime decide it. Also for a client whose every sale is at the slab rate, who has no `step`. */
  overCap?: number;
};

/** Why the year of the valuation date has no tax of a plan: its exemption, cess or surcharge is still to be confirmed, or is not in the table. */
export type PlanRulesOpen = 'to-be-confirmed' | 'outside-table';

/**
 * Whether the rule table holds the year: the yearly exemption, the cess and the surcharge bands. The rates and holding periods
 * of the lots come from the class table (classify.ts, data/refdata/TAX_RULES.json), which has no years: so for a year this table
 * does not hold, NO tax of a plan is given, never a rate from one table beside "not available" from the other.
 */
export function planRulesOpen(fy: number, table: TaxRuleTable = TAX_RULES_V1): PlanRulesOpen | null {
  const all = [exemptionFor(table, fy).status, cessRateFor(table, fy).status, surchargeBandFor(fy, 0).status];
  return all.every((s) => s === 'ok') ? null : all.includes('to-be-confirmed') || fy >= table.exemptions.onwardFrom ? 'to-be-confirmed' : 'outside-table';
}

export type PlanTax = {
  asOn: DayNumber;
  fy: number;
  /** Not null: the rule table does not hold the year, and no reader prints a tax figure (planRulesOpen). */
  rulesOpen: PlanRulesOpen | null;
  clients: PlanTaxClient[];
  /** The clients added up, never one set-off across them. */
  family: Omit<PlanTaxClient, 'clientId' | 'clientLabel' | 'sales' | 'setOff' | 'step'>;
  sales: PlanSale[];
  /** Holdings sold whose sale is left out, and how many are worked from lots. */
  leftOut: PlanSale[];
  worked: number;
};

export type PlanTaxContext = {
  asOn: DayNumber;
  /** The analyst's entries, as the harvest reads them: the slab rate that orders the set-off, the exemption already used. */
  inputs?: Partial<Pick<TaxInputs, 'personYear' | 'exemptionUsed'>>;
  /** CR-0069 (D502): the losses already realised in the tax year of `asOn` and left after their own set-off (harvest.ts), an investor's
   * own only. They are counted with the losses of the sales; absent or empty: as without. */
  realisedLosses?: readonly RealisedLoss[];
  /** CR-0069 (D508): the gains already realised in that tax year, which count for the surcharge band and for nothing else here. */
  realisedGains?: readonly RealisedGain[];
  statement?: StatementYears | null;
  table?: TaxRuleTable;
};

const LEFT_OUT_OF: Readonly<Record<string, PlanLeftOutKind>> = { 'per-security': 'per-security', 'pass-through': 'pass-through', 'fund-level': 'fund-level' };

type OpenLot = LotDetail & { cls: string | null; record?: number };
const oldestFirst = (lots: readonly OpenLot[]): OpenLot[] => lots.map((l, i) => ({ l, i })).sort((a, b) => a.l.day - b.l.day || a.i - b.i).map((x) => x.l);

/**
 * The lots a sale of `units` units takes, oldest first. `lots` are the holding's open lots with their class, in units; a
 * lot bought the same day keeps its place. A lot taken in part gives the units taken at its own value per unit and its own
 * cost per unit: gain = units taken x (value per unit less cost per unit). A sale of the whole holding takes every unit.
 */
export function takeOldestFirst(lots: readonly OpenLot[], units: number, whole: boolean): PlanSoldLot[] {
  const out: PlanSoldLot[] = [];
  let rest = units;
  for (const l of oldestFirst(lots)) {
    if (!(l.units > 0)) continue;
    if (!whole && rest <= EPS) break;
    const taken = whole ? l.units : Math.min(l.units, rest);
    const all = taken === l.units;
    const value = all ? l.value : taken * (l.value / l.units);
    const cost = l.cost === null ? null : all ? l.cost : taken * (l.cost / l.units);
    out.push({ day: l.day, units: taken, unitValue: l.value / l.units, unitCost: l.cost === null ? null : l.cost / l.units, share: all ? 1 : taken / l.units, term: l.bucket, cls: l.cls, record: l.record ?? 0, grandfathered: l.grandfathered, value, cost, gain: cost === null ? null : value - cost });
    rest -= taken;
  }
  return out;
}

/**
 * The same for a holding whose lots are kept in rupees (no units on file, or a purchase without a price), and for one the plan keeps
 * in rupees though its lots are in units (a large unit, D487): the lots a sale of `value` rupees takes, oldest first, each in the
 * share of its value. A sale of the whole holding takes every lot whole.
 */
export function takeOldestFirstByValue(lots: readonly OpenLot[], value: number, whole: boolean): PlanSoldLot[] {
  const byDay = oldestFirst(lots);
  const out: PlanSoldLot[] = [];
  let rest = value;
  for (const l of byDay) {
    if (!(l.value > 0)) continue;
    if (!whole && rest <= EPS) break;
    const share = whole ? 1 : Math.min(1, rest / l.value);
    const cost = l.cost === null ? null : l.cost * share;
    out.push({ day: l.day, units: l.units * share, unitValue: null, unitCost: null, share, term: l.bucket, cls: l.cls, record: l.record ?? 0, grandfathered: l.grandfathered, value: l.value * share, cost, gain: cost === null ? null : l.value * share - cost });
    rest -= l.value * share;
  }
  return out;
}

const sumOf = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);
/** A sum of gains: null when one is not known. */
const gains = (lots: readonly PlanSoldLot[]): number | null => (lots.some((l) => l.gain === null) ? null : sumOf(lots.map((l) => l.gain as number)));

/** The record of the part of `r` the plan sells: the same record over the lots taken. `one`: the holding's only record sold. */
function soldRecord(r: TaxPositionRecord, taken: readonly PlanSoldLot[], one: boolean): TaxPositionRecord {
  const of = (b: LotBucket): PlanSoldLot[] => taken.filter((l) => l.term === b);
  const lt = of('long'), st = of('short'), locked = of('locked'), other = taken.filter((l) => l.term !== 'long' && l.term !== 'short');
  const known = taken.every((l) => l.gain !== null);
  const g = (xs: readonly PlanSoldLot[]): number | null => (known ? sumOf(xs.map((l) => l.gain as number)) : null);
  const unit = r.ledger === 'units';
  return {
    ...r,
    // A holding sold from one of its two parts only is one record: the roll-up counts a holding by its first part.
    splitPart: one ? null : r.splitPart,
    status: taken.length > 0 && locked.length === taken.length ? 'locked' : 'ok',
    cmv: sumOf(taken.map((l) => l.value)), gain: g(taken), lots: taken.length,
    lt: { cmv: sumOf(lt.map((l) => l.value)), gain: g(lt) }, st: { cmv: sumOf(st.map((l) => l.value)), gain: g(st) },
    unclassified: { cmv: sumOf(other.map((l) => l.value)), gain: g(other) }, unclassifiedGain: g(other),
    locked: r.locked ? { cmv: sumOf(locked.map((l) => l.value)), gain: g(locked) } : null,
    baseUnits: unit ? sumOf(taken.map((l) => l.units)) : null, fifoUnits: null, oversoldUnits: null,
    gfLots: taken.filter((l) => l.grandfathered).length,
    oldest: taken.length ? Math.min(...taken.map((l) => l.day)) : null, newest: taken.length ? Math.max(...taken.map((l) => l.day)) : null,
    lotDetail: taken.map((l) => ({ day: l.day, units: l.units, bucket: l.term, value: l.value, cost: l.cost, grandfathered: l.grandfathered })),
  };
}

/** The surcharge category of a gain pool in a financial year (rules.ts): null for a pool the cap does not cover. */
export function poolCategory(p: Pick<HarvestPool, 'term' | 's198' | 'noSetOff' | 'rate'>, fy: number): SurchargeCategory | null {
  if (p.rate === null || p.noSetOff) return null;
  const act2025 = fy >= 2026;
  if (p.term === 'ST') return act2025 ? 's196' : 's111a';
  return p.s198 ? (act2025 ? 's198' : 's112a') : (act2025 ? 's197' : 's112');
}

const PROV: Provenance = { sources: [], method: 'the tax of a plan: its sales oldest lot first, then the set-off per client (engine/tax/plan-tax.ts)' };

/** CR-0069 (D508): the gains a client has already realised in a tax year, rupees: after their own set-off, before the exemption
 * (report-year.ts gainsAfterSetOff); `tax`: the tax on them before surcharge and cess, held to the cap on the surcharge or not
 * (report-year.ts taxBySurcharge), null or absent where it is not known whole; `open`: the part of
 * the gains at the slab rate (report-year.ts slabRateGain), absent without one or where it is not known whole. */
export type RealisedGain = { clientId: ClientId; fy: number; gain: number; tax?: { capped: number; open: number } | null; open?: number };

/**
 * The surcharge band of a client in a tax year, every income not known here nil: read at the gains of the plan after set-off and at
 * those he has already realised in that year, his own alone. The ONE place the band of a plan is read, here and on its dates
 * (plan-stages.ts): a rate entered for the client takes its place in surchargeOf.
 */
export function planBand(clientId: ClientId | null, fy: number, gains: number, realisedGains: readonly RealisedGain[] = []): { income: number; realised: number; band: SurchargeBandLookup; realisedTax: RealisedGain['tax']; realisedOpen: number } {
  const own = clientId === null ? undefined : realisedGains.find((x) => x.clientId === clientId && x.fy === fy);
  const realised = own !== undefined && Number.isFinite(own.gain) && own.gain > EPS ? own.gain : 0;
  return { income: gains + realised, realised, band: surchargeBandFor(fy, gains + realised), realisedTax: own?.tax ?? null, realisedOpen: own?.open ?? 0 };
}

/**
 * What the plan adds to the tax on the gains already realised by taking them from the band they reach alone to the one they reach with
 * the plan (fractions), rupees with cess: the step on the tax held to the cap, up to the cap, and the whole step on the rest. Null where
 * that tax is not known whole, or where a part of it that no cap holds comes to a band above the cap: there the income without the
 * capital gains and the tax regime decide, and neither is known here. Never half a figure.
 */
export function realisedLift(tax: RealisedGain['tax'], alone: number, withPlan: number, cap: number, cessRate: number): number | null {
  if (withPlan <= alone + EPS) return 0;
  if (!tax || (tax.open > EPS && withPlan > cap + EPS)) return null;
  return (tax.capped * (Math.min(withPlan, cap) - Math.min(alone, cap)) + tax.open * (withPlan - alone)) * (1 + cessRate);
}

/** D469: a surcharge rate entered for a person and a year, as a fraction. An entry outside 0 to 100 is no entry. */
const enteredRate = (pct: number | null): number | null => (pct !== null && Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct / 100 : null);

/**
 * D549: the rate of the band above the cap to which the plan takes the gains at the slab rate already realised this year; null where it moves
 * none. The bands above the cap are read at the income WITHOUT the gains the cap covers (rules.ts SURCHARGE_BANDS), so at the gains at the
 * slab rate alone: those realised, and those the plan's losses leave of its own. A capped gain of the plan moves none of them. A rate entered
 * is the rate of both, so nothing moves; a part not known whole is not guessed: null.
 */
function bandAboveCap(h: HarvestLocal, fy: number, table: TaxRuleTable, enteredPct: number | null, realisedGains: readonly RealisedGain[] = []): number | null {
  const own = h.pools.filter((p) => poolCategory(p, fy) === null);
  if (enteredRate(enteredPct) !== null || own.some((p) => p.left === null || p.rateMissing !== null)) return null;
  const { realisedOpen } = planBand(h.clientId, fy, 0, realisedGains), rate = bandRateOf(fy, realisedOpen + sumOf(own.map((p) => p.left as number)));
  return realisedOpen > EPS && rate > table.surcharge.capRate + EPS && rate > bandRateOf(fy, realisedOpen) + EPS ? rate : null;
}

/** Surcharge and cess on a client's tax of the plan (D457 point 2). `enteredPct` (D469): the surcharge rate entered for the person and the year, in percent. */
function surchargeOf(h: HarvestLocal, fy: number, table: TaxRuleTable, enteredPct: number | null, realisedGains: readonly RealisedGain[] = []): Pick<PlanTaxClient, 'surcharge' | 'cess' | 'total' | 'step'> {
  const tax = h.taxAfter;
  const na = (why: string): Pick<PlanTaxClient, 'surcharge' | 'cess' | 'total' | 'step'> => {
    const m = missing(STATUS.NOT_AVAILABLE, why, PROV);
    return { surcharge: m, cess: m, total: m, step: null };
  };
  if (tax.kind === 'missing') return na(tax.reason);
  if (h.pools.some((p) => p.left === null)) return na('the gains after set-off are not known');
  const { income, realised, band, realisedTax } = planBand(h.clientId, fy, sumOf(h.pools.map((p) => p.left as number)), realisedGains);
  const cess = cessRateFor(table, fy);
  if (band.status !== 'ok') return na('the surcharge bands of this tax year are not in the rule table');
  if (cess.status !== 'ok') return na('the cess of this tax year is not in the rule table');
  // The cap holds for the tax on the capped categories of the year (rules.ts surchargeCapFor). A gain outside them (a crypto
  // gain) bears the band's own rate: the same figure while the band is at or under the cap; above it the regime decides.
  const rated = h.pools.filter((p) => p.rate !== null);
  const kinds = rated.map((p) => poolCategory(p, fy));
  if (kinds.some((k) => k !== null && surchargeCapFor(table, fy, k).status !== 'capped')) return na('the cap on the surcharge of a gain of this tax year is not in the rule table');
  const cap = table.surcharge.capRate;
  const openTax = sumOf(rated.filter((_p, i) => kinds[i] === null).map((p) => (p.left as number) * (p.rate as number)));
  // D469: a rate entered for the person and the year takes the band's place (the analyst knows the other income). The cap still holds
  // for the gains it covers; a gain outside them bears the entered rate itself.
  const entered = enteredRate(enteredPct);
  if (entered === null && band.rate > cap + EPS && openTax > EPS) return na('a gain outside the capped surcharge is above the band where the tax regime decides its surcharge');
  const base = entered ?? band.rate;
  const rate = Math.min(base, cap);
  const s = entered === null ? tax.v * rate : (tax.v - openTax) * rate + openTax * base;
  const c = (tax.v + s) * cess.rate;
  // a rate entered is the rate of the gains already realised too (one entry): the plan lifts nothing
  const alone = bandRateOf(fy, realised), lift = entered !== null ? 0 : realisedLift(realisedTax, alone, band.rate, cap, cess.rate);
  const of = (v: number, what: string): Value<number> => present(v, 'inr', { ...PROV, method: `${PROV.method}; ${what}` }, tax.coverage === undefined ? undefined : { coverage: tax.coverage });
  return {
    surcharge: of(s, entered === null ? `surcharge at the band the gains${realised > 0 ? ' and those already realised this year' : ' alone'} reach, at most the cap` : 'surcharge at the rate entered for the person and the tax year, at most the cap on the gains it covers'),
    cess: of(c, 'cess on tax and surcharge'), total: of(tax.v + s + c, 'tax, surcharge and cess'),
    step: { income, bandRate: band.rate, rate, cap, cessRate: cess.rate, entered, ...(realised > 0 ? { realised: { gain: realised, rate: Math.min(alone, cap), lift } } : {}) },
  };
}

/** The rate of the band an income reaches, 0 where the table does not hold the year. */
const bandRateOf = (fy: number, income: number): number => { const b = surchargeBandFor(fy, income); return b.status === 'ok' ? b.rate : 0; };

/**
 * D539: what of a sale can be sold, rupees: the plan's amount less its units still inside a lock-in. One value for every reader: the
 * column "Value redeemed" of Cost and Tax Impact, the lines of its second table and the slide What to Sell, and When (plan-stages.ts
 * leaves the same units out), the block of section 6 and the sheet "Tax of the plan". Nothing where the whole sale is in its lock-in
 * (what is left then is only the plan's amount rounded to the paisa).
 */
export function planSaleSold(s: Pick<PlanSale, 'value' | 'other'>): number {
  const v = s.value - s.other.locked;
  return v < 0.005 ? 0 : v;
}

/** A sum of Values: missing when any is; the least coverage kept. */
function addValues(vs: readonly Value<number>[], what: string): Value<number> {
  const gone = vs.find((v) => v.kind === 'missing');
  if (gone && gone.kind === 'missing') return missing(STATUS.NOT_AVAILABLE, gone.reason, PROV);
  const have = vs.filter((v): v is Extract<Value<number>, { kind: 'value' }> => v.kind === 'value');
  if (have.length === 0) return missing(STATUS.NOT_AVAILABLE, `no ${what} is worked`, PROV);
  const cover = have.filter((v) => v.coverage !== undefined).map((v) => v.coverage as number);
  return present(sumOf(have.map((v) => v.v)), 'inr', { ...PROV, method: `${PROV.method}; the clients' ${what} added up` }, cover.length ? { coverage: Math.min(...cover) } : undefined);
}
const addKnown = (xs: ReadonlyArray<number | null>): number | null => (xs.length === 0 || xs.some((x) => x === null) ? null : sumOf(xs as number[]));

/**
 * The tax of a plan. `lots`: the review's lot records (reviewTax's holdings.lots); `changes`: what the plan does to each
 * holding, in paise (a holding the plan redeems never receives money: engine/scenario.ts); `holdings`: the review's.
 */
export function planTax(lots: Pick<TaxLotsResult, 'positions' | 'unreconciled' | 'unmapped'>, holdings: ReadonlyArray<HoldingFacts & UnitHolding>, changes: readonly PlanChange[], ctx: PlanTaxContext): PlanTax {
  const table = ctx.table ?? TAX_RULES_V1;
  const fy = financialYearOf(ctx.asOn);
  const records = new Map<HoldingId, TaxPositionRecord[]>();
  for (const r of [...lots.positions, ...lots.unreconciled, ...lots.unmapped]) records.set(r.holdingId, [...(records.get(r.holdingId) ?? []), r]);
  const sold: { positions: TaxPositionRecord[]; unreconciled: TaxPositionRecord[]; unmapped: TaxPositionRecord[] } = { positions: [], unreconciled: [], unmapped: [] };
  const byId = new Map(holdings.map((h) => [h.id, h] as const));
  const sales: PlanSale[] = [];
  for (const c of changes) {
    if (!(c.after < c.before)) continue;
    const value = (c.before - c.after) / PAISE, whole = c.after === 0, part = (c.before - c.after) / c.before;
    const own = records.get(c.holdingId) ?? [];
    const first = own[0];
    // The units of the sale are the plan's own (CR-0070); a change without them: its amount at the value of one unit (engine/plan-units.ts).
    const held = byId.get(c.holdingId) ?? null;
    const perPaise = held ? valuePerUnit(held) : null;
    const units = c.units ? (whole ? c.units.before : roundUnits(c.units.before - c.units.after)) : held ? unitsOfAmount(held, c.before - c.after) : null;
    const inUnits = first?.ledger === 'units' && units !== null;
    const heldIn = held ? rupeesWhy(held) : 'no-units';
    const base = { holdingId: c.holdingId, name: first?.instrumentName ?? '', clientId: first?.clientId ?? null, value, whole, inUnits, units, perUnit: perPaise === null ? null : perPaise / PAISE, gap: null, valueWhy: null, unitStep: null };
    const none = { lots: [], lt: { value: 0, gain: null }, st: { value: 0, gain: null }, other: { value: 0, locked: 0 } };
    const left: PlanLeftOutKind | null = !first ? 'no-record' : first.status === 'unreconciled' ? 'not-reconciled' : first.status === 'unmapped' ? 'no-tax-class'
      : first.notSplit !== null ? LEFT_OUT_OF[first.notSplit] as PlanLeftOutKind : null;
    if (left !== null) {
      sales.push({ ...base, ...none, inUnits: false, leftOut: left, gap: left === 'not-reconciled' ? first?.unreconciledKind ?? null : null });
      // The sold part of a record not split: its value alone (a part's gain is not known without lots).
      for (const r of own) {
        const x: TaxPositionRecord = { ...r, cmv: r.cmv * part, gain: whole ? r.gain : null, unclassified: { cmv: r.unclassified.cmv * part, gain: whole ? r.unclassified.gain : null }, unclassifiedGain: whole ? r.unclassifiedGain : null, fundLevel: r.fundLevel ? { cmv: r.fundLevel.cmv * part, gain: whole ? r.fundLevel.gain : null } : null };
        (r.status === 'unreconciled' ? sold.unreconciled : r.status === 'unmapped' ? sold.unmapped : sold.positions).push(x);
      }
      continue;
    }
    // On the unit ledger: the units sold from the lots' units (they add up to the units on file). On the rupee ledger: the sale in the
    // lots' own money (the holding's records add up to its market value, the plan's paise to that value rounded).
    const open = own.flatMap((r, i) => r.lotDetail.map((l) => ({ ...l, cls: r.taxRule, record: i })));
    const taken = inUnits ? takeOldestFirst(open, units as number, whole) : takeOldestFirstByValue(open, sumOf(open.map((l) => l.value)) * part, whole);
    const parts = own.map((r, i) => ({ r, taken: taken.filter((l) => l.record === i) })).filter((x) => x.taken.length > 0);
    for (const x of parts) sold.positions.push(soldRecord(x.r, x.taken, parts.length === 1));
    const of = (b: LotBucket): PlanSoldLot[] => taken.filter((l) => l.term === b);
    const other = taken.filter((l) => l.term !== 'long' && l.term !== 'short');
    sales.push({
      ...base, ...(first?.unitsRest && inUnits ? { unitsRest: true as const } : {}), leftOut: null, lots: taken, unitStep: inUnits && held ? unitStep(held) : null,
      // Lots kept in rupees: the file gives the holding no units, or it does and a purchase carries no price. Lots kept in units and no
      // units for the sale: the plan keeps the holding in rupees, as 0.001 of its unit is worth too much (D487, rupeesWhy 'large-unit');
      // its purchases are then taken by their own values, each at its own gain.
      valueWhy: inUnits ? null : first?.ledger === 'units' ? (heldIn === 'large-unit' ? 'large-unit' : 'no-units') : heldIn === 'no-units' || heldIn === 'no-value' ? 'no-units' : 'no-price',
      lt: { value: sumOf(of('long').map((l) => l.value)), gain: gains(of('long')) }, st: { value: sumOf(of('short').map((l) => l.value)), gain: gains(of('short')) },
      other: { value: sumOf(other.map((l) => l.value)), locked: sumOf(of('locked').map((l) => l.value)) },
    });
  }
  const worked = sales.filter((s) => s.leftOut === null);
  const roll = rollupHoldings({ ...sold, asOn: ctx.asOn }, holdings);
  const harvest = buildHarvests(roll, { asOn: ctx.asOn, inputs: ctx.inputs ?? {}, statement: ctx.statement ?? null, table, ...(ctx.realisedLosses?.length ? { realisedLosses: ctx.realisedLosses } : {}) });
  const order: Array<ClientId | null> = [];
  for (const s of sales) if (!order.includes(s.clientId)) order.push(s.clientId);
  // A sale on units whose amount comes to no unit takes no lot. A client whose sales all do has no record sold: nothing of his is
  // sold, so his gains and his tax are nil and KNOWN, never "not known" beside a sentence that no gain arises.
  const nothingSold = new Set<ClientId | null>();
  const nil = present(0, 'inr', { ...PROV, method: `${PROV.method}; the sales come to no unit, so nothing is sold` });
  const clients: PlanTaxClient[] = order.map((id) => {
    const own = sales.filter((s) => s.clientId === id);
    const sells = own.some((s) => s.leftOut === null);
    const h = harvest.clients.find((x) => x.clientId === id && sells) ?? null;
    const F = h?.figures ?? null;
    const nothing = sells && h === null;
    if (nothing) nothingSold.add(id);
    const z = nothing ? 0 : null;
    const not = nothing ? nil : missing(STATUS.NOT_AVAILABLE, 'no sale of this client is worked from purchase lots', PROV);
    // D469: the surcharge rate entered for this person and tax year, if any (the analyst's entries, model/tax.ts personYear)
    const typed = (ctx.inputs?.personYear ?? []).find((p) => p.clientId === id && p.fy === fy)?.surchargePct ?? null;
    const extra = h ? surchargeOf(h, fy, table, typed, ctx.realisedGains) : { surcharge: not, cess: not, total: not, step: null };
    const overCap = h ? bandAboveCap(h, fy, table, typed, ctx.realisedGains) : null;
    // What is left, after set-off, of the gains at the slab rate (no tax figure): null where the set-off is not known.
    const atSlab = h ? h.pools.filter((p) => p.rate === null && p.rateMissing === null) : [];
    const slab = !h ? z : atSlab.some((p) => p.left === null) ? null : sumOf(atSlab.map((p) => p.left as number));
    return {
      // the name of a client with no record sold is his holdings' (the roll-up names only clients with a record)
      clientId: id, clientLabel: h?.clientLabel ?? roll.clients.find((x) => x.clientId === id)?.clientLabel ?? byId.get(own[0]!.holdingId)?.clientLabel ?? null,
      redeemed: sumOf(own.map(planSaleSold)), locked: sumOf(own.map((s) => s.other.locked)),
      // a sale that comes to no unit is outside the gains with its whole amount
      leftOutValue: sumOf(own.map((s) => (s.leftOut !== null || s.lots.length === 0 ? s.value : s.other.value - s.other.locked))),
      sales: own, setOff: h,
      ltGains: F ? F.ltGains : z, stGains: F ? F.stGains : z,
      // the losses that the gains here take: those of the sales, and those already realised this year
      lossUsed: F ? addKnown([F.ltUsed, F.stUsed, h?.realisedLosses?.usedLt ?? 0, h?.realisedLosses?.usedSt ?? 0]) : z, lossUnused: F ? addKnown([F.ltUnused, F.stUnused]) : z,
      exemptionUsed: F ? F.exAfter : z, slabGain: slab,
      tax: h ? h.taxAfter : not, ...extra, ...(overCap === null ? {} : { overCap }),
    };
  });
  const withLots = clients.filter((c) => c.setOff !== null || nothingSold.has(c.clientId));
  // A client whose every gain is at the slab rate has no tax figure and adds none, as the engine's own family sum (harvest.ts).
  const taxed = withLots.filter((c) => c.setOff === null || c.setOff.allSlab === null);
  const family: PlanTax['family'] = {
    redeemed: sumOf(clients.map((c) => c.redeemed)), locked: sumOf(clients.map((c) => c.locked)), leftOutValue: sumOf(clients.map((c) => c.leftOutValue)),
    ltGains: addKnown(withLots.map((c) => c.ltGains)), stGains: addKnown(withLots.map((c) => c.stGains)),
    lossUsed: addKnown(withLots.map((c) => c.lossUsed)), lossUnused: addKnown(withLots.map((c) => c.lossUnused)),
    exemptionUsed: addKnown(withLots.map((c) => c.exemptionUsed)), slabGain: addKnown(withLots.map((c) => c.slabGain)),
    tax: addValues(taxed.map((c) => c.tax), 'tax'), surcharge: addValues(taxed.map((c) => c.surcharge), 'surcharge'),
    cess: addValues(taxed.map((c) => c.cess), 'cess'), total: addValues(taxed.map((c) => c.total), 'tax with surcharge and cess'),
  };
  return { asOn: ctx.asOn, fy, rulesOpen: planRulesOpen(fy, table), clients, family, sales, leftOut: sales.filter((s) => s.leftOut !== null), worked: worked.length };
}
