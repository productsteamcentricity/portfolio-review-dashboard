// The one numeric formatter of the insight language layer (W-200; FRAMEWORK c, "Rules"). Every number the layer prints
// goes through a function here, on the finding's unrounded figure, so a sentence, a chart and a table agree. Nothing here
// computes a figure: it rounds, converts a unit (rupees to Crore or lakh, a fraction to a percentage) and spells.

/** W-205 (sentences): 'rupees' when every amount of a sentence is under Rs 1 lakh as printed: "Rs 32,550". */
export type MoneyUnit = 'Cr' | 'lakh' | 'rupees';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** Half away from zero at `dp` decimals, steady against binary noise (0.125 -> 0.13, 2.675 -> 2.68). */
export function roundTo(x: number, dp: number): number {
  const f = 10 ** dp;
  const y = Math.abs(x) * f;
  return (Math.sign(x) * Math.round(y + 1e-7 * Math.max(1, y))) / f;
}

/** Indian digit grouping of the integer part: 12,34,567.89. */
function grouped(x: number, dp: number): string {
  const [int, frac] = roundTo(x, dp).toFixed(dp).split('.') as [string, string | undefined];
  const neg = int.startsWith('-');
  const d = neg ? int.slice(1) : int;
  const head = d.length > 3 ? d.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '';
  const body = `${head}${d.slice(-3)}`;
  return `${neg ? '-' : ''}${body}${frac === undefined ? '' : `.${frac}`}`;
}

/** The unit a sentence prints its rupees in: Crore when any amount is Rs 1 Cr or more after rounding, else lakh. */
export function moneyUnitOf(crs: readonly number[]): MoneyUnit {
  return crs.some((c) => roundTo(c * 100, 1) >= 100) ? 'Cr' : crs.length > 0 && crs.every((c) => roundTo(Math.abs(c) * 100, 1) < 1) ? 'rupees' : 'lakh';
}

/** Rupees held in Crore: "Rs 3.93 Cr" at or above Rs 1 Cr, "Rs 35.2 lakh" below it, unless the sentence's unit is given. */
export function money(cr: number, unit: MoneyUnit = moneyUnitOf([cr])): string {
  return unit === 'Cr' ? `Rs ${grouped(cr, 2)} Cr` : unit === 'rupees' ? `Rs ${grouped(cr * 1e7, 0)}` : `Rs ${grouped(cr * 100, 1)} lakh`;
}

/** Rupees as a plain amount (a cost a year): converted to Crore, then as money(). */
export const inrToCr = (rupees: number): number => rupees / 1e7;

/** A fraction of a whole (0 to 1) as a share with one decimal: 0.453 -> "45.3%". */
export const share = (frac: number): string => `${grouped(frac * 100, 1)}%`;

/** A percentage number with one decimal: 70 -> "70.0%" (page 2's shares of the book are percentage numbers). */
export const sharePct = (pct: number): string => `${grouped(pct, 1)}%`;

/** W-238: a percentage number printed beside a limit it is on the other side of: one decimal, or two when one decimal would
 * put it on the limit (25.01 beside a cap of 25 -> "25.01%", never "25.0%"). W-240 (review V-212 R1): the side is the one the
 * verdict takes (exposure.ts aboveIpsMax, the IPS table's rule: the share at four decimals, KI-550, CR-0033): a share above the
 * limit that two decimals print on it prints at four, as the IPS table prints it (25.004 beside 25 -> "25.0040%"), and one on or
 * under it that two decimals print on it prints as the limit (24.996 -> "25.0%"). A share below the bottom of its band is handed
 * its edge as { limit, below: true } and prints by the same rule on that side (39.996 beside 40 -> "39.9960%"). A limit that is no
 * number: as sharePct. */
export function sharePctBeside(pct: number, beside: unknown): string {
  const below = typeof beside === 'object' && beside !== null && (beside as { below?: unknown }).below === true;
  const limit: unknown = below ? (beside as { limit?: unknown }).limit : beside;
  if (typeof limit !== 'number' || !Number.isFinite(limit) || pct === limit) return sharePct(pct);
  const shown = Number(pct.toFixed(2));
  const beyond = (roundTo(pct, 4) - limit) * (below ? -1 : 1) > 0;
  if (shown === limit) return beyond ? `${grouped(pct, 4)}%` : sharePct(limit);
  // a limit of three or four decimals (an analyst's own): beyond it, while two decimals print the share on its other side
  if (beyond && (shown - limit) * (below ? -1 : 1) < 0) return `${grouped(pct, 4)}%`;
  const side = Math.sign(shown - limit);
  if (Math.sign(roundTo(pct, 1) - roundTo(limit, 1)) === side) return sharePct(pct);
  return `${grouped(shown, 2)}%`;
}

/** An overlap or a band, a percentage number in whole percent: 49.24 -> "49%"; under 1 keeps one decimal. */
export const pct = (p: number): string => (p > 0 && roundTo(p, 0) === 0 ? `${grouped(p, 1)}%` : `${grouped(p, 0)}%`);

