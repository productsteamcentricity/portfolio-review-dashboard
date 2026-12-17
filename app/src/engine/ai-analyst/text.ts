// Money in the review's unit for the AI Analyst's sentences (OD-35 with OD-19): the live page's U.m, "₹1.23 Cr" or
// "₹123.45 L", rounded only for display (₹1,000 steps on a Lakh book), with Indian digit grouping (D-029).

import type { DisplayUnit } from '../../model/review.ts';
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
