// The sales of a rebalancing plan in stages (CR-0067; D465, D470): the sales of engine/tax/plan-tax.ts, each unit sold on the
// first of at most three dates on which it is long term, and the tax of that beside the tax of selling everything now.
//
// The dates (a date no unit needs is not given):
//   now     the review's date;
//   march   the last dealing day on or before 26 March, a few days before the financial year ends, so that a sale settles in it;
//   later   the first dealing day of the next financial year on which every unit still to be sold is long term.
// A dealing day is Monday to Friday and not Good Friday, the closed days a rule gives. No other holiday is known here: a
// reader says that the dealing day is to be confirmed.
//
// Which units go when: in units, lot by lot, the oldest first (first in, first out: no unit goes before one bought earlier).
//   1. A unit goes on the first date on which it is long term.
//   2. A unit no date makes long term (a debt fund bought from 1 Apr 2023, a purchase too recent) gains nothing by waiting:
//      it goes now, or with the units before it.
//   3. A sale that stands at a loss goes now. Units that would wait for a date but together stand at no gain do not wait:
//      they go with the units before them, or now.
//   4. A unit inside a lock-in on the review's date cannot be sold now, so it is in neither of the two figures compared (the
//      same units are sold both ways): its value is given apart, as in the plan's tax.
// The adviser's word on a sale ("When to sell", model/scenario.ts SaleWhen) stands above 1 to 3. now: all of it now. march:
// nothing before March, and what is still short term then waits. later: all of it in the next financial year. A March that is
// over is no word. This file says which units of a fund go when, never which fund comes first.
// The units of a sale are the plan's own (model/scenario.ts HoldingChange); the lots say which of them go when. A stage ends on
// a whole 0.001 unit (engine/plan-units.ts), rounded down, so that no part of a unit goes before its date; what is over goes
// with the next stage. Where a holding's lots are kept in rupees (a purchase without a price), a stage sells the units its
// value stands for; a holding without units on file is worked in rupees alone.
//
// The tax is plan-tax.ts' own, once for each financial year, on the units sold in it, each with the term it has on its day:
// set-off, yearly exemption, surcharge and cess per investor. Every date is valued at the review's value per unit. The next
// financial year goes by its own rules where the rule table holds them; where it does not, by the rates of the review's year
// and without an exemption (StageYear.rates), which every reader must say (D470). Each year's band is read on its own gains.
// Not here, and named by the readers: the exit load, a loss of one year carried into the next, a loss booked and bought back,
// stamp duty, the gains already realised in the year.
// Money in rupees, unrounded. Pure: no global, no clock.

import type { Holding } from '../../model/holding.ts';
import type { ClientId, HoldingId } from '../../model/ids.ts';
import type { SaleWhen } from '../../model/scenario.ts';
import type { DayNumber } from '../../model/value.ts';
import { dayToYmd, ymdToDay } from '../dates.ts';
import { UNIT_STEP, roundUnits } from '../plan-units.ts';
import type { UnitHolding } from '../plan-units.ts';
import { weekdayOf } from '../returns/stock-cagr.ts';
import { i21ByInst, isListedEtf } from './classify.ts';
import type { I21Row } from './classify.ts';
import type { HoldingFacts } from './holdings-rollup.ts';
import { lotTerm } from './lots.ts';
import type { LotBucket, TaxLotsResult, TaxPositionRecord } from './lots.ts';
import { planRulesOpen, planTax } from './plan-tax.ts';
import type { PlanChange, PlanLeftOutKind, PlanSale, PlanSoldLot, PlanTax, PlanTaxClient, PlanTaxContext } from './plan-tax.ts';
import { TAX_RULES_V1, anniversaryOf, exemptionFor, financialYearOf } from './rules.ts';

const EPS = 1e-9;
/** Less than this of a unit is the noise of adding units up, not a part of one. */
const UNIT_NOISE = 1e-7;
const PAISE = 100;

/** A date of a staged sale, in the words of the plan's "When to sell"; without a word each unit goes once it is long term. */
export type StageKey = SaleWhen;
const KEYS: readonly StageKey[] = ['now', 'march', 'later'];
const RANK: Readonly<Record<StageKey, number>> = { now: 0, march: 1, later: 2 };

/** What the stages read of a holding. */
export type StageHolding = HoldingFacts & Pick<Holding, 'instrumentName' | 'categoryLabel'> & UnitHolding;

