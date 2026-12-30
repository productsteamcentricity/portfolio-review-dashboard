// covers: AC-20 E-23
// CR-0061 (D480, D484): a book that breaks no limit of one fund house or one scheme, with equity above its range, cost above its ceiling,
// five funds of one category that hold the most money and two weak large-cap funds. With a transactions file the row on the funds of one
// category is among the six rows of the Review Snapshot: the seats go to the lead, the breaches of limits, the active fees, then to that
// category, which holds a fifth of the equity fund money or more, and to the active large caps (D489), before small holdings. An invented
// book (tests/helpers/argument-books.ts fiveMidCapBook).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Store } from '../../app/src/ui/store.ts';
import { addRowInput, worksheetVM } from '../../app/src/views/worksheet-vm.ts';
import { deckOfBook, topUp, type BookDeck } from '../helpers/deck-books-run.ts';
import { fiveMidCapBook, withTransactions } from '../helpers/argument-books.ts';
import { designOf, figureFaultsOf, readSnapshot, snapshotSlideFaults, stanceFaults, tagFaults } from '../helpers/snapshot-checks.ts';
import { argumentOf, truthFaults } from '../helpers/argument-checks.ts';
import { ctxOf, deckFigureFaults } from '../helpers/commentary-checks.ts';
import { leadFaults } from '../helpers/join-checks.ts';

const R = { channel: 'release' as const, profile: 1 };
/** CR-0064 (D475): a plan that sells every holding whole, for each client, and keeps the money as cash. */
const sellAll = (store: Store): void => {
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  if (vm.kind !== 'review') throw new Error('no review');
  for (const e of vm.entries) for (const c of e.clients) store.dispatch({ type: 'plan-row-add', row: addRowInput(e, c.client as string, 'Exit', null)! });
  store.dispatch({ type: 'plan-cash', on: true });
};
const make = {
  // no transactions file: the base file's own return of each holding
  plain: () => deckOfBook(fiveMidCapBook(), R),
  // with one: the portfolio a little ahead of the same money in its benchmarks, and well ahead
  level: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), 0.6) }),
  ahead: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), 1.5) }),
  // and more than 1.00 a year behind them
  behind: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), -1.2) }),
  // a little ahead, with a plan of one row: new money into one of the two large-cap funds
  levelPlan: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), 0.6), rebalance: topUp(fiveMidCapBook().book.find((b) => /^Axis Large Cap/.test(b.name))!.name, 0.2) }),
  // a little ahead, with a plan that leaves nothing invested
  sold: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), 0.6), rebalance: sellAll }),
} as const;
const kept = new Map<string, Promise<BookDeck>>();
const deck = (k: keyof typeof make): Promise<BookDeck> => { let d = kept.get(k); if (!d) kept.set(k, d = make[k]()); return d; };
const kinds = (d: BookDeck): string[] => designOf(d).rows.map((r) => r.kind);
const JOB = /^Several funds doing one job$/, SMALL = /^Small holdings/, BEHIND = /not kept up|funds? to look at/, LARGE = /^Active fees for index-like large caps$/;

