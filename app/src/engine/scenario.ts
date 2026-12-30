// Apply the analyst's manual rebalancing plan to the holdings of a review (BR-16.3, U-35; architecture :369). Pure and
// deterministic: the same plan and holdings give the same outcome, ids included.
//
// The owner's ruling 29 (11 Dec 2026) orders a MANUAL worksheet: this file builds no rule, no suggestion, no automatic
// choice of what to sell or buy, and no tax or exit-load figure. It runs no observation rule, no performance and no
// IRR (the rule logic is deferred; the recompute on the after-list is a later piece). It imports nothing from
// observations/ or returns/ (a test checks it).
//
// Each choice below marked "Moderator" is the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can
// overturn it), not the owner's ruling:
// - D68: amounts in whole paise and percents in whole basis points; every split by largest remainder (ties to the
//   earlier one in review order), so parts add up exactly; a bad row is refused with its reason, never clamped.
//   ONE refused row refuses the whole plan: the outcome lists every refused row in plan order and no after-list.
// - M2: a Top-Up releases no money (it is not in "released").
// - M3: a New Addition names its client.
// - D71 (revises M4): the invested value of a new holding is the amount added; of a top-up (or a holding that
//   receives a proposed fund's money) the earlier invested value plus the amount; "not computed after a plan" only
//   for a holding that had a redemption.
// - M6: money may move between clients; money arriving is attributed to the clients whose redemptions funded it, in
//   the proportions of the release.
// - M8: an added holding carries no distributor.
// - M11: Partial Rebalance at 100 % is allowed (the holding leaves the after-list).
// - D70: the cash tick creates no cash holding; the totals carry the amount kept as cash.
// - D74: deployed ("Proposed for Redeployment") = destinations + Top-Ups + New Additions.
// - D75: a new holding of a fund another member holds takes that fund's classification from the existing holding,
//   the client the row names and no distributor; a Top-Up percent is a percent of the holding's current market value;
//   money into a holding another row redeems is refused.
// - D467 (CR-0070; the owner, 30 Dec 2026: "I can either enter percentage or amount"): a New Addition takes a percent too. It has
//   no holding of its own, so its percent is of the portfolio of the client the row names (portfolioPaise below); a Top-Up's stays
//   of its holding, as on the live page (D478).
//   In units (the owner, the same day: "Tax calculation and rebalancing should always be done on number of units"): what is typed
//   for a sale becomes units at once, to 0.001 (the whole is every unit on file), and the sale is worth those units at the
//   holding's own value per unit (engine/plan-units.ts). That can differ from the amount typed by less than the value of 0.001
//   unit, and no row is refused for it: money typed to take the whole of a sale takes the whole of what the units come to, so
//   a plan that nets to zero as typed nets to zero (destinationAmounts, additionsTaken). What is bought keeps its amount to the
//   paisa; its units are that amount at the review's value per unit. A holding without units on file is worked in rupees; a fund
//   not held yet has its units at the NAV of the day of purchase.
// - D487 (the Moderator's): what trades on an exchange is sold in whole units, the nearest that is not above what is held, and
//   bought in the whole units its amount pays for; a holding of which 0.001 unit is worth more than Rs 100 is worked in rupees
//   (IN_RUPEES says why). A sale can then differ from the amount typed by up to half of one unit's value, a share's lakh and
//   more. Money typed for the whole of a sale still takes the whole of it, at any size (D493). Money typed for another sum
//   stays as typed once the difference passes Rs 100 (CARRIED_PAISE), so a plan may put in more than its sales bring, or less:
//   its balance says so, and `wholeUnits` how much of it comes from the whole units. A row is refused only where its proposed
//   funds take more than was typed AND more than the units come to.
// - D73: a fund with no product from its source carries the product "Not classified", never "Mutual Funds" by guess.
// - D94 (1), revised by D98 (W-136; the ticket check TC-18 A1 to A3, A8): a client "already holds" a fund only through an
//   INCLUDED holding of the same instrument and the same plan (holdsListedFund below); an excluded holding never blocks a
//   New Addition, which then makes a new holding beside it. A New Addition is refused with REASON.negative only when EVERY
//   included holding the client has in the fund is below zero; with one at zero or above, "use Top-Up" stays.
// - D94 (3): a row outside the types is refused with an EXISTING sentence, never a throw.

import type { Holding } from '../model/holding.ts';
import type { AccountId, ClientId, HoldingId, InstrumentRef, ProductClass } from '../model/ids.ts';
import type { Value } from '../model/value.ts';
import type {
  ClientNet, Destination, FundChoice, FundListName, HoldingChange, Moved, Paise, Quantity, RowOutcome, ScenarioOutcome, ScenarioPlan,
  ScenarioRefusal, ScenarioRow, ScenarioRowId,
} from '../model/scenario.ts';
import { STATUS } from '../model/status.ts';
import { idFactory, keyOf, normaliseLabel } from './ids.ts';
import { missing, present } from './value.ts';
import { isDirectKey } from './match/rekey.ts';
import {
  amountOfUnits, rupeesWhy, UNIT_DECIMALS, UNIT_STEP, UNIT_STEP_PAISE_MAX, unitsBought, unitsOfAmount, unitsOnFile, unitStep, valuePerUnit, wholeUnitsIn,
  type RupeesWhy, type UnitHolding,
} from './plan-units.ts';

/** Paise in one Crore. */
export const PAISE_PER_CRORE = 1_000_000_000;

/** The method written on every value this engine produces. */
export const SCENARIO_METHOD = "engine: value after the analyst's plan (W-130)";

/** The reason of a value that a plan makes unknown (D71). */
export const NOT_COMPUTED = 'not computed after a plan';

/** The reason of the invested value of a holding that had a redemption (D71; V-133b F5, D82). */
export const NOT_COMPUTED_REDEEMED = 'not computed: the cost of the units redeemed is not known';

/** The reason of the units of a fund not held before the plan: no value per unit is on file for it (CR-0070). */
export const UNITS_AT_PURCHASE = 'units at the NAV of the day of purchase';

