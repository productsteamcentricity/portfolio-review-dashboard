// covers: AC-20 E-114 U-46
// CR-0050: the Review Snapshot as the owner's designed slide, in every deck: our view, what is working, what needs attention with the
// plan's answer or the next step, and what the plan changes or where the portfolio stands. The checks are functions of
// tests/helpers/snapshot-checks.ts, over every synthetic book, Review Only and With Rebalancing; each is shown failing on a broken slide.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS, familyBook, largeBook, smallBook, type DeckBook } from '../fixtures/deck-books.ts';
import { trackerBook } from '../fixtures/tracker-book.ts';
import { hybridBook } from '../helpers/argument-books.ts';
import { consolidate, deckOfBook, exchange, exitWhole, keepOne, rebalancingDeck, topUp, type BookDeck } from '../helpers/deck-books-run.ts';
import { ctxOf, shapeText, slidesOf } from '../helpers/commentary-checks.ts';
import { adviserAfter, designOf, figureFaultsOf, readSnapshot, shapeFaults, snapshotSlideFaults, stripFaults, tagFaults, workingFaults, type Printed } from '../helpers/snapshot-checks.ts';
import { variedBook, variedDeck } from '../helpers/varied-books.ts';
import { rankOf } from '../../app/src/commentary/snapshot-design.ts';

