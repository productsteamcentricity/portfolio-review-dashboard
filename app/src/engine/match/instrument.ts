// The legacy instrument matcher, at parity (parity row E-13; roadmap M2.1 sprint 1; CLAUDE.md rule 4).
//
// A faithful port of matchInstrument() and isExactOnly() of the legacy engine block (index.html, 07_engine.js:169-230
// in the reading copy of main 0e483b6). The steps, in the legacy order:
//   1. alias: a BLOCK returns no match; a PIN returns its target when the target is one of the candidates (otherwise
//      matching goes on);
//   2. exact name: the first candidate, in candidate order, whose normalised key equals the name's;
//   3. EXACT_ONLY stop: a listed name gets no fuzzy match;
//   4. fuzzy: the brand anchor (the AMC's first normalised token, else the name's own first token) must be a token of
//      the candidate; accept at least 3 shared tokens of 2 or more characters of which at least 2 are distinctive (not
//      the anchor, not "fund"), or a fully contained shorter name sharing at least 2 tokens of which 1 is distinctive;
//      the most shared tokens win, then the higher Jaccard ratio, and on equal scores the FIRST candidate (strict >).
// The thresholds are never lowered. Product class is never crossed: the caller passes only the candidates of the
// holding's own class (07_engine.js:1143-1146), and so does every caller of this module.
//
// Candidate order decides two answers (the first equal exact name, the first of equal fuzzy scores; KI-036):
// tests/parity/matching.parity.test.ts compares the shipped order (data/refdata, sorted keys) with the legacy's embedded
// order and ledgers each such difference until sprint 2 returns null on ties.

//
// Sprint 2a corrections are opt-in through MatchOptions, so the legacy behaviour above stays the default and the
// parity tests keep measuring it:
//   - ownerAliases (owner-aliases.ts; KI-050, PD-36): after the legacy alias step and before the exact name, an
//     owner-approved rename resolves the old name to the renamed fund, where that fund is a candidate (step
//     'owner-alias').
//   - nullOnTies (KI-036; the audit's fix): candidate order never decides an answer. A candidate equal to the raw name
//     wins first. When several candidates share the normalised name, or several tie on the fuzzy score, the holding's
//     own option decides if the tied candidates are option variants of one scheme (G against IDCW: the tied keys share
//     one normalised name); otherwise there is no match (steps 'exact-ambiguous', 'fuzzy-tie').
//   - houseTokens (KI-101; the house-word half of the audit's NEW-4 fix; with nullOnTies): a fund house's words
//     (houseWords: the leading words at least 90% of its names share) and the holding's own AMC words never count as
//     distinctive. The thresholds are unchanged, so this only rejects more. The audit's idf weighting was measured
//     and not adopted: as a guard it lost correct official AMFI names, as a ranking it added wrong matches
//     (tests/parity/matching-corrections.ts).
//   - absentFundGuard (option B; the owner chose this stricter regime on 26 Nov 2026, so NEW_BUILD_MATCHING has it on):
//     a candidate is rejected when the holding's name leaves unmatched a word the candidate set knows but that is in
//     fewer than 5% of its names (a word the set does not know, such as a misspelling, never counts). Measured: about
//     41% fewer wrong matches for funds absent from the vendor data, and 21 of 1,206 official AMFI names that match
//     correctly today become unmatched (mostly normaliser gaps, a measured follow-up of sprint 2a).
//   - normaliserV2 and candidateWordGuard (the follow-up, NEW_BUILD_MATCHING has both): matching tokens come from
//     normalizeV2 (normalize.ts: "(Formerly Known as ...)" dropped, "S&P" before "BSE" dropped, letters and digits
//     split, a few compounds and synonyms), while the alias and name lists keep their legacy keys; and the
//     stricter regime's guard also checks the candidate's own extra words, so a short name never sits inside a longer,
//     different fund ("Sundaram Services Fund" inside "Sundaram Fin Serv Opp Fund"). Measured in
//     tests/parity/matching-corrections.ts.

