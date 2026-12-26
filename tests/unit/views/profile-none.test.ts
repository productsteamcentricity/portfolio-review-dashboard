// covers: CR-0037 U-17
// No risk profile chosen (the owner's brief: the analyst selects it; nothing assumes one). Over the synthetic books of
// tests/fixtures/deck-books.ts, through the real store: the state holds none, no text of the ten CIO pages, the glance, the SWOT, the
// Asset Allocation sentence or the default deck speaks of a profile, slide C-12 is unavailable with its reason even when ticked, and
// the workbook's Audit Log names none. One chosen: every one of them reads that one.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS } from '../../fixtures/deck-books.ts';
import { deckOfBook, storeOf } from '../../helpers/deck-books-run.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { cioRunOfState, cioStage2OfState, cioStage3OfState, deckInputsOf, ipsAuditOf } from '../../../app/src/ui/store.ts';
import { deckGlanceOf, deckPlanOf, R_C12_PROFILE } from '../../../app/src/views/deck-picker-vm.ts';
import { withoutProfile } from '../../../app/src/views/profile-choice.ts';

/** Every string of a page's data, ids and keys of objects left out. */
function texts(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) for (const y of x) texts(y, out);
  else if (x !== null && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) for (const [k, v] of Object.entries(x)) if (!/^(id|ids|findingIds|key|keys|fingerprint)$/.test(k)) texts(v, out);
  return out;
}
const SPEAKS = /profile|\b(?:aggressive|balanced|conservative|growth-oriented)\b/i;
const NOT_A_PROFILE = /\b(?:Conservative Hybrid|Balanced Advantage|Aggressive Hybrid|Balanced Hybrid)\b/gi;
/** A dash's reason on screen may say that none is chosen. */
const NONE_CHOSEN = /\bno (?:IPS )?profile (?:is )?chosen\b/gi;
const speaking = (xs: readonly string[]): string[] => xs.filter((t) => SPEAKS.test(t.replace(NOT_A_PROFILE, '').replace(NONE_CHOSEN, '')));

describe('no risk profile chosen', () => {
  for (const make of DECK_BOOKS) {
    const book = make();
    test(`${book.id}: no page, sentence or slide names one; C-12 is out with its reason`, async () => {
      const store = storeOf(book, nodeWiring());
      const s = store.get();
      assert.equal(s.ipsProfile, null);
      const run = cioRunOfState(s);
      assert.ok(run && 'run' in run);
      const s2 = cioStage2OfState(s);
      const s3 = cioStage3OfState(s);
      assert.ok(s2 && 'pages' in s2 && s3 && 'pages' in s3);
      const pages = [...texts(run.run.text), ...texts(s2.pages), ...texts(s3.pages)];
      assert.ok(pages.length > 100);
      assert.deepEqual(speaking(pages), []);
      const inp = deckInputsOf(s, 'compute')!;
      assert.deepEqual(speaking(texts(deckGlanceOf(inp, 'family', new Set())!.shown.sections)), []);
      const c12 = deckPlanOf(inp).manifest.slides.find((x) => x.id === 'C-12')!;
      assert.deepEqual([c12.dataPresent, c12.reason], [false, R_C12_PROFILE]);
      assert.deepEqual(ipsAuditOf(s), []);
      const deck = await deckOfBook(book, { channel: 'release' });
      assert.ok(!deck.slideIds.includes('C-12'));
      const printed = deck.inv.slides.flatMap((x) => [...x.shapes.map((o) => o.text), ...x.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))]);
      assert.deepEqual(speaking(printed), []);
    });
  }

  test('one chosen: the state, the IPS slide and the sentences read that one', () => {
    const store = storeOf(DECK_BOOKS[0]!(), nodeWiring());
    store.dispatch({ type: 'ips-profile', profile: 0 });
    const inp = deckInputsOf(store.get(), 'compute')!;
    assert.equal(deckPlanOf(inp).manifest.slides.find((x) => x.id === 'C-12')!.dataPresent, true);
    assert.match(deckGlanceOf(inp, 'family', new Set())!.shown.sections.asset[0]!, /reviewed against the Conservative risk profile/);
    // taken back: none again, and a value of the analyst's cannot be set without one
    store.dispatch({ type: 'ips-profile', profile: null });
    assert.equal(store.get().ipsProfile, null);
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 10, max: 30 } });
    assert.deepEqual(store.get().ipsAdjust.overrides.limits, {});
  });

  test('the words a stated limit loses without a profile', () => {
    assert.equal(withoutProfile('It is above the profile\'s 7.00% limit for one stock.'), 'It is above the 7.00% limit for one stock.');
    assert.equal(withoutProfile('One scheme carries 9.00% of the portfolio, where the profile allows 7.00% for one scheme.'), 'One scheme carries 9.00% of the portfolio, against a limit of 7.00% for one scheme.');
    assert.equal(withoutProfile('The limit for one sector is 7.00% of the equity, with no profile chosen, and 2 funds carry it.'), 'The limit for one sector is 7.00% of the equity, and 2 funds carry it.');
  });
});
