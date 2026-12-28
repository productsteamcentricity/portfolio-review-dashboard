// CR-0046 (KI-585): a debt fund's look-through record by the CURRENT PAGE'S rule (CR-0023, the page's ownLtKey), for a name the
// new dashboard's own match leaves without one. A port, step by step:
//   1. the name match in the block (k0) and the performance match (pk) are the page's matcher: matchInstrument without the
//      new dashboard's options (CLAUDE.md rule 4: no threshold is lowered);
//   2. k0 is the record when it is a pin, the holding's own name (the word "fund" aside, and the house's own words aside when
//      both names are of one house), or a record of pk's scheme;
//   3. no name match: pk's record;
//   4. a retirement, pension or children's fund takes only a record of its own kind, house and plan words;
//   5. otherwise none: the holding is listed as not looked through.
// ONE EXCEPTION, the new dashboard's only (D347): a segregated portfolio's record (all cash, or all one defaulted bond) is read only
// where the holding's own name names a segregated portfolio. A bracketed note on how many a scheme has ("Existing Number of
// Segregated Portfolios - 1") does not: the same rule is asked again without the note, and its answer is taken where it is a record of
// the scheme the segregated record names, to the letter, else the holding is not looked through.
// tests/parity/debt-record.parity.test.ts holds the answer equal to the page's but for that exception, name by name.

import { houseWords, matchInstrument, optionOf, type TokenCache } from './instrument.ts';
import { aliasFor } from './name-lists.ts';
import { nameKey, normalize } from './normalize.ts';
import { isDirectKey } from './rekey.ts';

export type OwnSchemeIndex = {
  /** The block's embedded mutual-fund records. */
  records: readonly string[];
  /** The performance table's keys. */
  perf: readonly string[];
  /** The record joined to a performance key (its scheme's); null when there is none. */
  recordOf: (perfKey: string) => string | null;
  cache: TokenCache;
  memo: Map<string, string | null>;
};

export const ownSchemeIndex = (records: readonly string[], perf: readonly string[], recordOf: OwnSchemeIndex['recordOf']): OwnSchemeIndex =>
  ({ records, perf, recordOf, cache: new Map(), memo: new Map() });

const noFund = (s: string): string[] => normalize(s).filter((w) => w !== 'fund');

/** The page's ltSame: one name, the word "fund" aside and, when both names are of one house, the house's own words aside. */
function sameName(a: string, b: string, ix: OwnSchemeIndex): boolean {
  const ta = noFund(a), tb = noFund(b);
  if (ta.length === 0) return false;
  if (ta.join(' ') === tb.join(' ') || nameKey(a) === nameKey(b)) return true;
  const house = ta[0] === tb[0] ? houseWords(ix.perf, ix.cache).get(ta[0]!) : undefined;
  if (!house) return false;
  const rest = (t: string[]): string => t.filter((w) => !house.has(w)).join(' ');
  return rest(ta) !== '' && rest(ta) === rest(tb);
}

/** The page's ltSolKind and ltPlanWords: the kind of a retirement, pension or children's fund, and the words that tell its plans apart. */
const planKind = (s: string): string => { const m = /retire|child|bhavishya|pension/.exec(s.toLowerCase())?.[0] ?? ''; return m === 'pension' ? 'retire' : m; };
function planWords(s: string): string {
  const t = ` ${s.toLowerCase().replace(/savings plan/g, 'savingsplan').replace(/[^a-z0-9]+/g, ' ')} `
    .replace(/ (\d0)s /g, ' $1 ').replace(/ cons /g, ' conservative ').replace(/ mod /g, ' moderate ').replace(/ prog /g, ' progressive ');
  return [...new Set(t.split(' ').filter((w) => /^(equity|debt|hybrid|pure|aggressive|conservative|moderate|progressive|dynamic|income|wealth|investment|savingsplan|plus|\d0)$/.test(w)))].sort().join(' ');
}
/** The page's ltSolOk: 0 when neither name is of such a fund, 1 when both are of one kind, house and plan, else -1. */
function samePlan(a: string, b: string): -1 | 0 | 1 {
  const ka = planKind(a), kb = planKind(b);
  if (ka === '' && kb === '') return 0;
  return ka === kb && normalize(a)[0] === normalize(b)[0] && planWords(a) === planWords(b) ? 1 : -1;
}
/** The page's ltSolKey: the one record of such a fund's own plan; none or two schemes: null. */
function planRecord(name: string, ix: OwnSchemeIndex): string | null {
  const hits = ix.records.filter((k) => samePlan(name, k) > 0);
  if (hits.length === 0 || hits.some((k) => nameKey(k) !== nameKey(hits[0]!))) return null;
  const plan = hits.filter((k) => isDirectKey(k) === isDirectKey(name));
  const of = plan.length > 0 ? plan : hits;
  return of.find((k) => optionOf(k) === optionOf(name)) ?? of[0]!;
}

function find(name: string, amc: string, ix: OwnSchemeIndex): string | null {
  const pk = matchInstrument(name, amc, ix.perf, ix.cache);
  const k0 = ix.records.length > 0 ? matchInstrument(name, amc, ix.records, ix.cache) : null;
  if (k0 !== null) {
    const s = samePlan(name, k0);
    if (s > 0) return k0;
    if (s === 0 && (aliasFor(nameKey(name)) === k0 || sameName(name, k0, ix))) return k0;
    if (s === 0 && pk !== null && (k0 === ix.recordOf(pk) || sameName(pk, k0, ix))) return k0;
    return planKind(name) !== '' ? planRecord(name, ix) : null;
  }
  if (planKind(name) !== '') return planRecord(name, ix);
  const r = pk === null ? null : ix.recordOf(pk);
  return r !== null && samePlan(name, r) === 0 ? r : null;
}

/** A bracketed note on the number of a scheme's segregated portfolios, as AMFI writes it on the main scheme's name; cut off or closed. */
const COUNT_NOTE = /\s*\([^()]*\b(?:(?:number|no\.?)\s+of|has\s+\w+)\s+segregated\b[^()]*(?:\)|$)/gi;
export const withoutCountNote = (name: string): string => name.replace(COUNT_NOTE, '').trim();
/** The name is a segregated portfolio's own: it says so outside such a note, in full or in AMFI's short form ("SG 2"). */
export const namesSegregated = (name: string): boolean => /\bsegregated\b|\bsg ?\d\b/i.test(withoutCountNote(name));

function guarded(name: string, amc: string, ix: OwnSchemeIndex): string | null {
  const r = find(name, amc, ix);
  if (r === null || !namesSegregated(r) || namesSegregated(name)) return r;
  const plain = withoutCountNote(name);
  const own = plain === name.trim() ? null : find(plain, amc, ix);
  // only of the scheme the segregated record names, to the letter: step 2 reads "Short Term Income Plan" and "Short Term Fund" as one
  // name ("income" and "plan" are option words to it), and they are two schemes
  return own !== null && !namesSegregated(own) && own.startsWith(r.replace(/[\s(-]*\bsegregated\b.*$/i, '')) ? own : null;
}

/** The record of the holding's own scheme by the page's rule and the exception above, or null. */
export function ownSchemeRecord(name: string, amc: string, ix: OwnSchemeIndex): string | null {
  const id = `${name}\u0001${amc}`;
  let r = ix.memo.get(id);
  if (r === undefined) ix.memo.set(id, (r = guarded(name, amc, ix)));
  return r;
}