import { aliasFor, isExactOnlyKey } from './name-lists.ts';
import { nameKey, normalize, normalizeV2, withoutLongIdcw } from './normalize.ts';
import { ownerAliasOf, ownerAliasTarget, wordsOf, type OwnerAliasTable } from './owner-aliases.ts';

/** Normalised tokens of candidate names, kept between calls (the legacy candNormCache). */
export type TokenCache = Map<string, string[]>;

/** The sprint 2a corrections, each off unless given. */
export type MatchOptions = {
  /** The owner's fund aliases (data/owner/fund-aliases.json, parsed by parseOwnerAliases). */
  ownerAliases?: OwnerAliasTable;
  /** KI-036: no answer decided by candidate order. */
  nullOnTies?: boolean;
  /** The crosswalk's sprint 2a identifier steps: a fund ISIN through the AMFI ISIN map, and an AMFI code through the
   * re-keyed code join (crosswalk.ts codeJoin). Without it the crosswalk is sprint 1's. */
  identifierJoin?: boolean;
  /** KI-101: fund-house words (houseWords, and the holding's AMC words) never count as distinctive. Needs nullOnTies. */
  houseTokens?: boolean;
  /** Option B: reject a candidate that leaves a known rare word of the holding's name unmatched (see above). Needs
   * nullOnTies. */
  absentFundGuard?: boolean;
  /** Matching tokens from normalizeV2 (the alias and name lists keep their legacy keys). */
  normaliserV2?: boolean;
  /** With absentFundGuard: also reject a candidate whose own known rare words are left unmatched. */
  candidateWordGuard?: boolean;
  /** With absentFundGuard: the reference data's known words (referenceVocabulary over every universe's names). A word of the
   * holding's name that this candidate set lacks but the reference data knows elsewhere is informative too: the word
   * of a fund missing from this set ("shariah") is not mistaken for a misspelling. Data-dependent, so not in
   * NEW_BUILD_MATCHING: the caller that builds the universes builds it. */
  knownWords?: ReadonlySet<string>;
};

/** The reference data's known words for knownWords: every word of every candidate set's names (normalizeV2 tokens),
 * less each set's fund-house words (a brand word such as Zerodha's "case", missing from some sets' names, is not
 * informative). */
export function referenceVocabulary(sets: ReadonlyArray<readonly string[]>): ReadonlySet<string> {
  const words = new Set<string>();
  const houses = new Set<string>();
  for (const names of sets) {
    const cache: TokenCache = new Map(names.map((n) => [n, normalizeV2(n)]));
    for (const t of cache.values()) for (const w of t) words.add(w);
    for (const h of houseWords(names, cache).values()) for (const w of h) houses.add(w);
  }
  for (const h of houses) words.delete(h);
  return words;
}

/** The new build's matching (the owner's answers of 25 and 26 Nov 2026): KI-036, KI-101 and the stricter regime (B).
 * The caller adds the owner's aliases. The parity tests call the matcher without options, as the legacy. */
export const NEW_BUILD_MATCHING: Readonly<Pick<MatchOptions, 'nullOnTies' | 'identifierJoin' | 'houseTokens' | 'absentFundGuard' | 'normaliserV2' | 'candidateWordGuard'>> = Object.freeze({
  nullOnTies: true,
  identifierJoin: true,
  houseTokens: true,
  absentFundGuard: true,
  normaliserV2: true,
  candidateWordGuard: true,
});

/** Option B's bar: a known word in fewer than this share of a candidate set's names is informative. */
export const ABSENT_FUND_SHARE = 0.05;
/* Per candidate set and per normaliser (the token cache passed in decides which). */
const dfCache = new WeakMap<TokenCache, WeakMap<readonly string[], ReadonlyMap<string, number>>>();
const NO_CACHE: TokenCache = new Map();

/** In how many names of a candidate set each word appears. */
function documentFrequency(candidates: readonly string[], cache?: TokenCache): ReadonlyMap<string, number> {
  let byCands = dfCache.get(cache ?? NO_CACHE);
  if (!byCands) dfCache.set(cache ?? NO_CACHE, (byCands = new WeakMap()));
  const hit = byCands.get(candidates);
  if (hit) return hit;
  const df = new Map<string, number>();
  for (const c of candidates) for (const t of new Set(tokensOf(c, cache))) df.set(t, (df.get(t) ?? 0) + 1);
  byCands.set(candidates, df);
  return df;
}