/** The product of a fund whose source does not say what it is (D73). */
export const NOT_CLASSIFIED = 'Not classified';

/**
 * The refusal words: the ticket's words, the worker's proposals accepted by the Moderator (D82) and the words D82 set.
 */
export const REASON = {
  gone: 'the holding is no longer in this review',
  noValueRedeem: 'the holding has no market value, so nothing can be redeemed from it',
  noValueAdd: 'the holding has no market value, so nothing can be added to it',
  notClients: "the holding is not this client's",
  tooLarge: 'the redemption is larger than the holding',
  redeemRange: 'a redemption is zero or more and at most the whole holding',
  whole: 'amounts are in whole paise and percents to at most two decimals',
  inRow: (n: number): string => `the holding is already in the plan in row ${n}`,
  destTooMuch: 'the proposed funds take more than this row releases',
  sameFund: 'money cannot go into the fund it leaves',
  clientGone: 'the client is not in this review',
  nameFund: 'name the fund',
  alreadyHolds: 'this client already holds the fund: use Top-Up',
  /** Zero or below (D82: an addition of zero is refused). */
  addBelowZero: 'an addition must be above zero',
  /** D82: a holding with a market value below zero is never redeemed, topped up or paid into (a Retain is allowed). */
  negative: "the holding's market value is below zero, so it cannot be redeemed or added to",
  /** D82: input outside the types. */
  unknownAction: "the row's action is not recognised",
  sameId: 'two rows share one id',
  noHolding: 'choose the holding',
  shareBelowZero: "a proposed fund's share is zero or more",
} as const;

// ---------- money helpers (exported for the tests and the screen) ----------

/** A market value in Crore as whole paise: Math.round(Crore x 1e9) (a Crore base file can carry sub-paisa digits). */
// Exact round trip with croreOfPaise below about 4.5e15 paise (4.5 million Crore in one holding): far above any portfolio.
export function paiseOfCrore(v: number): Paise {
  return Math.round(v * PAISE_PER_CRORE);
}

/** A holding's market value as a plan counts it: 0 for one the review leaves out or that has no market value. */
const countedPaise = (h: Holding): Paise => (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? paiseOfCrore(h.cmv.v) : 0);

/**
 * The market value, in paise, of the holdings a review counts for one client: what the percent of a New Addition is of (D467). A
 * holding with no market value adds nothing, as in the strip's Total Portfolio CMV.
 */
export function portfolioPaise(holdings: Iterable<Holding>, client: ClientId): Paise {
  let sum = 0;
  for (const h of holdings) if (h.clientId === client) sum += countedPaise(h);
  return sum;
}

/** Whole paise as Crore. */
export function croreOfPaise(p: Paise): number {
  return p / PAISE_PER_CRORE;
}

/** n / d rounded half away from zero (half up for n >= 0), d != 0, in BigInt (V-133b F1, D82). */
function divHalfUp(n: bigint, d: bigint): bigint {
  const neg = (n < 0n) !== (d < 0n) && n !== 0n;
  const a = n < 0n ? -n : n;
  const b = d < 0n ? -d : d;
  const q = (2n * a + b) / (2n * b);
  return neg ? -q : q;
}

/**
 * The amount of a quantity in paise: an amount as typed; a percent of `basePaise` rounded half up, computed in BigInt
 * (base x bp can pass 2^53).
 */
export function amountOf(q: Quantity, basePaise: Paise): Paise {
  if (q.basis === 'amount') return q.paise;
  return Number(divHalfUp(BigInt(basePaise) * BigInt(q.bp), 10000n));
}

/**
 * The percent `paise` is of `basePaise`, for display only: two decimals, rounded half away from zero (so -25.00, never
 * -24.99). Missing when the base is 0 or below 0.
 */
export function pctOf(paise: Paise, basePaise: Paise): Value<number> {
  if (basePaise === 0) return missing(STATUS.NOT_APPLICABLE, 'the base is zero, so there is no percent');
  // W-160 (D186 (1)): a percent of a base below zero says nothing true: missing, as at zero (the worksheet's dash alone)
  if (basePaise < 0) return missing(STATUS.NOT_APPLICABLE, 'the base is below zero, so there is no percent');
  const bp = Number(divHalfUp(BigInt(paise) * 10000n, BigInt(basePaise)));
  return present(bp / 100, 'pct', { sources: [], method: SCENARIO_METHOD });
}

/**
 * Splits whole paise over whole-number weights by largest remainder, ties to the earlier index; the parts add up
 * exactly to `total`. In BigInt (total x weight reaches about 1e26). A total above zero over weights adding to zero
 * cannot be split: a RangeError (the engine refuses such a row before it gets here).
 */
export function splitByWeights(total: Paise, weights: readonly number[]): Paise[] {
  if (!Number.isSafeInteger(total) || total < 0) throw new RangeError(`a split total is whole paise, zero or more (got ${total})`);
  for (const w of weights) if (!Number.isSafeInteger(w) || w < 0) throw new RangeError(`a split weight is a whole number, zero or more (got ${w})`);
  const W = weights.reduce((s, w) => s + BigInt(w), 0n);
  if (W === 0n) {
    if (total === 0) return weights.map(() => 0);
    throw new RangeError('a total above zero cannot be split over weights that add up to zero');
  }
  const T = BigInt(total);
  const parts = weights.map((w) => (T * BigInt(w)) / W);
  const rems = weights.map((w, i) => ({ i, r: (T * BigInt(w)) % W }));
  let left = T - parts.reduce((s, p) => s + p, 0n);
  rems.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; left > 0n; k++, left--) parts[rems[k]!.i]! += 1n;
  return parts.map((p) => Number(p));
}

// ---------- a plan worked in units (D467, CR-0070) ----------

const sumOf = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
/** Several parts as one: their money, and their units (null when one of them has none). */
export const together = (parts: readonly Moved[]): Moved => ({
  paise: sumOf(parts.map((p) => p.paise)), units: parts.some((p) => p.units === null) ? null : plainUnits(sumOf(parts.map((p) => p.units!))),
});
/** Units after a sum or a difference, without the last digits a computer adds (a portfolio file gives units to at most six decimals). */
const plainUnits = (u: number): number => Math.round(u * 1e6) / 1e6;

