// The fund-house view-model (views/overlap-vm.ts AmcVM): the share of the mutual-fund book per house, the cap test, the funds
// with no house given, the rows of negative value that are left out and what lies outside the book (E-23, U-21), from the
// engine's AmcConcentration. Selects, orders, labels and formats; never adds, subtracts or divides.
//
// The cap is tested on the family only (OD-1; the owner's ruling of 3 Dec 2026): for a client's or an advisor's own book
// `capPct` is null, and the view shows shares with no breach test and says so, never "within the cap". A mutual-fund row of
// negative value is in no share and is listed (the owner's ruling of 3 Dec 2026, "Leave out, list it").

import type { Holding } from '../model/holding.ts';
import type { HoldingId } from '../model/ids.ts';
import type { AmcConcentration } from '../model/lookthrough.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { Figure } from './overview-vm.ts';
import { displayPct, displayRounded, plainText, plural, unitName } from './format.ts';
import { NoteBook, makeFigure } from './overlap-figure.ts';
import type { AmcExcludedVM, AmcRowVM, AmcVM } from './overlap-vm.ts';

/** The rounding sentence (W-117a: exported, text unchanged, so the allocation slides C-09 and C-10 print the same words). */
export const ROUNDING_SENTENCE = 'Shares may not add up to the total because of rounding.';
/** The line of the funds with no house given. */
export const AMC_NOT_GIVEN_LABEL = 'AMC not given';

/** W-39 (review V-33 F1): the note on the line outside the book. The engine gives the value and the number of the holdings
 * outside, not their kinds, so the note states the rule (isMfBookProduct) and names no list of kinds: it is true for a book whose
 * outside line is a fixed deposit alone as for one with shares, bonds, a gold bond, a PMS, an AIF or a SIF. */
export const AMC_OUTSIDE_NOTE = 'Every holding that is not a mutual fund, index fund, ETF or fund of funds is outside the book and outside the cap, whatever its kind.';

/** What the view reads of a holding: its name, for the rows left out. */
export type AmcHolding = Pick<Holding, 'id' | 'instrumentName'>;

/** The most decimals a share is printed with beside its cap verdict (C1); the engine's own tolerance is 1e-9. */
const CAP_MAX_DECIMALS = 9;

/**
 * The decimals of a share printed beside its cap verdict: two, unless the share at two decimals reads as the cap itself; then
 * the fewest that print it on the side of the cap its verdict (the engine's, unrounded) puts it: 20.004 "20.004%" above,
 * 19.996 "19.996%" within. A share within the cap that equals it to every decimal prints as the cap.
 */
function capDecimals(v: number, cap: number, above: boolean): number {
  if (displayRounded(v) !== displayRounded(cap)) return 2;
  if (!above && v >= cap) return 2;
  for (let d = 3; d <= CAP_MAX_DECIMALS; d++) {
    const r = displayRounded(v, d);
    if (above ? r > cap : r < cap) return d;
  }
  return 2;
}

export type AmcViewInput = {
  amc: AmcConcentration;
  holdings: readonly AmcHolding[];
  unit?: DisplayUnit;
};

/** The two cap sentences without a figure, as the screen and the workbook print them. */
export const CAP_SENTENCE = {
  familyOnly: 'The fund-house cap is tested on the family only: this scope shows shares with no cap test.',
  noBook: 'The fund-house cap could not be tested: the mutual-fund book of this scope has no positive value.',
} as const;
/**
 * W-163 (the Moderator's decision D189 (2) U8 under the owner's delegation of 10 Dec 2026; he can overturn it): the same two
 * sentences as a client slide prints them, "portfolio" for "scope". The screen and the workbook keep CAP_SENTENCE.
 */
export const CAP_SENTENCE_DECK = {
  familyOnly: 'The fund-house cap is tested on the family only: this portfolio shows shares with no cap test.',
  noBook: 'The fund-house cap could not be tested: the mutual-fund book of this portfolio has no positive value.',
} as const;
/** W-163: a cap sentence in its deck form, chosen by equality with the screen's sentence (the others carry no "scope"). */
export function deckCapSentence(capSentence: string): string {
  return capSentence === CAP_SENTENCE.familyOnly ? CAP_SENTENCE_DECK.familyOnly : capSentence === CAP_SENTENCE.noBook ? CAP_SENTENCE_DECK.noBook : capSentence;
}