/** Option B: true when the holding's name leaves unmatched a word the set knows and fewer than ABSENT_FUND_SHARE of
 * its names carry ("fund" and house words never count). */
function leavesKnownRareWord(nt: readonly string[], ct: readonly string[], isHouse: ((t: string) => boolean) | undefined, candidates: readonly string[], cache: TokenCache | undefined, bothSides = false, known?: ReadonlySet<string>): boolean {
  const df = documentFrequency(candidates, cache);
  const bar = ABSENT_FUND_SHARE * candidates.length;
  const cs = new Set(ct);
  for (const t of new Set(nt)) {
    if (cs.has(t) || t === 'fund' || (isHouse && isHouse(t))) continue;
    const d = df.get(t) ?? 0;
    if (d > 0 && d < bar) return true;
    if (d === 0 && known !== undefined && known.has(t)) return true;
  }
  if (bothSides) {
    const qs = new Set(nt);
    for (const t of cs) {
      if (qs.has(t) || t === 'fund' || (isHouse && isHouse(t))) continue;
      const d = df.get(t) ?? 0;
      if (d > 0 && d < bar) return true;
    }
  }
  return false;
}

export type MatchStep =
  | 'block' | 'pin' | 'owner-alias' | 'exact' | 'exact-ambiguous' | 'exact-only-stop' | 'fuzzy' | 'fuzzy-tie' | 'none';

export type PlanOption = 'growth' | 'idcw' | 'bonus';

const IDCW_WORDS = ['idcw', 'dividend', 'div', 'payout', 'reinvestment', 'reinvest'];

/** AMFI's long form of IDCW, which may stand in a name without the letters IDCW or a payout word (KI-321). */
const IDCW_PHRASES = ['income distribution', 'cum capital withdrawal'];

/** The option a name states: IDCW (any dividend wording, or the long form "Income Distribution cum Capital
 * Withdrawal"), bonus, else growth (the default when none is stated). "Dividend Yield" is a fund category, part of the
 * scheme's name, not an option. */
export function optionOf(name: unknown): PlanOption {
  const w = ` ${wordsOf(name)} `.split(' dividend yield ').join(' ');
  if (IDCW_WORDS.some((x) => w.includes(` ${x} `)) || IDCW_PHRASES.some((x) => w.includes(` ${x} `))) return 'idcw';
  if (w.includes(' bonus ')) return 'bonus';
  return 'growth';
}

/** Among option variants of one scheme, the one with the holding's own option; null unless exactly one has it. */
function byOption(name: unknown, tied: readonly string[]): string | null {
  const want = optionOf(name);
  const hit = tied.filter((c) => optionOf(c) === want);
  return hit.length === 1 ? hit[0]! : null;
}

export type MatchDetail = {
  key: string | null;
  step: MatchStep;
  /** For a fuzzy match: the shared-token count and Jaccard ratio of the winner. */
  shared?: number;
  jaccard?: number;
};

function tokensOf(candidate: string, cache: TokenCache | undefined): string[] {
  if (!cache) return normalize(candidate);
  let t = cache.get(candidate);
  if (!t) {
    t = normalize(candidate);
    cache.set(candidate, t);
  }
  return t;
}

/** The fuzzy score of one candidate, or null when it does not clear the bar (07_engine.js:206-226). With isHouse
 * (KI-101), a fund-house word never counts as distinctive; the thresholds themselves are unchanged (CLAUDE.md rule 4),
 * so this only ever rejects more. */
