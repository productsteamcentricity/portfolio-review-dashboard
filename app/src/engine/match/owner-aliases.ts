// The owner's fund aliases: renamed schemes (parity row E-13 correction; KI-050; OD-5, PD-36; roadmap M2.1 sprint 2a).
//
// data/owner/fund-aliases.json holds one line per owner-approved rename: an old scheme name and the renamed fund's
// Regular and Direct vendor keys, with public evidence. A client file can still carry the old name, while the vendor
// data carries only the new one; without an alias the matcher would either propose a different fund (the legacy
// fuzzy step) or, once corrected, find nothing.
//
// Rules (approved with the list, 25 Nov 2026):
//   - the key is normalize(oldName).join(' '); parseOwnerAliases refuses a line whose key differs, so a change to the
//     normaliser cannot silently detach an alias;
//   - an alias applies only where its target is one of the candidates being matched, so it never crosses product
//     class or reaches a universe that lacks the renamed fund (there the normal steps go on);
//   - it covers both plans: a holding whose own name has the word "direct" tries the direct target first, any other
//     holding the regular target first;
//   - requiresPhrase, when given, must appear as whole words in the holding's own name. Line 17 needs it: the
//     normaliser drops "regular" as a plan word, so "ICICI Pru Regular Savings Fund" and "ICICI Pru Savings Fund" (a
//     different debt fund) share a key.
// Lines 18 to 22 (the owner, 28 Nov 2026) are not renames: each old name is AMFI's official spelling of a scheme the vendor
// data spells differently (the same AMFI scheme code). They carry their own approved date and approver.
// KI-325 (not part of the owner's approval of the list: the Moderator's ruling of 29 Nov 2026 on a measured plan): a
// name whose legacy key has no line is asked once more by the second normaliser's key (normalizeV2), against the same
// key of each line's old name, so an old name written "Multi - Cap" reaches its line instead of being matched by the
// name rules to another fund. A name whose legacy key has a line is decided by that line alone, as before. The choice
// of plan applies to both keys; so does the phrase guard, which for a line found by the second key reads the name
// without its "(Formerly ...)" bracket, taken whole (a former name is not the holding's name). parseOwnerAliases refuses two lines that share one second key.
// The second key is not asked for a name whose brackets (every kind counted as one) are nested, unbalanced or closed
// by another kind (its "(Formerly ...)" bracket
// could then leave words of the former name in that key), nor when it is empty; parseOwnerAliases refuses a line whose
// second key is empty. In each such case the name keeps the answer of the legacy key alone.
// The module is pure: the caller passes the parsed table (matchInstrumentDetail's options); nothing reads files here.

import { legacyString, nameKey, normalizeV2, withoutFormerly } from './normalize.ts';

export type OwnerAlias = {
  readonly line: number;
  readonly oldName: string;
  readonly key: string;
  readonly regular: string;
  readonly direct: string;
  readonly requiresPhrase?: string;
  /** The line's own approval date (YYYY-MM-DD) and approver, when it was approved after the file's date (lines 18 on). */
  readonly approved?: string;
  readonly approvedBy?: string;
};

export type OwnerAliasTable = {
  readonly decision: string;
  readonly approved: string;
  readonly byKey: ReadonlyMap<string, OwnerAlias>;
  /** The same lines by the second normaliser's key of the old name (KI-325): asked only when byKey has no line. */
  readonly byKeyV2: ReadonlyMap<string, OwnerAlias>;
};

const DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function str(v: unknown, what: string): string {
  if (typeof v !== 'string' || v.trim() === '') throw new Error(`fund-aliases: ${what} must be a non-empty string`);
  return v;
}

/** Lower-case words of a name, joined by single spaces (punctuation and repeated spaces dropped). */
export function wordsOf(name: unknown): string {
  return String(name ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w !== '').join(' ');
}