export function buildAmcVM(input: AmcViewInput): AmcVM {
  const { amc } = input;
  const unit = input.unit ?? 'crore';
  const notes = new NoteBook();
  const held = new Map<HoldingId, AmcHolding>(input.holdings.map((h) => [h.id, h]));
  const tested = amc.capPct !== null;
  const capText = amc.capPct === null ? null : displayPct({ kind: 'value', v: amc.capPct, unit: 'pct', prov: { sources: [], method: 'the cap the caller passed' } }).text;

  const rows: AmcRowVM[] = amc.houses.map((x) => {
    let pct = makeFigure(notes, unit, `amc.house.${x.key}.pct`, x.pct, 'pct');
    /* a share that is missing is tested against nothing: no "within the cap" beside a dash */
    const status = x.breach === null || x.pct.kind === 'missing' ? null : x.breach ? 'above' : 'within';
    if (status !== null && x.pct.kind === 'value' && amc.capPct !== null) {
      const d = capDecimals(x.pct.v, amc.capPct, status === 'above');
      if (d > 2) pct = { ...pct, display: displayPct(x.pct, d), notes: [...pct.notes, notes.add('cap-decimals', 'A share that reads as the cap at two decimals is printed with more, so that it reads on the side of the cap its test puts it.')] };
    }
    return {
      key: `amc.house.${x.key}`, kind: 'house', name: plainText(x.name), holdingCount: x.holdingIds.length,
      cr: makeFigure(notes, unit, `amc.house.${x.key}.cr`, x.cr, 'money'), pct,
      capStatus: status, capText: status === null ? null : status === 'above' ? 'Above the cap' : 'Within the cap',
    };
  });

  if (amc.notGiven !== null) {
    const g = amc.notGiven;
    const extra: string[] = [notes.add('no-house', 'Funds with no fund house given are in the book and in no house.')];
    if (g.capSafe === true) extra.push(notes.add('not-given-safe', 'Even if all funds with no fund house given belonged to one house, no house would be above the cap.'));
    if (g.capSafe === false) extra.push(notes.add('not-given-unsafe', 'A house could be above the cap if the funds with no fund house given belong to it.'));
    rows.push({
      key: 'amc.not-given', kind: 'not-given', name: AMC_NOT_GIVEN_LABEL, holdingCount: g.holdingIds.length,
      cr: makeFigure(notes, unit, 'amc.not-given.cr', g.cr, 'money', extra), pct: makeFigure(notes, unit, 'amc.not-given.pct', g.pct, 'pct', extra),
      capStatus: null, capText: null,
    });
  }

  const nameOf = new Map(amc.houses.map((x) => [x.key, plainText(x.name)] as const));
  const breachNames = amc.breaches === null ? null : amc.breaches.map((k) => nameOf.get(k) ?? k);
  const noBook = !(amc.book.kind === 'value' && amc.book.v > 0);
  const capSentence = breachNames === null || capText === null
    ? CAP_SENTENCE.familyOnly
    : noBook ? CAP_SENTENCE.noBook
    : breachNames.length === 0 ? `No fund house is above the ${capText} cap.` : `Above the ${capText} cap: ${breachNames.join(', ')}.`;

  const excluded: AmcExcludedVM[] = amc.excluded.map((e) => ({
    key: `amc.excluded.${e.holdingId}`, holdingId: e.holdingId, label: held.has(e.holdingId) ? plainText(held.get(e.holdingId)!.instrumentName) : 'A mutual-fund holding',
    cmv: makeFigure(notes, unit, `amc.excluded.${e.holdingId}.cmv`, e.cmv, 'money', [notes.add('excluded-negative', 'Mutual-fund rows of negative value are left out of the book and of every share; they are listed below.')]),
    reason: plainText(e.reason),
  }));

  /* the total of the shares is the engine's (pctTotal); the view compares printed texts only, for the rounding note */
  let total: AmcRowVM | null = null;
  if (rows.length > 0) {
    let printed = 0;
    for (const r of rows) printed += r.pct.value.kind === 'value' ? displayRounded(r.pct.value.v) : NaN;
    const totalNotes = amc.pctTotal.kind === 'value' && displayRounded(printed) !== displayRounded(amc.pctTotal.v)
      ? [notes.add('amc-rounding', ROUNDING_SENTENCE)] : [];
    total = {
      key: 'amc.total', kind: 'total', name: 'Total', holdingCount: amc.bookHoldings,
      cr: makeFigure(notes, unit, 'amc.total.cr', amc.book, 'money'), pct: makeFigure(notes, unit, 'amc.total.pct', amc.pctTotal, 'pct', totalNotes),
      capStatus: null, capText: null,
    };
  }

  notes.add('book-def', 'Shares are of the mutual-fund book (mutual funds, index funds, ETFs and funds of funds), not of the total value.');
  const outside = amc.outsideBook;
  const outsideNotes = outside.holdings > 0 ? [notes.add('outside-book', AMC_OUTSIDE_NOTE)] : [];
  const outsideBook = { holdingCount: outside.holdings, cmv: makeFigure(notes, unit, 'amc.outside.cmv', outside.cmv, 'money', outsideNotes) };

  return {
    meta: { unit },
    cap: { tested, pct: amc.capPct, text: capText },
    book: makeFigure(notes, unit, 'amc.book.cmv', amc.book, 'money'),
    bookHoldings: amc.bookHoldings,
    rows, total, breachNames, capSentence, excluded, outsideBook,
    notes: notes.list(),
  };
}

