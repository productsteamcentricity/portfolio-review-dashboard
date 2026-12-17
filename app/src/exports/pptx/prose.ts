// The words of a slide (D-029): the live page's sentences carry long dashes, which a slide of the new deck does not print. Used
// where a slide prints sentences written for the screen (the With Rebalancing and Taxation slides). The missing-value marker, a
// dash alone in its cell, stays. Replacements are functions, so a name with a "$" is printed as it is.

import { xmlSafe } from './postprocess.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A sentence for a slide: " — " and " – " read as a comma, "2–10" as "2 to 10", "2026-01-31" as "31 Jan 2026". */
export function slideProse(s: string): string {
  return xmlSafe(s)
    .replace(/(\d%?)–(\d)/g, (_m, a: string, b: string) => `${a} to ${b}`)
    .replace(/(?<=\S) +[—–] +(?=\S)/g, () => ', ')
    .replace(/\b(\d{4})-(0[1-9]|1[0-2])-([0-2]\d|3[01])\b/g, (_m, y: string, m: string, d: string) => `${Number(d)} ${MONTHS[Number(m) - 1]!} ${y}`)
    .replace(/ \(as per Base File\)/g, () => '');
}

/** A copy of a slide's input whose strings are slideProse; keys, numbers and functions stay as they are. */
export function proseCopy<T>(x: T): T {
  const copy = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return key === 'key' ? v : slideProse(v);
    if (Array.isArray(v)) return v.map((y) => copy(y, ''));
    if (v && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)) return Object.fromEntries(Object.entries(v).map(([k, y]) => [k, copy(y, k)]));
    return v;
  };
  return copy(x, '') as T;
}
