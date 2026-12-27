// covers: E-114 U-46
// CR-0041: deck-commentary-books.test.ts without the page's cost ratios, benchmarks and fund managers: a file of its own, since the store
// reads them once a process. Other findings then reach the slide (no cost item takes a place), so other rules speak.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rebalancingDeck } from '../helpers/deck-books-run.ts';
import { observationFaults, page1Faults, variedBook, variedDeck, variedStore } from '../helpers/varied-books.ts';
import { pageCioRefs } from '../../app/src/ui/store.ts';

describe('the observations without the cost data', () => {
  test('the rebalancing deck, by default and with every tick', async () => {
    for (const toggles of [false, true]) {
      const f = observationFaults(await rebalancingDeck({ channel: 'release', toggles, blocks: false }));
      assert.ok(f.bullets > 0);
      assert.deepEqual(f.bad, []);
    }
    assert.equal(pageCioRefs().erTable, null, 'no cost data in this process');
  });
  test('forty books: every item on the slide is worded by a rule, and passes', async () => {
    for (let n = 61; n <= 100; n++) {
      const p = page1Faults(await variedStore(variedBook(n), false));
      assert.deepEqual([p.bad, p.unworded.map((i) => i.generated)], [[], []], `book ${n}`);
    }
  });
  test('the decks of four of them: nothing twice and no opposite advice', async () => {
    for (const n of [62, 68, 84, 98]) assert.deepEqual(observationFaults(await variedDeck(variedBook(n), false)).bad, [], `book ${n}`);
  });
});
