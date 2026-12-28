// covers: CR-0043
// D339 on a whole made-up book with bonds, beside the books of tests/acceptance/deck-commentary-books.test.ts.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observationFaults, page1Faults, spreadWithBonds, variedDeck, variedStore } from '../../helpers/varied-books.ts';

test('a spread-out book with bonds: "no single holding" prints while no company or issuer is a finding, and is gone where one is (D339)', async () => {
  const b = spreadWithBonds();
  assert.ok(b.book.book.filter((r) => r.product === 'NCD').length > 3);
  const NO_ONE = /^No single position can determine the portfolio's result\./, BIG = /is higher than any single position indicates\.|^(?:Issuer concentration|More than one issuer)/;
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
