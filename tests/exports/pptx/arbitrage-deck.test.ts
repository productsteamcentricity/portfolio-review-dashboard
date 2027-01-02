// covers: CR-0076
// CR-0076 on whole decks, through the real store: an arbitrage fund beside equity and debt funds, and one alone (invented amounts, the
// committed reference data, so no figure is typed here). What several files say of the same line of cash is held together:
//   - the Review Snapshot's card on the market caps, whose sizes no longer add up to 100;
//   - the before-and-after tables of a plan, where the cash is no sector and no size and stands last;
//   - the IPS slide, whose caps are measured on the shares alone where its allocation rows count the fund as debt, and the debt slide;
//   - a scope without shares of its own has no equity slide, no equity to compare and no overlap, its IPS rows on the equity have no figure, and
//     the picker and the slide say why;
//   - "including the shares held by n hybrid funds" counts the funds whose shares are in the figure (the book worked by hand).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import { deckOfBook, move, type BookDeck } from '../../helpers/deck-books-run.ts';
import { R_C15_NONE, R_C17_ARBITRAGE, R_RB_C15 } from '../../../app/src/views/deck-picker-vm.ts';
import { OVERLAP_POST_ARBITRAGE } from '../../../app/src/views/rebalancing-after-screen.ts';
import { IPS_ARBITRAGE_PARTS } from '../../../app/src/views/ips-vm.ts';
import { splitHybrids } from '../../../app/src/commentary/net-equity.ts';
import { CIO_E1 } from '../../../app/src/insights/tests/cio-e1.ts';
import { cioRunOf, type CioInput } from '../../../app/src/views/cio-pages-vm.ts';
import { ARBITRAGE_WORLD, arbRow, arbRun, BOOK, BOOK_WITHOUT, SIERRA } from '../../helpers/arbitrage-world.ts';

const ARB = 'Axis Arbitrage Fund-Reg(G)', LARGE = 'Axis Large Cap Fund-Reg(G)', FLEXI = 'Axis Flexi Cap Fund-Reg(G)', DEBT = 'HSBC Corporate Bond Fund-Reg(G)';
const CASH = 'Cash & Equivalents';
const row = (name: string, crore: number, cat: string, asset: string, i: number): BookRow => ({
  client: 'Sample Member One', name, cat, asset, folio: `AD-${i}`, amc: name.split(' ')[0]!, product: 'Mutual Funds', dist: 'Centricity',
  units: 1000 + i, invested: crore * 8e6, mv: crore * 1e7, xirr: 9, bmxirr: 8.5, days: 760, purchase: [2024, 5, 13],
});
import { C15_IPS_BASE } from '../../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
const bookOf = (rows: BookRow[]): DeckBook => ({ id: 'small', title: 'a book with an arbitrage fund', holdings: rows.length, members: 1, distributors: 1, book: rows });
const arb = (i: number): BookRow => row(ARB, 2, 'Arbitrage Fund', 'Hybrid', i), debt = (i: number): BookRow => row(DEBT, 3, 'Corporate Bond Fund', 'Debt', i);
const beside = bookOf([row(LARGE, 3, 'Large Cap Fund', 'Equity', 1), row(FLEXI, 2, 'Flexi Cap Fund', 'Equity', 2), debt(3), arb(4)]);
const alone = bookOf([debt(1), arb(2)]);

const slidesOf = (d: BookDeck, id: string) => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
/** The first cell of every row, for each table of those slides; and every text of them. */
const firsts = (d: BookDeck, id: string): string[][] => slidesOf(d, id).flatMap((s) => s.tables.map((t) => t.rows.map((r) => r.cells[0]!.text)));
const texts = (d: BookDeck, id: string): string[] => slidesOf(d, id).flatMap((s) => [...s.shapes.map((x) => x.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))]);
const reason = (d: BookDeck, id: string): string | null => d.plan.manifest.slides.find((s) => s.id === id)!.reason;

