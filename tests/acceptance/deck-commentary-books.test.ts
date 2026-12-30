// covers: E-114 U-46
// CR-0041: Portfolio Observations over a spread of synthetic books (tests/helpers/varied-books.ts), wider than the named decks: few and
// many holdings, with and without a risk profile and the MF Screener pack, and the rebalancing deck built first and after others. On the
// slide no bullet is the engine's own sentence, every sentence passes the commentary's word rules, nothing is said twice and no two
// sentences give opposite advice. The same without the cost data: deck-commentary-no-cost.test.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rebalancingDeck } from '../helpers/deck-books-run.ts';
import { observationFaults, page1Faults, variedBook, variedDeck, variedStore } from '../helpers/varied-books.ts';

describe('the observations of a spread of synthetic books', () => {
  // CR-0050: the Review Snapshot (Proposed) is folded into the one Review Snapshot; CR-0047: C-46 and C-47 (two slides) are out of the default one
  // CR-0052: the analytics before and after the plan and Rebalance and Why are three more in each; C-46 has no slide
  // CR-0065: the market update's eight slides of the month stand on six: two fewer in each
  test('the rebalancing deck, the first deck of the process: with its cost data, by default and with every tick', async () => {
    for (const [toggles, slides] of [[false, 43], [true, 57]] as const) {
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
  test('the decks of ten of them: nothing twice, no opposite advice, no claim a slide contradicts, every limit the profile\'s', async () => {
    for (const n of [2, 6, 9, 22, 36, 42, 62, 67, 72, 108]) {
      const f = observationFaults(await variedDeck(variedBook(n)));
      assert.ok(f.bullets > 0, `book ${n}`);
      assert.deepEqual(f.bad, [], `book ${n}`);
    }
  });
});
