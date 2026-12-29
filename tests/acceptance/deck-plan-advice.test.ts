// covers: E-114 U-46
// CR-0047: a deck that carries a plan. No sentence of it advises what the plan on the same deck does not do; every figure of the Review
// Snapshot and of the Observations is checked line by line, at the family's, a client's and an adviser's scope;
// a fund's standing names what it is measured against. The books are synthetic.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buyListed, deckOfBook, exitWhole, keepOne, rebalancingDeck, topUp, type BookDeck } from '../helpers/deck-books-run.ts';
import { adviceFaults, advisingOf, afterOf, commentaryOf, ctxOf, deckFigureFaults, factsOfLine, figureFaults, internalWords, isPart, planFaults, planOf, sameFundsFaults, shapeText, slidesOf, standingFaults } from '../helpers/commentary-checks.ts';
import { unconnected } from '../../app/src/commentary/argument.ts';
import { snapshotSlideFaults } from '../helpers/snapshot-checks.ts';
import { DECK_BOOKS, familyBook, largeBook, smallBook, type DeckBook } from '../fixtures/deck-books.ts';
import { deckInputsOf, type Store } from '../../app/src/ui/store.ts';
import { afterPlanScreenVM, comparedAfter, planOverlapChoice } from '../../app/src/views/rebalancing-after-screen.ts';
import { rebalancingAnalytics } from '../../app/src/views/rebalancing-analytics-vm.ts';
import { rebalancingAnalyticsRows } from '../../app/src/exports/xlsx/sheets/rebalancing-analytics.ts';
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
const lines = (d: BookDeck, id: string): string[] => slidesOf(d, id).flatMap((s) => shapeText(s, `${id} text`).split('\n')).filter((t) => t !== '' && !isPart(t));
/** The observation that begins so, whatever connective stands before it. */
const opening = (d: BookDeck, start: string): string => { const own = lines(d, 'C-44'), t = own.find((x) => unconnected(x).startsWith(start)); assert.ok(t, `nothing opens with "${start}": ${own.map((x) => x.slice(0, 80)).join(' | ')}`); return t; };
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
    const d = await companyDeck(), own = opening(d, 'Exposure to Bajaj Finance is higher than');
    assert.match(own, /for one issuer\. The adviser's plan adds to it\. Refer to /);
    for (const end of ['We would place the next maturity or purchase elsewhere.', 'We would count what the funds already hold before adding to the share.', 'We would not add to Bajaj Finance.', 'We recommend placing the next maturity or purchase elsewhere.', 'We recommend reviewing what the funds already hold before adding to the share.'])
      assert.ok(faults(d, [{ at: 'C-44', text: `Bajaj Finance is a larger bet than any one line shows. ${end}` }]).length > 0, end);
  });
  test('a sector the plan adds to: the item ends at its finding; the advice of the deck before fails the check', async () => {
    const d = await bankDeck(), own = opening(d, 'Bank exceeds the limit for one sector');
    assert.doesNotMatch(own, /We recommend/);
    assert.ok(faults(d, [{ at: 'C-44', text: 'Bank exceeds the limit for one sector. We recommend directing new investments to funds with a lower exposure to it.' }]).some((f) => /adds to Bank/.test(f)));
    assert.ok(faults(d, [{ at: 'C-44', text: 'Bank is above the limit for one sector. We would steer new money to funds with less of it.' }]).some((f) => /adds to Bank/.test(f)));
  });
  test('an asset class the plan adds to: the item ends at its finding; the advice of the deck before fails the check', async () => {
    for (const d of [await bankDeck(), await equityDeck()]) {
      const own = opening(d, 'Limited downside protection in the current portfolio.');
      assert.doesNotMatch(own, /We recommend/);
      assert.ok(faults(d, [{ at: 'C-44', text: 'Limited downside protection in the current portfolio. We recommend building a debt reserve from fresh inflows before making any further equity additions.' }]).some((f) => /adds to equity/.test(f)));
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
    // the owner's register (CR-0051)
    assert.equal(f(['Sample One exceeds the limit. We recommend making no further additions and reducing it in stages.', 'We recommend directing fresh inflows to Sample One first.']) >= 1, true);
    assert.equal(f(['We recommend directing fresh inflows to Sample One first.'], [{ name: 'Sample One', side: 'exit' }]), 1);
    assert.equal(f(['We recommend retaining Sample One.'], [{ name: 'Sample One', side: 'exit' }]), 1);
    assert.equal(f(['We recommend not adding to Sample One.'], [{ name: 'Sample One', side: 'more' }]), 1);
    assert.equal(f(['Sample House is above the cap. We recommend directing new investments to other AMCs and reducing this exposure in stages.'], [{ name: 'Sample One', side: 'more' }]) >= 1, true);
    const pair = 'Sample One and Sample Two have most of their holdings in common. We recommend retaining one fund from each close pair and exiting the other in a tax- and exit-load-efficient manner.';
    assert.equal(f([pair], [{ name: 'Sample One', side: 'exit' }, { name: 'Sample Two', side: 'keep' }]), 0);
    for (const side of ['keep', 'exit'] as const) assert.ok(f([pair], [{ name: 'Sample One', side }, { name: 'Sample Two', side }]) >= 1, side);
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
  test('the glance of C-13 says what the plan does with the houses above the cap; where the Observations of the deck say it, it is said there only (CR-0058; without them: tests/unit/commentary/plan.test.ts)', async () => {
    const PLAN = /The adviser's plan (?:exits|reduces) (?!and adds to both)[^.]+ and adds to [^.]+\./, glance = (d: BookDeck): string[] => advisingOf(d).filter((x) => x.at === 'C-13').map((x) => x.text);
    const both = await planDeck(), t = glance(both);
    assert.ok(t.length > 5);
    assert.ok(t.includes('Aditya Birla Sun Life and 360 ONE are each above the 20% cap for one house.'), t.join('\n'));
    assert.ok(lines(both, 'C-44').some((x) => PLAN.test(x)));
  });
});

test('every slide the Observations send the reader to is in the deck', async () => {
  const decks = [await trackerDeck(), await familyDeck(), await planDeck(), ...await Promise.all(DECK_BOOKS.map((b) => deckOfBook(b(), { channel: 'release' }))), await rebalancingDeck({ channel: 'release' })];
  let n = 0;
  for (const d of decks) {
    const titles = d.inv.slides.map((s) => s.shapes.find((x) => / title$/.test(x.name))?.text ?? '').map((x) => x.toUpperCase());
    for (const l of lines(d, 'C-44')) for (const name of / Refer to ([^.]+)\.$/.exec(l)?.[1]!.split(/, and |, /).flatMap((x) => (x === 'Fund Quality and Risk' ? [x] : x.split(' and '))) ?? []) {
      n++;
      assert.ok(titles.some((x) => x.startsWith(name.toUpperCase())), `${d.book.id}: Refer to ${name}`);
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

describe('every line of the Observations is found and its figures checked', () => {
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
        assert.deepEqual(snapshotSlideFaults(d), [], `${make.name} ${key}`);
        assert.ok(f.lines >= 3, `${key} ${f.lines}`);
        n += f.lines;
        moved += eachFigureMoved(d);
      }
    }
    assert.ok(n > 30 && moved > 60, `${n} ${moved}`);
  });
  test('and on the decks that carry a plan', async () => {
    for (const d of [await trackerDeck(), await familyDeck(), await planDeck()]) assert.deepEqual([...deckFigureFaults(d).bad, ...snapshotSlideFaults(d)], [], d.book.id);
  });
});

describe('a fund\'s standing names its basis', () => {
  test('no bare "peers" on the Observations', async () => {
    for (const d of [await trackerDeck(), await familyDeck(), await planDeck()]) {
      for (const t of lines(d, 'C-44')) assert.doesNotMatch(t, /(?:ahead of|behind) (?:its|their) peers|ahead of (?:them|theirs)\b/, t);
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
    // the Contributors and Laggards slide without its basis (CR-0058)
    for (const text of ['No line is behind its benchmark.', 'TOP 5 LAGGARDS (By Return Against Benchmark)', 'TOP 5 CONTRIBUTORS (By Weighted Contribution)']) assert.equal(standingFaults([], { ...c, rows: [...c.rows, { ...c.rows[0]!, slide: 'C-24', text }] }).length, 1, text);
    const rebal = await defaultPlan();
    assert.ok(standingFaults([{ at: 'C-44', text: 'No active equity fund that could be scored is behind its benchmark on two or more periods.' }], ctxOf(rebal)).length > 0, 'the slide prints one behind on two');
  });
  test('with index funds held the headline speaks of the active funds, and the share says it counts the index funds; without "active" it fails', async () => {
    const d = await deckOfBook(trackers(), DEFAULT), c = ctxOf(d), own = opening(d, 'No active equity fund');
    assert.match(own, /^No active equity fund .*is behind its benchmark .*on two or more periods\. .*% of the equity fund value, index funds included\./);
    assert.deepEqual(standingFaults([{ at: 'C-44', text: own }], c), []);
    assert.ok(standingFaults([{ at: 'C-44', text: own.replace('No active', 'No') }], c).length > 0, 'the slide prints an index fund behind on two periods');
  });
});

describe('the overlap after the plan', () => {
  test('the overlap now and after the plan is over the same funds, on the two matrices', async () => {
    const d = await companyDeck(), c = ctxOf(d);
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
  test('a portfolio service bought from the list has no asset class: no slide and no row of the analytics sheet prints the word of the code for it', async () => {
    for (const d of [await serviceDeck(), await exitDeck(), await companyDeck(), await bankDeck(), await defaultPlan(), await planDeck(), await trackerDeck(), await familyDeck()]) assert.deepEqual(internalWords(d), [], d.book.id);
    const d = await serviceDeck(), s = d.inv.slides[d.ofSlide.indexOf('C-55')]!, x = s.shapes.find((q) => q.kind === 'shape' && /Not classified goes from 0\.00% to/.test(q.text));
    assert.ok(x, 'Rebalance and Why names the class as the other slides of the plan do');
    const seeded = { ...d, inv: { ...d.inv, slides: d.inv.slides.map((q) => (q === s ? { ...s, shapes: s.shapes.map((y) => (y === x ? { ...x, text: x.text.replace('Not classified', 'unknown') } : y)) } : q)) } };
    assert.equal(internalWords(seeded as BookDeck).length, 1);
    const inp = deckInputsOf(d.store.get(), 'compute')!, sheet = JSON.stringify(rebalancingAnalyticsRows({ x: rebalancingAnalytics(inp, inp.scenario!.after!, inp.review.displayUnit)!, unit: inp.review.displayUnit, asOnText: null }));
    assert.ok(/Not classified: /.test(sheet) && !/unknown/i.test(sheet));
  });
  test('more funds than the matrix holds: one sold and the next one moving in is no fault; nor is a name the slide cuts', async () => {
    const d = await exitDeck(), c = ctxOf(d), names = (x: string): string[] => c.rows.filter((r) => r.slide === x && /^\d+\. /.test(r.text)).map((r) => r.text.split(' | ')[0]!.replace(/^\d+\. /, ''));
    const now = names('C-17:current'), after = names('C-17:post');
    assert.ok(now.length === 22 && after.length === 22 && after.some((n) => !now.includes(n)), 'the 23rd moves in');
    assert.deepEqual(sameFundsFaults(d, c), []);
    // a name cut as the slide cuts it, on one of the two
    const cut = (x: string, n: string): typeof c => ({ ...c, rows: c.rows.map((r) => (r.slide === x && r.text.includes(`. ${n} | `) ? { ...r, text: r.text.replace(n, () => `${n.slice(0, 18).trimEnd()}...`) } : r)) });
    for (const x of ['C-17:current', 'C-17:post']) for (const n of ['Mirae Asset Large Cap Fund-Reg(G)', after[3]!]) { const z = cut(x, n); assert.notDeepEqual(z.rows, c.rows); assert.deepEqual(sameFundsFaults(d, z), [], `${x} ${n}`); }
    // a fund too few, and a count that is not the funds compared
    const less = { ...c, rows: c.rows.filter((r) => !(r.slide === 'C-17:post' && r.text.startsWith('22. '))) };
    assert.ok(sameFundsFaults(d, less).length > 0);
    const count = { ...c, rows: c.rows.map((r) => (r.slide === 'C-17:post' ? { ...r, text: r.text.replace(/(Showing 22 of) \d+/, '$1 31') } : r)) };
    assert.ok(sameFundsFaults(d, count).length > 0);
  });
});

describe('C-47 to C-49 are ticked by the analyst', () => {
  const FOUR = ['C-47', 'C-48', 'C-49'];
  test('in no default deck of the four books, offered unticked, and in the deck once ticked', async () => {
    const seen = new Set<string>();
    const books: Array<[string, (o: object) => Promise<BookDeck>]> = [...DECK_BOOKS.map((b): [string, (o: object) => Promise<BookDeck>] => [b().id, (o) => deckOfBook(b(), { channel: 'release', ...o })]), ['rebalancing', (o) => rebalancingDeck({ channel: 'release', ...o })]];
    for (const [id, make] of books) {
      const d = await make({});
      assert.deepEqual(d.slideIds.filter((x) => FOUR.includes(x)), [], id);
      const all = d.plan.picker.groups.flatMap((g) => g.entries).filter((e) => FOUR.includes(e.id)), can = all.filter((e) => e.state === 'selectable');
      // CR-0052: without C-46 the small book of three holdings has nothing to report on any of the three, and the picker says so
      if (id === 'small') { assert.deepEqual(all.map((e) => [e.state, /^Nothing to report on this page/.test(e.reason ?? '')]), FOUR.map(() => ['unavailable', true]), id); continue; }
      assert.ok(can.length > 0 && can.every((e) => !e.selectedByDefault), id);
      const t = await make({ after: (s: Store) => { for (const e of can) pick(s, e.id, true); } });
      assert.deepEqual(t.slideIds.filter((x) => FOUR.includes(x)).sort(), can.map((e) => e.id).sort(), id);
      for (const e of can) seen.add(e.id);
    }
    assert.deepEqual([...seen].sort(), FOUR);
  });
});