/** D487: whether a row's holdings, one fund, are bought and sold in whole units. */
export const inWholeUnits = (holdings: readonly Holding[]): boolean => holdings.some((h) => valuePerUnit(h) !== null && unitStep(h) === 1);

/** D487: how far the units of a sale may come from the amount typed before the money beside it counts it as another sum: Rs 100, the most
 * that 0.001 unit may be worth. */
export const CARRIED_PAISE: Paise = UNIT_STEP_PAISE_MAX;
/** What the money beside a sale is measured against: the sale as typed, while its units come within Rs 100 of it; else what they come to. */
export const bringsOf = (asked: Paise, release: Paise): Paise => (Math.abs(release - asked) <= CARRIED_PAISE ? asked : release);

/** Whole units over holdings by the units each holds, by largest remainder; what a holding has not whole goes to the one with most left. */
function shareWhole(total: number, weights: readonly number[], room: readonly number[]): number[] {
  const parts = splitByWeights(Math.min(wholeUnitsIn(total), sumOf(room)), weights), out = parts.map((n, i) => Math.min(n, room[i]!));
  for (let over = sumOf(parts) - sumOf(out); over > 0;) {
    const left = room.map((r, i) => r - out[i]!), k = left.indexOf(Math.max(...left)), more = Math.min(over, left[k]!);
    out[k]! += more;
    over -= more;
  }
  return out;
}

/** Units over holdings by the units each holds, in steps of 0.001 or of a whole unit (D487): by largest remainder (D68), never more than a
 * holding has. */
function shareUnits(total: number, held: readonly number[], step: number): number[] {
  if (held.length === 1) return [total];
  const steps = 10 ** UNIT_DECIMALS, sum = sumOf(held);
  // past what a thousandth can be told in
  if (!Number.isSafeInteger(Math.round(sum * steps))) return held.map((u) => Math.min(u, total * (u / sum))).map((u) => (step === 1 ? Math.floor(u) : u));
  const weights = held.map((u) => Math.round(u * steps));
  if (step === 1) return shareWhole(total, weights, held.map(wholeUnitsIn));
  const parts = weights.some((w) => w > 0) ? splitByWeights(Math.round(total * steps), weights).map((n) => n / steps) : held.map(() => 0);
  return parts.map((u, i) => Math.min(held[i]!, u));
}

/**
 * What a sale takes from each holding of a row, in review order. `asked`: the amount typed in paise, zero or more; the units that is
 * of all the holdings together, to 0.001 or whole ones (D487), are shared by the units each holds, and each gives those units at its own
 * value per unit. 'whole', or the whole value, is every unit on file. A holding without units on file gives its share of the amount in
 * rupees.
 */
export function saleOf(holdings: readonly Holding[], asked: Paise | 'whole'): Moved[] {
  const values = holdings.map(countedPaise);
  const whole = holdings.map((h, i): Moved => ({ paise: values[i]!, units: unitsOnFile(h) }));
  if (asked === 'whole' || (asked > 0 && asked >= sumOf(values))) return whole;
  const out = splitByWeights(asked, values).map((paise): Moved => ({ paise, units: null }));
  const at = holdings.flatMap((h, i) => (valuePerUnit(h) === null ? [] : [i]));
  if (at.length === 0) return out;
  const held = at.map((i) => unitsOnFile(holdings[i]!)!);
  const prov = { sources: [], method: SCENARIO_METHOD };
  const step = inWholeUnits(holdings) ? 1 : UNIT_STEP, first = holdings[at.find((i) => unitStep(holdings[i]!) === step) ?? at[0]!]!;
  const joined: UnitHolding = at.length === 1
    ? first
    : { ...first, units: present(sumOf(held), 'units', prov), cmv: present(croreOfPaise(sumOf(at.map((i) => values[i]!))), 'cr', prov), mergeGaps: [] };
  const total = unitsOfAmount(joined, sumOf(at.map((i) => out[i]!.paise)), step);
  if (total === null) return out; // the accounts together a hair past the Rs 100 of plan-units.ts: in rupees
  const sold = shareUnits(total, held, step);
  at.forEach((i, k) => {
    const paise = amountOfUnits(holdings[i]!, sold[k]!)!;
    out[i] = paise >= values[i]! ? whole[i]! : { paise, units: paise === 0 ? 0 : sold[k]! };
  });
  return out;
}

/**
 * What `paise` put into the holdings of a fund buys: the money split by their values (all of it into the first while none has a value),
 * and its units at the review's value per unit, to 0.001 or the whole ones it pays for (D487); null for a holding without one.
 */
export function purchaseOf(holdings: readonly Holding[], paise: Paise): Moved[] {
  const values = holdings.map(countedPaise);
  const parts = values.some((v) => v > 0) ? splitByWeights(paise, values) : holdings.map((_, k) => (k === 0 ? paise : 0));
  return holdings.map((h, i) => {
    const per = values[i]! > 0 ? valuePerUnit(h) : null;
    return { paise: parts[i]!, units: per === null ? null : unitsBought(h, parts[i]!) };
  });
}

/**
 * What the Top-Ups and New Additions of a plan take. `left`: what the sales leave, `worked` in units and `typed`, a sale that comes to
 * another sum than typed counted as what it comes to (bringsOf); `asTyped`: with every sale as typed. When the additions typed take the
 * whole of what the sales typed leave (or would only pass it by what a sale carries), they take the whole of what the sales leave, by
 * largest remainder: the plan nets to zero as typed. Else each is as typed; so too where the units leave nothing (D487): a purchase the
 * analyst typed is not struck out.
 */
export function additionsTaken(adds: readonly Paise[], left: { typed: Paise; worked: Paise }, asTyped: Paise = left.typed): Paise[] {
  const sum = sumOf(adds);
  const typed = left.typed - sum, worked = left.worked - sum;
  const whole = sum === asTyped || typed === 0 || Math.sign(typed) * Math.sign(worked) < 0;
  return whole && sum > 0 && (left.worked > 0 || (left.worked === 0 && sum <= CARRIED_PAISE)) ? splitByWeights(left.worked, adds) : [...adds];
}

