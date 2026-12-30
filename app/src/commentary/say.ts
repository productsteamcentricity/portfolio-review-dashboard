// CR-0041: the facts a sentence of the commentary is built from. The commentary (Portfolio Observations, the Review Snapshot) is a
// rules layer: there is no language model in the product. A rule takes computed figures only; every figure it prints goes through a
// `Said`, which formats it (the deck's one formatter: two decimals, a difference under 1% in bps, one rupee unit) and keeps the text
// it printed. `checked` then refuses a sentence that holds a number the figures did not give, or a word a client should not read.
// Nothing here computes a portfolio figure, and nothing here is in the current dashboard's insights bundle.

import type { DisplayUnit } from '../model/review.ts';
import { deckDifference, deckMoney, deckPct } from '../exports/pptx/deck-format.ts';
import { count, countDigits, joinList } from '../insights/language/format.ts';
import { schemeName } from '../engine/match/scheme-key.ts';
import type { SourceId } from './sources.ts';

export { joinList };

/** A company as a sentence names it: without the legal form, whose full stop would end a sentence. */
export const companyName = (label: string): string => label.replace(/[\s,]+(?:Ltd|Limited|Pvt|Inc)\.?$/i, () => '').trim();

export type Tag = 'index-like' | 'overlap' | 'no-cushion' | 'house' | 'over-limit' | 'duplicate';
const TAGS = new WeakMap<object, Tag>();
const OVER = new WeakMap<object, number>();
export const overOf = (facts: object | undefined): number | null => (facts ? OVER.get(facts) ?? null : null);
/** The tag of a text by the figures kept for it. */
export const tagOf = (facts: object | undefined): Tag | null => (facts ? TAGS.get(facts) ?? null : null);
export class Said {
  /** Every figure and name printed, with where it came from (sources.ts, for an observation). */
  readonly facts: Array<{ text: string; source: string }> = [];
  readonly unit: DisplayUnit;
  constructor(unit: DisplayUnit) { this.unit = unit; }
  /** Which of its wordings a rule wrote, for the order and the connectives of the page (argument.ts): never read from the text. */
  tag(t: Tag): void { TAGS.set(this.facts, t); }
  /** The finding is this many times its limit (kinds.ts breachOf), for the lead. */
  over(times: number | null): void { if (times !== null) OVER.set(this.facts, times); }
  private keep(text: string, source: string): string { this.facts.push({ text, source }); return text; }
  /** A slide's evidence a sentence rests on without printing its figure (the Snapshot prints it). */
  rests(source: SourceId): void { this.facts.push({ text: '', source }); }
  /** A share or a return, a percent number: "47.17%". */
  pct(v: number, source: string): string { return this.keep(deckPct(v), source); }
  /** A limit or a range, whole where it is whole: "20%". */
  limit(v: number, source: string): string { return this.keep(Number.isInteger(v) ? `${v}%` : deckPct(v), source); }
  /** A figure as a view-model prints it. */
  printed(text: string, source: string): string { return this.keep(text, source); }
  /** The distance between two percentages, never signed: "45 bps", "1.29%". */
  gap(v: number, source: string): string { return this.keep(deckDifference(Math.abs(v)), source); }
  /** Rupees, given in Crore, in the text's one unit. */
  money(cr: number, source: string): string { return this.keep(deckMoney(cr, this.unit), source); }
  /** A count: a word up to nine, digits with separators above. */
  count(n: number, source: string, atStart = false): string { return this.keep(count(n, atStart), source); }
  digits(n: number, source: string): string { return this.keep(countDigits(n), source); }
  years(v: number, source: string): string { return this.keep(`${v.toFixed(2)} years`, source); }
  /** A fund as every slide names it: without its plan and option, however the file writes them (CR-0064, schemeName): the name of
   * its line in Portfolio Analytics. */
  fund(label: string): string { return this.keep(schemeName(label), 'name'); }
  company(label: string): string { return this.keep(companyName(label), 'name'); }
  name(label: string): string { return this.keep(label, 'name'); }
}

/** Words of the program, not of an adviser writing to a client. */
export const NOT_FOR_A_CLIENT: ReadonlyArray<readonly [string, RegExp]> = [
  ['a dash', /[\u2013\u2014]/],
  ['a difference in points', /(?:\b|\d)pp\b|\bpercentage[- ]points?\b|\d\s*(?:points?|pts?)\b|\bbasis points?\b/i],
  ['a system label', /Consistent outperformer|Persistent underperformer|Overlapping exposure|sub-?scale|partial coverage|\bReading\b|\b(?:Diagnosis|Evidence|Implication):/i],
  ['the old rupee form', /\bRs\b|\blakh\b/],
  ['a missing figure', /\bNaN\b|undefined|\bnull\b|Infinity/],
  // CR-0051: the owner's register is "We recommend ..."; an order, or a word on a trade, stays out
  ['advice', /\b(?:should|must|consider|buy|sell)\b/i],
  ['a promise', /\bguarantee|\bwill (?:outperform|return|rise|recover)\b/i],
];

/** Why a text may not be printed (a number that is no fact, or a banned word), or null. */
export function refusal(text: string, facts: ReadonlyArray<{ text: string }>): string | null {
  for (const [what, re] of NOT_FOR_A_CLIENT) if (re.test(text)) return what;
  // the longest first, so "20" never eats into "20.00%"
  let rest = text;
  for (const f of [...facts].sort((a, b) => b.text.length - a.text.length)) if (/\d/.test(f.text)) rest = rest.split(f.text).join(' ');
  const left = /\d[\d,.]*%?/.exec(rest);
  return left ? `a number that is no fact: ${left[0]}` : null;
}

/** The text when it passes, else null: a rule whose sentence fails says nothing. */
export const checked = (text: string, said: Said): string | null => (refusal(text, said.facts) === null ? text : null);

/** The finding a text opens with, and the rest: the slide prints the first in bold. */
export function leadOf(text: string): { lead: string; rest: string } {
  const m = /^(.*?[.!?])\s+(?=[A-Z\u20b9\d])/.exec(text);
  return m && m[1]!.length <= 200 ? { lead: m[1]!, rest: text.slice(m[0]!.length) } : { lead: '', rest: text };
}
