// covers: CR-0076 E-34 E-36 E-39 E-81 E-82 E-134 U-24 D-029
// W-340 (CR-0088): with arbitrage funds the Nifty 500 card speaks of the shares held, which are many.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardsOnShares } from '../../../app/src/views/shares-held.ts';
import { DIV_09_BANK_BOOK } from '../../../app/src/observations/rules/div-09.ts';

test('the shares held "are held"', () => {
  const card = { text: DIV_09_BANK_BOOK.replace('{book_index_overlap}', () => '67.62%'), pointers: [] };
  const out = cardsOnShares({ shown: [card], suppressed: [], qualifiers: [], swot: [], narrative: { slide: [], overflow: [] } } as never);
  assert.equal((out.shown[0] as { text: string }).text, 'By weight, 67.62% of the shares held are held exactly as the Nifty 500 holds it.');
});
