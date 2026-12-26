// The name a review's deck prints (CR-0037; brief C1): on the cover (C-01) and in the title of every slide that carries a name
// ("Portfolio Holdings: <name>"). The analyst ticks one or more of the names the base file holds, or types one, in section 1 once
// the file is read. Nothing chosen: null, and no slide prints a name (never a guessed one, never "Family"). The file carries no
// type of entity (person, company, trust), so the names are listed without one.

import { NO_CONTROL } from './labels.ts';

export type DeckNames = { picked: readonly string[]; typed: string };
export const NO_DECK_NAMES: DeckNames = /* @__PURE__ */ Object.freeze({ picked: /* @__PURE__ */ Object.freeze([]) as readonly string[], typed: '' });

/** The longest name a cover holds in its lines (the names together, with what joins them). */
export const MAX_DECK_NAME = 120;
export const DECK_NAME_TOO_LONG = 'The names together take more than 120 characters, so none is printed: tick fewer, or type the name to print.';

/** A name as a slide prints it: control characters as spaces, runs of spaces as one, a long dash as a hyphen (D-029). */
const clean = (s: string): string => s.replace(NO_CONTROL, ' ').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
const same = (s: string): string => clean(s).toLowerCase();

/** Every name the base file holds, each once (letter case apart), in the file's order: its clients, then the account names of the
 * lines that carry one. */
export function namesInFile(base: { clients: ReadonlyArray<{ label: string }>; holdings: ReadonlyArray<{ accountNames?: readonly string[] | undefined }> }): string[] {
  const out = new Map<string, string>();
  for (const n of [...base.clients.map((c) => c.label), ...base.holdings.flatMap((h) => h.accountNames ?? [])]) {
    const k = same(n);
    if (k !== '' && !out.has(k)) out.set(k, clean(n));
  }
  return [...out.values()];
}

/** The names picked as one text: "A", "A & B", "A, B & C". */
export function joinNames(names: readonly string[]): string {
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

/** A name typed by the analyst; an empty box is no name. */
export function checkDeckName(text: string): { ok: true; name: string } | { ok: false; reason: string } {
  const name = clean(text);
  return [...name].length > MAX_DECK_NAME ? { ok: false, reason: `A name has at most ${MAX_DECK_NAME} characters.` } : { ok: true, name };
}

/** The name the deck prints: the typed one, else the picked ones; null when none is chosen or they are too long together. */
export function deckNameOf(names: DeckNames): string | null {
  const name = names.typed !== '' ? names.typed : joinNames(names.picked);
  return name === '' || [...name].length > MAX_DECK_NAME ? null : name;
}

/** What section 1 says under the names, and the picker beside the cover. */
export function deckNameLine(names: DeckNames): { text: string; problem: boolean } {
  const name = deckNameOf(names);
  if (name !== null) return { text: `The cover prints: ${name}`, problem: false };
  return names.typed === '' && names.picked.length > 0 ? { text: DECK_NAME_TOO_LONG, problem: true } : { text: 'No name chosen: the cover carries the date only.', problem: false };
}