// ---------- which fund a holding is (D94 (1), W-136) ----------

/** The universe a fund list table's keys belong to: the matcher's product class of a holding resolved to one of them
 * (engine/match/crosswalk.ts resolveInstrument). One source: the fund list (views/worksheet-fund-list.ts) imports it. */
const UNIVERSE_OF_LIST: Readonly<Record<FundListName, ProductClass>> = {
  MF_PERF: 'MF', MF_PERF_DIRECT: 'MF', SIF_PERF: 'SIF', PMS_PERF: 'PMS', AIF_PERF: 'AIF',
  EQUITY_ANALYTICS: 'MF', HYBRID_ANALYTICS: 'MF', DEBT_ANALYTICS: 'MF',
};

/** The universe of a fund list table; undefined for a name that is not one of the eight tables. */
export function universeOfList(list: unknown): ProductClass | undefined {
  return typeof list === 'string' && Object.prototype.hasOwnProperty.call(UNIVERSE_OF_LIST, list) ? UNIVERSE_OF_LIST[list as FundListName] : undefined;
}

/**
 * Whether `h` is a holding of the listed fund (D94 (1), the Moderator's decision under the owner's delegation of 10 Dec
 * 2026; he can overturn it): an INCLUDED holding, resolved by the matcher in the list's universe (not the entry's own
 * product class: a look-through-only name carries 'OTHER' or a name rule's class) to the same key, and of the same plan:
 * a holding whose name says Direct, resolved to a Regular MF key, is the Direct plan, a different fund (engine/match/
 * rekey.ts isDirectKey; the matcher resolves a Direct plan to the Regular key, performance.ts weightedRows).
 * Known limits (TC-18 A8; stated, not hidden): (1) a listed DIRECT key and a Direct holding resolved to the Regular key
 * are the same fund, which this cannot see without the Direct index: the screen hands a held entry as the fund list's
 * heldChoice (its holdings), never the listed key; (2) a holding the matcher did not resolve (no vendorKey) never holds
 * a listed fund, so a New Addition may make a second line of what may be the same fund (no data to tell; never merged by
 * name); (3) the plan is told only by the word "direct" in the name; (4) the fund list's AMFI-code marks are not used
 * here (heldChoice covers them).
 */
export function holdsListedFund(h: Holding, fund: { list: unknown; key: unknown }): boolean {
  if (h.inclusion.status !== 'included' || typeof fund.key !== 'string') return false;
  const universe = universeOfList(fund.list);
  const ins = h.instrument;
  if (universe === undefined || !ins || ins.vendorKey === undefined) return false;
  if (ins.productClass !== universe || ins.vendorKey !== fund.key) return false;
  return !(universe === 'MF' && isDirectKey(h.instrumentName) && !isDirectKey(fund.key));
}

// ---------- the engine ----------

type Info = { h: Holding; idx: number; paise: Paise | null };
type Target = { kind: 'existing'; infos: Info[] } | { kind: 'new'; template: Holding | null };
/** Units sold and bought: null once a part of either has no units. */
type Delta = { minus: Paise; plus: Paise; sold: number | null; bought: number | null; exited: boolean; rows: ScenarioRowId[] };
const plusUnits = (a: number | null, b: number | null): number | null => (a === null || b === null ? null : a + b);

const isWhole = (n: number): boolean => Number.isSafeInteger(n);
const quantityWhole = (q: Quantity | undefined): boolean =>
  !!q && (q.basis === 'amount' ? isWhole(q.paise) : q.basis === 'pct' ? isWhole(q.bp) : false);
/** A quantity that is not there at all (input outside the types: D94 (3) gives it its own existing sentence). */
const absentQ = (q: unknown): boolean => q === null || typeof q !== 'object';
/** A destination that is not an object (D94 (3): "name the fund"). */
const absentD = (d: unknown): boolean => d === null || typeof d !== 'object';
/** A 'held' fund's holding list, or null when it is not a list (D94 (3): "name the fund", never a throw). */
const heldIds = (f: { holdingIds?: unknown }): readonly HoldingId[] | null => (Array.isArray(f.holdingIds) ? f.holdingIds as HoldingId[] : null);
const ACTIONS: ReadonlySet<string> = new Set(['Exit', 'Retain', 'Partial Rebalance', 'New Addition', 'Top-Up']);

/** Input outside the types never throws (D82): a missing holding list or destinations list is read as empty. */
function normalise(row: ScenarioRow): ScenarioRow {
  if (!row || !ACTIONS.has(row.action)) return row;
  if (row.action === 'New Addition') return row;
  const holdingIds = Array.isArray(row.holdingIds) ? row.holdingIds : [];
  if (row.action === 'Exit' || row.action === 'Partial Rebalance') {
    return { ...row, holdingIds, destinations: Array.isArray(row.destinations) ? row.destinations : [] };
  }
  return { ...row, holdingIds };
}
function isRedeem(row: ScenarioRow): row is Extract<ScenarioRow, { action: 'Exit' | 'Partial Rebalance' }> {
  return row.action === 'Exit' || row.action === 'Partial Rebalance';
}
function fundName(f: FundChoice): string | null {
  return f.kind === 'held' ? null : String(f.name ?? '');
}

/**
 * Applies `plan` to `holdings` (the review's, in review order). `clients` are the review's clients; a New Addition
 * must name one of them. Returns every refused row with its reason, or the after-list, the changes, the totals and
 * each client's money.
 */
