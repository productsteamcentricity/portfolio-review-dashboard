// The deck's one formatter (CR-0035): amounts, percentages, dates, differences and empty cells, as the client-ready deck prints
// them. The dashboards' screens keep views/format.ts and its dash for a missing value: this file is the deck's alone. Rounding is
// views/format.ts' (Excel's rule), so a slide and the screen never round one figure two ways. Amounts come in Crore, as the engine
// holds them; percentages and differences are percent numbers (6.47 is 6.47%).

import type { DisplayUnit } from '../../model/review.ts';
import type { Value } from '../../model/value.ts';
import { dayToYmd, formatDay } from '../../engine/dates.ts';
import { fromCrore } from '../../engine/units.ts';
import { displayRounded, formatIndian } from '../../views/format.ts';

/** An empty cell: the figure is not known, or there is nothing to show (no holding of that kind). */
export const DECK_EMPTY = { unknown: 'NA', none: '-' } as const;

const RUPEE = /* @__PURE__ */ String.fromCharCode(0x20b9);
const UNIT: Readonly<Record<DisplayUnit, { short: string; name: string }>> = { crore: { short: 'Cr', name: 'Crore' }, lakh: { short: 'L', name: 'Lakh' } };

/** The one unit of a slide: Crore when its largest amount (in Crore) prints as 1.00 or more, else Lakh. */
export function slideUnit(amountsCr: readonly number[]): DisplayUnit {
  return amountsCr.some((v) => displayRounded(Math.abs(v)) >= 1) ? 'crore' : 'lakh';
}

/** A column header's unit: the rupee sign and the unit ("₹ Lakh"). */
export function deckUnitName(unit: DisplayUnit): string {
  return `${RUPEE} ${UNIT[unit].name}`;
}

/** An amount in its column, whose header names the unit: "62.17". */
export function deckAmount(cr: number, unit: DisplayUnit): string {
  return formatIndian(fromCrore(cr, unit));
}

/** An amount standing alone, with its unit: "₹62.17 L", "-₹7.45 Cr". */
export function deckMoney(cr: number, unit: DisplayUnit): string {
  const t = deckAmount(cr, unit);
  return `${t.startsWith('-') ? '-' : ''}${RUPEE}${t.replace('-', () => '')} ${UNIT[unit].short}`;
}

/** A percentage, two decimals: "37.47%". */
export function deckPct(v: number): string {
  return `${formatIndian(v)}%`;
}

/**
 * A difference between two percentages: under 1% in basis points ("68 bps"), 1% or more as a percentage ("8.70%"). The side is
 * chosen on the figure printed, so 0.996 is "1.00%" and never "100 bps". `signed` puts a plus before a gain.
 */
export function deckDifference(v: number, opts: { signed?: boolean } = {}): string {
  const small = displayRounded(Math.abs(v)) < 1;
  const text = small ? `${formatIndian(v * 100, 0)} bps` : deckPct(v);
  return opts.signed === true && v > 0 && !/^0 bps$/.test(text) ? `+${text}` : text;
}

/** A view-model's printed difference ("+0.71", "-6.34%", two decimals of a percent) as deckDifference prints it: "+71 bps", "-6.34%". */
export const deckChange = (text: string): string => (/^[+-]?\d+\.\d\d%?$/.test(text) ? deckDifference(Number(text.replace('%', () => '')), { signed: true }) : text);

/** A weighted cost in whole basis points: "134.27 bps" is "134 bps"; another text is as it was. */
export const wholeBps = (text: string): string => (/^\d+\.\d+(?: bps)?$/.test(text) ? `${displayRounded(Number.parseFloat(text), 0)} bps` : text);

/** A date in a table or a footnote: "7 Mar 2027". */
export const deckDate = (day: number): string => formatDay(day);

const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** The cover's date: "5 March, 2031". */
export function deckLongDate(day: number): string {
  const { y, m, d } = dayToYmd(day);
  return `${d} ${LONG_MONTHS[m - 1] as string}, ${y}`;
}

/** A given text (a month's market sentences, the disclaimer) as a slide prints it: a hyphen where it holds an en or em dash. */
export const plainDashes = (t: string): string => t.replace(/[\u2013\u2014]/g, () => '-');

/** A Value as the deck prints it, by one of the functions above; a missing one is "NA". No marker is printed beside a figure. */
export function deckValue(x: Value<number>, print: (v: number) => string): string {
  return x.kind === 'missing' ? DECK_EMPTY.unknown : print(x.v);
}