export function fuzzyScore(nameTokens: readonly string[], amcTok: string, candTokens: readonly string[], isHouse?: (t: string) => boolean): { shared: number; jaccard: number } | null {
  if (amcTok && !candTokens.includes(amcTok)) return null;
  const ctset = new Set(candTokens);
  const uni = new Set<string>();
  let shared = 0;
  let sharedSig = 0;
  let distinct = 0;
  for (const t of nameTokens) {
    uni.add(t);
    if (ctset.has(t)) {
      shared++;
      if (t.length >= 2) sharedSig++;
      if (t !== amcTok && t !== 'fund' && t !== 'etf' && !(isHouse && isHouse(t))) distinct++; // CR-0021: "etf" as "fund"
    }
  }
  for (const t of candTokens) uni.add(t);
  const minLen = Math.min(nameTokens.length, candTokens.length);
  if (!((sharedSig >= 3 && distinct >= 2) || (shared >= 2 && shared === minLen && distinct >= 1))) return null;
  if (!sameBigNumbers(nameTokens, candTokens)) return null;
  if (!sameIndexFamilies(nameTokens, candTokens)) return null;
  return { shared, jaccard: shared / uni.size };
}

/** CR-0021: the numbers of two or more digits among a name's tokens, sorted and joined ("nifty 100 low volatility 30"
 * gives "100 30"). */
export function bigNumbers(tokens: readonly string[]): string {
  /* a folio number ("folio 12345", "folio no 12345 67") is the investor's, not the fund's: it does not count */
  const o: string[] = [];
  let folio = false;
  for (const w of tokens) {
    if (w === 'folio') { folio = true; continue; }
    if (folio && (w === 'no' || /^[0-9]+$/.test(w))) continue;
    folio = false;
    if (/^[0-9]{2,}$/.test(w)) o.push(w);
  }
  return o.sort().join(' ');
}

/** CR-0021, the fuzzy step only (never an alias or the exact name; the live page's matchInstrument has the same rule):
 * a holding name that carries numbers of two or more digits takes only a candidate that carries the same ones ("nifty
 * 500 momentum 50" is not "nifty 50", nor a "nifty bank" name with no number); a holding name without such a number is
 * unaffected. */
export function sameBigNumbers(nameTokens: readonly string[], candTokens: readonly string[]): boolean {
  const a = bigNumbers(nameTokens);
  return a === '' || bigNumbers(candTokens) === a;
}

const INDEX_FAMILY: ReadonlySet<string> = new Set(['nifty', 'sensex', 'bse', 'nasdaq', 'msci', 'nyse', 'ftse', 'crisil', 'ibx', 'sp']);

/** CR-0021: the index families a name's tokens name, sorted and joined (the live page's indexFamilies): Nifty, Sensex,
 * BSE, Nasdaq, MSCI, NYSE, FTSE, CRISIL, IBX, S&P ("s p", except the retired "S&P" before "BSE"), Hang Seng, Dow Jones;
 * the Sensex is a BSE index. */
export function indexFamilies(tokens: readonly string[]): string {
  const o = new Set<string>();
  tokens.forEach((w, i) => {
    if (INDEX_FAMILY.has(w)) o.add(w);
    if (w === 'sensex') o.add('bse');
    if (w === 's' && tokens[i + 1] === 'p' && tokens[i + 2] !== 'bse') o.add('sp');
    if (w === 'hang' && tokens[i + 1] === 'seng') o.add('hangseng');
    if (w === 'dow' && tokens[i + 1] === 'jones') o.add('dowjones');
  });
  return [...o].sort().join(' ');
}

/** CR-0021: the tokens name an ETF (ETF or BeES; "Exchange Traded Fund" already reads "etf"), not an ETF fund of funds. */
export function etfForm(tokens: readonly string[]): boolean {
  return (tokens.includes('etf') || tokens.includes('bees')) && !tokens.includes('fof');
}

/** CR-0021: the plan and option words of a holding's name (Reg, Regular, Direct, Growth, (G), IDCW, Dividend, Bonus, Plan,
 * Option; the live page's holdingPlanWords). */
export function holdingPlanWords(name: string): string[] {
  return name.toLowerCase().match(/\b(reg|regular|direct|dir|growth|gr|idcw|dividend|div|bonus|payout|reinvestment|plan|option)\b|\(\s*g\s*\)/g) ?? [];
}

/** CR-0021: one of those words is absent from a record's name ("Dividend" in "BSE 500 Dividend Leaders 50" and "Growth" in
 * "Nifty Growth Sectors 15" are words of the index, not an option; the live page's planWordAbsent). */