export function applyScenario(
  plan: ScenarioPlan,
  holdings: readonly Holding[],
  clients: readonly { id: ClientId; label?: string | null }[],
): ScenarioOutcome {
  const byId = new Map<HoldingId, Info>();
  holdings.forEach((h, idx) => {
    const paise = h.inclusion.status === 'included' && h.cmv.kind === 'value' ? paiseOfCrore(h.cmv.v) : null;
    byId.set(h.id, { h, idx, paise });
  });
  const clientIds = new Set(clients.map((c) => c.id));
  const rows = plan.rows.map(normalise);

  // The first row that redeems each holding (any position), for money into a redeemed holding (A3, D75).
  const redeemRowOf = new Map<HoldingId, number>();
  rows.forEach((r, i) => {
    if (r !== null && typeof r === 'object' && isRedeem(r)) for (const id of r.holdingIds) if (!redeemRowOf.has(id)) redeemRowOf.set(id, i + 1);
  });

  /** The holdings money for `client` goes into for a fund, or a new holding (with the held fund's template). */
  const targetOf = (fund: FundChoice, client: ClientId | null): Target => {
    if (fund.kind === 'held') {
      const infos = (heldIds(fund) ?? []).map((id) => byId.get(id)).filter((x): x is Info => x !== undefined);
      // D94 (1): only the client's INCLUDED holdings are "held"; the template may be any of them (the base file's).
      const own = infos.filter((x) => x.h.clientId === client && x.h.inclusion.status === 'included').sort((a, b) => a.idx - b.idx);
      if (own.length > 0) return { kind: 'existing', infos: own };
      const first = [...infos].sort((a, b) => a.idx - b.idx)[0];
      return { kind: 'new', template: first ? first.h : null };
    }
    if (fund.kind === 'listed') {
      const own = holdings.filter((h) => h.clientId === client && holdsListedFund(h, fund)).map((h) => byId.get(h.id)!);
      if (own.length > 0) return { kind: 'existing', infos: own };
      // D75 made true for a listed choice (V-133b F3, D82): a fund ANY member already holds takes that holding's
      // classification, never the list's (one fund, one classification).
      const member = holdings.find((h) => holdsListedFund(h, fund));
      if (member) return { kind: 'new', template: member };
    }
    return { kind: 'new', template: null };
  };

  /** The clients funding a redeemed row, in review order, with each one's share of the release. */
  const fundersOf = (infos: Info[], sold: readonly Moved[]): { client: ClientId | null; paise: Paise; first: Holding }[] => {
    const out: { client: ClientId | null; paise: Paise; first: Holding }[] = [];
    infos.forEach((x, k) => {
      const f = out.find((o) => o.client === x.h.clientId);
      if (f) f.paise += sold[k]!.paise;
      else out.push({ client: x.h.clientId, paise: sold[k]!.paise, first: x.h });
    });
    return out;
  };

  /** The money a Top-Up or a New Addition adds, from what its percent is of, or why it is refused: zero or below (D82), also a percent
   * that comes to no money, and a sum past the whole numbers a plan can hold. */
  const additionOf = (q: Quantity, base: Paise): Paise | string => {
    if ((q.basis === 'amount' ? q.paise : q.bp) <= 0) return REASON.addBelowZero;
    const add = amountOf(q, base);
    return add <= 0 ? REASON.addBelowZero : isWhole(add) ? add : REASON.whole;
  };

  // ---- 1. validate every row ----
  const refusals: ScenarioRefusal[] = [];
  const seenIds = new Set<string>();
  const firstAny = new Map<HoldingId, number>();
  const firstRedeem = new Map<HoldingId, number>();
  /** Per valid row: its holdings in review order, the sale as typed and what it takes from each holding (redeem rows), the addition as typed. */
  const prepared: { infos: Info[]; asked: Paise; sold: Moved[]; add: Paise }[] = [];

  rows.forEach((row, i) => {
    const pos = i + 1;
    const refuse = (reason: string, amounts?: ScenarioRefusal['amounts']): void => {
      const rowId = (row as { id?: ScenarioRowId } | null)?.id as ScenarioRowId;
      refusals.push(amounts ? { rowId, row: pos, reason, amounts } : { rowId, row: pos, reason });
    };
    const check = (): string | { reason: string; amounts: { requested: Paise; available: Paise } } | null => {
      if (!row || !ACTIONS.has(row.action)) return REASON.unknownAction;
      if (seenIds.has(row.id)) return REASON.sameId;
      seenIds.add(row.id);
      // whole numbers
      // D94 (3): a missing quantity or destination reads its own existing sentence; REASON.whole stays for a fraction.
      if (row.action === 'Partial Rebalance' && absentQ(row.redeem)) return REASON.redeemRange;
      if ((row.action === 'Top-Up' || row.action === 'New Addition') && absentQ(row.add)) return REASON.addBelowZero;
      if ((row.action === 'Exit' || row.action === 'Partial Rebalance') && row.destinations.some(absentD)) return REASON.nameFund;
      if (row.action === 'Partial Rebalance' && !quantityWhole(row.redeem)) return REASON.whole;
      if ((row.action === 'Top-Up' || row.action === 'New Addition') && !quantityWhole(row.add)) return REASON.whole;
      if ((row.action === 'Exit' || row.action === 'Partial Rebalance') && row.destinations.some((d) => !quantityWhole(d.share))) return REASON.whole;

      if (row.action === 'New Addition') {
        if (!clientIds.has(row.client)) return REASON.clientGone;
        const add = additionOf(row.add, portfolioPaise(holdings, row.client));
        if (typeof add === 'string') return add;
        const f = row.fund;
        if (!f) return REASON.nameFund;
        if (f.kind === 'held') {
          const ids = heldIds(f);
          if (ids === null || ids.length === 0) return REASON.nameFund;
          if (ids.some((id) => !byId.has(id))) return REASON.gone;
        } else if (fundName(f)!.trim() === '') return REASON.nameFund;
        const t = targetOf(f, row.client);
        if (t.kind === 'existing') {
          // D98: "below zero" only when EVERY included holding of the client in the fund is below zero (a Top-Up of one
          // at zero or above is open, so "use Top-Up" is true).
          return t.infos.every((x) => x.paise !== null && x.paise < 0) ? REASON.negative : REASON.alreadyHolds;
        }
        prepared[i] = { infos: [], asked: 0, sold: [], add };
        return null;
      }

      // holding-based rows
      if (row.holdingIds.length === 0) return REASON.noHolding;
      const infos: Info[] = [];
      const own = new Set<HoldingId>();
      for (const id of row.holdingIds) {
        const x = byId.get(id);
        if (!x) return REASON.gone;
        if (own.has(id)) return REASON.inRow(pos);
        own.add(id);
        if (row.client !== 'combined' && x.h.clientId !== row.client) return REASON.notClients;
        if (row.action !== 'Retain' && x.paise === null) return isRedeem(row) ? REASON.noValueRedeem : REASON.noValueAdd;
        if (row.action !== 'Retain' && x.paise !== null && x.paise < 0) return REASON.negative; // D82
        infos.push(x);
      }
      const redeem = isRedeem(row);
      for (const id of row.holdingIds) {
        const earlier = redeem ? firstAny.get(id) : firstRedeem.get(id);
        if (earlier !== undefined) return REASON.inRow(earlier);
      }
      for (const id of row.holdingIds) {
        if (!firstAny.has(id)) firstAny.set(id, pos);
        if (redeem && !firstRedeem.has(id)) firstRedeem.set(id, pos);
      }
      infos.sort((a, b) => a.idx - b.idx);
      const value = infos.reduce((s, x) => s + (x.paise ?? 0), 0);

      if (row.action === 'Retain') {
        prepared[i] = { infos, asked: 0, sold: [], add: 0 };
        return null;
      }
      if (row.action === 'Top-Up') {
        const add = additionOf(row.add, value);
        if (typeof add === 'string') return add;
        if (value === 0 && infos.length > 1) return REASON.noValueAdd;
        prepared[i] = { infos, asked: 0, sold: [], add };
        return null;
      }

      // Exit or Partial Rebalance
      let asked: Paise;
      if (row.action === 'Exit') asked = value;
      else {
        const q = row.redeem;
        if (q.basis === 'amount' ? q.paise < 0 : q.bp < 0 || q.bp > 10000) return REASON.redeemRange;
        asked = amountOf(q, value);
        if (asked > value) return { reason: REASON.tooLarge, amounts: { requested: asked, available: value } };
      }
      const sold = saleOf(infos.map((x) => x.h), row.action === 'Exit' ? 'whole' : asked);
      const funders = fundersOf(infos, sold);
      let bpSum = 0;
      let amountSum = 0;
      for (const d of row.destinations) {
        const q = d.share;
        if ((q.basis === 'amount' ? q.paise : q.bp) < 0) return REASON.shareBelowZero;
        if (q.basis === 'amount') amountSum += q.paise;
        else bpSum += q.bp;
        const f = d.fund;
        if (!f) return REASON.nameFund;
        if (f.kind === 'held') {
          const ids = heldIds(f);
          if (ids === null || ids.length === 0) return REASON.nameFund;
          if (ids.some((id) => !byId.has(id))) return REASON.gone;
          if (ids.some((id) => own.has(id))) return REASON.sameFund;
        } else {
          if (fundName(f)!.trim() === '') return REASON.nameFund;
          if (f.kind === 'listed' && infos.some((x) => holdsListedFund(x.h, f))) return REASON.sameFund;
        }
        for (const fu of funders) {
          const t = targetOf(f, fu.client);
          if (t.kind !== 'existing') continue;
          for (const x of t.infos) {
            if (own.has(x.h.id)) return REASON.sameFund;
            const r = redeemRowOf.get(x.h.id);
            if (r !== undefined) return REASON.inRow(r);
            if (x.paise === null) return REASON.noValueAdd;
            if (x.paise < 0) return REASON.negative; // D82
          }
        }
      }
      // more than was typed, and more than the units come to (D487)
      const over = (sale: Paise): boolean => amountSum + amountOf({ basis: 'pct', bp: bpSum }, sale) > sale;
      if (bpSum > 10000 || (over(asked) && over(together(sold).paise))) return REASON.destTooMuch;
      prepared[i] = { infos, asked, sold, add: 0 };
      return null;
    };
    const r = check();
    if (r === null) return;
    if (typeof r === 'string') refuse(r);
    else refuse(r.reason, r.amounts);
  });
  if (refusals.length > 0) return { kind: 'refused', refusals };

  // ---- 2. apply ----
  /** Per redeemed row: what each proposed fund takes; the money the sales leave without one, as typed and as worked. */
  const taken: Paise[][] = [];
  const left = { typed: 0, worked: 0 };
  /** The same with every sale as typed; and what the sales in whole units leave more (below zero: less) than typed. */
  let asTyped = 0, wholeUnits = 0;
  rows.forEach((row, i) => {
    if (!isRedeem(row)) return;
    const { infos, asked, sold } = prepared[i]!;
    const release = together(sold).paise;
    taken[i] = destinationAmounts(row.destinations, release, asked);
    const typed = asked - sumOf(destinationAmounts(row.destinations, asked)), worked = release - sumOf(taken[i]!);
    asTyped += typed;
    left.typed += bringsOf(asked, release) === asked ? typed : worked;
    left.worked += worked;
    if (inWholeUnits(infos.map((x) => x.h))) wholeUnits += worked - typed;
  });
  const adds = additionsTaken(prepared.map((p) => p.add), left, asTyped);

  const deltas = new Map<HoldingId, Delta>();
  const deltaOf = (id: HoldingId): Delta => {
    let d = deltas.get(id);
    if (!d) deltas.set(id, (d = { minus: 0, plus: 0, sold: 0, bought: 0, exited: false, rows: [] }));
    return d;
  };
  const touch = (d: Delta, rowId: ScenarioRowId): void => {
    if (!d.rows.includes(rowId)) d.rows.push(rowId);
  };
  const added: { h: Holding; paise: Paise; rowId: ScenarioRowId }[] = [];
  const newId = idFactory<'holding'>('hp');
  const accountOf = idFactory<'account'>('ap');
  const clientLabelOf = (c: ClientId | null): string | null => {
    if (c === null) return null;
    const h = holdings.find((x) => x.clientId === c);
    if (h) return h.clientLabel;
    return clients.find((x) => x.id === c)?.label ?? null;
  };
  const released = new Map<ClientId | null, Paise>();
  const received = new Map<ClientId | null, Paise>();
  const addTo = (m: Map<ClientId | null, Paise>, c: ClientId | null, p: Paise): void => {
    m.set(c, (m.get(c) ?? 0) + p);
  };
  let totalReleased = 0;
  let totalDeployed = 0;
  let rowsMovingMoney = 0;

  /** Puts money into holdings of the review; the parts bought. */
  const buy = (row: ScenarioRow, infos: readonly Info[], paise: Paise): Moved[] => {
    const parts = purchaseOf(infos.map((x) => x.h), paise);
    infos.forEach((x, k) => {
      const part = parts[k]!;
      if (part.paise === 0) return;
      const d = deltaOf(x.h.id);
      d.plus += part.paise;
      d.bought = plusUnits(d.bought, part.units);
      touch(d, row.id);
      addTo(received, x.h.clientId, part.paise);
    });
    return parts.filter((p) => p.paise > 0);
  };

  /** Puts `paise` of `fund` for `client` into its holding(s) or one new holding keyed by `key`; the parts bought. */
  const deliver = (row: ScenarioRow, fund: FundChoice, client: ClientId | null, paise: Paise, key: string, funding: Holding | null): Moved[] => {
    if (paise === 0) return [];
    const t = targetOf(fund, client);
    if (t.kind === 'existing') return buy(row, t.infos, paise);
    addTo(received, client, paise);
    added.push({ h: newHolding(fund, t.template, client, paise, key, funding), paise, rowId: row.id });
    return [{ paise, units: null }];
  };

  const newHolding = (fund: FundChoice, template: Holding | null, client: ClientId | null, paise: Paise, key: string, funding: Holding | null): Holding => {
    const cr = croreOfPaise(paise);
    const first = funding ?? holdings.find((x) => x.clientId === client) ?? holdings[0] ?? null;
    const src = first ?? template;
    if (!src) throw new RangeError('a plan cannot add a holding to a review that has none');
    const sourceId = src.sourceId;
    const prov = { sources: [sourceId], method: SCENARIO_METHOD };
    const nc = missing(STATUS.NOT_APPLICABLE, NOT_COMPUTED);
    let classification: Pick<Holding, 'instrumentName' | 'instrument' | 'productLabel' | 'product' | 'productDefaulted' | 'categoryLabel' | 'assetLabel' | 'assetClass' | 'amcLabel' | 'liquidity'> & { isin?: string };
    if ((fund.kind === 'held' || fund.kind === 'listed') && template) {
      classification = {
        instrumentName: template.instrumentName, instrument: template.instrument, productLabel: template.productLabel,
        product: template.product, productDefaulted: template.productDefaulted, categoryLabel: template.categoryLabel,
        assetLabel: template.assetLabel, assetClass: template.assetClass, amcLabel: template.amcLabel, liquidity: template.liquidity,
      };
      if (template.isin !== undefined) classification.isin = template.isin;
    } else if (fund.kind === 'listed') {
      const instrument: InstrumentRef = {
        productClass: fund.productClass, vendorKey: fund.key, nameKey: normaliseLabel(fund.name),
        resolution: { method: 'vendor-key', confidence: 'exact' },
      };
      classification = {
        instrumentName: fund.name, instrument, productLabel: fund.product, product: fund.product ?? NOT_CLASSIFIED,
        productDefaulted: false, categoryLabel: fund.category, assetLabel: fund.assetClass, assetClass: fund.assetClass,
        amcLabel: null, liquidity: null,
      };
    } else {
      classification = {
        instrumentName: fund.kind === 'typed' ? fund.name : '', instrument: null, productLabel: null, product: NOT_CLASSIFIED,
        productDefaulted: false, categoryLabel: null, assetLabel: null, assetClass: null, amcLabel: null, liquidity: null,
      };
    }
    const accountId: AccountId = funding && funding.clientId === client ? funding.accountId : accountOf(String(client ?? ''));
    return {
      id: newId(key),
      sourceId,
      rows: [],
      ...classification,
      clientLabel: clientLabelOf(client),
      clientId: client,
      distributorLabel: null,
      distributorId: null,
      accountId,
      folios: [],
      folioIds: [],
      purchaseDate: nc,
      units: missing(STATUS.NOT_APPLICABLE, UNITS_AT_PURCHASE),
      invested: present(cr, 'cr', prov),
      cmv: present(cr, 'cr', prov),
      fileGain: nc,
      xirr: nc,
      bmXirr: nc,
      holdingDays: nc,
      mergeGaps: [],
      inclusion: { status: 'included' },
    };
  };

  const outcomes = rows.map((row, i): RowOutcome => {
    const p = prepared[i]!;
    if (row.action === 'Retain') return { rowId: row.id, paise: 0, units: 0, destinations: [] };
    if (row.action === 'New Addition' || row.action === 'Top-Up') {
      const add = adds[i]!;
      if (add > 0) rowsMovingMoney++;
      totalDeployed += add;
      const bought = row.action === 'Top-Up' ? buy(row, p.infos, add) : deliver(row, row.fund, row.client, add, keyOf([row.id, 'new', row.client]), null);
      return { rowId: row.id, paise: add, units: together(bought).units, destinations: [] };
    }
    // Exit or Partial Rebalance
    const release = together(p.sold);
    if (release.paise > 0) rowsMovingMoney++;
    totalReleased += release.paise;
    p.infos.forEach((x, k) => {
      const part = p.sold[k]!;
      const exited = row.action === 'Exit' || (part.paise > 0 && part.paise === x.paise);
      if (part.paise === 0 && !exited) return;
      const d = deltaOf(x.h.id);
      d.minus += part.paise;
      d.sold = plusUnits(d.sold, part.units);
      d.exited = d.exited || exited;
      touch(d, row.id);
      addTo(released, x.h.clientId, part.paise);
    });
    const funders = fundersOf(p.infos, p.sold);
    const destinations = row.destinations.map((dest, j): Moved => {
      const amount = taken[i]![j]!;
      totalDeployed += amount;
      const split = splitByWeights(amount, funders.map((f) => f.paise));
      const bought = funders.flatMap((f, k) => deliver(row, dest.fund, f.client, split[k]!, keyOf([row.id, String(j), f.client]), f.first));
      return { paise: amount, units: together(bought).units };
    });
    return { rowId: row.id, ...release, destinations };
  });

  // ---- 3. the after-list, the changes, the totals ----
  const after: Holding[] = [];
  const changes: HoldingChange[] = [];
  let portfolio = 0;
  const before = new Map<ClientId | null, Paise>();
  const clientOrder: (ClientId | null)[] = clients.map((c) => c.id);
  for (const x of byId.values()) {
    if (!clientOrder.includes(x.h.clientId)) clientOrder.push(x.h.clientId);
  }
  for (const h of holdings) {
    const x = byId.get(h.id)!;
    if (x.paise !== null) {
      portfolio += x.paise;
      addTo(before, h.clientId, x.paise);
    }
    const d = deltas.get(h.id);
    if (!d) {
      after.push(h);
      continue;
    }
    const was = x.paise ?? 0;
    const now = was - d.minus + d.plus;
    const held = unitsOnFile(h);
    const units = held === null || d.sold === null || d.bought === null ? null : { before: held, after: d.exited ? 0 : plainUnits(held - d.sold + d.bought) };
    changes.push({ holdingId: h.id, before: was, after: d.exited ? 0 : now, rowIds: d.rows, units });
    if (d.exited) continue;
    after.push(changedHolding(h, now, d, units?.after ?? null));
  }
  for (const a of added) {
    after.push(a.h);
    changes.push({ holdingId: a.h.id, before: 0, after: a.paise, rowIds: [a.rowId], units: null });
  }
  const unallocated = totalReleased - totalDeployed;
  const byClient: ClientNet[] = clientOrder.map((c) => {
    const b = before.get(c) ?? 0;
    const rel = released.get(c) ?? 0;
    const rec = received.get(c) ?? 0;
    return { clientId: c, before: b, after: b - rel + rec, released: rel, received: rec };
  });
  return {
    kind: 'applied',
    after,
    changes,
    totals: {
      portfolio,
      portfolioAfter: portfolio - totalReleased + totalDeployed,
      released: totalReleased,
      deployed: totalDeployed,
      unallocated,
      keptAsCash: plan.keepUnallocatedAsCash && unallocated > 0 ? unallocated : 0,
      freshMoney: unallocated < 0 ? -unallocated : 0,
      rowsMovingMoney,
    },
    wholeUnits: unallocated === 0 ? 0 : wholeUnits,
    byClient,
    rows: outcomes,
  };
}

