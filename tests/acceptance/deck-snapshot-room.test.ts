// covers: AC-20 E-23
// CR-0061, the review's delta, 2 to 5: what a row of the Review Snapshot may lose for room, and what stands under "What is working".
//   2. A row too high for its place loses one sentence at a time, from its end: a second class outside its range stays on the slide.
//   3. Where the large caps are named among the funds behind, the sentence before them counts the funds behind and no more: the large caps
//      then fit the slide also where a fund was bought in the last year.
//   4. D521: where debt is held and the figures exist, its yield to maturity and its modified duration are on the card on the debt, or,
//      where no card gives them, both at the head of the strip. Bonds held directly have neither figure.
//   5. Nothing under "What is working" lies outside its own limit: a modified duration beyond the profile's range is no card.
// Each rule on the PRINTED slide of a built deck, and each check shown failing on a broken slide. Books: one generated book of the spread
// (tests/helpers/varied-books.ts) and the second invented book of tests/helpers/argument-books.ts three ways; every amount and return is
// invented. The rule on a finding judged by itself is in deck-snapshot-breaches.test.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, type BookDeck } from '../helpers/deck-books-run.ts';
import { fiveMidCapBook, withBondFund, withYoungFund } from '../helpers/argument-books.ts';
import { variedBook, variedDeck } from '../helpers/varied-books.ts';
import { breachFaults, debtFigureFaults, designOf, droppedFaults, readSnapshot, snapshotSlideFaults, workingFaults, type Printed } from '../helpers/snapshot-checks.ts';
import { ctxOf } from '../helpers/commentary-checks.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';
import { deckLookthroughOf } from '../../app/src/views/deck-picker-vm.ts';

const R = { channel: 'release' as const };
const YOUNG = /^Union Large & Midcap/;
const make = {
  // a generated book: equity below its range and debt above it; the active large caps behind; bonds held directly, so no yield and no duration
  ranges: () => variedDeck(variedBook(7)),
  // the second invented book (five mid-cap funds, no limit of a house or a scheme broken) with one fund bought 200 days before the close
  young: () => deckOfBook(withYoungFund(fiveMidCapBook(), YOUNG, 200), R),
  // the same book as it is, under the Balanced profile, whose range for the modified duration it is outside
  balanced: () => deckOfBook(fiveMidCapBook(), { ...R, profile: 1 }),
  // and with a corporate bond fund beside it: equity above its range, debt below it, a fund that cannot be compared yet
  bonds: () => deckOfBook(withBondFund(withYoungFund(fiveMidCapBook(), YOUNG, 200), 95), { ...R, profile: 1 }),
} as const;
type Key = keyof typeof make;
const kept = new Map<Key, Promise<BookDeck>>();
const deck = (k: Key): Promise<BookDeck> => { let d = kept.get(k); if (!d) kept.set(k, d = make[k]()); return d; };
type Row = Printed['rows'][number];
const row = (p: Printed, h: RegExp): Row | undefined => p.rows.find((r) => h.test(r.headline));
/** The slide with one row changed: for the test of a check. */
const with1 = (p: Printed, r: Row, o: Partial<Row>): Printed => ({ ...p, rows: p.rows.map((x) => (x === r ? { ...x, ...o } : x)) });
const BEHIND = /^Active funds behind their benchmark since purchase$/;
const YIELD = 'Debt yield to maturity', DURATION = 'Debt modified duration, years';
const labels = (p: Printed): string[] => p.strip.measures.map((m) => m.label);
const cards = (p: Printed): string => p.cards.map((c) => c.text).join(' ');
/** The engine's own figures of the debt of the deck's scope. */
const debtOf = (d: BookDeck) => deckLookthroughOf(deckInputsOf(d.store.get(), 'compute')!, d.plan.scope.key)!.debt;