export type StageDate = { key: StageKey; day: DayNumber; /** The financial year the date falls in (its start year). */ fy: number };

/** Why a sale has units that go before they are long term: the adviser's word, no gain to wait for, or no date that helps. */
export type StageEarly = 'word' | 'loss' | 'no-date';

/** What one holding sells on one date. */
export type StagePart = {
  key: StageKey;
  /** To three decimals; null where the holding's units are not on file (the amount stands alone). */
  units: number | null;
  value: number;
  /** The gain, and its long- and short-term parts by the term on the date; null where it is not known. */
  gain: number | null;
  lt: number | null;
  st: number | null;
  /** The day on which the units that waited for this date are long term, the last of them; null: none has waited. */
  longFrom: DayNumber | null;
  /** The units sold, lot by lot, each with its term on the date; empty for a sale left out of the tax. */
  lots: PlanSoldLot[];
};

/** What falls to one holding of its investor's tax in one financial year (taxByHolding): with surcharge and cess, null where it is not known. */
export type StageTax = { fy: number; tax: number | null; /** Gains at the slab rate, before any loss: they are in no tax figure. */ slabGain: number };

export type StagedSale = {
  holdingId: HoldingId;
  name: string;
  clientId: ClientId | null;
  when: SaleWhen | null;
  /** The parts in the order of their dates; none has nothing in it. */
  parts: StagePart[];
  /** The units the plan sells, less those in a lock-in; the value and the gain of the parts; `perUnit` is the review's value of one unit. Units null: the holding has none on file. */
  units: number | null;
  value: number;
  gain: number | null;
  perUnit: number | null;
  /** The lots are in units; false: in rupees (no units on file, a purchase without a price), or the sale is left out. */
  inUnits: boolean;
  /** Units inside a lock-in on the review's date: in no part, no gain and no tax. */
  locked: { units: number | null; value: number };
  early: StageEarly[];
  /** As in the plan's tax: why the sale is in no gain and no tax. */
  leftOut: PlanLeftOutKind | null;
  /** One for each financial year in which units of it are sold; none for a sale left out of the tax. */
  taxes: StageTax[];
};

export type StageYear = {
  fy: number;
  /** own: the year's own rules. this-year: the rule table does not hold the year; the rates of the review's year, no exemption. */
  rates: 'own' | 'this-year';
  keys: StageKey[];
  /** Everything sold in the year, rupees, the sales left out of the tax among it. */
  value: number;
  /** The plan's tax over the units sold in the year. Its own `fy` is the year whose rates were read. */
  tax: PlanTax;
  /** The investors' tax with surcharge and cess, added up; null where one is not known. */
  total: number | null;
};

/** Tax with surcharge and cess, rupees: null where it is not known. `less`: all now less in stages, so below zero when the stages cost more. */
export type StageCompare = { allNow: number | null; staged: number | null; less: number | null };

export type PlanStages = {
  asOn: DayNumber;
  fy: number;
  dates: StageDate[];
  /** The same sales, all on the review's date (plan-tax.ts). */
  allNow: PlanTax;
  sales: StagedSale[];
  years: StageYear[];
  clients: Array<StageCompare & { clientId: ClientId | null; clientLabel: string | null; /** False: no gain of the investor has a tax figure. */ taxed: boolean }>;
  family: StageCompare;
};

export type PlanStagesContext = PlanTaxContext & { when?: ReadonlyMap<HoldingId, SaleWhen> };

const RULES = i21ByInst();
const sumOf = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);
/** Units as the file gives them, without the noise of adding them up. */
const tidyUnits = (units: number): number => Math.round(units * 1e6) / 1e6;
const gainOf = (lots: readonly PlanSoldLot[]): number | null => (lots.some((l) => l.gain === null) ? null : sumOf(lots.map((l) => l.gain as number)));

// ---------------------------------------------------------------------------------------------------------------
// The dates

/** Easter Sunday of the Gregorian calendar, by rule; Good Friday is two days before it. */
function easterSunday(y: number): DayNumber {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return ymdToDay(y, Math.floor(n / 31), (n % 31) + 1)!;
}

/** Monday to Friday, and not Good Friday. No other holiday is known here. */
export function isDealingDay(day: DayNumber): boolean {
  const w = weekdayOf(day);
  return w !== 0 && w !== 6 && day !== easterSunday(dayToYmd(day).y) - 2;
}

