// CR-0026: the Direct record of a mutual-fund holding that has no Regular record, looked up by the holding's own name,
// as the live page's directOwnKey does for such a holding (CR-0021, rule 4).
//
// A holding whose scheme the Regular table lacks (a Direct-plan scheme with no Regular plan in the data, for example)
// has no Regular key, so the Direct twin of KI-054 (rekey.ts directTwin) cannot be asked. Its Direct row is then the
// Direct key that the guarded name matcher (instrument.ts matchInstrument: the exact name, then the fuzzy step with every
// guard: index numbers and families, form, retirement and children's plans, PF sub-plans) gives for its own name, with
// two conditions taken from the live page:
//   - a former name in brackets ("(Formerly Known as ...)") is not part of the name looked up, nor, after the word
//     Retirement, the word "Savings" ("Retirement Savings Fund" is the table's "Retirement Fund"; a children's
//     scheme keeps the word, which there names a scheme of its own);
//   - the Regular table's ETFs compete with the Direct keys, and when one of them is the best match the holding is that
//     ETF, not a Direct scheme: no Direct record (the ETF has one plan; the caller's single-plan rule does not apply to a
//     holding without a Regular record, so the row shows dashes).
// The option (Growth, IDCW, bonus) of the record found must be the holding's own, as for the Direct twin (KI-054).
// A key marked "(Adjusted)" is read under its name without that word, after a plain key of the same name. None: null,
// and the caller shows the blank row (CLAUDE.md rule 3).

import { normalize } from './normalize.ts';
import { etfForm, matchInstrument, NEW_BUILD_MATCHING, optionOf, referenceVocabulary, type MatchOptions, type TokenCache } from './instrument.ts';

const ADJUSTED = /[(]adjusted[)]/gi;
const HAS_ADJUSTED = /[(]adjusted[)]/i;
/** "Retirement Savings" (or "Retirement Sav"): the only place where the word Savings is dropped for a second look-up. */
const RETIREMENT_SAVINGS = /\bretirement\s+sav(ings)?\b/i;
const RETIREMENT_SAVINGS_WORD = /\b(retirement)\s+sav(?:ings)?\b/gi;
const FORMER =/[(]\s*(?:formerly known as|formerly|erstwhile|earlier known as)[^)]*[)]?/gi;

/** The Direct keys under their names without "(Adjusted)", each name to its key (a plain key before an adjusted one). */
export type DirectOwnIndex = { names: readonly string[]; keyOf: ReadonlyMap<string, string>; rivals: readonly string[]; rivalSet: ReadonlySet<string>; cache: TokenCache };

/** Built once per pair of blocks: the Direct table's keys and the Regular table's keys (its ETFs are the rivals). */
export function directOwnIndex(directKeys: readonly string[], regularKeys: readonly string[]): DirectOwnIndex {
  const keyOf = new Map<string, string>();
  for (const k of directKeys) {
    const n = k.replace(ADJUSTED, ' ').replace(/\s+/g, ' ').trim();
    const had = keyOf.get(n);
    if (had === undefined || (HAS_ADJUSTED.test(had) && !HAS_ADJUSTED.test(k))) keyOf.set(n, k);
  }
  const names = [...keyOf.keys()];
  const rivals = regularKeys.filter((k) => etfForm(normalize(k)) && !keyOf.has(k));
  return { names, keyOf, rivals, rivalSet: new Set(rivals), cache: new Map() };
}

/** The matcher's options for the look-up: the new dashboard's matching (resolve-holdings.ts buildMatchContext), its
 * known words built from the names of the instrument tables given (the Regular mutual-fund, SIF and AIF tables). */
export function directOwnOptions(nameSets: ReadonlyArray<readonly string[]>): MatchOptions {
  return { ...NEW_BUILD_MATCHING, knownWords: referenceVocabulary(nameSets) };
}

/** The Direct key of the holding's own scheme by its own name, or null (see the head of this file). */
export function directOwnByName(holdingName: string, ix: DirectOwnIndex, opts?: MatchOptions, regularKey?: string | null): string | null {
  const name = String(holdingName ?? '').replace(FORMER, ' ');
  if (name.trim() === '') return null;
  const rivals = regularKey ? [regularKey] : ix.rivals;
  const cands = rivals.length > 0 ? [...rivals, ...ix.names] : ix.names;
  const look = (n: string): string | null => {
    const hit = matchInstrument(n, '', cands, ix.cache, opts);
    if (hit === null || (regularKey ? hit === regularKey : ix.rivalSet.has(hit))) return null;
    const key = ix.keyOf.get(hit) ?? null;
    /* the option agrees, as for the Direct twin (KI-054): an IDCW holding never reads a Growth record */
    return key !== null && optionOf(key) === optionOf(holdingName) ? key : null;
  };
  const own = look(name);
  if (own !== null || !RETIREMENT_SAVINGS.test(name)) return own;
  /* the registrars' "Retirement Savings Fund" is the table's "Retirement Fund", so a retirement name that finds nothing
     is asked once more without the word Savings. Only there: in a children's scheme the word names a scheme of its own
     ("HDFC Children's Gift Fund-Savings(Lock In)" is not "HDFC Children's Fund", which has its own expense ratio), so
     such a name keeps the word and, with no record of its own, shows dashes (review V-205 F1) */
  return look(name.replace(RETIREMENT_SAVINGS_WORD, '$1 '));
}
