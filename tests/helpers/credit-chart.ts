// CR-0054: the doughnut of the credit ratings read back from a deck's file: its legend's lines (the chart's own categories, "SOV - 21.37%")
// and what is wrong with it, against the one colour map (views/credit-colours.ts). An empty list is a pass.

import { CREDIT_ORDER, creditColour } from '../../app/src/views/credit-colours.ts';
import { UNMAPPED_GROUP } from '../../app/src/engine/lookthrough/ratings.ts';
import type { Chart } from './slide-inventory.ts';

type Ring = Pick<Chart, 'categories' | 'values' | 'pointColours'>;
const GROUP: Readonly<Record<string, string>> = { Unrated: 'UNRATED', 'Other ratings': UNMAPPED_GROUP };

export function legendOf(c: Ring): Array<{ name: string; share: string; group: string }> {
  return c.categories.map((k) => {
    const m = /^(.*) - (-?\d+\.\d\d%)$/.exec(k);
    return m ? { name: m[1]!, share: m[2]!, group: GROUP[m[1]!] ?? m[1]! } : { name: k, share: '', group: k };
  });
}

export function chartFaults(c: Ring): string[] {
  const out: string[] = [];
  const lines = legendOf(c);
  const hex = (x: string | null | undefined): string => (x ?? 'none').replace('#', '').toUpperCase();
  lines.forEach((l, i) => {
    const own = `${(c.values[i] as number).toFixed(2)}%`;
    if (l.share !== own) out.push(`${l.name}: the legend says ${l.share || 'no share'}, the slice is ${own}`);
    if (hex(c.pointColours[i]) !== hex(creditColour(l.group))) out.push(`${l.name}: drawn in ${hex(c.pointColours[i])}, its colour is ${hex(creditColour(l.group))}`);
  });
  const places = lines.map((l) => CREDIT_ORDER.indexOf(l.group));
  if (places.some((p, i) => p < 0 || (i > 0 && p <= places[i - 1]!))) out.push('out of the order of credit quality');
  // each line is rounded on its own: half a hundredth each at the most
  const sum = c.values.reduce((n: number, v) => n + (v as number), 0);
  if (Math.abs(sum - 100) > 0.0201) out.push(`the slices add up to ${sum.toFixed(2)}%`);
  return out;
}