function dealingDayFrom(day: DayNumber): DayNumber {
  let d = day;
  while (!isDealingDay(d)) d++;
  return d;
}

/** The March date of a financial year: the last dealing day on or before 26 March. */
export function marchDayOf(fy: number): DayNumber {
  let d = ymdToDay(fy + 1, 3, 26)!;
  while (!isDealingDay(d)) d--;
  return d;
}

export type StageDays = { now: DayNumber; /** Null once it is over. */ march: DayNumber | null; /** The next financial year. */ nextFrom: DayNumber; nextTo: DayNumber };

/** The dates as they stand before any sale is read. */
export function stageDays(asOn: DayNumber): StageDays {
  const fy = financialYearOf(asOn), march = marchDayOf(fy);
  return { now: asOn, march: march > asOn ? march : null, nextFrom: ymdToDay(fy + 1, 4, 1)!, nextTo: ymdToDay(fy + 2, 3, 31)! };
}

/** The first day a lot bought on `buy` is long term, by its class (lots.ts lotTerm: the day after the anniversary); null: no day is. */
export function longTermFrom(rule: I21Row, buy: DayNumber, listedEtf: boolean): DayNumber | null {
  const months = listedEtf && rule.listedEtfMonths ? rule.listedEtfMonths : rule.months;
  return rule.alwaysShort || rule.anyPeriod || months === null || months === undefined ? null : anniversaryOf(buy, months) + 1;
}

/** A lot's term on a day, as lots.ts gives it. */
const termOn = (rule: I21Row | null, buy: DayNumber, day: DayNumber, listedEtf: boolean): LotBucket => (rule === null ? null : lotTerm(rule, buy, day, listedEtf)) ?? 'unknown';

// ---------------------------------------------------------------------------------------------------------------
// Which units go when

/** A lot with its date (RANK) and, when it is not long term yet, the day it will be by one of the dates. */
type Placed = { lot: PlanSoldLot; at: number; from: DayNumber | null };

/** The date of each lot of a sale worked from lots, by the rules at the head of this file. */
function placeLots(sale: PlanSale, listedEtf: boolean, word: SaleWhen | null, days: StageDays): { placed: Placed[]; locked: PlanSoldLot[]; early: StageEarly[] } {
  const first = word === null ? 0 : RANK[word];
  const placed: Placed[] = [], locked: PlanSoldLot[] = [], early = new Set<StageEarly>();
  let at = first;
  for (const lot of sale.lots) {
    if (lot.term === 'locked') { locked.push(lot); continue; }
    const rule = RULES.get(lot.cls ?? '') ?? null, from = rule === null ? null : longTermFrom(rule, lot.day, listedEtf);
    const longOn = (d: DayNumber): boolean => termOn(rule, lot.day, d, listedEtf) === 'long';
    const next = from === null ? null : dealingDayFrom(Math.max(from, days.nextFrom));
    const own = lot.term === 'long' ? 0 : days.march !== null && longOn(days.march) ? 1 : next !== null && next <= days.nextTo && longOn(next) ? 2 : null;
    if (own === null && lot.term === 'short') early.add('no-date');
    if (own !== null && own > 0 && word === 'now') early.add('word');
    at = Math.max(at, word === 'now' ? 0 : own ?? 0);
    placed.push({ lot, at, from: own === null || own === 0 ? null : from });
  }
  // Rule 3, never before the date the adviser has set.
  if (word !== 'now') {
    const atNoGain = (xs: readonly Placed[]): boolean => { const g = gainOf(xs.map((x) => x.lot)); return g !== null && g <= EPS; };
    const move = (xs: readonly Placed[], to: number): void => { for (const x of xs) x.at = to; early.add('loss'); };
    if (placed.some((x) => x.at > first) && atNoGain(placed)) move(placed, first);
    for (const k of [2, 1]) {
      const wait = placed.filter((x) => x.at === k);
      if (k > first && wait.length > 0 && atNoGain(wait)) move(wait, Math.max(first, ...placed.filter((x) => x.at < k).map((x) => x.at)));
    }
  }
  return { placed, locked, early: [...early] };
}

/** `f` of a sold lot. */
const partOf = (l: PlanSoldLot, f: number): PlanSoldLot => ({ ...l, units: l.units * f, share: l.share * f, value: l.value * f, cost: l.cost === null ? null : l.cost * f, gain: l.gain === null ? null : l.gain * f });