export function planWordAbsent(words: readonly string[], cand: string): boolean {
  if (!words.length) return false;
  const c = cand.toLowerCase();
  const cw = ' ' + c.replace(/[^a-z0-9]+/g, ' ') + ' ';
  return words.some((w) => (w.charAt(0) === '(' ? !/\(\s*g\s*\)/.test(c) : !cw.includes(' ' + w + ' ')));
}

/** CR-0021: a retirement, pension or children's fund (the words the tables use; the live page's SOLUTION_WORD). */
export const SOLUTION_WORD = /retire|child|bhavishya|pension|young citizen/i;

/** CR-0021: the words that tell one plan of such a scheme from another, as CR-0017's look-through reads them (the income
 * option's long name is no plan word; the live page's solutionPlanWords). */
export function solutionPlanWords(s: string): string {
  const t = (' ' + s.toLowerCase().replace(/(payout of |reinvestment of )?income distribution cum capital withdrawal( option)?/g, ' ').replace(/savings plan/g, 'savingsplan').replace(/[^a-z0-9]+/g, ' ') + ' ')
    .replace(/ (\d0)s /g, ' $1 ').replace(/ cons /g, ' conservative ').replace(/ mod /g, ' moderate ').replace(/ prog /g, ' progressive ');
  const o = new Set<string>();
  for (const w of t.split(' ')) if (/^(equity|debt|hybrid|pure|aggressive|conservative|moderate|progressive|dynamic|income|wealth|investment|savingsplan|plus|\d0)$/.test(w)) o.add(w);
  return [...o].sort().join(' ');
}

/** CR-0021, the fuzzy step only: a holding of a retirement, pension or children's fund takes only such a record, of the
 * same kind and plan (a retirement fund is not a children's fund; "Hybrid Equity Plan" is not "Hybrid Debt Plan", and never the
 * house's Equity Savings Fund). */
export function solutionKind(s: string): string {
  return /retire|pension/i.test(s) ? 'retirement' : SOLUTION_WORD.test(s) ? 'children' : '';
}
export function sameSolution(name: string, cand: string): boolean {
  return solutionKind(cand) === solutionKind(name) && solutionPlanWords(name) === solutionPlanWords(cand);
}

/** CR-0021: a provident-fund sub-plan ("PF", "Provident Fund") is its own plan with its own NAV history (the live page's PF_WORD). */
export const PF_WORD = /\bpf\b|provident/i;

/** CR-0021: a normalised name without its form words (ETF, BeES, Fund, Index, FoF), as one sorted key. */
const FORM_WORDS = new Set(['etf', 'etfs', 'bees', 'fund', 'funds', 'index', 'fof']);
export function formFreeKey(toks: readonly string[]): string {
  return toks.filter((w) => !FORM_WORDS.has(w)).sort().join(' ');
}

function refusedOutranks(ref: { shared: number; jaccard: number }, bestShared: number, bestJac: number): boolean {
  return ref.shared > bestShared || (ref.shared === bestShared && ref.jaccard > bestJac);
}

/** CR-0021: the holding's own name shows it is not the ETF record `cand`: it names a fund of funds, or, without saying ETF,
 * BeES or Exchange Traded, states a plan or an option the record's name does not carry. */
export function notEtfName(name: string, nameTokens: readonly string[], cand: string): boolean {
  const says = nameTokens.includes('etf') || nameTokens.includes('bees');
  return nameTokens.includes('fof') || (!says && planWordAbsent(holdingPlanWords(name), cand));
}

/** CR-0021, the fuzzy step only (the live page's matchInstrument has the same rule): an ETF record is refused to a holding
 * whose own name shows it is not that ETF (notEtfName: "Axis Gold -Reg(G)" reads the Gold fund, never the Gold ETF); a holding
 * that says ETF, BeES or Exchange Traded, unless it names a fund of funds, takes only an ETF record. A bare name ("DSP BSE
 * Sensex") may take an ETF record. */
export function sameForm(notEtf: boolean, nameTokens: readonly string[], candTokens: readonly string[]): boolean {
  return etfForm(candTokens) ? !notEtf : !etfForm(nameTokens);
}