/** "8 mutual-fund holdings in the book". */
export const amcBookSentence = (vm: AmcVM): string => `${plural(vm.bookHoldings, 'mutual-fund holding', 'mutual-fund holdings')} in the book`;

// W-114 (ticket check 9, W-114 amendment 2): the sentences the fund-house table prints around its figures, moved here word for
// word from ui/components/amc-table.tsx so that the screen and the workbook's Fund Houses sheet print one wording. The screen's
// output is unchanged.

/** The owner's ruling, said on every scope. */
export const AMC_RULING = 'The fund-house cap is tested on the family only (the owner\'s ruling, "Family only"): a client\'s or an adviser\'s own book shows its shares with no cap test and no breach.';
/** The engine's rule on the exact share, marked as a default (W-37 ticket, Part 2). W-39 (review V-33 F2): true for a share of
 * exactly the cap too, which prints at two decimals and is within it (capDecimals above; the engine's tolerance 1e-9). */
export const amcExactRule = (capText: string): string => `The cap is tested on the exact share, not on the share as printed: a share that reads ${capText} at two decimals is printed with more, on the side of the cap its test puts it (20.004% is above it), unless it is exactly ${capText}: a share of exactly ${capText} prints ${capText} and is within the cap. Testing the exact share is a default, not yet confirmed by the owner.`;
/** The table's caption for a scope's label. */
export const amcCaption = (scopeLabel: string): string => `Share of the mutual-fund book per fund house, ${scopeLabel}`;
/** In place of the table when the scope holds no mutual fund. */
export const AMC_EMPTY = 'This scope holds no mutual fund, so there is no fund-house share.';
/** The heading of the list of mutual-fund rows of negative value. */
export const AMC_EXCLUDED_TITLE = 'Mutual-fund rows of negative value, left out of the book and of every share';

/** A sentence with figures in it, in order: text pieces and the view-model's figures (the screen draws a figure with its
 * marker, a text output with amcLineText). */
export type AmcLine = ReadonlyArray<string | Figure>;
/** "<n> mutual-fund holdings in the book: <book> <unit>." */
export const amcBookLine = (vm: AmcVM): AmcLine => [`${amcBookSentence(vm)}: `, vm.book, ` ${unitName(vm.meta.unit)}.`];
/** What lies outside the mutual-fund book: none, or the count and the value. */
export const amcOutsideLine = (vm: AmcVM): AmcLine => (vm.outsideBook.holdingCount === 0
  ? ['No holding of this scope is outside the mutual-fund book.']
  : [`Outside the mutual-fund book, in no share and outside the cap: ${vm.outsideBook.holdingCount === 1 ? '1 holding' : `${vm.outsideBook.holdingCount} holdings`}, `, vm.outsideBook.cmv, ` ${unitName(vm.meta.unit)}.`]);
/** One mutual-fund row of negative value: "<label>: <value> <unit>. <reason>." */
export const amcExcludedLine = (x: AmcExcludedVM, unit: DisplayUnit): AmcLine => [x.label, ': ', x.cmv, ` ${unitName(unit)}. ${x.reason}.`];
/** A line as plain text: each figure its display text and its marker (as the slides print a figure). */
export const amcLineText = (l: AmcLine): string => l.map((p) => (typeof p === 'string' ? p : `${p.display.text}${p.display.marker ?? ''}`)).join('');