describe('CR-0061, the review\'s delta: what a row may lose for room, and what stands under what is working', () => {
  test('every deck here holds against all the checks of its slide', async () => {
    for (const k of Object.keys(make) as Key[]) { const d = await deck(k); assert.deepEqual(snapshotSlideFaults(d, readSnapshot(d)), [], k); }
  });

  test('2: a second class outside its range stays on the slide, and only a closing remark is lost for room', async () => {
    for (const [k, own, also] of [['ranges', 'Equity below its range', 'Debt is above the range as well.'], ['bonds', 'Equity above its range', 'Debt is below the range as well.']] as const) {
      const d = await deck(k), p = readSnapshot(d), g = designOf(d), i = g.rows.findIndex((x) => x.kind === 'CIO-E2'), r = p.rows[i]!;
      assert.equal(r.headline, own, k);
      assert.ok(r.text.endsWith(` ${also}`), `${k}: ${r.text}`);
      // the design has one sentence more, a remark, and the slide has no room for it
      assert.deepEqual(g.rows[i]!.sentences.slice(-2), [also, 'New money alone would not close it.'], k);
      assert.equal(p.rows.length, 6, k);
      assert.deepEqual(droppedFaults(p, d), [], k);
      // the check fails where the class is lost instead: on the sentences of the row, and on the finding that names two classes
      const lost = with1(p, r, { text: r.text.slice(0, -also.length - 1) });
      assert.ok(droppedFaults(lost, d).some((t) => t.endsWith(`loses a fact for room: "${also}"`)), k);
      assert.ok(breachFaults(lost, d).some((t) => /^above a stated limit and said in no row: CIO-E2 /.test(t)), k);
    }
  });

  test('3: the large caps are named among the funds behind, also where a fund bought in the last year cannot be compared', async () => {
    // by hand from the book: the active equity funds held a year or more, and those whose benchmark is ahead on their own cash flows
    const book = withYoungFund(fiveMidCapBook(), YOUNG, 200).book, active = book.filter((b) => b.asset === 'Equity' && !/index/i.test(b.cat)), read = active.filter((b) => b.days >= 365);
    const late = read.filter((b) => Number((b.bmxirr! - b.xirr!).toFixed(2)) >= 0.1);
    assert.deepEqual([active.length, read.length, late.length], [13, 12, 7]);
    assert.equal(late.filter((b) => b.cat === 'Large Cap Fund').length, 2);
    for (const k of ['young', 'bonds'] as const) {
      const d = await deck(k), p = readSnapshot(d), r = row(p, BEHIND)!;
      assert.equal(r.figure, '7 of 12', k);
      assert.match(r.text, /^Seven of the 12 active funds that can be compared, [\d.]+% of the equity fund money, trail their benchmarks since purchase \(XIRR\)\. Both Large Cap funds are among them\.$/, k);
      assert.deepEqual(droppedFaults(p, d), [], k);
      assert.ok(droppedFaults(with1(p, r, { text: r.text.replace(' Both Large Cap funds are among them.', '') }), d).some((t) => /loses a fact for room: "Both Large Cap funds are among them\."$/.test(t)), k);
    }
    // every fund held a year or more: the same words without "that can be compared"
    assert.match(row(readSnapshot(await deck('balanced')), BEHIND)!.text, /^Seven of the 13 active funds, [\d.]+% of the equity fund money, trail their benchmarks since purchase \(XIRR\)\. Both Large Cap funds are among them\.$/);
  });

  test('4, D521: the yield to maturity and the modified duration of the debt are on the card on the debt; bonds held directly have neither', async () => {
    // on the card on the debt (four other measures fill the strip of these books, so the two figures are not at the foot as well)
    for (const k of ['young', 'bonds'] as const) {
      const d = await deck(k), p = readSnapshot(d);
      assert.ok(debtOf(d).ytm.value.kind === 'value' && debtOf(d).modifiedDuration.value.kind === 'value', k);
      assert.match(cards(p), /The yield to maturity of the debt, with a modified duration of [\d.]+ years\./, k);
      assert.ok(!labels(p).includes(YIELD) && !labels(p).includes(DURATION), k);
      assert.deepEqual(debtFigureFaults(p, d), [], k);
      // the check fails where the card is gone and the strip has not taken the two figures
      assert.deepEqual(debtFigureFaults({ ...p, cards: p.cards.filter((c) => !/yield to maturity/.test(c.text)) }, d), ['the yield to maturity of the debt is on no card and not in the strip', 'the modified duration of the debt is on no card and not in the strip'], k);
    }
    // bonds held directly have neither figure: nothing is printed, and nothing is asked for
    const d = await deck('ranges'), p = readSnapshot(d);
    assert.ok(debtOf(d).ytm.value.kind === 'missing' && debtOf(d).modifiedDuration.value.kind === 'missing');
    assert.ok(!labels(p).includes(YIELD) && !labels(p).includes(DURATION));
    assert.doesNotMatch(cards(p), /yield to maturity|modified duration/);
    assert.deepEqual(debtFigureFaults(p, d), []);
  });

  test('5: nothing under "What is working" lies outside its own limit: a duration beyond the profile\'s range goes to the foot', async () => {
    const d = await deck('balanced'), p = readSnapshot(d), c = ctxOf(d);
    const rows = (c.facts.detail!.ips as unknown as { v: { rows: Array<{ key: string; actual: number | null; max: number; breach: boolean }> } }).v.rows, duration = rows.find((q) => q.key === 'modDur')!;
    assert.ok(duration.breach && duration.actual! > duration.max, `${duration.actual} against ${duration.max}`);
    assert.doesNotMatch(cards(p), /yield to maturity|modified duration/);
    assert.ok(labels(p).includes(YIELD) && labels(p).includes(DURATION), labels(p).join(' | '));
    assert.ok(Number(p.strip.measures.find((m) => m.label === DURATION)!.before) > duration.max, 'the figure at the foot is the one beyond the range');
    assert.deepEqual(workingFaults(p, c), []);
    assert.deepEqual(debtFigureFaults(p, d), []);
    // the check fails on the card as it was
    const card = { figure: '7.79%', text: `The yield to maturity of the debt, with a modified duration of ${duration.actual!.toFixed(2)} years. 93.31% of the credit held is high grade.` };
    assert.ok(workingFaults({ ...p, cards: [...p.cards.slice(0, 3), card] }, c).some((t) => /is under what is working/.test(t)));
    // the same book without a profile has no range for the duration: the card stands
    assert.match(cards(readSnapshot(await deck('young'))), /with a modified duration of [\d.]+ years\./);
  });
});
