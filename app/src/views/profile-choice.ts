// The risk profile of the review as the screens and slides read it (CR-0037; the owner's brief): the one the analyst selects in
// section 1, an index of IPS_PROFILES, null until then. Nothing assumes one: with none chosen no table tests against a profile and
// no sentence speaks of one.

import { IPS_PROFILES } from '../engine/ips.ts';
import type { SheetSpec } from '../exports/xlsx/spec.ts';

export type ProfileChoice = number | null;
export const NO_PROFILE_OPTION = 'Select a risk profile';
export const NO_PROFILE_LINE = 'No risk profile is selected: nothing is tested against one, and the slides name none.';

export const isProfile = (i: unknown): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < IPS_PROFILES.length;
export const profileNameOf = (i: number | null | undefined): string | null => (isProfile(i) ? IPS_PROFILES[i]! : null);
/** The profile of that name (CR-0073: the one a saved plan names), or null. */
export const profileNamed = (name: string | null): ProfileChoice => { const i = IPS_PROFILES.findIndex((p) => p === name); return isProfile(i) ? i : null; };

/** The CIO pages' words when no profile is chosen. The tests then judge at the framework's own figures (insights/defaults.ts, and the
 * 20% cap of the overlap section), so a sentence gives the figure alone, and a label, a basis or a source names the framework as the
 * limit's owner. One stock has no limit of the framework's: those words go. */
export const OWN_LIMITS = 'the framework\'s own limits';
const WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bthe profile's (?=[\d.]+%)/g, 'the '],
  [/\bwhere the profile allows ([\d.]+%) for\b/g, 'against a limit of $1 for'],
  [/, with no profile chosen(?=[,.])/g, ''],
  [/\bAny reading of risk against the profile starts\b/g, 'Any reading of risk starts'],
  [/, against the profile's limit for one stock\b/g, ''],
  [/^IPS profile$/, OWN_LIMITS],
  [/^the profile chosen for this review$/, 'a fixed limit, no date'],
  [/ \(IPS profile\)$/, ' (the framework\'s own)'],
  [/, a threshold of this page and no limit of the profile$/, ', a threshold of this page and no limit'],
  [/^no limit of the profile is breached$/, 'no stated limit is breached'],
  [/^no IPS profile row for the modified duration$/, 'the client\'s own limit for the modified duration'],
  [/^(?:no IPS profile is chosen for this review|the client's IPS profile|the IPS profile table|the IPS profile)$/, 'the client\'s own risk limits'],
  [/\b([Tt])he profile's (?=(?:own )?(?:limits?|cap)\b)/g, '$1he framework\'s own '],
  [/\b([Tt])he profile's (?=(?:cost )?(?:ceiling|bands?)\b)/g, '$1he client\'s own '],
];
export const withoutProfile = (text: string): string => (/profile/i.test(text) ? WORDS.reduce((t, [re, to]) => t.replace(re, to), text) : text);

/** `say` over every text of a page's plain data (sections, items, tables). */
export function overTexts<T>(x: T, say: (text: string) => string): T {
  if (typeof x === 'string') return say(x) as T;
  if (Array.isArray(x)) return x.map((y: unknown) => overTexts(y, say)) as T;
  if (x !== null && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, overTexts(v, say)])) as T;
  return x;
}
export const pageWithoutProfile = <T>(x: T): T => overTexts(x, withoutProfile);

/** The columns of the CIO sheets that hold a sentence, its edit or a holding's name: never rewritten (the engine's sentences come
 * already without a profile, and an analyst's words are his own). */
const LEFT = new Set(['text', 'engine', 'note', 'holdings']);
/** `say` over a CIO sheet: the test names, figures, bases, sources and dates of its cells. */
export const overSheet = (t: SheetSpec, say: (text: string) => string): SheetSpec => ({
  ...t, rows: t.rows.map((r) => r.map((c, i) => (c?.kind === 'str' && !LEFT.has(t.columns[i]?.key ?? '') ? { ...c, v: say(c.v) } : c))),
});
export const sheetWithoutProfile = (t: SheetSpec): SheetSpec => overSheet(t, withoutProfile);
