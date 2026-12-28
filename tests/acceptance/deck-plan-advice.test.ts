// covers: E-114 U-46
// CR-0047: a deck that carries a plan. No sentence of it advises what the plan on the same deck does not do; every figure of the Review
// Snapshot, of its proposed form and of the Observations is checked line by line, at the family's, a client's and an adviser's scope;
// a fund's standing names what it is measured against. The books are synthetic.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, keepOne, rebalancingDeck, type BookDeck } from '../helpers/deck-books-run.ts';
import { adviceFaults, advisingOf, afterOf, commentaryOf, ctxOf, deckFigureFaults, factsOfLine, figureFaults, namesOf, planOf, proposedFaults, shapeText, slidesOf } from '../helpers/commentary-checks.ts';
import { DECK_BOOKS, familyBook, type DeckBook } from '../fixtures/deck-books.ts';
import { deckInputsOf, type Store } from '../../app/src/ui/store.ts';
import { trackerBook } from '../fixtures/tracker-book.ts';

const RB = { channel: 'release' as const, toggles: true, rebalance: keepOne };
const trackers = (): DeckBook => { const book = trackerBook(); return { id: 'trackers' as never, title: 'funds that track an index', holdings: book.length, members: 2, distributors: 1, book }; };
/** A tick in the open picker, which has made the CIO pages' run. */
const pick = (s: Store, id: string, on: boolean): void => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id, on }); };
const once = <T>(f: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
const trackerDeck = once(() => deckOfBook(trackers(), RB));
const familyDeck = once(() => deckOfBook(familyBook(), RB));
const planDeck = once(() => rebalancingDeck({ channel: 'release', toggles: true }));
const faults = (d: BookDeck, more: Array<{ at: string; text: string }> = []): string[] => { const n = namesOf(ctxOf(d)); return adviceFaults([...advisingOf(d), ...more], planOf(d), [...n.funds, ...n.houses], n.houseOf); };
const lines = (d: BookDeck, id: string): string[] => slidesOf(d, id).flatMap((s) => shapeText(s, `${id} text`).split('\n')).filter((t) => t !== '');
const PAIR = 'Several equity funds own much the same shares. Navi ELSS Tax Saver Nifty 50 Index and HDFC BSE 500 ETF, worth \u20b90.57 Cr together, share more than 50% of their holdings. We would keep one fund from each close pair, and let the other go as tax and exit load permit.';

describe('advice beside a plan on the same deck', () => {
  test('no sentence contradicts the plan: the AI Analyst\'s draft, and beside the adviser\'s plan', async () => {
    for (const d of [await trackerDeck(), await familyDeck(), await planDeck()]) {
      assert.ok(d.ofSlide.includes('C-40'), d.book.id);
      assert.ok(planOf(d).length > 0, d.book.id);
      assert.deepEqual(faults(d), [], d.book.id);
    }
    assert.ok(planOf(await planDeck()).some((p) => p.at === 'C-27' && p.side === 'exit'));
  });
  test('where the plan does otherwise the sentence says what it does', async () => {
    const all = [...lines(await trackerDeck(), 'C-44'), ...lines(await familyDeck(), 'C-44'), ...lines(await planDeck(), 'C-44')];
    assert.ok(all.some((t) => /The (?:AI Analyst's|adviser's) plan (?:keeps|exits|reduces|adds to)/.test(t)), all.join('\n'));
  });
  test('the check fails on the reviewer\'s case: one of a pair let go where the plan retains both', async () => {
    const d = await trackerDeck(), kept = planOf(d).filter((p) => p.at === 'C-40' && /^(?:Navi ELSS Tax Saver Nifty 50 Index|HDFC BSE 500 ETF)$/.test(p.name));
    assert.deepEqual(kept.map((p) => p.side), ['keep', 'keep']);
    assert.ok(faults(d, [{ at: 'C-44', text: PAIR }]).length > 0);
  });
  test('and on "put more into X" beside "stop adding to X", on adding to what a plan exits and on taking from what it keeps', () => {
    const at = (text: string) => ({ at: 'C-44', text }), names = ['Sample One', 'Sample Two', 'Sample House'], house = new Map([['Sample One', 'Sample House']]);
    const f = (texts: string[], plan: Parameters<typeof adviceFaults>[1] = []): number => adviceFaults(texts.map(at), plan, names, house).length;
    assert.equal(f(['Sample One is above the limit. We would stop adding to it.', 'We would put more into Sample One.']), 1);
    assert.equal(f(['Sample One is above the limit. We would stop adding to it.', 'We would put more money into Sample Two.']), 0);
    assert.equal(f(['We would put more into Sample One.'], [{ name: 'Sample One', side: 'exit' }]), 1);
    assert.equal(f(['We would put more into Sample One.'], [{ name: 'Sample One', side: 'keep' }]), 0);
    assert.equal(f(['Sample One is above the limit. We would stop adding to it.'], [{ name: 'Sample One', side: 'keep' }]), 1);
    assert.equal(f(['Sample House is above the cap. We would lower this one only where tax allows.'], [{ name: 'Sample One', side: 'less' }]), 0);
    assert.equal(f(['Sample House is above the cap. We would lower this one only where tax allows.'], [{ name: 'Sample One', side: 'more' }]), 1);
    const one = 'Sample One and Sample Two share most of their holdings. We would keep one fund from each close pair, and let the other go.';
    assert.equal(f([one], [{ name: 'Sample One', side: 'exit' }, { name: 'Sample Two', side: 'keep' }]), 0);
    for (const side of ['keep', 'exit'] as const) assert.equal(f([one], [{ name: 'Sample One', side }, { name: 'Sample Two', side }]), 1, side);
  });
});

/** Each share, amount and gap of the Observations in turn is made another figure, in the text and in what the rule kept: the check fails each time. */
function eachFigureMoved(d: BookDeck): number {
  const c = ctxOf(d);
  let n = 0;
  for (const l of lines(d, 'C-44')) {
    const facts = factsOfLine(d, l)!;
    for (const f of new Set(facts.filter((x) => /\d\.\d\d|\d bps/.test(x.text) && x.source !== 'limit').map((x) => x.text))) {
      const other = f.replace(/\d/, (x) => String((Number(x) % 9) + 1)), to = (x: string): string => x.replaceAll(f, () => other);
      assert.ok(figureFaults(to(l), facts.map((x) => ({ ...x, text: to(x.text) })), c).length > 0, `${f} as ${other}: ${l}`);
      n++;
    }
  }
  return n;
}

describe('advice on fund houses beside a plan that buys their funds', () => {
  test('the check fails on the three sentences of the deck before: new money for other houses while the plan buys a fund of one named', async () => {
    const d = await planDeck();
    assert.ok(planOf(d).some((p) => p.at === 'C-27' && p.side === 'more' && /^360 ONE/.test(p.name)));
    for (const [at, text] of [
      ['C-44', 'Two fund houses hold most of the fund money between them. Aditya Birla Sun Life and 360 ONE are each above the cap of 20% for one house. We would direct new money to other houses.'],
      ['C-11', 'Aditya Birla Sun Life and 360 ONE are each above the cap. New money placed with other houses would spread it.'],
      ['C-13', 'Trimming Aditya Birla Sun Life and 360 ONE back toward the 20% cap and redeploying into other quality houses already held (Sample) would reduce house-level concentration.'],
    ] as const) assert.ok(faults(d, [{ at, text }]).some((f) => /360 ONE/.test(f) && f.includes(at)), at);
    assert.deepEqual(faults(d), []);
  });
  test('and where the fund is new to the book; a house the text does not name, and a plan that adds to none of them, pass', () => {
    const text = [{ at: 'C-11', text: 'Sample House is above the cap. New money placed with other houses would help.' }], names = ['Sample One', 'Sample House', 'Third House'], houseOf = new Map([['Sample One', 'Sample House'], ['Sample Nine', 'Third House']]);
    const n = (p: Parameters<typeof adviceFaults>[1][number]): number => adviceFaults(text, [p], names, houseOf).length;
    assert.equal(n({ name: 'Sample New', at: 'C-27', side: 'more', house: 'Sample House' }), 1);
    assert.equal(n({ name: 'Sample One', at: 'C-27', side: 'more' }), 1);
    assert.equal(n({ name: 'Sample New', at: 'C-27', side: 'more', house: 'Third House' }), 0);
    assert.equal(n({ name: 'Sample One', at: 'C-27', side: 'less' }), 0);
  });
  test('the glance of C-13 says what the plan does with the houses above the cap', async () => {
    const t = advisingOf(await planDeck()).filter((x) => x.at === 'C-13').map((x) => x.text);
    assert.ok(t.length > 5);
    assert.ok(t.some((x) => /^Aditya Birla Sun Life and 360 ONE are each above the 20% cap for one house\. The adviser's plan reduces and adds to both\./.test(x)), t.join('\n'));
  });
});

test('every slide the Observations send the reader to is in the deck', async () => {
  const decks = [await trackerDeck(), await familyDeck(), await planDeck(), ...await Promise.all(DECK_BOOKS.map((b) => deckOfBook(b(), { channel: 'release' }))), await rebalancingDeck({ channel: 'release' })];
  let n = 0;
  for (const d of decks) {
    const titles = d.inv.slides.map((s) => s.shapes.find((x) => / title$/.test(x.name))?.text ?? '').map((x) => x.toUpperCase());
    for (const l of lines(d, 'C-44')) for (const name of / See ([^.]+)\.$/.exec(l)?.[1]!.split(/, and |, /).flatMap((x) => (x === 'Fund Quality and Risk' ? [x] : x.split(' and '))) ?? []) {
      n++;
      assert.ok(titles.some((x) => x.startsWith(name.toUpperCase())), `${d.book.id}: See ${name}`);
    }
  }
  assert.ok(n > 30, String(n));
});

test('C-40: the page of the funds to be rebalanced is not left half empty', async () => {
  let n = 0;
  for (const d of [await trackerDeck(), await familyDeck(), await planDeck()]) for (const s of slidesOf(d, 'C-40')) {
    const t = s.tables.find((x) => x.rows[0]!.cells[0]!.text === 'Fund to be rebalanced');
    if (!t) continue;
    n++;
    const shape = s.shapes.find((x) => x.name === 'C-40 table')!;
    assert.ok(shape.y + shape.h > 288 && shape.y + shape.h < 496, `${d.book.id}: ends at ${(shape.y + shape.h) / 72} in`);
  }
  assert.ok(n >= 3, String(n));
});

describe('every line of the Snapshots and the Observations is found and its figures checked', () => {
  test('on the family\'s, each client\'s and each adviser\'s deck', async () => {
    let n = 0, moved = 0;
    const base = { channel: 'release' as const, profile: 2 };
    for (const make of [familyBook, trackers]) {
      const first = await deckOfBook(make(), base);
      const keys = first.store.get().lookthrough.result!.scopes.map((s) => s.basis.key);
      assert.ok(keys.length >= 3, keys.join());
      for (const key of keys) {
        const d = key === 'family' ? first : await deckOfBook(make(), { ...base, scope: key });
        const f = deckFigureFaults(d);
        assert.deepEqual(f.bad, [], `${make.name} ${key}`);
        assert.ok(f.lines['C-07'] >= 5 && f.lines['C-44'] >= 3, `${key} ${JSON.stringify(f.lines)}`);
        n += f.lines['C-44'];
        moved += eachFigureMoved(d);
      }
    }
    assert.ok(n > 30 && moved > 60, `${n} ${moved}`);
  });
  test('and on the decks that carry a plan', async () => {
    for (const d of [await trackerDeck(), await familyDeck(), await planDeck()]) assert.deepEqual(deckFigureFaults(d).bad, [], d.book.id);
  });
});

describe('a fund\'s standing names its basis', () => {
  test('no bare "peers" on the Observations, and the Snapshot\'s funds furthest behind are on the return since purchase', async () => {
    for (const d of [await trackerDeck(), await familyDeck(), await planDeck()]) {
      for (const t of lines(d, 'C-44')) assert.doesNotMatch(t, /(?:ahead of|behind) (?:its|their) peers|ahead of (?:them|theirs)\b/, t);
      for (const t of lines(d, 'C-07').filter((x) => x.startsWith('Furthest behind'))) assert.match(t, /since purchase \(XIRR\)|over (?:one|three|five) years?/, t);
    }
  });
});

describe('the Review Snapshot (Proposed)', () => {
  test('after the Review Snapshot, seven to ten lines, titled, by default; every figure is its source\'s and the totals reconcile', async () => {
    const d = await rebalancingDeck({ channel: 'release' });
    const ids = d.slideIds;
    assert.equal(ids.indexOf('C-07:post'), ids.indexOf('C-07') + 1);
    const [s, ...more] = slidesOf(d, 'C-07:post');
    assert.ok(s && more.length === 0);
    assert.match(shapeText(s, 'chrome title'), /^Review Snapshot \(Proposed\)$/i);
    const own = lines(d, 'C-07:post');
    assert.ok(own.length >= 7 && own.length <= 10, own.join('\n'));
    const box = s.shapes.find((x) => x.name === 'C-07:post text')!;
    assert.ok(box.runs.every((r) => r.size! >= 12), String(Math.min(...box.runs.map((r) => r.size!))));
    const c = ctxOf(d);
    for (const l of own) assert.deepEqual(proposedFaults(l, d, c), [], l);
    // the value now, plus the plan's new money, is the value after it
    const t = afterOf(d).outcome.totals;
    assert.equal(t.portfolio + t.freshMoney - Math.max(0, t.unallocated), t.portfolioAfter);
  });
  test('the check fails on a wrong total, a swapped pair and a wrong share after the plan', async () => {
    const d = await rebalancingDeck({ channel: 'release' }), c = ctxOf(d), own = lines(d, 'C-07:post');
    const line = (start: string): string => own.find((x) => x.startsWith(start))!;
    const swap = (l: string): string => { const m = /from ([\d.]+%) to ([\d.]+%)/.exec(l)!; return l.replace(m[0], `from ${m[2]} to ${m[1]}`); };
    for (const start of ['Asset allocation.', 'Market caps.']) assert.ok(proposedFaults(swap(line(start)), d, c).length > 0, start);
    const value = line('Value.'), after = /and (\u20b9[\d,.]+ (?:Cr|L)) after/.exec(value)![1]!;
    assert.ok(proposedFaults(value.replace(after, after.replace(/\d(?= )/, (x) => String((Number(x) + 5) % 10))), d, c).length > 0);
  });
  test('absent in Review Only, and where it is unticked', async () => {
    assert.ok(!(await deckOfBook(familyBook(), { channel: 'release' })).slideIds.includes('C-07:post'));
    const w = await deckOfBook(familyBook(), { channel: 'release', rebalance: keepOne, download: { kind: 'picked' }, after: (s) => pick(s, 'C-07:post', false) });
    assert.ok(w.slideIds.includes('C-27') && !w.slideIds.includes('C-07:post'));
  });
});

describe('C-46 to C-49 are ticked by the analyst', () => {
  const FOUR = ['C-46', 'C-47', 'C-48', 'C-49'];
  test('in no default deck of the four books, offered unticked, and in the deck once ticked', async () => {
    const seen = new Set<string>();
    const books: Array<[string, (o: object) => Promise<BookDeck>]> = [...DECK_BOOKS.map((b): [string, (o: object) => Promise<BookDeck>] => [b().id, (o) => deckOfBook(b(), { channel: 'release', ...o })]), ['rebalancing', (o) => rebalancingDeck({ channel: 'release', ...o })]];
    for (const [id, make] of books) {
      const d = await make({});
      assert.deepEqual(d.slideIds.filter((x) => FOUR.includes(x)), [], id);
      const can = d.plan.picker.groups.flatMap((g) => g.entries).filter((e) => FOUR.includes(e.id) && e.state === 'selectable');
      assert.ok(can.length > 0 && can.every((e) => !e.selectedByDefault), id);
      const t = await make({ after: (s: Store) => { for (const e of can) pick(s, e.id, true); } });
      assert.deepEqual(t.slideIds.filter((x) => FOUR.includes(x)).sort(), can.map((e) => e.id).sort(), id);
      for (const e of can) seen.add(e.id);
    }
    assert.deepEqual([...seen].sort(), FOUR);
  });
});
