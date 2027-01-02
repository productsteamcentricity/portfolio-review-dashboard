// Who a name cell stands for (CR-0078; D557): the label loses the PAN, the identity stays on it. Two PANs under one name are two
// clients, numbered by the PAN and never by the order of rows; the base file decides the numbers and the transactions file follows.
// The PANs are held here, in memory only: no PAN and no digest of one is in an import record, a file, an issue or a log.

import { normaliseLabel } from '../engine/ids.ts';
import { panKey, PAN_REPLACEMENT, scrubText } from './capital-gains.ts';

/** A name cell without its PAN; `pan` identifies whom it stands for, null where the cell has none. */
export type Cut = { name: string; pan: string | null };
export type NameKind = 'Client' | 'Scheme';
/** Every name of the cells with its PANs, sorted (of the cells that are nothing but a PAN: of the empty name). */
export type Register = ReadonlyMap<string, readonly string[]>;

/** A cell without a PAN is returned exactly as given; one with one is counted in `pans`. */
export function cutName(text: string, pans: { cells: number }): Cut {
  const s = scrubText(text);
  if (s.tags + s.tokens === 0) return { name: text, pan: null };
  pans.cells++;
  // A bare token leaves its mark beside a name, so that the analyst sees it; a cell that was nothing else has no name.
  const t = s.text.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:/|-]+|[\s,;:/|-]+$/g, '');
  return { name: unmarked(t) === '' ? '' : t, pan: panKey(text) };
}

const unmarked = (name: string): string => name.split(PAN_REPLACEMENT).join(' ').trim();

const slot = (kind: NameKind, name: string): string => `${kind}\u0000${normaliseLabel(unmarked(name))}`;

export function registerOf(cuts: Iterable<readonly [NameKind, Cut | null]>): Register {
  const found = new Map<string, Set<string>>();
  for (const [kind, c] of cuts) {
    if (c === null) continue;
    const k = slot(kind, c.name), pans = found.get(k) ?? new Set<string>();
    found.set(k, c.pan === null ? pans : pans.add(c.pan));
  }
  return new Map([...found].map(([k, v]) => [k, [...v].sort()]));
}

/** The `count`-th number after `after` whose label no cell of those files carries as a name of its own. */
function freeNumber(after: number, count: number, kind: NameKind, name: string, files: readonly Register[]): number {
  let n = after;
  while (count > 0) {
    n++;
    if (!files.some((f) => f.has(slot(kind, `${name} (${n})`)))) count--;
  }
  return n;
}

/** True where a name of the transactions file, written without a PAN, is a label the base file made by numbering. */
function givenByBase(base: Register, kind: NameKind, name: string): boolean {
  const m = /^(.*\S) *\((\d+)\)$/.exec(name.trim());
  if (!m) return false;
  const people = base.get(slot(kind, m[1]!))?.length ?? 0;
  return people > 1 && !base.has(slot(kind, name)) && Number(m[2]) <= freeNumber(0, people, kind, m[1]!, [base]);
}

/** True where the label of a cell is told apart by a number: another file of the family may number the same people otherwise. */
export const isNumbered = (people: Register, kind: NameKind, c: Cut): boolean => c.pan !== null && (people.get(slot(kind, c.name))?.length ?? 0) > 1;

/** How many labels stand both on a cell with a PAN and on one without: rows read as one client that the file does not say are one. */
export function mixedNames(cells: Iterable<readonly [Cut | null, string | null]>): number {
  const withPan = new Set<string>(), without = new Set<string>();
  for (const [c, label] of cells) if (c !== null && label !== null) (c.pan === null ? without : withPan).add(label);
  return [...withPan].filter((label) => without.has(label)).length;
}

export const MIXED_NAMES = (n: number): string => `${n === 1 ? '1 client name stands' : `${n} client names stand`} on some rows with a PAN and on others without one. Those rows were read as the same client. If they are two people, give them different names in the file.`;

/**
 * The label of a cell: `base` is the base file's register, `own` that of the file being read (the base file's own, when it is the
 * one). Null where the cell holds neither a name nor a PAN.
 */
export function cellLabel(base: Register, own: Register, kind: NameKind, c: Cut): string | null {
  const k = slot(kind, c.name);
  const b = base.get(k) ?? [], o = own.get(k) ?? [];
  if (c.pan === null) {
    if (c.name === '') return null;
    // A row of the transactions file that does not say which of two it is joins neither of them.
    return base !== own && (new Set([...b, ...o]).size > 1 || givenByBase(base, kind, c.name)) ? `${c.name} (not said which)` : c.name;
  }
  const extra = o.filter((p) => !b.includes(p));
  const at = b.indexOf(c.pan);
  if (c.name === '') return `${kind} ${at >= 0 ? at + 1 : b.length + extra.indexOf(c.pan) + 1} (no name on file)`;
  // The base file's PANs take its numbers; a PAN of the other file alone takes a later one that neither file has as a name.
  const n = at >= 0 ? freeNumber(0, at + 1, kind, c.name, [base])
    : freeNumber(b.length ? freeNumber(0, b.length, kind, c.name, [base]) : 0, extra.indexOf(c.pan) + 1, kind, c.name, [base, own]);
  // One PAN under the name: the name alone. A name the base file does not mark takes the one PAN of the other file.
  const alone = at >= 0 ? b.length === 1 : b.length === 0 && o.length === 1;
  return alone ? c.name : `${c.name} (${n})`;
}

/** How many labels of a register are told apart by a number: those of names that stand for more than one PAN. */
export const numbered = (people: Register, kind: NameKind): number =>
  [...people].reduce((s, [k, v]) => s + (k.startsWith(`${kind}\u0000`) && k !== slot(kind, '') && v.length > 1 ? v.length : 0), 0);

// The base file's register, kept beside its import record (by its list of clients, which every copy of the record shares).
const KEPT = new WeakMap<object, Register>();
export const keepRegister = (clients: object, people: Register): void => { KEPT.set(clients, people); };
export const registerKept = (clients: object | undefined): Register => (clients && KEPT.get(clients)) || new Map();