/** Validates data/owner/fund-aliases.json and indexes it by key. Throws on any malformed or inconsistent line. */
export function parseOwnerAliases(json: unknown): OwnerAliasTable {
  if (!json || typeof json !== 'object') throw new Error('fund-aliases: not an object');
  const j = json as Record<string, unknown>;
  if (j.table !== 'fund-aliases') throw new Error('fund-aliases: table must be "fund-aliases"');
  const decision = str(j.decision, 'decision');
  const approved = str(j.approved, 'approved');
  if (!DATE.test(approved)) throw new Error('fund-aliases: approved must be YYYY-MM-DD');
  if (!Array.isArray(j.aliases)) throw new Error('fund-aliases: aliases must be an array');
  const byKey = new Map<string, OwnerAlias>();
  const byKeyV2 = new Map<string, OwnerAlias>();
  const lines = new Set<number>();
  for (const raw of j.aliases as unknown[]) {
    if (!raw || typeof raw !== 'object') throw new Error('fund-aliases: an alias is not an object');
    const a = raw as Record<string, unknown>;
    const line = a.line;
    if (typeof line !== 'number' || !Number.isInteger(line) || line < 1) throw new Error('fund-aliases: line must be a positive integer');
    if (lines.has(line)) throw new Error(`fund-aliases: line ${line} appears twice`);
    lines.add(line);
    const oldName = str(a.oldName, `line ${line} oldName`);
    const key = str(a.key, `line ${line} key`);
    if (nameKey(oldName) !== key) throw new Error(`fund-aliases: line ${line} key "${key}" is not the normalised old name "${nameKey(oldName)}"`);
    if (byKey.has(key)) throw new Error(`fund-aliases: line ${line} repeats the key "${key}"`);
    const regular = str(a.regular, `line ${line} regular`);
    const direct = str(a.direct, `line ${line} direct`);
    if (nameKey(regular) === key || nameKey(direct) === key) throw new Error(`fund-aliases: line ${line} points to its own old name`);
    /* the evidence links live in data/owner/fund-aliases-evidence.json (the page never carries a remote URL); a line
     * that still lists its own evidence must list some */
    if (a.evidence !== undefined && (!Array.isArray(a.evidence) || a.evidence.length === 0)) throw new Error(`fund-aliases: line ${line} has no evidence`);
    let requiresPhrase: string | undefined;
    if (a.requiresPhrase !== undefined) {
      requiresPhrase = str(a.requiresPhrase, `line ${line} requiresPhrase`);
      if (wordsOf(requiresPhrase) !== requiresPhrase) throw new Error(`fund-aliases: line ${line} requiresPhrase must be lower-case words`);
      if (!wordsOf(oldName).includes(requiresPhrase)) throw new Error(`fund-aliases: line ${line} old name lacks its own requiresPhrase`);
    }
    /* a line approved after the file's date says when and by whom: both or neither, the date in the file's form */
    if ((a.approved === undefined) !== (a.approvedBy === undefined)) throw new Error(`fund-aliases: line ${line} needs both approved and approvedBy, or neither`);
    const own = a.approved === undefined ? {} : { approved: str(a.approved, `line ${line} approved`), approvedBy: str(a.approvedBy, `line ${line} approvedBy`) };
    if (own.approved !== undefined && (!DATE.test(own.approved) || own.approved < approved)) throw new Error(`fund-aliases: line ${line} approved must be YYYY-MM-DD, on or after the file's date`);
    const alias: OwnerAlias = { line, oldName, key, regular, direct, ...(requiresPhrase === undefined ? {} : { requiresPhrase }), ...own };
    byKey.set(key, alias);
    const keyV2 = normalizeV2(oldName).join(' ');
    if (keyV2 === '') throw new Error(`fund-aliases: line ${line} old name has an empty second-normaliser key`);
    const other = byKeyV2.get(keyV2);
    if (other) throw new Error(`fund-aliases: lines ${other.line} and ${line} share the second-normaliser key "${keyV2}"`);
    byKeyV2.set(keyV2, alias);
  }
  return { decision, approved, byKey, byKeyV2 };
}

/** Each bracket kind as [opening, closing] code points: ( ) [ ] { } < >, their full-width and small forms, the angle
 * quotation marks and the angle and CJK brackets. The normalisers turn every one of them into a space. */
