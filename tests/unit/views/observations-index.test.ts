// covers: U-22 E-121 E-131 Q-30 M5b I-45
// Section 3 evaluates DIV-08 and DIV-09 (W-60 item 4): each scope's index comparison is built from the SAME scope's included
// holdings and equity look-through (indexResultsOf), and the adapter refuses another scope's result. Synthetic family:
//   Romeo Value Fund (Value / Contra, client A, 1 Cr), Papa Flexi Cap (Flexi Cap, client B, 2 Cr), and a liquid fund (client C,
//   no equity look-through). One adviser, North, holds all three. Proxy of the Nifty 500 (synthetic): Romeo Own Company 57.874,
//   HDFC Bank 7.126, Infosys 30. Romeo: active share 35.00 (fires DIV-08, see div-08.test.ts); Papa: 72.87 (silent).
// Known answers: the family's, client A's and the adviser's DIV-08 cards are the same text (the fund's own record against the
// proxy); client B has none (silent); client C has no equity fund: DIV-08 and DIV-09 not evaluated, naming it. DIV-09: no
// sleeve of two funds, so silent wherever a sleeve has a figure.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { present } from '../../../app/src/engine/value.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { chooseProxy, INDEX_NAMES, indexResultsOf, proxyHoldingsOf, type IndexProxy } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { observationInputOf, SCOPES_DIFFER } from '../../../app/src/observations/adapter.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { shippedRules } from '../../../app/src/observations/rules/index.ts';
import { compositionFor, indexStateOf, type IndexState, INDEX_NOT_PASSED, NO_INDEX_PROXIES, observationsVM } from '../../../app/src/views/observations-vm.ts';
import { pageIndexProxies } from '../../../app/src/data/index-proxy-sources.ts';
import { ALPHA_NOT_TESTED, CATEGORY_INDEX_DEFAULT, PROXY_DEFAULT } from '../../../app/src/observations/rules/div-08.ts';
import type { Composition } from '../../../app/src/observations/compose.ts';

