// covers: E-114 U-46
// CR-0041: Portfolio Observations over a spread of synthetic books (tests/helpers/varied-books.ts), wider than the named decks: few and
// many holdings, with and without a risk profile and the MF Screener pack, and the rebalancing deck built first and after others. On the
// slide no bullet is the engine's own sentence, every sentence passes the commentary's word rules, nothing is said twice and no two
// sentences give opposite advice. The same without the cost data: deck-commentary-no-cost.test.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rebalancingDeck } from '../helpers/deck-books-run.ts';
import { observationFaults, page1Faults, spreadWithBonds, variedBook, variedDeck, variedStore } from '../helpers/varied-books.ts';

describe('the observations of a spread of synthetic books', () => {
  test('the rebalancing deck, the first deck of the process: with its cost data, by default and with every tick', async () => {
    for (const [toggles, slides] of [[false, 44], [true, 57]] as const) {
      const d = await rebalancingDeck({ channel: 'release', toggles });
      assert.equal(d.inv.slides.length, slides);
      const f = observationFaults(d);
      assert.ok(f.bullets >= 6, String(f.bullets));
      assert.deepEqual(f.bad, []);
    }
  });
  test('sixty books: every item on the slide is worded by a rule, and passes', async () => {
    const seen = new Set<string>();
    let items = 0;
    // book 62 once more without its bonds: with them their issuer is a company to look at (CR-0040), so no book of the spread has the
    // positive of the largest company
    const v62 = variedBook(62), noBonds = { ...v62, book: { ...v62.book, book: v62.book.book.filter((r) => r.product !== 'NCD') } };
    assert.equal(noBonds.book.book.length, v62.book.book.length - 3);
    for (const n of [...Array.from({ length: 58 }, (_x, i) => i + 1), 62, 116, 'noBonds' as const]) {
      const p = page1Faults(await variedStore(n === 'noBonds' ? noBonds : variedBook(n)));
      assert.deepEqual(p.bad, [], `book ${n}`);
      assert.deepEqual(p.unworded.map((i) => i.generated), [], `book ${n}: in the engine's words on the page`);
      items += p.items.length;
      for (const i of p.page) seen.add(`${i.testIds[0] ?? ''} ${i.kind}`);
    }
    assert.ok(items > 300, String(items));
    assert.ok(seen.has('CIO-B1 right') && seen.has('CIO-B1 attention') && seen.size >= 20, [...seen].sort().join(', '));
  });
  test('a spread-out book with bonds: "no single holding" prints while no company or issuer is a finding, and is gone where one is (D339)', async () => {
    const b = spreadWithBonds();
    assert.ok(b.book.book.filter((r) => r.product === 'NCD').length > 3);
    const NO_ONE = /^No single holding can decide the result\./, BIG = /is a larger bet than any one line shows\.|too much of the debt\./;
    const seen = { strength: 0, finding: 0 };
    // the profile's limits decide whether a company is a finding
    for (const profile of [undefined, 0, 1, 2, 3, 4]) {
      const p = page1Faults(await variedStore({ ...b, profile }));
      assert.deepEqual(p.bad, []);
      const strength = p.page.some((i) => NO_ONE.test(i.text)), finding = p.page.some((i) => BIG.test(i.text));
      assert.ok(strength !== finding, `profile ${profile}: ${p.page.map((i) => i.text.slice(0, 60)).join(' | ')}`);
      if (strength) seen.strength++; else seen.finding++;
    }
    assert.ok(seen.strength > 0 && seen.finding > 0, JSON.stringify(seen));
    const d = observationFaults(await variedDeck(b));
    assert.ok(d.bullets > 0);
    assert.deepEqual(d.bad, []);
  });
  test('the decks of ten of them: nothing twice, no opposite advice, no claim a slide contradicts, every limit the profile\'s', async () => {
    for (const n of [2, 6, 9, 22, 36, 42, 62, 67, 72, 108]) {
      const f = observationFaults(await variedDeck(variedBook(n)));
      assert.ok(f.bullets > 0, `book ${n}`);
      assert.deepEqual(f.bad, [], `book ${n}`);
    }
  });
});
