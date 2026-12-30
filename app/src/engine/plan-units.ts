// The units behind a plan's amounts (CR-0063, CR-0070). The owner's rule of 30 Dec 2026: the tax and the rebalancing are worked on the
// number of units. The analyst plans in amounts; what a sale takes is a number of units. Small steps, shared by the plan
// (engine/scenario.ts), its tax (engine/tax/plan-tax.ts), a plan in stages and the plan's own unit figures:
//   valuePerUnit    the market value of a holding over its units in the portfolio file, in paise, unrounded;
//   unitsOfAmount   the units an amount stands for: to the nearest 0.001 unit, never more than held; the whole holding is
//                   every unit on file, whatever its decimals;
//   unitsBought     the units an amount pays for;
//   amountOfUnits   what a number of units is worth, in whole paise; every unit on file is the whole holding.
// D487: what trades on an exchange (an ETF, a share, a bond, a REIT or an InvIT: match/exchange-traded.ts) is bought and sold in WHOLE
// units: a part sale is the nearest whole unit that is not above what is held, a purchase the whole units it pays for, and the whole
// holding every unit on file, a fraction with it.
// A holding has no value per unit where the portfolio file gives it no units (a product priced in rupees), where its merged
// rows leave a gap in the units (model/holding.ts mergeGaps), where it has no market value above zero, or (D487) where 0.001 unit would
// be worth more than Rs 100 (a portfolio service given as 1 unit: its "units" are a count of one): each step then returns null and the
// reader keeps to the amount; rupeesWhy says which. Money in paise as the plan carries it (model/scenario.ts Paise): the whole
// holding is Math.round(Crore x 1e9), the rule of engine/scenario.ts paiseOfCrore, written out here so that the plan's engine
// can read this file without a circle (the test holds the two together). Pure: no global, no clock.

import type { Holding } from '../model/holding.ts';
import type { Paise } from '../model/scenario.ts';
import { tradesOnExchange, type TradedHolding } from './match/exchange-traded.ts';

/** Units are sold and written to three decimals. */
export const UNIT_DECIMALS = 3;
export const UNIT_STEP = 0.001;
/** D487: what 0.001 unit may be worth at most, Rs 100, for a holding to be worked in units. */
export const UNIT_STEP_PAISE_MAX = 10_000;

const PAISE_PER_CRORE = 1_000_000_000;
const PER_STEP = 1000;

/** What the steps read of a holding; without its product class it goes in steps of 0.001 unit. */
export type UnitHolding = Pick<Holding, 'units' | 'cmv' | 'mergeGaps'> & TradedHolding;

/** A number of units to the nearest 0.001. */
export function roundUnits(units: number): number {
  return Math.round(units * PER_STEP) / PER_STEP;
}

/** The whole units in a number of units (a sum of units can stand a hair below its whole number). */
export function wholeUnitsIn(units: number): number {
  return Math.floor(units + 1e-6);
}

/** D487: the step a holding is bought and sold in: 1, a whole unit, for what trades on an exchange, else 0.001 unit. */
export function unitStep(h: TradedHolding): number {
  return tradesOnExchange(h) ? 1 : UNIT_STEP;
}

/** The units the portfolio file gives, above zero; null: none, or a gap in them among the merged rows. */
function fileUnits(h: UnitHolding): number | null {
  if (h.mergeGaps.includes('units') || h.units.kind !== 'value') return null;
  return Number.isFinite(h.units.v) && h.units.v > 0 ? h.units.v : null;
}

/** The market value in Crore, above zero; null without one. */
function croreOf(h: UnitHolding): number | null {
  return h.cmv.kind === 'value' && Number.isFinite(h.cmv.v) && h.cmv.v > 0 ? h.cmv.v : null;
}

/** The holding's whole market value in whole paise, as the plan carries it; null without a market value above zero. */
function wholePaise(h: UnitHolding): Paise | null {
  const crore = croreOf(h);
  return crore === null ? null : Math.round(crore * PAISE_PER_CRORE);
}

/** Why a holding is worked in rupees: the file gives it no units, no market value above zero, or units so large that 0.001 of one is worth
 * more than Rs 100 (D487); null: it is worked in units. */
export type RupeesWhy = 'no-units' | 'no-value' | 'large-unit';
export function rupeesWhy(h: UnitHolding): RupeesWhy | null {
  const held = fileUnits(h), crore = croreOf(h);
  if (held === null) return 'no-units';
  if (crore === null) return 'no-value';
  const perStep = ((crore * PAISE_PER_CRORE) / held) * UNIT_STEP;
  return perStep > UNIT_STEP_PAISE_MAX * (1 + 1e-9) && unitStep(h) === UNIT_STEP ? 'large-unit' : null;
}

/** The units of the portfolio file, above zero, that a holding is worked in; null: none on file, a gap in them, or units too large (rupeesWhy). */
export function unitsOnFile(h: UnitHolding): number | null {
  return rupeesWhy(h) === 'large-unit' ? null : fileUnits(h);
}

/** The value of one unit, in paise, unrounded: the market value over the units on file. Null: see the head of this file. */
export function valuePerUnit(h: UnitHolding): number | null {
  const held = unitsOnFile(h), crore = croreOf(h);
  return held === null || crore === null ? null : (crore * PAISE_PER_CRORE) / held;
}

/**
 * The units an amount stands for, never more than held: to the nearest 0.001 unit, or, in steps of a whole unit, the nearest whole one
 * (`step`: the holding's own, given by a reader that works several holdings of one fund as one). The holding's whole value (or more) is
 * every unit on file, with every decimal the file gives; nothing or less is no unit.
 */
export function unitsOfAmount(h: UnitHolding, paise: Paise, step: number = unitStep(h)): number | null {
  const held = unitsOnFile(h), per = valuePerUnit(h), whole = wholePaise(h);
  if (held === null || per === null || whole === null || !Number.isFinite(paise)) return null;
  if (paise <= 0) return 0;
  if (paise >= whole) return held;
  return step === 1 ? Math.min(wholeUnitsIn(held), Math.round(paise / per)) : Math.min(held, roundUnits(paise / per));
}

/**
 * The units an amount pays for at the value of one unit: to the nearest 0.001 unit; of what trades on an exchange the whole units it pays
 * for, and what is over, less than the value of one unit, buys none. `step` as in unitsOfAmount, and null as there.
 */
export function unitsBought(h: UnitHolding, paise: Paise, step: number = unitStep(h)): number | null {
  const per = valuePerUnit(h);
  if (per === null || !Number.isFinite(paise)) return null;
  if (paise <= 0) return 0;
  return step === 1 ? Math.floor((paise + 0.5) / per + 1e-9) : roundUnits(paise / per);
}

/** What a number of units is worth, in whole paise. Every unit on file (or more) is the holding's whole value; none or less is nothing. */
export function amountOfUnits(h: UnitHolding, units: number): Paise | null {
  const held = unitsOnFile(h), per = valuePerUnit(h), whole = wholePaise(h);
  if (held === null || per === null || whole === null || !Number.isFinite(units)) return null;
  if (units <= 0) return 0;
  if (units >= held) return whole;
  return Math.round(units * per);
}