const CR = 1e7;
const A = 'Sample Client A';
const B = 'Sample Client B';
const C = 'Sample Client C';
const BOOK = [
  bookRow({ name: 'Romeo Value Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'Sample House', cat: 'Value / Contra Fund', folio: 'X1', mv: 1 * CR }),
  bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', client: B, dist: 'North', amc: 'Sample House', cat: 'Flexi Cap Fund', folio: 'X2', mv: 2 * CR }),
  bookRow({ name: 'Sample Liquid Fund-Reg(G)', asset: 'Debt', client: C, dist: 'North', amc: 'Sample House', cat: 'Liquid', folio: 'X3', mv: 1 * CR }),
];
const REVIEW = reviewOf(BOOK);
const LT = lookthroughForReview(REVIEW, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const AS_OF = '2026-10-31';
const day = present(20757, 'date', { sources: ['VINTAGE'], method: 'test' });
const PROXIES: IndexProxy[] = INDEX_NAMES.map((index) => (index !== 'Nifty 500'
  ? { index, choice: chooseProxy(index, []), holdings: null, asOn: day, footnote: `${index}: not available: no proxy fund` }
  : {
    index, choice: { kind: 'proxy', index, fundKey: 'Test Nifty 500 Index Fund-Reg(G)', aumCr: 10, candidates: 2, ruleVersion: 1 },
    holdings: proxyHoldingsOf({ mcap: { 'Large Cap': 100 }, stocks: [['Romeo Own Company Ltd.', 57.874, 'Large Cap'], ['HDFC Bank Ltd.', 7.126, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap']] }, WORLD.stocks),
    asOn: day, footnote: 'Nifty 500: proxied by Test Nifty 500 Index Fund-Reg(G)',
  }));
const IX = indexStateOf(PROXIES, REVIEW.holdings);
const keyOf = (label: string | null) => (label === null ? 'family' : LT.scopes.find((s) => s.basis.label === label)!.basis.key);
// `ix` 'page' = the proxies above; null = none passed (compositionFor gets undefined)
const run = (label: string | null, ix: IndexState | null | 'page' = 'page'): Composition =>
  compositionFor({ result: LT, error: null }, keyOf(label), 'RO', AS_OF, undefined, ix === 'page' ? IX : ix ?? undefined).composition;
const cardsOf = (c: Composition, id: string) => c.shown.filter((x) => x.observation.ruleId === id).map((x) => x.text!.full);
const outcome = (c: Composition, id: string) => c.notFired.find((r) => r.ruleId === id)?.kind ?? 'fired';

describe('section 3 feeds DIV-08 and DIV-09 from each scope\'s own look-through', () => {
  test('the family, client A and the adviser North show the same DIV-08 card for Romeo; client B none', () => {
    const fam = cardsOf(run(null), 'DIV-08');
    assert.equal(fam.length, 1);
    assert.match(fam[0]!, /^Romeo Value Fund-Reg\(G\) holds about 65\.00% of its portfolio in line with the Nifty 500/);
    assert.deepEqual(cardsOf(run(A), 'DIV-08'), fam);
    assert.deepEqual(cardsOf(run('North'), 'DIV-08'), fam);
    assert.deepEqual(cardsOf(run(B), 'DIV-08'), []);
    assert.equal(outcome(run(B), 'DIV-08'), 'silent');
  });

  test('a scope with no equity fund (client C): DIV-08 and DIV-09 not evaluated, naming it (the bank\'s "a missing core metric")', () => {
    const c = run(C);
    for (const id of ['DIV-08', 'DIV-09']) {
      const r = c.notFired.find((x) => x.ruleId === id)!;
      assert.ok(r.kind === 'not-evaluated' && /no (equity fund|category sleeve) of the scope has a company list to compare/.test(r.missing[0]!.reason), JSON.stringify(r));
    }
  });

  test('DIV-09: no sleeve pools two funds here, so it is NOT EVALUATED (W-60b B2: silent only when every sleeve was tested)', () => {
    const r = run(null).notFired.find((x) => x.ruleId === 'DIV-09')!;
    assert.ok(r.kind === 'not-evaluated' && /no category sleeve of two or more active funds in the scope/.test(r.missing[0]!.reason), JSON.stringify(r));
  });

  // W-60b H1: Papa (Flexi Cap, judged, 72.87: silent) and Quebec (Large Cap: its index, the Nifty 100, has no proxy here). The silent
  // line says it tested 1 of 2 active equity funds, names Quebec with the reason, and says the large-cap alpha clause was not tested.
  test('W-60b H1: a silent DIV-08 line says what it did not test, never a bare "silent"', () => {
    const rv = reviewOf([
      bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'Sample House', cat: 'Flexi Cap Fund', folio: 'Y1', mv: 1 * CR }),
      bookRow({ name: 'Quebec Large Cap Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'Sample House', cat: 'Large Cap Fund', folio: 'Y2', mv: 1 * CR }),
    ]);
    const lt = lookthroughForReview(rv, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
    const vm = observationsVM(compositionFor({ result: lt, error: null }, 'family', 'RO', AS_OF, undefined, indexStateOf(PROXIES, rv.holdings)).composition, {});
    const line = vm.notFired.find((x) => x.ruleId === 'DIV-08')!;
    assert.equal(line.outcome, 'silent');
    assert.match(line.line, /^DIV-08, silent: trigger not met; tested on 1 of 2 active equity funds; not compared: Quebec Large Cap Fund-Reg\(G\): not available: no proxy fund/);
    assert.ok(line.line.includes(ALPHA_NOT_TESTED), line.line);
  });

  test('the scope refusal stays in force: the family\'s index result on client A\'s view is refused, both rules not evaluated', () => {
    const fam = LT.scopes.find((s) => s.basis.scope.kind === 'family')!;
    const items = itemsOf(REVIEW.holdings.filter((h) => fam.basis.holdingIds.includes(h.id)), new Map(LT.holdings.map((x) => [x.holdingId, x])));
    const famResults = indexResultsOf(fam.basis.key, fam.equity, items, PROXIES);
    const clientA = LT.scopes.find((s) => s.basis.label === A)!;
    const runA = evaluateRules(shippedRules(), observationInputOf(clientA, 'RO', AS_OF, undefined, undefined, famResults));
    for (const id of ['DIV-08', 'DIV-09']) {
      const r = runA.results.find((x) => x.ruleId === id)!;
      assert.ok(r.kind === 'not-evaluated' && r.missing.every((m) => m.reason.includes(SCOPES_DIFFER)), JSON.stringify(r));
    }
  });

  test('without the proxies: not evaluated, naming why; the page reader gives none in Node (no document)', () => {
    for (const [ix, why] of [[null, INDEX_NOT_PASSED], [indexStateOf(null, REVIEW.holdings), NO_INDEX_PROXIES]] as const) {
      const r = run(null, ix).notFired.find((x) => x.ruleId === 'DIV-08')!;
      assert.ok(r.kind === 'not-evaluated' && r.missing[0]!.reason.includes(why), JSON.stringify(r));
    }
    assert.equal(pageIndexProxies(() => null), null);
  });

  test('the earlier rules print the same text on every scope with and without the index results', () => {
    for (const label of [null, A, B, C, 'North']) {
      const other = (c: Composition) => c.shown.filter((x) => !/^DIV-0[89]$/.test(x.observation.ruleId)).map((x) => x.text?.full ?? '');
      assert.deepEqual(other(run(label)), other(run(label, null)), String(label));
      assert.notEqual(run(label), run(label, null), 'two runs, not one memo entry');
    }
  });

  test('the card: the evidence names the index, the proxy and its date; the two defaults are card-only lines (W-60b M2); no placeholder', () => {
    const card = observationsVM(run(A), {}).groups.flatMap((g) => g.items).find((x) => x.ruleId === 'DIV-08')!;
    const ev = card.parts.find((p) => p.label === 'Evidence')!.text;
    assert.match(ev, /against the Nifty 500, its category index \(index proxied by Test Nifty 500 Index Fund-Reg\(G\), holdings of 31 Oct 2026\)/);
    assert.ok(card.statusNotes.includes(CATEGORY_INDEX_DEFAULT) && card.statusNotes.includes(PROXY_DEFAULT), JSON.stringify(card.statusNotes));
    assert.doesNotMatch(card.text ?? '', /default awaiting/, 'never in the text an analyst edits or exports');
    for (const p of card.parts) assert.doesNotMatch(p.text, /\{[A-Za-z_]+\}/);
  });
});
