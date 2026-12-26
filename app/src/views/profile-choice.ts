// The risk profile of the review as the screens and slides read it (CR-0037; the owner's brief): the one the analyst selects in
// section 1, an index of IPS_PROFILES, null until then. Nothing assumes one: with none chosen no table tests against a profile and
// no sentence speaks of one.

import { IPS_PROFILES } from '../engine/ips.ts';

export type ProfileChoice = number | null;
export const NO_PROFILE_OPTION = 'Select a risk profile';
export const NO_PROFILE_LINE = 'No risk profile is selected: nothing is tested against one, and the slides name none.';

export const isProfile = (i: unknown): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < IPS_PROFILES.length;
export const profileNameOf = (i: number | null | undefined): string | null => (isProfile(i) ? IPS_PROFILES[i]! : null);

/** The CIO pages' stated limits when no profile is chosen: the tests then use the framework's own figure, so the words that give
 * it to a profile are left out ("above the profile's N% sector limit" becomes "above the N% sector limit"). */
const WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bthe profile's (?=[\d.]+%)/g, 'the '],
  [/\bThe profile's limit\b/g, 'The limit'],
  [/\bwhere the profile allows ([\d.]+%) for\b/g, 'against a limit of $1 for'],
  [/, with no profile chosen(?=[,.])/g, ''],
  [/, against the profile's (?:ceiling|limits)(?=[,.])/g, ''],
  [/^Profile's ceiling\b/, 'Ceiling'],
  [/^Beyond the profile's limit\b/, 'Beyond the limit'],
  [/^the IPS profile$/, 'the limit'],
  [/^no (?:limit of the profile is breached|IPS profile row for the modified duration)$/, 'no profile chosen'],
  [/\bAny reading of risk against the profile starts\b/g, 'Any reading of risk starts'],
];
export const withoutProfile = (text: string): string => (/profile/i.test(text) ? WORDS.reduce((t, [re, to]) => t.replace(re, to), text) : text);

/** The same over every text of a page's plain data (sections, items, tables). */
export function pageWithoutProfile<T>(x: T): T {
  if (typeof x === 'string') return withoutProfile(x) as T;
  if (Array.isArray(x)) return x.map((y: unknown) => pageWithoutProfile(y)) as T;
  if (x !== null && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, pageWithoutProfile(v)])) as T;
  return x;
}