describe('CR-0061 (D480, D484): the seats of the six rows on a book that breaks no limit of a house or a scheme', () => {
  test('the book, by hand: no scheme holds a tenth, no fund house a fifth, and the five Mid Cap funds hold the most money', () => {
    const book = fiveMidCapBook().book, all = book.reduce((t, b) => t + b.mv!, 0);
    const sum = (key: (b: (typeof book)[number]) => string): Map<string, number> => { const m = new Map<string, number>(); for (const b of book) m.set(key(b), (m.get(key(b)) ?? 0) + b.mv!); return m; };
    assert.ok(Math.max(...book.map((b) => b.mv!)) / all < 0.1, 'one scheme');
    assert.ok(Math.max(...sum((b) => b.amc).values()) / all < 0.2, 'one fund house');
    const cats = [...sum((b) => (b.asset === 'Equity' && !/index/i.test(b.cat) ? b.cat : ''))].filter(([c]) => c !== '').sort((a, b) => b[1] - a[1]);
    assert.equal(cats[0]![0], 'Mid Cap Fund');
    assert.equal(book.filter((b) => b.cat === 'Mid Cap Fund').length, 5);
    assert.ok(book.filter((b) => b.cat === 'Large Cap Fund').every((b) => Number((b.bmxirr! - b.xirr!).toFixed(2)) >= 0.1), 'both large caps are behind');
    assert.ok(book.filter((b) => b.asset === 'Equity').reduce((t, b) => t + b.mv!, 0) / all > 0.6, 'equity is above the range of the Balanced profile');
  });

  test('every deck here holds against the checks of its slides and of its observations; no row on a fund house or a scheme', async () => {
    for (const k of Object.keys(make) as Array<keyof typeof make>) {
      const d = await deck(k), p = readSnapshot(d);
      assert.deepEqual([...snapshotSlideFaults(d, p), ...deckFigureFaults(d).bad, ...truthFaults(argumentOf(d), ctxOf(d)), ...leadFaults(d).bad], [], k);
      assert.ok(kinds(d).every((x) => x !== 'CIO-B4' && x !== 'CIO-B5'), `${k}: ${kinds(d).join(' ')}`);
      assert.ok(kinds(d).includes('CIO-E2') && kinds(d).includes('CIO-H2C'), `${k}: equity above its range and cost above its ceiling`);
    }
  });

  test('with a transactions file the funds of one category and the active large caps are among the six: after the active fees and the two breaches', async () => {
    const d = await deck('level'), p = readSnapshot(d), r = p.rows.find((x) => JOB.test(x.headline))!;
    // the active fees open the slide, as they open the Observations; then the rows in the order of the Observations. The seats: the fees
    // (the lead), equity above its range and cost above its ceiling (the breaches), the category, the active large caps (D489) and the
    // first of the other findings
    assert.deepEqual(kinds(d), ['OBS-FEES', 'CIO-A1', 'CIO-A3', 'CIO-E2', 'CIO-H2C', 'SNAP-LARGE']);
    assert.ok(r, p.rows.map((x) => x.headline).join(' | '));
    assert.deepEqual([r.figure, r.caption], ['5', 'Mid Cap funds']);
    assert.match(r.text, /^The five Mid Cap funds hold \u20b9[\d.]+ Cr, [\d.]+% of the equity fund money; also /);
    assert.ok(p.rows.some((x) => /^More funds than separate ideas$/.test(x.headline)) && p.rows.some((x) => LARGE.test(x.headline)));
    // D489: the active large caps have their seat before small holdings; the slide is full, and small holdings and the funds behind have none
    assert.ok(p.rows.every((x) => !SMALL.test(x.headline) && !BEHIND.test(x.headline)), 'the rows without a seat');
    // both large caps are behind the same money in their benchmarks here
    const big = p.rows.find((x) => LARGE.test(x.headline))!;
    assert.deepEqual([big.figure, big.caption, big.head, big.tag], ['2 of 2', 'large cap funds behind', 'NEXT STEP', 'Compare them with an index fund']);
    assert.equal(p.rows.length, 6);
  });

  test('without the row on the active fees there is room for the active large caps: one fund of the two "is behind its benchmark"', async () => {
    const d = await deck('ahead'), p = readSnapshot(d);
    assert.deepEqual(kinds(d), ['CIO-A1', 'CIO-A3', 'CIO-A4', 'CIO-E2', 'CIO-H2C', 'SNAP-LARGE']);
    // D453: the two active Large Cap funds, by the book: one is still behind the same money in its benchmark, and it holds more than half
    const big = p.rows.find((x) => LARGE.test(x.headline))!, own = fiveMidCapBook().book.filter((b) => b.cat === 'Large Cap Fund'), late = own.filter((b) => Number((b.bmxirr! - 1.5 - b.xirr!).toFixed(2)) >= 0.1);
    assert.deepEqual([own.length, late.length, late[0]!.mv! * 2 > own.reduce((t, b) => t + b.mv!, 0)], [2, 1, true]);
    assert.deepEqual([big.figure, big.caption, big.head, big.tag], ['1 of 2', 'large cap funds behind', 'NEXT STEP', 'Compare them with an index fund']);
    // one fund "is behind its benchmark": "trails its benchmarks" is said of the portfolio's own return only, and the portfolio is ahead
    const m = /^One of the two active Large Cap funds is behind its benchmark on the client's own cash flows \(XIRR\)\. The two together hold \S([\d.]+) Cr\.$/.exec(big.text);
    assert.ok(m, big.text);
    assert.equal(m[1], (own.reduce((t, b) => t + b.mv!, 0) / 1e7).toFixed(2));
    // the checks of the figures read this row: a count that is not the funds behind of the funds held, or a value that is not theirs, is found
    const with1 = (o: Partial<typeof big>): typeof p => ({ ...p, rows: p.rows.map((x) => (x === big ? { ...x, ...o } : x)) });
    assert.ok(figureFaultsOf(with1({ figure: '2 of 2' }), d).length > 0, 'both said to be behind');
    assert.ok(figureFaultsOf(with1({ figure: '1 of 3' }), d).length > 0, 'three funds said');
    assert.ok(figureFaultsOf(with1({ text: big.text.replace(/[\d.]+ Cr\.$/, () => '0.47 Cr.') }), d).length > 0, 'another value');
    assert.ok(figureFaultsOf(with1({ text: big.text.replace(/^One of the two active Large Cap funds is behind its benchmark/, () => 'Both active Large Cap funds trail their benchmarks') }), d).length > 0, 'both said in words');
    assert.ok(figureFaultsOf(with1({ text: big.text.replace('The two together', () => 'The three together') }), d).length > 0, 'three funds said in words');
    assert.deepEqual(figureFaultsOf(p, d), []);
    assert.deepEqual(stanceFaults(p, d), []);
    const said = big.text.replace(' is behind its benchmark ', () => ' trails its benchmark ');
    assert.ok(said !== big.text && stanceFaults({ ...p, rows: p.rows.map((x) => (x === big ? { ...x, text: said } : x)) }, d).length > 0, 'the check reads "trails its benchmark" as the portfolio\'s own return');
  });

  test('without a transactions file the category opens the slide, as it opens the Observations, and small holdings keep their row', async () => {
    const d = await deck('plain'), p = readSnapshot(d);
    assert.deepEqual(kinds(d), ['CIO-A3', 'SNAP-FEES', 'CIO-A1', 'CIO-A4', 'CIO-E2', 'CIO-H2C']);
    assert.match(p.rows[0]!.headline, JOB);
    assert.ok(p.rows.some((x) => SMALL.test(x.headline)));
  });

  test('beside a plan the row on the active large caps says what the plan does with these funds, from the plan\'s own result', async () => {
    const d = await deck('levelPlan'), p = readSnapshot(d), big = p.rows.find((x) => LARGE.test(x.headline))!;
    // new money into one of the two: the plan takes nothing out of them, and that is no answer to the point
    assert.deepEqual([big.figure, big.head, big.tag], ['2 of 2', 'IN THE PLAN', 'Adds to one of the two funds']);
    assert.equal(designOf(d).rows.find((x) => x.kind === 'SNAP-LARGE')!.tag.acts, false);
    assert.deepEqual(tagFaults(p, d), []);
    // the check reads the tag against the plan: another tag is found
    assert.ok(tagFaults({ ...p, rows: p.rows.map((x) => (x === big ? { ...x, tag: 'Exits one of the two funds' } : x)) }, d).length > 0);
  });

  test('CR-0064 (D475): beside a plan that leaves nothing invested no step is advised: the rows, our view, the next steps and the Observations say what the plan does', async () => {
    const d = await deck('sold'), p = readSnapshot(d), g = designOf(d);
    // the same six rows as without the plan, each with the plan's one act
    assert.deepEqual(kinds(d), kinds(await deck('level')));
    for (const r of p.rows) assert.deepEqual([r.head, r.tag], ['IN THE PLAN', 'Exits every holding'], r.headline);
    assert.deepEqual(tagFaults(p, d), []);
    // the money the plan exits is the value of the portfolio, as the first card has it
    const worth = /now worth (\S+ Cr)\./.exec(p.cards[0]!.text)![1]!;
    assert.equal(g.view.reason, `The plan exits every holding, ${worth}: nothing stays invested.`);
    assert.equal(p.strip.next, 'Carry out the plan in steps, with tax and exit load in view. Nothing stays invested; the money is held as cash.');
    // the Observations: the paragraph on the plan names no finding as open, unmeasured or a next stage
    const plan = argumentOf(d).find((x) => /Nothing stays invested/.test(x.text))!;
    assert.ok(plan.text.endsWith(`the adviser's plan exits every holding. It moves ${worth}, 100.00% of the portfolio. Nothing stays invested; the money is held as cash.`), plan.text);
    assert.equal(argumentOf(d).filter((x) => /adviser's plan (?:is a first stage|addresses)|leaves open|not measured here|next stage of the review/.test(x.text)).length, 0);
    // the checks read both: a step advised on a row, and a paragraph that speaks of what stays open, are found
    assert.ok(tagFaults({ ...p, rows: p.rows.map((x, i) => (i === 5 ? { ...x, head: 'NEXT STEP', tag: 'Compare them with an index fund' } : x)) }, d).length > 0, 'a step on money that does not stay');
    assert.ok(truthFaults([{ ...plan, text: "The adviser's plan is a first stage. Its effect on six further findings is not measured here." }], ctxOf(d)).length > 0, 'findings left open');
    // and a deck whose plan leaves money invested says none of it
    const some = await deck('levelPlan');
    assert.doesNotMatch([...readSnapshot(some).rows.map((x) => x.tag), designOf(some).view.reason, readSnapshot(some).strip.next, ...argumentOf(some).map((x) => x.text)].join('\n'), /Exits every holding|exits every holding|[Nn]othing stays invested/);
  });

  test('D484: more than 1.00 a year behind the same money in its benchmarks is no index return: the fees were not earned back', async () => {
    const d = await deck('behind'), p = readSnapshot(d), r = p.rows[0]!;
    assert.equal(designOf(d).rows[0]!.kind, 'OBS-FEES');
    assert.equal(r.headline, 'Active fees, no better than the index');
    assert.match(r.text, / a year behind the same money placed in the benchmarks\./);
    assert.match(p.view.verdict, /, but its active fees have not been earned back\.$/);
    // a little ahead, the headline and our view say an index return
    const l = readSnapshot(await deck('level'));
    assert.equal(l.rows[0]!.headline, 'Active fees, index returns');
    assert.match(l.view.verdict, /, but active fees have added little or nothing to its return\.$/);
  });
});
