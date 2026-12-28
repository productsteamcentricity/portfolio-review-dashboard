// covers: E-114 U-46
// CR-0047: a deck that carries a plan. No sentence of it advises what the plan on the same deck does not do; every figure of the Review
// Snapshot, of its proposed form and of the Observations is checked line by line, at the family's, a client's and an adviser's scope;
// a fund's standing names what it is measured against. The books are synthetic.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buyListed, deckOfBook, exitWhole, keepOne, rebalancingDeck, topUp, type BookDeck } from '../helpers/deck-books-run.ts';
import { adviceFaults, advisingOf, afterOf, commentaryOf, ctxOf, deckFigureFaults, factsOfLine, figureFaults, internalWords, planFaults, planOf, proposedFaults, sameFundsFaults, shapeText, slidesOf, standingFaults } from '../helpers/commentary-checks.ts';
import { DECK_BOOKS, familyBook, largeBook, smallBook, type DeckBook } from '../fixtures/deck-books.ts';
import { deckInputsOf, type Store } from '../../app/src/ui/store.ts';
import { R_RB_C07 } from '../../app/src/views/deck-picker-vm.ts';
import { afterPlanScreenVM, comparedAfter, planOverlapChoice } from '../../app/src/views/rebalancing-after-screen.ts';
import { tickedFunds } from '../../app/src/engine/overlap.ts';
import { trackerBook } from '../fixtures/tracker-book.ts';

