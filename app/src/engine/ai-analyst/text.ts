// Money in the review's unit for the AI Analyst's sentences (OD-35 with OD-19): the live page's U.m, "₹1.23 Cr" or
// "₹123.45 L", rounded only for display (₹1,000 steps on a Lakh book), with Indian digit grouping (D-029).

import type { DisplayUnit } from '../../model/review.ts';
import type { AiaNoUnit } from './types.ts';
import { formatIndian } from '../../views/format.ts';

export function formatAmount(cr: number | null | undefined, unit: DisplayUnit): string {
  if (cr === null || cr === undefined || !Number.isFinite(cr)) return '—';
  const v = unit === 'lakh' ? cr * 100 : cr;
  // F1 (V-185): the app's own rounding and grouping (views/format.ts), so a figure equals the plan table's to the paisa
  const body = formatIndian(v, 2);
  return `${body.startsWith('-') ? `-₹${body.slice(1)}` : `₹${body}`} ${unit === 'lakh' ? 'L' : 'Cr'}`;
}

/** The same amount as a bare number in the unit, for a table whose unit is named once ("1,234.50"). */
export function formatAmountPlain(cr: number, unit: DisplayUnit): string {
  return formatAmount(cr, unit).replace(/^(-?)₹/, '$1').replace(/ (Cr|L)$/, '');
}

// D514: what the draft leaves out because it comes to no unit, in whole rupees: in the review's unit a cut that small says little.
const rupees = (v: number): string => `₹${formatIndian(v, 0)}`;
const moneyOf = (x: AiaNoUnit): string => rupees(x.cr * 1e7);
function noUnitWhy({ side, cr, unit }: AiaNoUnit): string {
  const one = `${unit.step === 1 ? 'one' : unit.step} unit (${rupees(unit.paise / 100)})`;
  if (side === 'sale') return `less than half of ${one}, so nothing is sold`;
  return `less than ${one}${cr * 1e9 < unit.paise ? '' : ' for each client'}, so nothing is bought`;
}
/** For the draft's panel: "Sierra Index ETF: the draft's cut of ₹50,000 is less than half of one unit (₹1,95,429), so nothing is sold." */
export const noUnitLine = (x: AiaNoUnit): string => `${x.name}: the draft's ${x.side === 'sale' ? 'cut' : 'purchase'} of ${moneyOf(x)} is ${noUnitWhy(x)}.`;
/** For the holding's rationale; `to`: what the cut was to bring it to. */
export const noUnitClause = (x: AiaNoUnit, to: string): string =>
  (x.side === 'sale' ? `A cut to ${to} would be ${moneyOf(x)}, ${noUnitWhy(x)}.` : `${moneyOf(x)} for ${x.name} is ${noUnitWhy(x)}.`);