/** CR-0021, the fuzzy step only: a holding name that names an index family takes only a candidate that names the same
 * families; a holding name that names none is unaffected. */
export function sameIndexFamilies(nameTokens: readonly string[], candTokens: readonly string[]): boolean {
  const a = indexFamilies(nameTokens);
  return a === '' || indexFamilies(candTokens) === a;
}

/** KI-101 (the audit's NEW-4 fix): a house's words are the leading words that at least this share of its names have. */
export const HOUSE_SHARE = 0.9;
/* Keyed on the token cache in use (one per normaliser), then on the candidate array's identity: a caller must not change
 * an array after passing it (pass a new array for new data, as makeUniverse does); a changed array would get the old house
 * words (Gate B of 10687a5, N2). */
const houseCache = new WeakMap<TokenCache, WeakMap<readonly string[], ReadonlyMap<string, ReadonlySet<string>>>>();

/** The fund-house words of a candidate set, by first word: the first word, then each next leading word that at least
 * HOUSE_SHARE of the names starting with that prefix carry ("aditya birla sl", "icici pru", "franklin india"). A house
 * with fewer than 3 names keeps only its first word, so one fund's whole name never becomes house words. */
export function houseWords(candidates: readonly string[], cache?: TokenCache): ReadonlyMap<string, ReadonlySet<string>> {
  let byCands = houseCache.get(cache ?? NO_CACHE);
  if (!byCands) houseCache.set(cache ?? NO_CACHE, (byCands = new WeakMap()));
  const hit = byCands.get(candidates);
  if (hit) return hit;
  const groups = new Map<string, string[][]>();
  for (const c of candidates) {
    const t = tokensOf(c, cache);
    if (t.length === 0) continue;
    const g = groups.get(t[0]!);
    if (g) g.push(t);
    else groups.set(t[0]!, [t]);
  }
  const out = new Map<string, ReadonlySet<string>>();
  for (const [first, names] of groups) {
    const prefix = [first];
    if (names.length >= 3) {
      for (let i = 1; i < 6; i++) {
        const counts = new Map<string, number>();
        for (const t of names) if (t.length > i && prefix.every((w, j) => t[j] === w)) counts.set(t[i]!, (counts.get(t[i]!) ?? 0) + 1);
        let top = '';
        let n = 0;
        for (const [w, k] of counts) if (k > n) { top = w; n = k; }
        if (n === 0 || n / names.length < HOUSE_SHARE) break;
        prefix.push(top);
      }
    }
    out.set(first, new Set(prefix));
  }
  byCands.set(candidates, out);
  return out;
}