describe('CR-0076: a deck with an arbitrage fund', () => {
  test('the Snapshot\'s card says what the rest of the hundred is; the tables of the plan keep the cash last', async () => {
    const d = await deckOfBook(beside, { toggles: true, channel: 'release', profile: 1, rebalance: move(FLEXI, 10000, [[DEBT, 10000]]) });
    const card = texts(d, 'C-07').find((t) => /cap share of the equity/.test(t))!;
    assert.match(card, /Large, mid and small cap share of the equity, beside \d+\.\d\d% in cash of arbitrage funds\. /);
    /* the IPS slide and the debt slide each say what they count of the fund */
    assert.ok(texts(d, 'C-12').some((x) => x.includes('Arbitrage funds counted as debt for these rows') && x.includes(IPS_ARBITRAGE_PARTS)));
    for (const id of ['C-16:current', 'C-16:post']) assert.ok(texts(d, id).some((x) => x.includes('The yield and duration count the cash of arbitrage funds; the rating and issuer percentages do not.')), `${id}: ${texts(d, id).join(' | ')}`);
    /* W-340: the analytics slide says on what its sectors stand beside the IPS table, and the foot keeps its last line */
    const foot = texts(d, 'C-15:current').find((x) => x.includes('and the cash of arbitrage funds'))!;
    assert.ok(foot.includes(`and the cash of arbitrage funds${C15_IPS_BASE}.`), foot);
    assert.match(foot, /The total number counts a stock once in each holding that owns it\./);
    const tables = firsts(d, 'C-29').filter((r) => r.includes(CASH));
    assert.ok(tables.length >= 2, 'the market caps and the sectors before and after');
    for (const rows of tables) assert.equal(rows.indexOf(CASH), rows.length - 1, rows.join(' | '));
  });

  test('W-340: a deck without the IPS table keeps the old words under its analytics slide', async () => {
    const d = await deckOfBook(beside, { channel: 'release' });
    assert.ok(!d.ofSlide.includes('C-12'));
    const foot = texts(d, 'C-15:current').find((x) => x.includes('and the cash of arbitrage funds'))!;
    assert.ok(foot.includes('and the cash of arbitrage funds. '), foot);
    assert.doesNotMatch(foot, /IPS table/);
  });

  test('no share of its own: no equity slide and no overlap, now and after the plan, each with its reason', async () => {
    const d = await deckOfBook(alone, { toggles: true, channel: 'release', profile: 1, rebalance: move(DEBT, 5000, [['Kotak Arbitrage Fund(G)', 10000]]) });
    for (const id of ['C-15:current', 'C-15:post', 'C-17:current', 'C-17:post']) assert.ok(!d.ofSlide.includes(id), id);
    assert.deepEqual(['C-15:current', 'C-15:post', 'C-17:post'].map((id) => reason(d, id)), [R_C15_NONE, R_RB_C15, OVERLAP_POST_ARBITRAGE.slice(0, -1)]);
    const ips = slidesOf(d, 'C-12').flatMap((s) => s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text)))), five = ips.filter((r) => r.some((t) => /^(?:Large Cap|Mid Cap|Small Cap|Single Sector exposure|Single Stock exposure)/.test(t)));
    assert.equal(five.length, 5, ips.map((r) => r.join(' | ')).join('\n'));
    for (const r of five) assert.ok(r.includes('NA') && !r.some((t) => /^[+-]?\d+\.\d\d%?$/.test(t)), r.join(' | '));
    assert.ok(texts(d, 'C-12').some((x) => x.includes(`${IPS_ARBITRAGE_PARTS} The only shares of the portfolio are those of arbitrage funds, which are counted as cash.`)), texts(d, 'C-12').join(' | '));
    assert.ok(slidesOf(d, 'C-29').length === 1 && !texts(d, 'C-29').some((x) => /equity part of the portfolio/.test(x)), 'the debt alone is compared');
    const two = await deckOfBook(bookOf([debt(1), arb(2), row('Kotak Arbitrage Fund(G)', 1, 'Arbitrage Fund', 'Hybrid', 3)]), { toggles: true, channel: 'release', profile: 1 });
    assert.equal(reason(two, 'C-17:current'), R_C17_ARBITRAGE);
  });

  test('the hybrid funds whose shares are counted: Hotel (1 Crore) and not Theta Arbitrage (2); an arbitrage fund that is not split counts as before', () => {
    const inside = (rows: Parameters<typeof arbRun>[0]) => {
      const r = arbRun(rows);
      const run = cioRunOf({
        review: { ...r.review, asOn: { kind: 'value', v: 20757, unit: 'date', prov: { sources: [], method: 'test' } } }, lookthrough: r.result, lookthroughError: null,
        scopeKey: 'family', performance: null, irrReturns: null, ipsProfile: null, readings: null, refs: { erTable: null, fundManagers: null, stocks: ARBITRAGE_WORLD.stocks },
      } as unknown as CioInput);
      assert.ok(run && 'run' in run);
      const e1 = CIO_E1.evaluate(run.facts);
      assert.ok(e1.kind === 'findings');
      return splitHybrids(e1.findings[0]!, run.facts);
    };
    assert.deepEqual(inside(BOOK), { n: 1, cr: 1 });
    assert.deepEqual(inside(BOOK_WITHOUT), { n: 1, cr: 1 });
    assert.deepEqual(inside([...BOOK.slice(0, 4), arbRow(SIERRA, 2)]), { n: 2, cr: 3 });
  });
});