/**
 * Each destination's amount of a row's release: an amount share as typed; the percent shares together take
 * amountOf(release, their sum of basis points), split over them by largest remainder (amendment A1: rounding each part
 * on its own could take more than the release). The rest of the release is unallocated. `asked` (D467): the sale as typed,
 * where the release is what its units come to: amounts typed to take the whole of it, or that fall between the two when these are
 * within Rs 100 of each other, take the whole of what the percents leave, by largest remainder; past that they stay as typed
 * (D487) and can add up to more than the release.
 */
export function destinationAmounts(destinations: readonly Destination[], release: Paise, asked: Paise = release): Paise[] {
  const pct = destinations.map((d) => (d.share.basis === 'pct' ? d.share.bp : 0));
  const typed = destinations.map((d) => (d.share.basis === 'amount' ? d.share.paise : 0));
  const shares: Quantity = { basis: 'pct', bp: sumOf(pct) };
  const pctTotal = amountOf(shares, release);
  const pctParts = splitByWeights(pctTotal, pct);
  const sum = sumOf(typed), room = release - pctTotal, left = asked - amountOf(shares, asked) - sum; // left: of the sale as typed
  const whole = left === 0 || (bringsOf(asked, release) === asked && (left > 0) === (sum > room));
  const amounts = asked !== release && sum > 0 && whole ? splitByWeights(room, typed) : typed;
  return destinations.map((d, j) => (d.share.basis === 'amount' ? amounts[j]! : pctParts[j]!));
}

