// Money in the review's unit for the AI Analyst's sentences (OD-35 with OD-19): the live page's U.m, "₹1.23 Cr" or
// "₹123.45 L", rounded only for display (₹1,000 steps on a Lakh book), with Indian digit grouping (D-029).

import type { DisplayUnit } from '../../model/review.ts';

export function formatAmount(cr: number | null | undefined, unit: DisplayUnit): string {
  if (cr === null || cr === undefined || !Number.isFinite(cr)) return '—';
  const v = unit === 'lakh' ? cr * 100 : cr;
  const r = Math.round(v * 100) / 100;
  const [int, frac] = Math.abs(r).toFixed(2).split('.') as [string, string];
  const grouped = int.length > 3 ? `${int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${int.slice(-3)}` : int;
  return `${r < 0 ? '-₹' : '₹'}${grouped}.${frac} ${unit === 'lakh' ? 'L' : 'Cr'}`;
}

/** The same amount as a bare number in the unit, for a table whose unit is named once ("1,234.50"). */
export function formatAmountPlain(cr: number, unit: DisplayUnit): string {
  return formatAmount(cr, unit).replace(/^(-?)₹/, '$1').replace(/ (Cr|L)$/, '');
}