const BRACKET_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0x28, 0x29], [0x5b, 0x5d], [0x7b, 0x7d], [0x3c, 0x3e],
  [0xff08, 0xff09], [0xff3b, 0xff3d], [0xff5b, 0xff5d], [0xff1c, 0xff1e], [0xff5f, 0xff60], [0xff62, 0xff63],
  [0xfe59, 0xfe5a], [0xfe5b, 0xfe5c], [0xfe5d, 0xfe5e], [0xfe64, 0xfe65],
  [0x2039, 0x203a], [0xab, 0xbb], [0x2329, 0x232a], [0x27e8, 0x27e9], [0x27e6, 0x27e7], [0x27ea, 0x27eb],
  [0x3008, 0x3009], [0x300a, 0x300b], [0x300c, 0x300d], [0x300e, 0x300f], [0x3010, 0x3011], [0x3014, 0x3015],
  [0x3016, 0x3017], [0x3018, 0x3019], [0x301a, 0x301b],
];
const BRACKET_CLOSE_OF: ReadonlyMap<number, number> = new Map(BRACKET_PAIRS.map(([o, c]) => [o, c] as const));
const BRACKET_CLOSERS: ReadonlySet<number> = new Set(BRACKET_PAIRS.map(([, c]) => c));
/* any other opening or closing punctuation (Unicode Ps, Pe) is a bracket of unknown kind: in doubt */
const OTHER_BRACKET = /[\p{Ps}\p{Pe}]/u;

/** True when the name's brackets, every kind counted as one ("(", "[", "{", "<", their full-width and other forms), are
 * flat and balanced, and each is closed by its own kind before the next opens. Only then does the second key drop a
 * "(Formerly ...)" bracket exactly; a nested, unbalanced or crossed bracket can carry words of a former name into that
 * key (KI-325), so for such a name, or one with a bracket of unknown kind, the second key is not asked. */
export function flatBrackets(name: unknown): boolean {
  let want: number | undefined;
  for (const ch of legacyString(name)) {
    const cp = ch.codePointAt(0) ?? 0;
    const close = BRACKET_CLOSE_OF.get(cp);
    if (close !== undefined) { if (want !== undefined) return false; want = close; }
    else if (BRACKET_CLOSERS.has(cp)) { if (cp !== want) return false; want = undefined; }
    else if (OTHER_BRACKET.test(ch)) return false;
  }
  return want === undefined;
}

/** The owner alias that applies to a holding name, or undefined (no line, or the line's phrase guard fails). `key` is
 * the name's legacy key; `keyV2`, when given, its second-normaliser key, asked only when the legacy key has no line,
 * the second key is not empty and the name's brackets are flat and balanced (KI-325: in any doubt it declines, and the
 * name keeps the answer of the legacy key alone). */
export function ownerAliasOf(name: unknown, key: string, table: OwnerAliasTable, keyV2?: string): OwnerAlias | undefined {
  const byLegacy = table.byKey.get(key);
  const a = byLegacy ?? (keyV2 === undefined || keyV2 === '' || !flatBrackets(name) ? undefined : table.byKeyV2.get(keyV2));
  if (!a) return undefined;
  if (a.requiresPhrase !== undefined) {
    /* a line found by the second key: the phrase must stand in the name itself, not inside its "(Formerly ...)"
       bracket ("ICICI Prudential Savings Fund (Formerly Known as ... Regular Savings Fund)" is not line 17), also
       where that bracket holds a bracket of its own */
    const words = byLegacy ? wordsOf(name) : wordsOf(withoutFormerly(name));
    if (!` ${words} `.includes(` ${a.requiresPhrase} `)) return undefined;
  }
  return a;
}

/** The alias target among the candidates: the holding's own plan first (the word "direct" in its name), else the
 * other plan; undefined when neither target is a candidate. */
export function ownerAliasTarget(name: unknown, alias: OwnerAlias, candidates: readonly string[]): string | undefined {
  const direct = ` ${wordsOf(name)} `.includes(' direct ');
  const order = direct ? [alias.direct, alias.regular] : [alias.regular, alias.direct];
  for (const t of order) if (candidates.includes(t)) return t;
  return undefined;
}
