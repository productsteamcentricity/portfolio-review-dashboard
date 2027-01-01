// CR-0086 (the owner, 31 Dec 2026: "only use asterisk symbol for notes *. Don't use complicated symbols for note making"): the one
// mark that points to a note, on every screen, slide and sheet, and the only place that holds it. It stands once, straight after the
// figure or the name; its note opens with "* " and says in words which rows, funds or columns it is about. A `marker` of a view-model
// (views/format.ts CellDisplay, HoldingsRowVM, PerformanceRowVM) is the KIND of the note, a key that is never printed.
// Pure strings and functions only: nothing here may reach the current dashboard's insights bundle.

export const NOTE_MARK = '*';

/** A note as the screen and the slide print it. */
export const noted = (text: string): string => `${NOTE_MARK} ${text}`;
/** A note in words alone: the workbook's, whose rows say their notes in a column, and a slide's that prints no mark. */
export const noteWords = (text: string): string => (text.startsWith(`${NOTE_MARK} `) ? text.slice(2) : text);
/** A text with the mark of its note, once, whatever the number of notes. */
export const withMark = (text: string, on: unknown): string => `${text}${on ? NOTE_MARK : ''}`;

/** The notes on a figure of partial or old data, where no note of its own says more. */
export const PARTIAL_NOTE = '* Partial coverage: a marked figure counts only the part that has data.';
export const STALE_NOTE = '* Older data: a marked figure rests on data past its date.';

/** The kinds of note a table's names and figures can have, each with the words its notes open with: how a slide finds the note of a mark. */
const OPENS: Readonly<Record<string, RegExp>> = {
  p: /^\* (?:Partial coverage|A marked return|Weighted returns|Invested value|XIRR and (?:BMXIRR|benchmark XIRR) of the holdings)/,
  s: /^\* Older data/,
  'no-invested': /^\* Invested value/,
  part: /^\* XIRR and (?:BMXIRR|benchmark XIRR) of the holdings/,
  average: /^\* (?:.*: |Total rows: )XIRR and (?:BMXIRR|benchmark XIRR) are averages/,
  'average-part': /^\* An average counts only/,
  'irr-file': /^\* From the (?:IRR file's transactions|transactions file)/,
  annual: /^\* XIRR \(annualised\) computed/,
  absolute: /^\* Absolute return/,
  shared: /^\* XIRR and (?:BMXIRR|benchmark XIRR) of the whole (?:fund|instrument)/,
  'since-inception': /^\* Since inception/,
  'direct-only': /^\* (?:Only a Direct plan|In the Direct plan|A single plan|Direct plans: )/,
  'direct-held': /^\* (?:Held in the Direct plan|Direct plan held|Direct plans: )/,
  'own-range': /^\* IPS range changed by the analyst/,
};
/** The notes of `notes` that explain a mark of one of `kinds`. */
export const notesOf = (notes: readonly string[], kinds: readonly string[]): string[] =>
  notes.filter((n) => kinds.some((k) => OPENS[k]?.test(n) === true));
/** Every note a mark points to. */
export const markedNotes = (notes: readonly string[]): string[] => notes.filter((n) => n.startsWith(`${NOTE_MARK} `));

type Row = { name: string };
/** The rows a note is about, by name: "A, B", "every holding", or "every holding but C" where that is shorter; a name that also stands
 * on other rows says on how many of them ("A (1 of 2 rows)"). */
export function rowNames<T extends Row>(marked: readonly T[], all: readonly T[]): string {
  const rest = all.filter((r) => !marked.includes(r));
  if (rest.length === 0 && all.length > 1) return 'every holding';
  const count = (rs: readonly T[], name: string): number => rs.filter((r) => r.name === name).length;
  const list = (rs: readonly T[]): string => [...new Set(rs.map((r) => r.name))].map((name) => {
    const n = count(rs, name), of = count(all, name);
    return n < of ? `${name} (${n} of ${of} rows)` : name;
  }).join(', ');
  const some = list(marked), but = `every holding but ${list(rest)}`;
  return but.length < some.length ? but : some;
}

/** On a slide with little room: the same note with its names left out, for the rows a reader can tell by their marks: `others` says that the slide's
 * other notes name theirs. */
export const unnamed = (note: string, what: string, others: boolean): string => `${note.slice(0, note.indexOf(': '))}: ${others ? 'the others marked' : `the marked ${what}`}.`;

/** On a slide with little room: a note without what its date is implied by. */
export const withoutImplied = (note: string): string => note.replace(/ \(the portfolio file's rows imply more than one valuation date\)|, the valuation date implied by the portfolio file/, () => '');

/** CR-0056: what a figure computed from the base file's rows is: `on` the date it runs to, `who` the rows it is on. */
export const rowsKindNote = (kind: 'annual' | 'absolute', on: string, who: string): string => noted(kind === 'annual'
  ? `XIRR (annualised) computed from the base file's purchase rows, to ${on}: ${who}.`
  : `Absolute return (held under one year), and its benchmark the same way, computed from the base file's purchase rows, to ${on}: ${who}.`);