/** The lots by date. On the unit ledger every stage but the last ends on a whole 0.001 unit, rounded down. */
function cutStages(placed: readonly Placed[], inUnits: boolean): PlanSoldLot[][] {
  const out: PlanSoldLot[][] = [[], [], []];
  let held = 0;
  placed.forEach((x, i) => {
    const next = placed[i + 1];
    held += x.lot.units;
    const over = inUnits && next !== undefined && next.at !== x.at ? held - Math.floor((held + UNIT_NOISE) / UNIT_STEP) * UNIT_STEP : 0;
    if (over <= UNIT_NOISE || over >= x.lot.units) { out[x.at]!.push(x.lot); return; }
    out[x.at]!.push(partOf(x.lot, 1 - over / x.lot.units));
    out[next!.at]!.push(partOf(x.lot, over / x.lot.units));
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The tax of a holding

/** The gain of a sale in a class and term, as the set-off pools it (holdings-rollup.ts): record by record, a record at a loss adds none. */
function pooledGain(s: PlanSale, cls: string, term: LotBucket): number {
  const own = s.lots.filter((l) => (l.cls ?? '') === cls && l.term === term);
  return sumOf([...new Set(own.map((l) => l.record))].map((r) => Math.max(0, gainOf(own.filter((l) => l.record === r)) ?? 0)));
}

/**
 * Each investor's tax over the holdings it comes from: the tax of a class and term is shared by the gains of the holdings in
 * it, and surcharge and cess follow the tax, so that the holdings add up to the investor. A holding at a loss bears none, and
 * a gain at the slab rate has no figure (it is given apart). Null where the investor's tax or the holding's gain is not known.
 */
export function taxByHolding(t: PlanTax): Map<HoldingId, { tax: number | null; slabGain: number }> {
  const out = new Map<HoldingId, { tax: number | null; slabGain: number }>();
  for (const c of t.clients) {
    const h = c.setOff;
    if (h === null) continue;
    const term = (p: { term: 'LT' | 'ST' }): LotBucket => (p.term === 'LT' ? 'long' : 'short');
    const rated = h.pools.filter((p) => p.rate !== null && p.left !== null && p.gross > EPS), slab = h.pools.filter((p) => p.rate === null && p.rateMissing === null);
    const left198 = sumOf(rated.filter((p) => p.s198).map((p) => p.left as number));
    const taxOf = (p: (typeof rated)[number]): number => ((p.left as number) - (p.s198 && left198 > EPS ? ((h.figures.exAfter ?? 0) * (p.left as number)) / left198 : 0)) * (p.rate as number);
    const rows = c.sales.filter((s) => s.leftOut === null).map((s) => ({
      s, share: sumOf(rated.map((p) => (taxOf(p) * pooledGain(s, p.cls, term(p))) / p.gross)), slabGain: sumOf(slab.map((p) => pooledGain(s, p.cls, term(p)))),
    }));
    const whole = sumOf(rows.map((r) => r.share)), total = taxOfClient(c);
    for (const { s, share, slabGain } of rows) out.set(s.holdingId, { tax: total === null || gainOf(s.lots) === null ? null : whole > EPS ? (total * share) / whole : 0, slabGain });
  }
  return out;
}

/** An investor's tax with surcharge and cess; 0 where no gain has a tax figure (no sale worked from lots, every gain at the slab rate); null: not known. */
const taxed = (c: PlanTaxClient): boolean => c.setOff !== null && c.setOff.allSlab === null;
const taxOfClient = (c: PlanTaxClient): number | null => (!taxed(c) ? 0 : c.total.kind === 'value' ? c.total.v : null);
const addKnown = (xs: ReadonlyArray<number | null>): number | null => (xs.some((x) => x === null) ? null : sumOf(xs as number[]));
const compare = (allNow: number | null, staged: number | null): StageCompare => ({ allNow, staged, less: allNow === null || staged === null ? null : allNow - staged });

// ---------------------------------------------------------------------------------------------------------------
// The plan in stages

/** The entries of the review's year as they stand for the later one: its own rules, with nothing of its exemption used yet; or this year's, with no exemption left. */
function laterContext(ctx: PlanStagesContext, clients: ReadonlyArray<ClientId | null>, fy: number, later: DayNumber): { rates: StageYear['rates']; ctx: PlanTaxContext } {
  const table = ctx.table ?? TAX_RULES_V1, people = clients.filter((c): c is ClientId => c !== null), entries = ctx.inputs?.personYear ?? [];
  if (planRulesOpen(fy + 1, table) === null) {
    return { rates: 'own', ctx: { asOn: later, table, inputs: { personYear: entries.filter((e) => e.fy === fy).map((e) => ({ ...e, fy: fy + 1 })), exemptionUsed: people.map((clientId) => ({ clientId, fy: fy + 1, amount: 'unused-confirmed' })) } } };
  }
  const ex = exemptionFor(table, fy), limit = ex.status === 'ok' ? ex.year.amount ?? 0 : 0;
  return { rates: 'this-year', ctx: { asOn: ctx.asOn, table, inputs: { personYear: entries, exemptionUsed: people.map((clientId) => ({ clientId, fy, amount: limit })) } } };
}

/** A plan's sales in stages. `lots`, `holdings`, `changes` and the entries are those of planTax; `when`: the adviser's word by holding. */
export function planStages(lots: Pick<TaxLotsResult, 'positions' | 'unreconciled' | 'unmapped'>, holdings: readonly StageHolding[], changes: readonly PlanChange[], ctx: PlanStagesContext): PlanStages {
  const allNow = planTax(lots, holdings, changes, ctx);
  const days = stageDays(ctx.asOn), fy = allNow.fy;
  const facts = new Map(holdings.map((h) => [h.id, h])), change = new Map(changes.map((c) => [c.holdingId, c]));
  const wordOf = (id: HoldingId): SaleWhen | null => { const w = ctx.when?.get(id) ?? null; return w === 'march' && days.march === null ? null : w; };
  const placed = allNow.sales.map((s) => {
    const h = facts.get(s.holdingId), word = wordOf(s.holdingId);
    return s.leftOut !== null ? { s, word, h, at: word === null ? 0 : RANK[word], lots: null } : { s, word, h, at: 0, lots: placeLots(s, h !== undefined && isListedEtf(h), word, days) };
  });
  const waits = placed.flatMap((x) => x.lots?.placed ?? []).filter((x) => x.at === 2);
  const later = waits.length > 0 || placed.some((x) => x.lots === null && x.at === 2) ? dealingDayFrom(Math.max(days.nextFrom, ...waits.map((x) => x.from ?? 0))) : null;
  const dayOf: ReadonlyArray<DayNumber | null> = [days.now, days.march, later];

  const sales = placed.map(({ s, word, h, at, lots: own }): StagedSale => {
    const base = { holdingId: s.holdingId, name: s.name, clientId: s.clientId, when: word, leftOut: s.leftOut, perUnit: s.perUnit, inUnits: s.inUnits, taxes: [] };
    if (own === null) {
      return { ...base, parts: [{ key: KEYS[at]!, units: s.units, value: s.value, gain: null, lt: null, st: null, longFrom: null, lots: [] }], units: s.units, value: s.value, gain: null, locked: { units: null, value: 0 }, early: [] };
    }
    const etf = h !== undefined && isListedEtf(h);
    const cut = cutStages(own.placed, s.inUnits).map((ls, k) => (k === 0 ? ls : ls.map((l) => ({ ...l, term: termOn(RULES.get(l.cls ?? '') ?? null, l.day, dayOf[k]!, etf) }))));
    // what the lots stand for in units: their own, or on the rupee ledger their value at the value of one unit
    const unitsIn = (ls: readonly PlanSoldLot[]): number => (s.inUnits ? sumOf(ls.map((l) => l.units)) : sumOf(ls.map((l) => l.value)) / (s.perUnit ?? Infinity));
    const last = cut.reduce((a, ls, k) => (ls.length > 0 ? k : a), 0), locked = tidyUnits(unitsIn(own.locked)), all = s.units === null ? null : tidyUnits(s.units - locked);
    const before = sumOf(cut.slice(0, last).map((ls) => roundUnits(unitsIn(ls))));
    const parts = cut.flatMap((ls, k): StagePart[] => {
      if (ls.length === 0) return [];
      const waited = own.placed.filter((x) => x.at === k && x.from !== null && x.from <= dayOf[k]!).map((x) => x.from as number);
      return [{
        key: KEYS[k]!, units: all === null ? null : k < last ? roundUnits(unitsIn(ls)) : tidyUnits(all - before), value: sumOf(ls.map((l) => l.value)),
        gain: gainOf(ls), lt: gainOf(ls.filter((l) => l.term === 'long')), st: gainOf(ls.filter((l) => l.term === 'short')), longFrom: k > 0 && waited.length > 0 ? Math.max(...waited) : null, lots: ls,
      }];
    });
    return {
      ...base, parts, units: all, value: sumOf(parts.map((p) => p.value)), gain: addKnown(parts.map((p) => p.gain)),
      locked: { units: all === null ? null : locked, value: sumOf(own.locked.map((l) => l.value)) }, early: own.early,
    };
  });

  const records = new Map<HoldingId, TaxPositionRecord[]>();
  for (const r of [...lots.positions, ...lots.unreconciled, ...lots.unmapped]) records.set(r.holdingId, [...(records.get(r.holdingId) ?? []), r]);
  /** The plan's tax over what is sold on `keys`: each holding's own records over those lots, sold whole. */
  const taxOn = (keys: readonly StageKey[], c: PlanTaxContext): PlanTax => {
    const sold: { positions: TaxPositionRecord[]; unreconciled: TaxPositionRecord[]; unmapped: TaxPositionRecord[] } = { positions: [], unreconciled: [], unmapped: [] };
    const plan: PlanChange[] = [];
    for (const s of sales) {
      const parts = s.parts.filter((p) => keys.includes(p.key));
      if (parts.length === 0) continue;
      if (s.leftOut !== null) {
        for (const r of records.get(s.holdingId) ?? []) (r.status === 'unreconciled' ? sold.unreconciled : r.status === 'unmapped' ? sold.unmapped : sold.positions).push(r);
        plan.push(change.get(s.holdingId)!);
        continue;
      }
      const taken = parts.flatMap((p) => p.lots);
      records.get(s.holdingId)!.forEach((r, i) => {
        const mine = taken.filter((l) => l.record === i);
        if (mine.length > 0) sold.positions.push({ ...r, lotDetail: mine.map((l) => ({ day: l.day, units: l.units, bucket: l.term, value: l.value, cost: l.cost, grandfathered: l.grandfathered })) });
      });
      const units = addKnown(parts.map((p) => p.units));
      plan.push({ holdingId: s.holdingId, before: Math.max(1, Math.round(sumOf(parts.map((p) => p.value)) * PAISE)), after: 0, units: units === null ? null : { before: tidyUnits(units), after: 0 } });
    }
    return planTax(sold, holdings, plan, c);
  };

  const used = KEYS.filter((k) => sales.some((s) => s.parts.some((p) => p.key === k)));
  const yearOf = (keys: StageKey[], year: number, rates: StageYear['rates'], c: PlanTaxContext): StageYear[] => {
    if (keys.length === 0) return [];
    const tax = taxOn(keys, c);
    return [{ fy: year, rates, keys, value: sumOf(sales.flatMap((s) => s.parts.filter((p) => keys.includes(p.key)).map((p) => p.value))), tax, total: addKnown(tax.clients.map(taxOfClient)) }];
  };
  const next = later === null ? null : laterContext(ctx, allNow.clients.map((c) => c.clientId), fy, later);
  const years = [...yearOf(used.filter((k) => k !== 'later'), fy, 'own', ctx), ...(next === null ? [] : yearOf(['later'], fy + 1, next.rates, next.ctx))];

  const byYear = years.map((y) => ({ fy: y.fy, of: taxByHolding(y.tax) }));
  for (const s of sales) s.taxes = byYear.flatMap((y): StageTax[] => { const own = y.of.get(s.holdingId); return own ? [{ fy: y.fy, ...own }] : []; });
  const clients = allNow.clients.map((c) => {
    const inYears = years.flatMap((y) => y.tax.clients.filter((x) => x.clientId === c.clientId));
    return { clientId: c.clientId, clientLabel: c.clientLabel, taxed: taxed(c) || inYears.some(taxed), ...compare(taxOfClient(c), addKnown(inYears.map(taxOfClient))) };
  });
  return {
    asOn: ctx.asOn, fy, allNow, sales, years, clients, dates: used.map((key) => ({ key, day: dayOf[RANK[key]]!, fy: key === 'later' ? fy + 1 : fy })),
    family: compare(addKnown(clients.map((c) => c.allNow)), addKnown(clients.map((c) => c.staged))),
  };
}