const R = { channel: 'release' as const };
const once = <T>(f: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
const trackers = (): DeckBook => { const book = trackerBook(); return { id: 'trackers' as never, title: 'funds that track an index', holdings: book.length, members: 2, distributors: 1, book }; };
const plan = once(() => rebalancingDeck(R));
const large = once(() => deckOfBook(largeBook(), R));
const small = once(() => deckOfBook(smallBook(), R));
const kept = once(() => deckOfBook(familyBook(), { ...R, rebalance: keepOne }));
const merged = once(() => deckOfBook(largeBook(), { ...R, rebalance: consolidate(4) }));
const added = once(() => deckOfBook(largeBook(), { ...R, rebalance: topUp('Bajaj Finance Ltd.', 2) }));
const change = (p: Printed, f: (x: Printed) => void): Printed => { const x = structuredClone(p); f(x); return x; };

describe('the Review Snapshot of every synthetic book', () => {
  test('Review Only: the format, every figure what its parts give, no answer of a plan, the measures those of the other slides', async () => {
    for (const d of [await small(), await large(), await deckOfBook(familyBook(), R), await deckOfBook(trackers(), R)]) {
      const p = readSnapshot(d);
      assert.deepEqual(snapshotSlideFaults(d, p), [], d.book.id);
      assert.equal(p.cards.length, 4, d.book.id);
      assert.ok(designOf(d).cards.some((x) => x.id === 'mix'), d.book.id);
      assert.ok(p.rows.length >= 2 && p.rows.every((r) => r.head === 'NEXT STEP'), d.book.id);
      assert.equal(p.strip.head, 'WHERE THE PORTFOLIO STANDS');
      assert.match(p.strip.next, /^First, /);
    }
  });
  test('With Rebalancing: the changes of the plan on the slide; with a plan that moves no money, the portfolio as a whole', async () => {
    for (const make of [plan, added, merged, once(() => rebalancingDeck({ ...R, toggles: true })), once(() => deckOfBook(trackers(), { ...R, rebalance: topUp('Kotak Nifty PSU Bank ETF', 0.2) }))]) {
      const d = await make(), p = readSnapshot(d);
      assert.deepEqual(snapshotSlideFaults(d, p), [], d.book.id);
      assert.equal(p.strip.head, 'WHAT THE PLAN CHANGES');
      assert.ok(p.strip.measures.length >= 4 && p.strip.measures.every((m) => m.after !== null), d.book.id);
      assert.match(p.view.reason, /The plan (?:moves|adds) \u20b9/);
      assert.match(p.strip.next, /tax and exit load/);
      assert.equal(p.cards.length, 4, d.book.id);
    }
    // a holding made smaller is no answer to the number of holdings, on a real plan too
    for (const make of [plan, added]) for (const r of designOf(await make()).rows) if (['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4'].includes(r.kind) && r.tag.inPlan) assert.match(r.tag.text, /^Exits /);
    for (const b of DECK_BOOKS) {
      const d = b().id === 'family' ? await kept() : await deckOfBook(b(), { ...R, rebalance: keepOne }), p = readSnapshot(d);
      assert.ok(d.ofSlide.includes('C-27'));
      assert.deepEqual(snapshotSlideFaults(d, p), [], d.book.id);
      assert.ok(p.strip.head === 'WHERE THE PORTFOLIO STANDS' && p.rows.every((r) => r.head === 'NEXT STEP'), d.book.id);
    }
  });
  test('twelve books of the spread, with and without a profile and a Screener pack', async () => {
    const kinds = new Set<string>();
    for (const n of [0, 1, 2, 3, 5, 6, 9, 22, 36, 62, 67, 108]) {
      const d = await variedDeck(variedBook(n));
      assert.deepEqual(snapshotSlideFaults(d), [], `book ${n}`);
      for (const r of designOf(d).rows) kinds.add(r.kind);
    }
    assert.ok(kinds.size >= 12, [...kinds].join(', '));
  });
  test('the row of a class outside its range, by hand, on a real book', async () => {
    const d = await variedDeck(variedBook(22)), c = ctxOf(d), i = designOf(d).rows.findIndex((r) => r.kind === 'CIO-E2'), r = readSnapshot(d).rows[i]!;
    let equity = 0, all = 0;
    for (const h of c.facts.holdings) { const cr = (h.valueCr as { v: number }).v; all += cr; if (h.assetClass === 'Equity') equity += cr; }
    assert.deepEqual([r.figure, r.caption, r.headline], [`${((equity / all) * 100).toFixed(2)}%`, 'of the portfolio is equity', 'Equity below its range']);
    assert.deepEqual(snapshotSlideFaults(d), []);
  });
  test('a client\'s and an adviser\'s deck: the plan is the family\'s, so theirs is the portfolio as a whole', async () => {
    const keys = (await plan()).store.get().lookthrough.result!.scopes.map((s) => s.basis.key).filter((k) => k !== 'family');
    assert.ok(keys.some((k) => k.startsWith('client:')) && keys.some((k) => k.startsWith('advisor:')));
    for (const scope of keys) {
      const d = await rebalancingDeck({ ...R, scope }), p = readSnapshot(d);
      assert.deepEqual(snapshotSlideFaults(d, p), [], scope);
      assert.equal(p.strip.head, 'WHERE THE PORTFOLIO STANDS', scope);
    }
  });
});

describe('the small book, by hand from its three holdings', () => {
  test('its gain, its mix, its two fund houses and the scheme above the limit', async () => {
    const p = readSnapshot(await small());
    assert.deepEqual(p.cards[0], { figure: '25.00%', text: 'The gain on the money invested: \u20b912.00 L on \u20b948.00 L. The portfolio is now worth \u20b960.00 L.' });
    assert.equal(p.cards[1]!.figure, '70.00% / 30.00%');
    assert.match(p.cards[1]!.text, /^Equity and debt\. Growth leads/);
    const row = (h: string) => p.rows.find((r) => r.headline === h)!;
    assert.equal(row('Fund houses above the cap').figure, '80.00%');
    assert.match(row('Fund houses above the cap').text, /^Axis and SBI are each above the cap of 20% for one house\./);
    assert.equal(row('One scheme above the limit').figure, '40.00%');
    assert.match(row('One scheme above the limit').text, /^SBI Large Cap is \u20b924\.00 L, against a limit of 10%/);
    // D521: no card of this book gives the yield to maturity and the modified duration of its debt, so both stand at the head of the
    // strip, and the count of the funds follows them (the figures themselves are held by stripFaults, below)
    assert.ok(p.cards.every((c) => !/yield to maturity of the debt/.test(c.text)));
    assert.deepEqual(p.strip.measures.slice(0, 3).map((m) => m.label), ['Debt yield to maturity', 'Debt modified duration, years', 'Mutual funds']);
    assert.deepEqual(p.strip.measures[2], { label: 'Mutual funds', before: '4', after: null });
  });
});

describe('the order and the page', () => {
  test('the lead of the Observations opens the rows and our view, on one line; the others follow the order of the Observations', async () => {
    // by hand: the small book's largest scheme is four times its limit, its largest house under three; the plan's book has a house at more than twice
    assert.deepEqual([designOf(await small()).rows[0]!.kind, designOf(await plan()).rows[0]!.kind], ['CIO-B5', 'CIO-B4']);
    for (const d of [await small(), await large(), await plan()]) {
      assert.ok(!/\n/.test(slidesOf(d, 'C-07')[0]!.shapes.find((x) => x.name === 'C-07 view')!.text), `our view on two lines: ${d.book.id}`);
      // CR-0061: a row of the slide's own has its place in that order too (what the mix lacks stands where the mix stands)
      const g = designOf(d), ranks = g.rows.slice(1).map((r) => rankOf(r.kind));
      assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), d.book.id);
      // funds that repeat each other are said together, whichever of the kinds leads
      const said = /^CIO-A[123]$/.test(g.rows[0]!.kind) ? 'many of its funds hold the same shares' : g.rows[0]!.issue;
      assert.ok(readSnapshot(d).view.verdict.includes(said), `${d.book.id}: ${readSnapshot(d).view.verdict}`);
    }
  });
  test('native shapes with their own text, on one page that is full: fewer rows are taller, and nothing is cut', async () => {
    for (const d of [await small(), await large(), await plan()]) {
      const [s] = slidesOf(d, 'C-07'), own = s!.shapes.filter((x) => x.name.startsWith('C-07 '));
      assert.ok(own.every((x) => x.kind === 'shape') && s!.tables.length === 0 && s!.charts.length === 0);
      for (const re of [/^C-07 row \d+$/, /^C-07 card \d+$/]) {
        const boxes = own.filter((x) => re.test(x.name)), last = boxes.at(-1)!;
        assert.ok(Math.abs(boxes[0]!.y - 148.3) < 0.1 && Math.abs(last.y + last.h - 433.5) < 0.1, `${d.book.id} ${re}: ${boxes[0]!.y} to ${last.y + last.h}`);
      }
      // the second sentence is left out only where it has no room. CR-0061: on the large book, of six rows, the row on the two counts of
      // the look-through says whose they are and why they differ in two full lines, and its second sentence is left out. D484: the
      // category that holds the most money has a seat there (six Large Cap funds, nearly a third of the equity fund money), and its
      // first sentence names the six other categories held more than once: two full lines too. No other row leaves a sentence out
      const p = readSnapshot(d), g = designOf(d), long = ['CIO-A1', 'CIO-A3'];
      g.rows.forEach((r, i) => assert.equal(p.rows[i]!.text, d.book.id === 'large' && long.includes(r.kind) ? r.sentences[0] : r.sentences.join(' '), `${d.book.id} row ${i + 1}`));
      assert.ok(d.book.id !== 'large' || (g.rows.length === 6 && long.every((k, i) => g.rows[i]!.kind === k && g.rows[i]!.sentences.length === 2)));
      assert.equal(p.strip.next, g.strip.next);
    }
  });
});