/** Why the plan works a holding in rupees: the after-list's reason for its units, and the note of the workbook's plan sheet. */
export const IN_RUPEES: Readonly<Record<RupeesWhy, string>> = {
  'no-units': 'no units in the portfolio file: worked in rupees',
  'no-value': 'no market value in the portfolio file, so no value per unit: worked in rupees',
  'large-unit': '0.001 unit is worth more than ₹100: worked in rupees',
};

/** A holding with a new value: invested per D71; its units (null: worked in rupees); the file's gain, XIRR and holding days not computed. */
function changedHolding(h: Holding, now: Paise, d: Delta, units: number | null): Holding {
  const prov = { sources: [h.sourceId], method: SCENARIO_METHOD };
  const nc = missing(STATUS.NOT_APPLICABLE, NOT_COMPUTED);
  const redeemed = d.minus > 0;
  // D71; the sum in whole paise (V-133b F4, D82); the redeemed holding's own reason (F5, D82).
  const invested: Value<number> = redeemed
    ? missing(STATUS.NOT_APPLICABLE, NOT_COMPUTED_REDEEMED)
    : h.invested.kind === 'value'
      ? present(croreOfPaise(paiseOfCrore(h.invested.v) + d.plus), 'cr', prov)
      : h.invested;
  return {
    ...h,
    cmv: present(croreOfPaise(now), 'cr', prov),
    invested,
    units: units === null ? missing(STATUS.NOT_APPLICABLE, IN_RUPEES[rupeesWhy(h) ?? 'no-value']) : present(units, 'units', prov),
    fileGain: nc,
    xirr: nc,
    bmXirr: nc,
    holdingDays: nc,
    purchaseDate: redeemed ? nc : h.purchaseDate,
    mergeGaps: !redeemed && h.invested.kind === 'missing' ? h.mergeGaps.filter((g) => g === 'invested') : [],
  };
}