/** A difference of two percentages, given in basis points: 88 -> "88 basis points". */
export const bps = (b: number): string => { const r = roundTo(b, 0); return `${grouped(r, 0)} basis point${Math.abs(r) === 1 ? '' : 's'}`; };
/** W-247 (KI-539): a figure beside a limit, and the side of it the verdict takes ("above" the limit, or not). */
export type BesideLimit = { limit: number; above: boolean };
const isBeside = (x: unknown): x is BesideLimit => typeof x === 'object' && x !== null && typeof (x as BesideLimit).limit === 'number'
  && Number.isFinite((x as BesideLimit).limit) && typeof (x as BesideLimit).above === 'boolean';
const bpsAt = (b: number, dp: number): string => `${grouped(roundTo(b, dp), dp)} basis points`;
/** W-247 (KI-539): basis points printed beside a ceiling, on the side the verdict takes: whole basis points, or one decimal
 * (up to four) when the whole figure would sit on the ceiling while the verdict is above it (75.3 above a ceiling of 75 ->
 * "75.3 basis points", never "75 basis points"). A figure judged inside never prints above the ceiling: when its whole
 * figure would, it prints the ceiling's own. With no verdict given, as bps(). */
export function bpsBeside(b: number, beside: unknown): string {
  if (!isBeside(beside) || !Number.isFinite(b)) return bps(b);
  const { limit, above } = beside;
  if (above ? roundTo(b, 0) > limit : roundTo(b, 0) <= limit) return bps(b);
  if (!above) return bps(limit);
  for (let dp = 1; dp <= 4; dp++) if (roundTo(b, dp) > limit) return bpsAt(b, dp);
  return bpsAt(b, 4);
}
/** W-247 (KI-539): a distance across a limit in basis points (a positive amount above a ceiling): whole basis points, or the
 * first decimal place (up to four) that shows it, so a real distance never prints "0 basis points". */
export function bpsAcross(b: number): string {
  if (!(b > 0) || roundTo(b, 0) !== 0) return bps(b);
  for (let dp = 1; dp <= 4; dp++) if (roundTo(b, dp) !== 0) return bpsAt(b, dp);
  return bpsAt(b, 4);
}
/** W-247 (KI-539): an amount across a limit (beyond a cap, above a ceiling or a band) in a sentence's unit; when that unit
 * would print a real amount as nil ("Rs 0.00 Cr", "Rs 0.0 lakh") it prints in whole rupees ("Rs 18,000"), the smaller unit
 * the house style allows beside Crore or lakh in one sentence. */
export function moneyAcross(cr: number, unit: MoneyUnit = moneyUnitOf([cr])): string {
  const s = money(cr, unit);
  return cr > 0 && unit !== 'rupees' && !/[1-9]/.test(s) ? money(cr, 'rupees') : s;
}
/** W-247 (KI-539): an amount across a limit in a table's Crore column: two decimals, or the first place (up to seven, a rupee)
 * that shows it ("Rs 0.003 Cr", never "Rs 0.00 Cr"). */
export function crAcross(cr: number): string {
  if (!(cr > 0) || roundTo(cr, 2) !== 0) return money(cr, 'Cr');
  for (let dp = 3; dp <= 7; dp++) if (roundTo(cr, dp) !== 0) return `Rs ${grouped(cr, dp)} Cr`;
  return money(cr, 'Cr');
}
/** W-247 (KI-539): an amount in Crore beside a threshold in Crore it is under (a line against the minimum ticket): two
 * decimals, or the first place (up to seven, a rupee) that prints it under the threshold as printed at that place, so a line
 * under the ticket never prints as the ticket ("Rs 0.4996 Cr" beside a ticket of Rs 0.50 Cr, never "Rs 0.50 Cr"). */
export function crBeside(cr: number, threshold: number): string {
  if (!(cr < threshold) || roundTo(cr, 2) < roundTo(threshold, 2)) return money(cr, 'Cr');
  for (let dp = 3; dp <= 7; dp++) if (roundTo(cr, dp) < roundTo(threshold, dp)) return `Rs ${grouped(cr, dp)} Cr`;
  return money(cr, 'Cr');
}
/** The number of a basis-point figure alone, for a list that names the unit once ("by 50, 30 and 10 basis points"). */
export const bpsNumber = (b: number): string => grouped(roundTo(b, 0), 0);

/** A ratio with one decimal: 3 -> "3.0". */
export const ratio = (x: number): string => grouped(x, 1);

/** A count of things: in words under ten everywhere ("five funds"; D237.5, W-201), capitalised at the start of a sentence;
 * in figures from ten ("12", "2,050"). Measured figures never come here. */