describe('the checks fail on a broken slide', () => {
  test('a wrong headline figure, a wrong figure in a sentence, another row\'s headline and a wrong count', async () => {
    const d = await large(), c = ctxOf(d), p = readSnapshot(d), bad = (f: (x: Printed) => void): string[] => figureFaultsOf(change(p, f), d, c);
    assert.deepEqual(bad(() => {}), []);
    p.rows.forEach((_r, i) => assert.ok(bad((x) => { x.rows[i]!.figure = x.rows[i]!.figure.replace(/\d(?=\D*$)/, (n) => String((Number(n) + 3) % 10)); }).length > 0, `row ${i + 1}`));
    p.cards.forEach((_r, i) => assert.ok(bad((x) => { x.cards[i]!.figure = x.cards[i]!.figure.replace(/\d(?=\D*$)/, (n) => String((Number(n) + 3) % 10)); }).length > 0, `card ${i + 1}`));
    assert.ok(bad((x) => { x.rows[1]!.text = x.rows[1]!.text.replace(/\u20b9[\d.]+/, '\u20b999.99'); }).length > 0);
    assert.ok(bad((x) => { x.rows[0]!.headline = x.rows[1]!.headline; }).length > 0);
  });
  test('a wrong count in words: funds, companies, houses', async () => {
    const d = await large(), c = ctxOf(d), p = readSnapshot(d);
    let n = 0;
    p.rows.forEach((r, i) => { const w = /\b(two|three|four|five|six|seven|eight|nine) (?:funds|companies|houses|more)\b/i.exec(r.text); if (w) { n++; assert.ok(figureFaultsOf(change(p, (x) => { x.rows[i]!.text = r.text.replace(w[1]!, w[1]!.toLowerCase() === 'four' ? 'three' : 'four'); }), d, c).length > 0, r.text); } });
    assert.ok(n > 0);
  });
  test('each source has a check that refuses a figure of another thing: two shares of one card changed about', async () => {
    const d = await small(), p = readSnapshot(d);
    assert.ok(figureFaultsOf(change(p, (x) => { x.cards[0]!.text = x.cards[0]!.text.replace('\u20b912.00 L on \u20b948.00 L', '\u20b948.00 L on \u20b913.00 L'); }), d).length > 0);
  });
  test('CR-0058: a consolidation of the small book that raises its largest house and scheme: both rows say so first', async () => {
    const d = await deckOfBook(smallBook(), { channel: 'release', rebalance: consolidate(2) }), p = readSnapshot(d), tag = (h: string): string => p.rows.find((r) => r.headline === h)!.tag;
    assert.deepEqual(snapshotSlideFaults(d, p), []);
    assert.equal(tag('Fund houses above the cap'), 'Raises SBI from 40.00% to 70.00%; another house goes above the cap');
    assert.equal(tag('One scheme above the limit'), 'Raises it to 70.00% of the portfolio');
    for (const [h, was] of [['Fund houses above the cap', 'Another house goes above the cap: 20.00% to 30.00%'], ['One scheme above the limit', 'Raises it to 65.00% of the portfolio']] as const) assert.ok(snapshotSlideFaults(d, change(p, (x) => { x.rows.find((r) => r.headline === h)!.tag = was; })).length > 0, was);
    assert.ok(snapshotSlideFaults(d, change(p, (x) => { const r = x.rows.find((q) => q.headline === 'One scheme above the limit')!; r.head = 'NEXT STEP'; r.tag = 'Check its size again after the plan'; })).length > 0);
  });
  test('CR-0058: a share that rises only because money is taken out says so, and one house that rises beside one that stays is named', async () => {
    const d = await deckOfBook(smallBook(), { channel: 'release', rebalance: exitWhole('HSBC Corporate Bond Fund-Reg(G)') }), p = readSnapshot(d), at = (x: Printed): Printed['rows'][number] => x.rows.find((r) => r.headline === 'One scheme above the limit')!;
    assert.deepEqual(snapshotSlideFaults(d, p), []);
    assert.equal(at(p).tag, 'Raises it to 50.00% of what stays invested');
    for (const [head, tag] of [['NEXT STEP', 'Check its size again after the plan'], ['IN THE PLAN', 'Raises it to 50.00% of the portfolio']] as const) assert.ok(snapshotSlideFaults(d, change(p, (x) => { at(x).head = head; at(x).tag = tag; })).length > 0, tag);
    const h = await deckOfBook(hybridBook(), { channel: 'release', rebalance: exchange('Kotak Multi Asset Allocation Fund-Reg(G)', 'Axis Balanced Advantage Fund-Reg(G)') }), q = readSnapshot(h), house = (x: Printed): Printed['rows'][number] => x.rows.find((r) => r.headline === 'Fund houses above the cap')!;
    assert.deepEqual(snapshotSlideFaults(h, q), []);
    assert.match(house(q).tag, /^Raises Axis from \d\d\.\d\d% to \d\d\.\d\d%; both stay above the cap$/);
    assert.ok(snapshotSlideFaults(h, change(q, (x) => { house(x).tag = house(x).tag.replace('Axis', 'SBI'); })).length > 0);
  });
  test('"IN THE PLAN" where the plan does not do it: a plan that moves nothing, a deck with none, and a row the plan leaves alone', async () => {
    for (const d of [await kept(), await large()]) assert.ok(tagFaults(change(readSnapshot(d), (x) => { x.rows[0]!.head = 'IN THE PLAN'; x.rows[0]!.tag = 'Reduces this holding'; }), d).length > 0, d.book.id);
    const d = await added(), p = readSnapshot(d), i = p.rows.findIndex((r) => r.headline === 'More funds than separate ideas');
    assert.ok(i >= 0);
    assert.ok(tagFaults(change(p, (x) => { x.rows[i]!.head = 'IN THE PLAN'; x.rows[i]!.tag = 'Exits two of the four funds'; }), d).length > 0);
    assert.ok(tagFaults(change(p, (x) => { x.strip.head = 'WHERE THE PORTFOLIO STANDS'; }), d).length > 0);
    const m = await plan(), q = readSnapshot(m), k = q.rows.findIndex((r) => r.headline === 'Fund houses above the cap');
    assert.ok(k >= 0);
    assert.ok(tagFaults(change(q, (x) => { x.rows[k]!.head = 'IN THE PLAN'; x.rows[k]!.tag = 'Lowers the share of both houses'; }), m).length > 0);
    // every row the plan does not answer: a tag that says it does is refused, whatever its kind
    for (const [b, x] of [[d, p], [m, q]] as const) x.rows.forEach((r, j) => { if (r.head === 'NEXT STEP') for (const tag of ['Reduces this fund', 'Exits this fund in full', 'Exits both funds', 'Both come inside the cap: 30.00% to 19.00% and 25.00% to 18.00%', 'Lowers it to 1.00% of the portfolio', 'Brings it to 10.00% of the equity']) assert.ok(tagFaults(change(x, (y) => { y.rows[j]!.head = 'IN THE PLAN'; y.rows[j]!.tag = tag; }), b).length > 0, `${r.headline}: ${tag}`); });
  });
  test('CR-0058: the plan\'s answer on the houses and on one company: a wrong figure, a wrong count, and "add no more" beside a plan that adds', async () => {
    const d = await plan(), p = readSnapshot(d), at = (h: string): number => p.rows.findIndex((r) => r.headline === h), house = at('Fund houses above the cap'), one = at('One company in many places');
    assert.match(p.rows[house]!.tag, /^Both stay above the cap: [\d.]+% to [\d.]+% and [\d.]+% to [\d.]+%$/);
    assert.match(p.rows[one]!.tag, /^Raises it to [\d.]+% of the portfolio$/);
    assert.doesNotMatch(p.strip.next, /add no more/);
    const bad = (f: (x: Printed) => void): number => tagFaults(change(p, f), d).length;
    assert.equal(bad(() => {}), 0);
    const digit = (t: string): string => t.replace(/\d(?=%)/, (n) => String((Number(n) + 3) % 10));
    for (const i of [house, one]) assert.ok(bad((x) => { x.rows[i]!.tag = digit(x.rows[i]!.tag); }) > 0);
    assert.ok(bad((x) => { x.rows[house]!.tag = x.rows[house]!.tag.replace('Both stay', 'One stays'); }) > 0);
    assert.ok(bad((x) => { x.rows[one]!.head = 'NEXT STEP'; x.rows[one]!.tag = 'Add no more to this company'; }) > 0);
    assert.ok(bad((x) => { x.strip.next += ' Then add no more to a company.'; }) > 0);
    assert.ok(bad((x) => { x.rows[house]!.head = 'NEXT STEP'; x.rows[house]!.tag = 'Check the house shares after the plan'; }) > 0);
    // one house of the two comes inside, the other grows: said so, and no point the plan answers
    const m = await merged(), q = readSnapshot(m);
    assert.match(q.rows.find((r) => r.headline === 'Fund houses above the cap')!.tag, /^One stays above the cap: /);
    assert.match(q.strip.next, /what it leaves open: fund houses above the cap/);
  });
  test('CR-0058: with a profile, a class outside its range is a point and never under what is working', async () => {
    let advised = 0;
    for (const make of [() => deckOfBook(smallBook(), { ...R, profile: 1 }), () => deckOfBook(largeBook(), { ...R, profile: 1 }), () => rebalancingDeck({ ...R, profile: 1 })]) {
      const d = await make(), p = readSnapshot(d), c = ctxOf(d);
      assert.deepEqual(snapshotSlideFaults(d, p), [], d.book.id);
      assert.equal(p.cards.length, 4, d.book.id);
      const row = p.rows.find((r) => /(?:above|below) its range$/.test(r.headline))!;
      assert.ok(row, d.book.id);
      // the Observations give the same advice: new money where it is enough, else a shift in stages
      const own = slidesOf(d, 'C-44').map((s) => shapeText(s, 'C-44 text')).join('\n'), said = /We recommend (shifting within the portfolio in stages|closing the gap with new money first)/.exec(own)?.[1];
      if (row.head === 'NEXT STEP' && (said !== undefined || adviserAfter(d) === null)) { advised++; assert.equal(said, row.tag === 'Shift within the portfolio in stages' ? 'shifting within the portfolio in stages' : 'closing the gap with new money first', d.book.id); }
      assert.ok(workingFaults(change(p, (x) => { x.cards[1] = { figure: '80.00% / 20.00%', text: 'Equity and debt today. Equity is above its range.' }; }), c).length > 0);
      assert.ok(workingFaults(change(p, (x) => { x.cards[1] = { figure: '80.00% / 20.00%', text: 'Equity and debt. Growth leads, which suits money that can stay invested for five years or more.' }; }), c).length > 0);
    }
    assert.ok(advised > 0);
  });
  test('a seventh row, an empty card, a row with no figure, a tag of one word, "unknown" and a dash', async () => {
    const p = readSnapshot(await large()), bad = (f: (x: Printed) => void): number => shapeFaults(change(p, f)).length;
    assert.equal(bad(() => {}), 0);
    assert.ok(bad((x) => { x.rows.push({ ...x.rows[0]!, headline: 'A seventh row here' }); }) > 0);
    for (const f of [(x: Printed) => { x.cards[2]!.figure = ''; }, (x: Printed) => { x.cards[2]!.text = ''; }, (x: Printed) => { x.cards = []; }, (x: Printed) => { x.rows[2]!.figure = 'NA'; }, (x: Printed) => { x.rows[2]!.tag = 'Review'; },
      (x: Printed) => { x.cards[1]!.text += ' unknown is 3.00%.'; }, (x: Printed) => { x.view.reason += ' \u2014'; }, (x: Printed) => { x.rows[3]!.headline = x.rows[2]!.headline; }, (x: Printed) => { x.strip.measures[0]!.before = ''; }]) assert.ok(bad(f) > 0, String(f));
  });
  test('a measure of the strip that is not the deck\'s, now or after the plan', async () => {
    for (const d of [await plan(), await large()]) {
      const p = readSnapshot(d), c = ctxOf(d);
      p.strip.measures.forEach((m, i) => { for (const side of ['before', 'after'] as const) if (m[side] !== null) assert.ok(stripFaults(change(p, (x) => { x.strip.measures[i]![side] = m[side]!.replace(/\d(?=\D*$)/, (n) => String((Number(n) + 3) % 10)); }), d, c).length > 0, `${m.label} ${side}`); });
    }
  });
});

describe('a holding whose asset class the base file does not name', () => {
  test('is said as not classified, never as unknown', async () => {
    const b = smallBook(), row = b.book[0]!, book = { ...b, id: 'no-class' as never, holdings: b.holdings + 1, book: [...b.book, { ...row, asset: 'Curios' as never, product: 'Others' as never, name: 'Sample Coin Set', mv: 6e5, invested: 6e5 }] };
    const d: BookDeck = await deckOfBook(book, R), all = slidesOf(d, 'C-07')[0]!.shapes.map((x) => x.text).join('\n');
    assert.doesNotMatch(all, /\bunknown\b/i);
    assert.match(all, /not classified/i);
    assert.deepEqual(snapshotSlideFaults(d), []);
  });
});
