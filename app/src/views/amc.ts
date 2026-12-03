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
import { displayPct, plainText, plural } from './format.ts';
import { NoteBook, makeFigure } from './overlap-figure.ts';
import type { AmcExcludedVM, AmcRowVM, AmcVM } from './overlap-vm.ts';

/** The line of the funds with no house given. */
export const AMC_NOT_GIVEN_LABEL = 'AMC not given';

/** What the view reads of a holding: its name, for the rows left out. */
export type AmcHolding = Pick<Holding, 'id' | 'instrumentName'>;

export type AmcViewInput = {
  amc: AmcConcentration;
  holdings: readonly AmcHolding[];
  unit?: DisplayUnit;
};

export function buildAmcVM(input: AmcViewInput): AmcVM {
  const { amc } = input;
  const unit = input.unit ?? 'crore';
  const notes = new NoteBook();
  const held = new Map<HoldingId, AmcHolding>(input.holdings.map((h) => [h.id, h]));
  const tested = amc.capPct !== null;
  const capText = amc.capPct === null ? null : displayPct({ kind: 'value', v: amc.capPct, unit: 'pct', prov: { sources: [], method: 'the cap the caller passed' } }).text;

  const rows: AmcRowVM[] = amc.houses.map((x) => {
    const pct = makeFigure(notes, unit, `amc.house.${x.key}.pct`, x.pct, 'pct');
    /* a share that is missing is tested against nothing: no "within the cap" beside a dash */
    const status = x.breach === null || x.pct.kind === 'missing' ? null : x.breach ? 'above' : 'within';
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
  const capSentence = breachNames === null || capText === null
    ? 'The fund-house cap is tested on the family only: this scope shows shares with no cap test.'
    : breachNames.length === 0 ? `No fund house is above the ${capText} cap.` : `Above the ${capText} cap: ${breachNames.join(', ')}.`;

  const excluded: AmcExcludedVM[] = amc.excluded.map((e) => ({
    key: `amc.excluded.${e.holdingId}`, holdingId: e.holdingId, label: held.has(e.holdingId) ? plainText(held.get(e.holdingId)!.instrumentName) : 'A mutual-fund holding',
    cmv: makeFigure(notes, unit, `amc.excluded.${e.holdingId}.cmv`, e.cmv, 'money', [notes.add('excluded-negative', 'Mutual-fund rows of negative value are left out of the book and of every share; they are listed below.')]),
    reason: plainText(e.reason),
  }));

  notes.add('book-def', 'Shares are of the mutual-fund book (mutual funds, index funds, ETFs and funds of funds), not of the total value.');
  const outside = amc.outsideBook;
  const outsideNotes = outside.holdings > 0 ? [notes.add('outside-book', 'PMS, AIF, SIF and shares are outside the book and outside the cap.')] : [];
  const outsideBook = { holdingCount: outside.holdings, cmv: makeFigure(notes, unit, 'amc.outside.cmv', outside.cmv, 'money', outsideNotes) };

  return {
    meta: { unit },
    cap: { tested, pct: amc.capPct, text: capText },
    book: makeFigure(notes, unit, 'amc.book.cmv', amc.book, 'money'),
    bookHoldings: amc.bookHoldings,
    rows, breachNames, capSentence, excluded, outsideBook,
    notes: notes.list(),
  };
}

/** "8 mutual-fund holdings in the book". */
export const amcBookSentence = (vm: AmcVM): string => `${plural(vm.bookHoldings, 'mutual-fund holding', 'mutual-fund holdings')} in the book`;
