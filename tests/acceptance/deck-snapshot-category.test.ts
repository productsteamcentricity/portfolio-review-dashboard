// covers: AC-20 E-23
// CR-0061 (D480, D484): a book that breaks no limit of one fund house or one scheme, with equity above its range, cost above its ceiling,
// five funds of one category that hold the most money and two weak large-cap funds. With a transactions file the row on the funds of one
// category is among the six rows of the Review Snapshot: the seats go to the lead, the breaches of limits, the active fees, and then to
// that category, which holds a fifth of the equity fund money or more. An invented book (tests/helpers/argument-books.ts fiveMidCapBook).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, type BookDeck } from '../helpers/deck-books-run.ts';
import { fiveMidCapBook, withTransactions } from '../helpers/argument-books.ts';
import { designOf, readSnapshot, snapshotSlideFaults, stanceFaults } from '../helpers/snapshot-checks.ts';
import { argumentOf, truthFaults } from '../helpers/argument-checks.ts';
import { ctxOf, deckFigureFaults } from '../helpers/commentary-checks.ts';
import { leadFaults } from '../helpers/join-checks.ts';

const R = { channel: 'release' as const, profile: 1 };
const make = {
  // no transactions file: the base file's own return of each holding
  plain: () => deckOfBook(fiveMidCapBook(), R),
  // with one: the portfolio a little ahead of the same money in its benchmarks, and well ahead
  level: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), 0.6) }),
  ahead: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), 1.5) }),
  // and more than 1.00 a year behind them
  behind: () => deckOfBook(fiveMidCapBook(), { ...R, after: withTransactions(fiveMidCapBook(), -1.2) }),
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

  test('with a transactions file the row on the funds of one category is among the six: after the active fees and the two breaches', async () => {
    const d = await deck('level'), p = readSnapshot(d), r = p.rows.find((x) => JOB.test(x.headline))!;
    // the active fees open the slide, as they open the Observations; then the rows in the order of the Observations. The seats: the fees
    // (the lead), equity above its range and cost above its ceiling (the breaches), the category, and two of the other findings
    assert.deepEqual(kinds(d), ['OBS-FEES', 'CIO-A1', 'CIO-A3', 'CIO-A4', 'CIO-E2', 'CIO-H2C']);
    assert.ok(r, p.rows.map((x) => x.headline).join(' | '));
    assert.deepEqual([r.figure, r.caption], ['5', 'Mid Cap funds']);
    assert.match(r.text, /^The five Mid Cap funds hold \u20b9[\d.]+ Cr, [\d.]+% of the equity fund money; also /);
    assert.ok(p.rows.some((x) => /^More funds than separate ideas$/.test(x.headline)) && p.rows.some((x) => SMALL.test(x.headline)));
    // the slide is full: the active large caps and the funds behind have no row here
    assert.ok(p.rows.every((x) => !LARGE.test(x.headline) && !BEHIND.test(x.headline)), 'the rows without a seat');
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