export function count(n: number, atStart = false): string {
  if (Number.isInteger(n) && n >= 0 && n < 10) { const w = WORDS[n]!; return atStart ? w[0]!.toUpperCase() + w.slice(1) : w; }
  return grouped(n, 0);
}
/**
 * W-205 round 4: number agreement after a count, in one place. The text that follows a count of one has its noun (after any
 * of COUNT_ADJECTIVES) made singular, and a plural verb right after that noun made singular: "one lines" -> "one line",
 * "one pairs share" -> "one pair shares", "one funds, Rs 6.00 Cr, trail their" -> "one fund, Rs 6.00 Cr, trails its" (the verb
 * directly after the noun or after one comma clause). Any other count leaves the text as written.
 * The lint (lint.ts lintCountAgreement) refuses "one" or "1" before a plural noun of COUNT_NOUNS on every page.
 */
export const COUNT_NOUNS: Readonly<Record<string, string>> = {
  lines: 'line', funds: 'fund', companies: 'company', holdings: 'holding', pairs: 'pair', positions: 'position', categories: 'category',
  schemes: 'scheme', houses: 'house', strategies: 'strategy', choices: 'choice', issuers: 'issuer', sectors: 'sector', bonds: 'bond',
  shares: 'share', stocks: 'stock', managers: 'manager', clients: 'client', items: 'item', tests: 'test', rows: 'row', sleeves: 'sleeve',
};
export const COUNT_ADJECTIVES = ['equity', 'hybrid', 'debt', 'index', 'active', 'fund', 'stock', 'small', 'largest', 'single', 'satellite',
  'separate', 'sub-scale', 'mutual', 'more', 'other', 'regular', 'direct', 'unlisted', 'listed', 'overseas', 'gold', 'passive'] as const;
const COUNT_VERBS: Readonly<Record<string, string>> = {
  are: 'is', have: 'has', share: 'shares', trail: 'trails', read: 'reads', hold: 'holds', overlap: 'overlaps', appear: 'appears',
  come: 'comes', give: 'gives', add: 'adds', sit: 'sits', carry: 'carries', pay: 'pays', overstate: 'overstates', lag: 'lags',
  beat: 'beats', account: 'accounts', make: 'makes', take: 'takes', fall: 'falls', fail: 'fails', resolve: 'resolves', were: 'was',
};
const ADJ = COUNT_ADJECTIVES.map((a) => a.replace('-', '\\-')).join('|');
const ONE_FOLLOWING = new RegExp(`^(\\s+(?:(?:${ADJ})\\s+)*)(${Object.keys(COUNT_NOUNS).join('|')})\\b((?:,[^,;]*,)?\\s+)?(?:(${Object.keys(COUNT_VERBS).join('|')})\\b([^.;:]*?\\btheir\\b)?)?`);
export function agreeAfterCount(n: number, following: string): string {
  if (n !== 1) return following;
  return following.replace(ONE_FOLLOWING, (m, pre: string, noun: string, gap?: string, verb?: string, their?: string) => (verb
    ? `${pre}${COUNT_NOUNS[noun]}${gap ?? ''}${COUNT_VERBS[verb]}${their ? their.replace(/\btheir\b/, 'its') : ''}`
    : `${pre}${COUNT_NOUNS[noun]}${m.slice(pre.length + noun.length)}`));
}

/** A count in figures always (a headline's KPI). */
export const countDigits = (n: number): string => grouped(n, 0);

/** An ISO date as "30 Nov 2026". */
export function date(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** A tenor as words: '3Y' -> "three". */
export function tenorWord(t: string): string {
  return ({ '1Y': 'one', '3Y': 'three', '5Y': 'five' } as Record<string, string>)[t] ?? t;
}

/** "a", "a and b", "a, b and c". */
export function joinList(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** A fund's name for prose: the plan and option suffixes of a scheme name are dropped ("Axis Large Cap Fund-Reg(G)" ->
 * "Axis Large Cap"); the name is otherwise as the holdings report gives it. */
export function fundName(label: string): string {
  let s = label.trim();
  s = s.replace(/\s*[-(]\s*(?:reg|regular|dir|direct)\s*\(?\s*(?:g|growth|idcw|div)?\s*\)?\s*$/i, '');
  s = s.replace(/\s*\((?:g|growth|idcw|div)\)\s*$/i, '');
  s = s.replace(/\s*[-,]?\s*(?:regular|direct)(?:\s+plan)?(?:\s*[-,]?\s*(?:growth|idcw))?(?:\s+option)?\s*$/i, '');
  s = s.replace(/\s+fund\s*$/i, '');
  s = s.replace(/\s+-\s+/g, ' ');
  return s.trim() || label.trim();
}

/** A category's name for prose: "Large Cap Fund" -> "Large Cap"; "Sectoral - Banking & Financial Services" -> "Banking &
 * Financial Services"; otherwise as the holdings report gives it. */
export function categoryName(c: string): string {
  let s = c.trim().replace(/^(?:sectoral|thematic)(?:\s*\/\s*(?:sectoral|thematic))?\s*-\s*/i, '');
  s = s.replace(/\s+funds?\s*$/i, '').replace(/\s+-\s+/g, ' ');
  return s.trim() || c.trim();
}