/** The exact and fuzzy steps with KI-036's correction: raw name first, then no answer that candidate order decides. */
function correctedTail(name: unknown, nt: string[], key: string, amcTok: string, candidates: readonly string[], cache?: TokenCache, opts?: MatchOptions, amc?: unknown, legacyKey?: string): MatchDetail {
  const raw = String(name ?? '').trim();
  if (raw !== '' && candidates.includes(raw)) return { key: raw, step: 'exact' };
  const exact = candidates.filter((c) => tokensOf(c, cache).join(' ') === key);
  if (exact.length === 1) return { key: exact[0]!, step: 'exact' };
  if (exact.length > 1) {
    const k = byOption(name, exact);
    return k === null ? { key: null, step: 'exact-ambiguous' } : { key: k, step: 'exact' };
  }
  if (isExactOnlyKey(legacyKey ?? key)) return { key: null, step: 'exact-only-stop' };
  const houses = opts?.houseTokens ? houseWords(candidates, cache) : undefined;
  const amcWords = opts?.houseTokens ? new Set(opts.normaliserV2 ? normalizeV2(amc) : normalize(amc)) : undefined;
  const holdingName = String(name ?? '');
  const ntSol = SOLUTION_WORD.test(holdingName);
  const ntPf = PF_WORD.test(holdingName);
  const ref = { shared: 0, jaccard: 0, tokens: null as readonly string[] | null }; // CR-0021: the best record refused for its form
  let tied: string[] = [];
  let bestShared = 0;
  let bestJac = 0;
  for (const c of candidates) {
    const ct = tokensOf(c, cache);
    const own = houses ? houses.get(ct[0] ?? '') : undefined;
    const isHouse = houses ? (t: string): boolean => amcWords!.has(t) || (own !== undefined && own.has(t)) : undefined;
    const s = fuzzyScore(nt, amcTok, ct, isHouse);
    if (!s) continue;
    if (ntSol && !sameSolution(holdingName, c)) continue;
    if (ntPf && !PF_WORD.test(c)) continue; // CR-0021: a PF sub-plan takes only a PF record
    if (!sameForm(notEtfName(holdingName, nt, c), nt, ct)) {
      if ((s.shared > ref.shared || (s.shared === ref.shared && s.jaccard > ref.jaccard))) Object.assign(ref, { shared: s.shared, jaccard: s.jaccard, tokens: ct });
      continue;
    }
    if (opts?.absentFundGuard && leavesKnownRareWord(nt, ct, isHouse, candidates, cache, !!opts.candidateWordGuard, opts.knownWords)) continue;
    if (s.shared > bestShared || (s.shared === bestShared && s.jaccard > bestJac)) {
      tied = [c];
      bestShared = s.shared;
      bestJac = s.jaccard;
    } else if (s.shared === bestShared && s.jaccard === bestJac) {
      tied.push(c);
    }
  }
  /* CR-0021: when a record refused for its form scored better than the best record left, that record stands only
   * if it names the same thing in another form (formFreeKey: "Axis Gold Fund" for "Axis Gold ETF"); otherwise it is
   * another scheme ("DSP BSE Sensex Next 30 Index Fund" for "DSP BSE Sensex ETF", "Edelweiss Silver ETF" for "Edelweiss
   * Gold and Silver ETF FoF"): no match (the live page's rule). */
  if (ref.tokens && tied.length > 0 && refusedOutranks(ref, bestShared, bestJac) && tied.some((c) => formFreeKey(tokensOf(c, cache)) !== formFreeKey(ref.tokens!))) return { key: null, step: 'none' };
  if (tied.length === 0) return { key: null, step: 'none' };
  if (tied.length === 1) return { key: tied[0]!, step: 'fuzzy', shared: bestShared, jaccard: bestJac };
  /* option variants of one scheme share one normalised name; anything else is a real tie */
  const oneScheme = new Set(tied.map((c) => tokensOf(c, cache).join(' '))).size === 1;
  const k = oneScheme ? byOption(name, tied) : null;
  return k === null ? { key: null, step: 'fuzzy-tie', shared: bestShared, jaccard: bestJac } : { key: k, step: 'fuzzy', shared: bestShared, jaccard: bestJac };
}