const RB = { channel: 'release' as const, toggles: true, rebalance: keepOne };
const trackers = (): DeckBook => { const book = trackerBook(); return { id: 'trackers' as never, title: 'funds that track an index', holdings: book.length, members: 2, distributors: 1, book }; };
/** A tick in the open picker, which has made the CIO pages' run. */
const pick = (s: Store, id: string, on: boolean): void => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id, on }); };
const once = <T>(f: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
const trackerDeck = once(() => deckOfBook(trackers(), RB));
const familyDeck = once(() => deckOfBook(familyBook(), RB));
const planDeck = once(() => rebalancingDeck({ channel: 'release', toggles: true }));
// decks as the page opens them, beside a plan
const DEFAULT = { channel: 'release' as const };
const companyDeck = once(() => deckOfBook(largeBook(), { ...DEFAULT, rebalance: topUp('Bajaj Finance Ltd.', 2) }));
const bankDeck = once(() => deckOfBook(trackers(), { ...DEFAULT, rebalance: topUp('Kotak Nifty PSU Bank ETF', 0.2) }));
const equityDeck = once(() => deckOfBook(trackers(), { ...DEFAULT, rebalance: topUp('Nippon India Multi Cap Fund(G)', 0.2) }));
const serviceDeck = once(() => deckOfBook(familyBook(), { ...DEFAULT, rebalance: buyListed('PMS_PERF', 3) }));
const exitDeck = once(() => deckOfBook(largeBook(), { ...DEFAULT, rebalance: exitWhole('HDFC Large Cap Fund(G)') }));
const defaultPlan = once(() => rebalancingDeck(DEFAULT));
const faults = (d: BookDeck, more: Array<{ at: string; text: string }> = []): string[] => planFaults(d, more);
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
  test('nor on the decks as the page opens them, each beside the least plan, a top-up and the family\'s plan', async () => {
    const least = await Promise.all([smallBook(), familyBook(), largeBook(), trackers()].map((b) => deckOfBook(b, { ...DEFAULT, rebalance: keepOne })));
    for (const d of [...least, await companyDeck(), await bankDeck(), await equityDeck(), await defaultPlan()]) {
      assert.ok(d.ofSlide.includes('C-27'), d.book.id);
      assert.deepEqual(faults(d), [], d.book.id);
    }
    // a house the plan leaves as it is: new money elsewhere takes nothing from it
    assert.ok(least.some((d) => commentaryOf(d).some((x) => x.at === 'C-11' && /New money placed with other houses would bring/.test(x.text))));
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
  test('a company the plan adds to: the finding, then what the plan does; the advice of the deck before fails the check', async () => {
    const d = await companyDeck(), own = lines(d, 'C-44').find((t) => t.startsWith('Bajaj Finance is a larger bet'))!;
    assert.match(own, /for one issuer\. The adviser's plan adds to it\. See /);
    for (const end of ['We would place the next maturity or purchase elsewhere.', 'We would count what the funds already hold before adding to the share.', 'We would not add to Bajaj Finance.'])
      assert.ok(faults(d, [{ at: 'C-44', text: `Bajaj Finance is a larger bet than any one line shows. ${end}` }]).length > 0, end);
  });
  test('a sector the plan adds to: the item ends at its finding; the advice of the deck before fails the check', async () => {
    const d = await bankDeck(), own = lines(d, 'C-44').find((t) => t.startsWith('Bank is above the limit for one sector'))!;
    assert.doesNotMatch(own, /We would|we would/);
    assert.ok(faults(d, [{ at: 'C-44', text: 'Bank is above the limit for one sector. We would steer new money to funds with less of it.' }]).some((f) => /adds to Bank/.test(f)));
  });
  test('an asset class the plan adds to: the item ends at its finding; the advice of the deck before fails the check', async () => {
    for (const d of [await bankDeck(), await equityDeck()]) {
      const own = lines(d, 'C-44').find((t) => t.startsWith('A fall in the market would find little to lean on'))!;
      assert.doesNotMatch(own, /We would|we would/);
      assert.ok(faults(d, [{ at: 'C-44', text: 'A fall in the market would find little to lean on. We would build a reserve in debt out of new money before adding any more equity.' }]).some((f) => /adds to equity/.test(f)));
    }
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
    for (const verb of ['switch out of', 'replace', 'sell']) {
      assert.equal(f([`We would ${verb} Sample One.`], [{ name: 'Sample One', side: 'keep' }]), 1, verb);
      assert.equal(f([`We would ${verb} Sample One.`], [{ name: 'Sample One', side: 'exit' }]), 0, verb);
    }
    assert.equal(f(['We would keep Sample One.'], [{ name: 'Sample One', side: 'exit' }]), 1);
    assert.equal(f(['We would keep Sample One.'], [{ name: 'Sample One', side: 'less' }]), 0);
    assert.equal(f(['We would not add to Sample One.'], [{ name: 'Sample One', side: 'more' }]), 1);
    assert.equal(f(['We would not add to Sample One.'], [{ name: 'Sample One', side: 'keep' }]), 0);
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
    assert.ok(t.some((x) => /^Aditya Birla Sun Life and 360 ONE are each above the 20% cap for one house\. The adviser's plan (?:exits|reduces) (?!and adds to both)[^.]+ and adds to [^.]+\./.test(x)), t.join('\n'));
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
  test('each statement is what the Performance slide prints, and no fund is ahead and behind on one basis; the headline of the deck before fails', async () => {
    const decks = [await trackerDeck(), await familyDeck(), await planDeck(), await defaultPlan(), ...await Promise.all(DECK_BOOKS.map((b) => deckOfBook(b(), DEFAULT))), await deckOfBook(trackers(), DEFAULT)];
    for (const d of decks) assert.deepEqual(standingFaults(commentaryOf(d), ctxOf(d)), [], d.book.id);
    const d = decks.at(-1)!, c = ctxOf(d), on = (...t: string[]): number => standingFaults(t.map((text) => ({ at: 'C-44', text })), c).length;
    assert.ok(on('No equity fund is clearly behind its benchmark.') > 0);
    assert.ok(on('HSBC Value is ahead of its benchmark.') > 0);
    assert.equal(on('HSBC Value is ahead of its benchmark over three and five years.'), 0);
    assert.ok(on('HSBC Value is ahead of its benchmark over three and five years.', 'HSBC Value has trailed its benchmark on more than one period. It is behind its benchmark by 1.00% a year over five years.') > 0);
    // the reviewer's pair: ahead over three and five years, and furthest behind since purchase
    const both = lines(d, 'C-07').find((x) => x.startsWith('Furthest behind'))!;
    assert.match(both, /On the return since purchase \(XIRR\), .*HSBC Value by /);
    assert.ok(standingFaults([{ at: 'C-07', text: both.replace('On the return since purchase (XIRR), ', '') }], c).length > 0);
    const rebal = await defaultPlan();
    assert.ok(standingFaults([{ at: 'C-44', text: 'No active equity fund that could be scored is behind its benchmark on two or more periods.' }], ctxOf(rebal)).length > 0, 'the slide prints one behind on two');
  });
  test('with index funds held the headline speaks of the active funds, and the share says it counts the index funds; without "active" it fails', async () => {
    const d = await deckOfBook(trackers(), DEFAULT), c = ctxOf(d), own = lines(d, 'C-44').find((t) => t.startsWith('No active equity fund'))!;
    assert.match(own, /^No active equity fund .*is behind its benchmark .*on two or more periods\. .*% of the equity fund money, index funds included\./);
    assert.deepEqual(standingFaults([{ at: 'C-44', text: own }], c), []);
    assert.ok(standingFaults([{ at: 'C-44', text: own.replace('No active', 'No') }], c).length > 0, 'the slide prints an index fund behind on two periods');
  });
});

describe('the Review Snapshot (Proposed)', () => {
  test('after the Review Snapshot, seven to eleven lines, titled, by default; every figure is its source\'s and the totals reconcile', async () => {
    const d = await rebalancingDeck({ channel: 'release' });
    const ids = d.slideIds;
    assert.equal(ids.indexOf('C-07:post'), ids.indexOf('C-07') + 1);
    const [s, ...more] = slidesOf(d, 'C-07:post');
    assert.ok(s && more.length === 0);
    assert.match(shapeText(s, 'chrome title'), /^Review Snapshot \(Proposed\)$/i);
    const own = lines(d, 'C-07:post');
    assert.ok(own.length >= 7 && own.length <= 11, own.join('\n'));
    const box = s.shapes.find((x) => x.name === 'C-07:post text')!;
    assert.ok(box.runs.every((r) => r.size! >= 12), String(Math.min(...box.runs.map((r) => r.size!))));
    const c = ctxOf(d);
    for (const l of own) assert.deepEqual(proposedFaults(l, d, c), [], l);
    assert.equal(own.at(-1), 'The plan is set out under Portfolio Actions.');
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
  test('and on a wrong count of houses above the cap, a wrong cap, a wrong duration and a slide that is not there', async () => {
    const d = await rebalancingDeck({ channel: 'release' }), c = ctxOf(d), own = lines(d, 'C-07:post');
    const line = (start: string): string => own.find((x) => x.startsWith(start))!, bad = (l: string, a: string | RegExp, b: string): void => { assert.notEqual(l.replace(a, b), l, l); assert.ok(proposedFaults(l.replace(a, b), d, c).length > 0, `${a} as ${b}: ${l}`); };
    const houses = line('Fund houses.');
    bad(houses, /; \w+ (?:is|are) above/, '; four are above');
    bad(houses, /against \w+ now/, 'against four now');
    bad(houses, 'cap of 20%', 'cap of 25%');
    const debt = line('Debt funds.'), years = [...debt.matchAll(/([\d.]+) years/g)].map((m) => m[1]!);
    assert.ok(years.length > 0, debt);
    for (const y of years) bad(debt, y, `${y.slice(0, -2)}${y.at(-1)}${y.at(-2)}` === y ? `${y.slice(0, -1)}${(Number(y.at(-1)) + 1) % 10}` : `${y.slice(0, -2)}${y.at(-1)}${y.at(-2)}`);
    // a figure that the slide prints, of another card
    const ytm = /([\d.]+)%/.exec(debt)?.[1];
    if (ytm) bad(debt, `${years[0]!} years`, `${ytm} years`);
    bad(line('The plan'), 'Portfolio Actions', 'Sample Slide');
  });
  test('the overlap now and after the plan is over the same funds, on the line and on the two matrices', async () => {
    const d = await companyDeck(), c = ctxOf(d), own = lines(d, 'C-07:post').find((t) => t.startsWith('Highest overlap.'))!;
    assert.match(own, / are the closest pair now, with [\d.]+% in common, and the plan does not change that\.$/, 'the plan buys shares of one company only');
    assert.deepEqual(proposedFaults(own, d, c), []);
    for (const x of [d, await planDeck(), await defaultPlan(), await bankDeck(), await equityDeck()]) assert.deepEqual(sameFundsFaults(x, ctxOf(x)), [], x.book.id);
    // a portfolio service on the matrix after the plan only
    const service = afterOf(d).postScope!.overlap.funds.find((f) => f.strategy === true)!, last = c.rows.filter((r) => r.slide === 'C-17:post' && /^\d+\. /.test(r.text)).at(-1)!;
    const wrong = { ...c, rows: [...c.rows, { ...last, text: last.text.replace(/^\d+\. [^|]+/, () => `99. ${service.label} `) }] };
    assert.ok(sameFundsFaults(d, wrong).length > 0);
  });
  test('and so is the screen\'s panel after the plan, whichever funds section 4 compares (D367)', async () => {
    const st = (await companyDeck()).store.get(), a = st.afterPlan!, before = a.curScope!.overlap;
    const key = (ix: number): string => before.funds.find((f) => f.index === ix)!.sourceKey, post = a.postScope!.overlap;
    const panel = (selected: number[] | null): string[] => {
      const vm = afterPlanScreenVM(a, st.review, { thresholdPct: 0, selected });
      assert.ok(vm.kind === 'after' && vm.overlap.vm);
      return vm.overlap.vm.matrix.fundIndexes.map((ix) => post.funds.find((f) => f.index === ix)!.sourceKey).sort();
    };
    const service = before.funds.find((f) => f.strategy === true)!.index, usual = tickedFunds(before, null);
    assert.ok(!usual.includes(service) && usual.length > 2);
    for (const choice of [null, [...usual, service], usual.slice(0, 2)]) assert.deepEqual(panel(choice), tickedFunds(before, choice).map(key).sort(), String(choice?.length));
    const none = afterPlanScreenVM(a, st.review, { thresholdPct: 0, selected: usual.slice(0, 1) });
    assert.ok(none.kind === 'after' && none.overlap.vm === null && /^Fewer than two of the funds compared/.test(none.overlap.why));
    // the ticks of a client's matrix are of that client's funds
    assert.deepEqual([planOverlapChoice('client:x', { thresholdPct: 5, selected: [1] }), planOverlapChoice('family', { thresholdPct: 5, selected: [1] })], [{ thresholdPct: 5, selected: null }, { thresholdPct: 5, selected: [1] }]);
  });
  test('a fund the plan buys joins the matrix after it when it is of a kind the current one compares', () => {
    const f = (index: number, sourceKey: string, more = {}): never => ({ index, sourceKey, ...more }) as never;
    const now = { funds: [f(0, 'a'), f(1, 'b'), f(2, 'pms', { strategy: true })] }, then = { funds: [f(0, 'b'), f(1, 'pms', { strategy: true }), f(2, 'new'), f(3, 'aif', { strategy: true })] };
    assert.deepEqual(comparedAfter(now, then, null), [0, 2]);
    assert.deepEqual(comparedAfter(now, then, [1, 2]), [0, 1, 2]);
    assert.deepEqual(comparedAfter({ funds: [f(0, 'a'), f(1, 'pms', { strategy: true })] }, then, null), [0, 1, 2, 3], 'one mutual fund: every fund, as now');
  });
  test('a portfolio service bought from the list has no asset class: "Not classified", as on the slides of the plan', async () => {
    const d = await serviceDeck(), c = ctxOf(d), own = lines(d, 'C-07:post').find((t) => t.startsWith('Asset allocation.'))!;
    assert.match(own, /Not classified (?:goes )?from 0\.00% to [\d.]+%/);
    assert.deepEqual(proposedFaults(own, d, c), []);
    assert.ok(proposedFaults(own.replace('Not classified', 'unknown'), d, c).length > 0);
  });
  test('no slide of a deck with a plan prints a word of the code', async () => {
    for (const d of [await serviceDeck(), await exitDeck(), await companyDeck(), await bankDeck(), await defaultPlan(), await planDeck(), await trackerDeck(), await familyDeck()]) assert.deepEqual(internalWords(d), [], d.book.id);
    const d = await serviceDeck(), s = d.inv.slides[d.ofSlide.indexOf('C-07:post')]!, x = s.shapes.find((q) => q.name === 'C-07:post text')!;
    const seeded = { ...d, inv: { ...d.inv, slides: d.inv.slides.map((q) => (q === s ? { ...s, shapes: s.shapes.map((y) => (y === x ? { ...x, text: x.text.replace('Not classified', 'unknown') } : y)) } : q)) } };
    assert.equal(internalWords(seeded as BookDeck).length, 1);
  });
  test('more funds than the matrix holds: one sold and the next one moving in is no fault; nor is a name the slide cuts', async () => {
    const d = await exitDeck(), c = ctxOf(d), names = (x: string): string[] => c.rows.filter((r) => r.slide === x && /^\d+\. /.test(r.text)).map((r) => r.text.split(' | ')[0]!.replace(/^\d+\. /, ''));
    const now = names('C-17:current'), after = names('C-17:post');
    assert.ok(now.length === 22 && after.length === 22 && after.some((n) => !now.includes(n)), 'the 23rd moves in');
    assert.deepEqual(sameFundsFaults(d, c), []);
    const own = lines(d, 'C-07:post').find((t) => t.startsWith('Highest overlap.'))!;
    assert.deepEqual(proposedFaults(own, d, c), []);
    // a name cut as the slide cuts it, on one of the two
    const cut = (x: string, n: string): typeof c => ({ ...c, rows: c.rows.map((r) => (r.slide === x && r.text.includes(`. ${n} | `) ? { ...r, text: r.text.replace(n, () => `${n.slice(0, 18).trimEnd()}...`) } : r)) });
    for (const x of ['C-17:current', 'C-17:post']) for (const n of ['Mirae Asset Large Cap Fund-Reg(G)', after[3]!]) { const z = cut(x, n); assert.notDeepEqual(z.rows, c.rows); assert.deepEqual([sameFundsFaults(d, z), proposedFaults(own, d, z)], [[], []], `${x} ${n}`); }
    // a fund too few, and a count that is not the funds compared
    const less = { ...c, rows: c.rows.filter((r) => !(r.slide === 'C-17:post' && r.text.startsWith('22. '))) };
    assert.ok(sameFundsFaults(d, less).length > 0);
    const count = { ...c, rows: c.rows.map((r) => (r.slide === 'C-17:post' ? { ...r, text: r.text.replace(/(Showing 22 of) \d+/, '$1 31') } : r)) };
    assert.ok(sameFundsFaults(d, count).length > 0);
  });
  test('not for a plan that only retains: nothing moves; the picker says why', async () => {
    const d = await deckOfBook(familyBook(), { ...DEFAULT, rebalance: keepOne });
    assert.ok(d.slideIds.includes('C-27') && !d.slideIds.includes('C-07:post'));
    const e = d.plan.picker.groups.flatMap((g) => g.entries).find((x) => x.id === 'C-07:post');
    assert.ok(!e || (e.state !== 'selectable' && e.reason === R_RB_C07), JSON.stringify(e));
  });
  test('absent in Review Only, and where it is unticked', async () => {
    assert.ok(!(await deckOfBook(familyBook(), { channel: 'release' })).slideIds.includes('C-07:post'));
    const w = await deckOfBook(familyBook(), { channel: 'release', rebalance: topUp('Mirae Asset Large Cap Fund-Reg(G)', 0.1), download: { kind: 'picked' }, after: (s) => pick(s, 'C-07:post', false) });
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
