// The units behind a plan's amounts (CR-0063). The owner's rule of 30 Dec 2026: the tax and the rebalancing are worked on the
// number of units. The analyst plans in amounts; what a sale takes is a number of units. Three small steps, shared by the tax
// of a plan (engine/tax/plan-tax.ts), a plan in stages and the plan's own unit figures:
//   valuePerUnit    the market value of a holding over its units in the portfolio file, in paise, unrounded;
//   unitsOfAmount   the units an amount stands for: to the nearest 0.001 unit, never more than held; the whole holding is
//                   every unit on file, whatever its decimals;
//   amountOfUnits   what a number of units is worth, in whole paise; every unit on file is the whole holding.
// A holding has no value per unit where the portfolio file gives it no units (a product priced in rupees), where its merged
// rows leave a gap in the units (model/holding.ts mergeGaps), or where it has no market value above zero: each step then
// returns null and the reader keeps to the amount. Money in paise as the plan carries it (model/scenario.ts Paise): the whole
// holding is Math.round(Crore x 1e9), the rule of engine/scenario.ts paiseOfCrore, written out here so that the plan's engine
// can read this file without a circle (the test holds the two together). Pure: no global, no clock.

import type { Holding } from '../model/holding.ts';
import type { Paise } from '../model/scenario.ts';

/** Units are sold and written to three decimals. */
export const UNIT_DECIMALS = 3;
export const UNIT_STEP = 0.001;

const PAISE_PER_CRORE = 1_000_000_000;
const PER_STEP = 1000;

/** What the steps read of a holding. */
export type UnitHolding = Pick<Holding, 'units' | 'cmv' | 'mergeGaps'>;

/** A number of units to the nearest 0.001. */
export function roundUnits(units: number): number {
  return Math.round(units * PER_STEP) / PER_STEP;
}

/** The units of the portfolio file, above zero; null: none on file, or a gap in them among the merged rows. */
export function unitsOnFile(h: UnitHolding): number | null {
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

/** The value of one unit, in paise, unrounded: the market value over the units on file. Null: see the head of this file. */
export function valuePerUnit(h: UnitHolding): number | null {
  const held = unitsOnFile(h), crore = croreOf(h);
  return held === null || crore === null ? null : (crore * PAISE_PER_CRORE) / held;
}

/**
 * The units an amount stands for: to the nearest 0.001 unit, never more than held. The holding's whole value (or more) is every
 * unit on file, with every decimal the file gives; nothing or less is no unit.
 */
export function unitsOfAmount(h: UnitHolding, paise: Paise): number | null {
  const held = unitsOnFile(h), per = valuePerUnit(h), whole = wholePaise(h);
  if (held === null || per === null || whole === null || !Number.isFinite(paise)) return null;
  if (paise <= 0) return 0;
  if (paise >= whole) return held;
  return Math.min(held, roundUnits(paise / per));
}

/** What a number of units is worth, in whole paise. Every unit on file (or more) is the holding's whole value; none or less is nothing. */
export function amountOfUnits(h: UnitHolding, units: number): Paise | null {
  const held = unitsOnFile(h), per = valuePerUnit(h), whole = wholePaise(h);
  if (held === null || per === null || whole === null || !Number.isFinite(units)) return null;
  if (units <= 0) return 0;
  if (units >= held) return whole;
  return Math.round(units * per);
}