/** matchInstrument with the step that decided it. */
/* normalizeV2 tokens of candidates, kept beside each legacy token cache (or one shared map without a cache). */
const v2Caches = new WeakMap<TokenCache, TokenCache>();
const v2Default: TokenCache = new Map();
export function matchInstrumentDetail(name: unknown, amc: unknown, candidates: readonly string[], cache?: TokenCache, opts?: MatchOptions): MatchDetail {
  if (opts?.normaliserV2) {
    let c2 = cache ? v2Caches.get(cache) : v2Default;
    if (!c2) v2Caches.set(cache!, (c2 = new Map()));
    for (const c of candidates) if (!c2.has(c)) c2.set(c, normalizeV2(c));
    cache = c2;
  }
  const legacyKey = nameKey(name);
  const nt = opts?.normaliserV2 ? normalizeV2(name) : normalize(name);
  const key = nt.join(' ');
  const alias = aliasFor(legacyKey);
  if (alias !== undefined) {
    if (alias === '') return { key: null, step: 'block' };
    for (const c of candidates) if (c === alias) return { key: alias, step: 'pin' };
  }
  if (opts?.ownerAliases) {
    /* KI-321: with the second normaliser, an income-option name written with AMFI's long form of IDCW asks the owner's
       list by its key without those option words, as an "IDCW Payout" name already does. The legacy lists (pins,
       blocks, EXACT_ONLY) keep the legacy key. */
    /* KI-325: and where that key has no line, by the second normaliser's own key of the name (`key`), so a compound
       written with spaces round its hyphen ("Multi - Cap") reaches the line of its old name. */
    const own = ownerAliasOf(name, opts.normaliserV2 ? nameKey(withoutLongIdcw(name)) : legacyKey, opts.ownerAliases, opts.normaliserV2 ? key : undefined);
    const target = own ? ownerAliasTarget(name, own, candidates) : undefined;
    if (target !== undefined) return { key: target, step: 'owner-alias' };
  }
  const amcTok = (opts?.normaliserV2 ? normalizeV2(amc) : normalize(amc))[0] ?? nt[0] ?? '';
  if (opts?.candidateWordGuard && !opts.absentFundGuard) throw new Error('matchInstrument: candidateWordGuard extends absentFundGuard; set it too');
  if (opts?.absentFundGuard && !opts.nullOnTies) throw new Error('matchInstrument: absentFundGuard applies on the corrected path; set nullOnTies too');
  if (opts?.houseTokens && !opts.nullOnTies) throw new Error('matchInstrument: houseTokens applies on the corrected path; set nullOnTies too');
  if (opts?.nullOnTies) return correctedTail(name, nt, key, amcTok, candidates, cache, opts, amc, legacyKey);
  for (const c of candidates) {
    if (tokensOf(c, cache).join(' ') === key) return { key: c, step: 'exact' };
  }
  if (isExactOnlyKey(key)) return { key: null, step: 'exact-only-stop' };
  const holdingName = String(name ?? '');
  const ntSol = SOLUTION_WORD.test(holdingName);
  const ntPf = PF_WORD.test(holdingName);
  const ref = { shared: 0, jaccard: 0, tokens: null as readonly string[] | null }; // CR-0021: the best record refused for its form
  let best: string | null = null;
  let bestShared = 0;
  let bestJac = 0;
  for (const c of candidates) {
    const s = fuzzyScore(nt, amcTok, tokensOf(c, cache));
    if (!s) continue;
    if (ntSol && !sameSolution(holdingName, c)) continue;
    if (ntPf && !PF_WORD.test(c)) continue; // CR-0021: a PF sub-plan takes only a PF record
    if (!sameForm(notEtfName(holdingName, nt, c), nt, tokensOf(c, cache))) {
      if ((s.shared > ref.shared || (s.shared === ref.shared && s.jaccard > ref.jaccard))) Object.assign(ref, { shared: s.shared, jaccard: s.jaccard, tokens: tokensOf(c, cache) });
      continue;
    }
    if (s.shared > bestShared || (s.shared === bestShared && s.jaccard > bestJac)) {
      best = c;
      bestShared = s.shared;
      bestJac = s.jaccard;
    }
  }
  /* CR-0021: when a record refused for its form scored better than the best record left, that record stands only
   * if it names the same thing in another form (formFreeKey: "Axis Gold Fund" for "Axis Gold ETF"); otherwise it is
   * another scheme ("DSP BSE Sensex Next 30 Index Fund" for "DSP BSE Sensex ETF", "Edelweiss Silver ETF" for "Edelweiss
   * Gold and Silver ETF FoF"): no match (the live page's rule). */
  if (ref.tokens && best !== null && refusedOutranks(ref, bestShared, bestJac) && formFreeKey(tokensOf(best, cache)) !== formFreeKey(ref.tokens)) return { key: null, step: 'none' };
  return best === null ? { key: null, step: 'none' } : { key: best, step: 'fuzzy', shared: bestShared, jaccard: bestJac };
}

/** The legacy matchInstrument(name, amc, candidates, cache): the matched candidate, or null. */
export function matchInstrument(name: unknown, amc: unknown, candidates: readonly string[], cache?: TokenCache, opts?: MatchOptions): string | null {
  return matchInstrumentDetail(name, amc, candidates, cache, opts).key;
}

/** The legacy isExactOnly(name). */
export function isExactOnly(name: unknown): boolean {
  return isExactOnlyKey(nameKey(name));
}
