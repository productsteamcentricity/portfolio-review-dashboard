// covers: E-114 U-46
// CR-0057: the owner's five points in one deck. The Review Snapshot opens with the finding that opens the Portfolio Observations; a
// weighted figure is one figure on every slide; no slide advises against another or against the plan. Over the synthetic books, Review Only
// and With Rebalancing; each check is shown failing on a changed text.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { familyBook, largeBook, smallBook, type DeckBook } from '../fixtures/deck-books.ts';
import { trackerBook } from '../fixtures/tracker-book.ts';
import { growthBook } from '../helpers/argument-books.ts';
import { deckOfBook, keepOne, rebalancingDeck, topUp, type BookDeck } from '../helpers/deck-books-run.ts';
import { variedBook, variedDeck } from '../helpers/varied-books.ts';
import { acrossFaults, leadFaults, openingLine, sameFigureFaults, SHARPE } from '../helpers/join-checks.ts';
import { designOf, readSnapshot } from '../helpers/snapshot-checks.ts';
import { planOf } from '../helpers/commentary-checks.ts';
import { cioPage1VM } from '../../app/src/views/cio-pages-vm.ts';
import { deckInputsOf, type Store } from '../../app/src/ui/store.ts';

const R = { channel: 'release' as const };
const once = <T>(f: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
const trackers = (): DeckBook => { const book = trackerBook(); return { id: 'trackers' as never, title: 'funds that track an index', holdings: book.length, members: 2, distributors: 1, book }; };
const plan = once(() => rebalancingDeck(R));
const books: ReadonlyArray<() => Promise<BookDeck>> = [
  ...[smallBook, familyBook, largeBook, trackers, growthBook].map((b) => once(() => deckOfBook(b(), R))), plan,
  once(() => deckOfBook(familyBook(), { ...R, rebalance: keepOne })), once(() => deckOfBook(largeBook(), { ...R, rebalance: topUp('Bajaj Finance Ltd.', 2) })),
  ...[0, 1, 2, 3, 5, 9, 22, 36].map((n) => once(() => variedDeck(variedBook(n)))),
];

describe('one lead, one figure, one voice', () => {
  test('our view says the finding that opens the Observations, on every book', async () => {
    const seen = new Map<string, number>(), by = new Map<string, number>();
    for (const make of books) {
      const d = await make(), x = leadFaults(d);
      assert.deepEqual(x.bad, [], d.book.id);
      assert.notEqual(x.id, '', d.book.id);
      seen.set(x.id, (seen.get(x.id) ?? 0) + 1); by.set(x.by, (by.get(x.by) ?? 0) + 1);
    }
    assert.ok(seen.size >= 3 && (by.get('words') ?? 0) + (by.get('row') ?? 0) >= 8, JSON.stringify([...seen, ...by]));
  });
  test('the check fails on another lead', async () => {
    const d = await plan(), first = openingLine(d)!, now = readSnapshot(d).view.verdict;
    const other = first.id === 'OBS-FEES' ? 'OBS-SLEEVE' : 'OBS-FEES';
    assert.equal(leadFaults(d, now, { ...first, id: other }).bad.length, 1);
    assert.equal(leadFaults(d, 'The portfolio is in gain, but nothing leads it.').bad.length, 1);
  });
  test('a lead the analyst unticks opens neither slide', async () => {
    const was = openingLine(await books[1]!())!;
    const untick = (s: Store): void => {
      const cio = deckInputsOf(s.get(), 'compute')!.cio!, items = cioPage1VM(cio.run as never, cio.state)!.sections.flatMap((x) => x.items);
      const lead = items.find((i) => (i.kind === 'overall' ? ['no-cushion', 'shape'].includes(was.id) : i.testIds[0] === was.id))!;
      s.dispatch({ type: 'cio-tick', key: lead.key, on: false } as never);
    };
    const d = await deckOfBook(familyBook(), { ...R, after: untick } as never), now = openingLine(d)!;
    assert.notEqual(now.id, was.id);
    assert.deepEqual(leadFaults(d).bad, []);
  });
  test('the weighted Sharpe ratio is one figure under one name on the Snapshot and on Portfolio Analytics', async () => {
    let read = 0;
    for (const make of books) { const d = await make(), x = sameFigureFaults(d); assert.deepEqual(x.bad, [], d.book.id); read += x.read; }
    assert.ok(read >= 4, `${read} figures compared`);
    const d = await plan(), strip = readSnapshot(d).strip.measures;
    if (strip.some((x) => x.label === SHARPE)) assert.ok(sameFigureFaults(d, strip.map((x) => (x.label === SHARPE ? { ...x, before: '9.99' } : x))).bad.length > 0);
    assert.ok(sameFigureFaults(d, [{ label: 'Sharpe (weighted)', before: '1.00', after: null }]).bad.length > 0);
  });
  test('no sentence is against the plan or the figures of its deck, the analytics slides among them', async () => {
    for (const make of books) { const d = await make(); assert.deepEqual(acrossFaults(d), [], d.book.id); }
    const d = await plan(), exit = planOf(d).find((p) => p.at === 'C-27' && p.side === 'exit')!;
    assert.ok(acrossFaults(d, [{ at: 'C-55', text: `We recommend retaining ${exit.name}.` }]).length > 0, exit.name);
  });
  test('a figure left out is named with its reason, and one that is shown is not', async () => {
    for (const make of books) {
      const d = await make(), p = readSnapshot(d), g = designOf(d);
      if (g.leftOut === null) assert.doesNotMatch(p.footnote, /not shown/, d.book.id);
      else assert.match(p.footnote, /(?:is|are) not shown: /, d.book.id);
      for (const m of p.strip.measures) assert.ok(!(g.leftOut ?? '').replaceAll(' (weighted) of the funds', '').includes(m.label), `${d.book.id}: ${m.label}`);
    }
  });
  // W-153: 10 + 20 - 30 and 30 - 10 - 20 Lakh cancel: the total is 0, so nothing is a share of it
  const cancels = (lakh: readonly number[]) => once(() => deckOfBook({ ...smallBook(), id: 'cancels' as never, book: smallBook().book.map((r, i) => ({ ...r, mv: lakh[i]! * 1e5 })) }, R));
  const zero = [cancels([10, 20, -30, 0]), cancels([30, -10, -20, 0])];
  /** A share no portfolio has: a figure of four digits or more before "%", or in a column headed by it. */
  const absurd = (d: BookDeck, id: string): string[] => d.inv.slides.flatMap((s, i) => (d.ofSlide[i] === id ? s.shapes.flatMap((x) => x.text.split(/[\n\t]/)).filter((x) => /\d,\d{2,3},\d{3}(?:\.\d+)?(?:%|$)/.test(x)) : []));
  test('a portfolio whose total cancels to zero: no weighted figure, no share of it and no coverage on the Snapshot, with the reason; no Portfolio Analytics', async () => {
    for (const make of zero) {
      const d = await make(), p = readSnapshot(d);
      assert.deepEqual(absurd(d, 'C-07'), []);
      assert.deepEqual(p.strip.measures.filter((m) => /weighted/.test(m.label)), []);
      assert.doesNotMatch(p.footnote, /covering at least/);
      assert.match(p.footnote, /Weighted figures are not shown: the total market value is 0\.00, so each share of it is not applicable\./);
      assert.ok(!d.ofSlide.some((x) => x.startsWith('C-54')), 'no slide of shares of zero');
    }
    // the scope's own total, never the family's: a client of a positive value in a family of zero, and the other way round
    const two = (one: readonly number[], other: readonly number[]) => {
      const book = smallBook().book, rows = [...one.map((x, i) => ({ ...book[i]!, mv: x * 1e5 })), ...other.map((x, i) => ({ ...book[i]!, client: 'Sample Member Two', folio: `T-${i}`, mv: x * 1e5 }))];
      return (name: string) => deckOfBook({ ...smallBook(), id: 'cancels' as never, book: rows }, { ...R, after: (s: Store) => { const x = s.get().lookthrough.result!.scopes.map((q) => q.basis).find((q) => q.key.startsWith('client:') && q.label.includes(name))!; s.dispatch({ type: 'scope-picked', key: x.key }); } });
    };
    const kept = readSnapshot(await two([18, 12], [-10, -20])('One')), none = readSnapshot(await two([18, 12], [10, 20, -30])('Two'));
    assert.doesNotMatch(kept.footnote, /Weighted figures are not shown/); assert.match(kept.footnote, /covering at least/);
    assert.ok(kept.strip.measures.some((m) => /weighted/.test(m.label)));
    assert.equal(none.footnote.split('not shown').length, 2, none.footnote); assert.match(none.footnote, /Weighted figures are not shown: the total market value is 0\.00/);
    assert.deepEqual(none.strip.measures.filter((m) => /weighted/.test(m.label)), []);
    assert.match(readSnapshot(await books[0]!()).footnote, /covering at least 70\.00% of the portfolio/);
    const d = await zero[0]!(), bad = structuredClone(d.inv), at = d.ofSlide.indexOf('C-07');
    bad.slides[at]!.shapes.find((x) => /^C-07 card/.test(x.name))!.text = '5,40,43,19,55,28,44,60,000.00%\nEquity share of the value.';
    assert.equal(absurd({ ...d, inv: bad }, 'C-07').length, 1);
  });
});
