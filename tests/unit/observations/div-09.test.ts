// covers: E-131 Q-30 M5b D-029 D-039
// W-60: DIV-09 (rule bank §6.1, "Trigger: sleeve active share under `sleeve_active_share_low_pct`, or `sleeve_as_drop_pp` below
// the lowest single fund's."). Typed rows, then the real engine on a synthetic family. Synthetic names and weights only.
//
// Hand-worked (engine part): Romeo Value Fund (HDFC Bank 7.126, Romeo Own Company 80) and Papa Flexi Cap (HDFC Bank 30, Infosys
// 20, Cummins India 10), both labelled "Value / Contra Fund", 1 cr each, held by client A. The sleeve pools them by market value:
// HDFC (7.126 + 30) / 2 = 18.563, Romeo Own Company 40, Infosys 10, Cummins India 5. Proxy of the Nifty 500: Romeo Own Company
// 57.874, HDFC 7.126, Infosys 30. Sleeve overlap 7.126 + 40 + 10 = 57.126, active share 42.874 (prints 42.87), under 50: fires.
// Funds alone: Romeo 35.00, Papa 72.874 (72.87). The drop: 35.00 - 42.87 is negative, not 10 below. Client B holds Quebec
// (Large Cap, Nifty 100, no proxy): no sleeve compared, so DIV-09 is not evaluated there.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { lintObservationText } from '../../../app/src/observations/lint.ts';
import { DIV_09, DIV_09_BANK_E, DIV_09_BANK_I, div09OutcomeNote } from '../../../app/src/observations/rules/div-09.ts';
import { CARD_NOTES_FILL } from '../../../app/src/observations/rules/div-08.ts';
import type { CategoryRow } from '../../../app/src/observations/rules/div-08.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { present } from '../../../app/src/engine/value.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { categoryIndexRows, chooseProxy, indexResultsOf, INDEX_NAMES, proxyHoldingsOf, type IndexProxy } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { observationInputOf, SLEEVES_BY_CATEGORY_INDEX } from '../../../app/src/observations/adapter.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';

const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['EQUITY_ANALYTICS', 'MF_PERF'], method: 'test', asOf: '2026-10-31' } });
const sleeve = (as: number, funds: number[], o: Partial<CategoryRow> = {}): CategoryRow => ({
  key: 'Value / Contra Fund', label: 'Value / Contra Fund', kind: 'sleeve', funds: funds.length, category: 'Value / Contra Fund', passive: false, equityScheme: true,
  index: 'Nifty 500', proxyFund: 'Test Nifty 500 Index Fund-Reg(G)', proxyAsOn: '2026-10-31', activeShare: as, overlap: 100 - as,
  members: funds.map((f, i) => ({ key: `f${i}`, label: `F${i} Fund`, activeShare: f, overlap: 100 - f })), ...o,
});
const run = (rows: unknown[], extra: Record<string, Value<unknown>> = {}) =>
  evaluateRules([DIV_09], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [SLEEVES_BY_CATEGORY_INDEX]: val(rows), ...extra } });
const composed = (rows: unknown[], extra: Record<string, Value<unknown>> = {}) => composeRun(run(rows, extra), [DIV_09]);

describe('DIV-09 on typed rows', () => {
  test('thresholds from the table: 50 and 10', () => {
    assert.deepEqual([OBSERVATION_THRESHOLDS.values.sleeve_active_share_low_pct, OBSERVATION_THRESHOLDS.values.sleeve_as_drop_pp], [50, 10]);
  });

  // "sleeve active share under `sleeve_active_share_low_pct`": strictly below, at two decimals
  test('"under" 50: 50.00 silent (funds 52, 55, no drop), 49.99 fires; 49.996 prints 50.00, silent', () => {
    assert.equal(run([sleeve(50, [52, 55])]).results[0]!.kind, 'silent');
    assert.equal(run([sleeve(49.99, [52, 55])]).results[0]!.kind, 'fired');
    assert.equal(run([sleeve(49.996, [52, 55])]).results[0]!.kind, 'silent');
  });

  // "`sleeve_as_drop_pp` below the lowest single fund's": read as at least 10 points below (default awaiting the owner)
  test('the drop: lowest fund 68.00, sleeve 58.00 = 10.00 below fires; 67.99 = 9.99 below silent; judged on printed figures', () => {
    assert.equal(run([sleeve(58, [68, 75])]).results[0]!.kind, 'fired');
    assert.equal(run([sleeve(58, [67.99, 75])]).results[0]!.kind, 'silent');
    assert.equal(run([sleeve(58.004, [68.004, 75])]).results[0]!.kind, 'fired', '68.00 - 58.00 printed');
  });

  test('the text: the bank\'s E and I sentences word for word; the book clause once, with the uncompared share', () => {
    const book = { 'index.overlap[Nifty 500]': val(61.5), 'index.scopeUnkeyed[Nifty 500]': val({ book: 0.2, proxy: 0 }) };
    const c = composed([sleeve(42.874, [35, 72.874], { unkeyedShare: 0.26437, coverage: 0.73563 })], book);
    const x = c.shown[0]!;
    assert.equal(x.text!.parts.diagnosis, DIV_09_BANK_E.replace('{n}', '2').replace('{category}', 'Value / Contra').replace('{min_as}', '35.00%').replace('{max_as}', '72.87%').replace('{index}', 'Nifty 500').replace('{sleeve_as}', '42.87%'));
    assert.equal(x.text!.parts.diagnosis, 'Individually the 2 Value / Contra funds are 35.00% to 72.87% different from the Nifty 500; combined, the sleeve is only 42.87% different.');
    assert.equal(x.text!.parts.implication, `${DIV_09_BANK_I.replace('{dup_share}', '57.13%')} By weight, 61.50% of the equity book is held exactly as the Nifty 500 holds it (20.00% of the equity book is cash or holdings that cannot be matched to a listed company).`);
    assert.equal(x.text!.parts.evidence, 'The Value / Contra sleeve: active share 42.87% of its pooled portfolio against the Nifty 500, its category index (index proxied by Test Nifty 500 Index Fund-Reg(G), holdings of 31 Oct 2026); 26.44% of the sleeve is cash or holdings that cannot be matched to a listed company, and counts as different from the index.');
    assert.deepEqual(lintObservationText(x.text!.full), []);
    assert.equal(x.withheldParts, undefined, 'no sentence of DIV-09 advises');
    assert.deepEqual([x.observation.driver, x.observation.swot, x.observation.severity], ['return', ['W'], 'watch']);
  });

  test('two sleeves fire: the book clause is on the first only (no repeated sentence); without the book figure it is dropped', () => {
    const book = { 'index.overlap[Nifty 500]': val(61.5) };
    const c = composed([sleeve(40, [52, 55]), sleeve(41, [60, 62], { key: 'Flexi Cap Fund', label: 'Flexi Cap Fund', category: 'Flexi Cap Fund' })], book);
    assert.equal(c.shown.filter((x) => /By weight/.test(x.text!.full)).length, 1);
    assert.deepEqual(c.lint, []);
    assert.doesNotMatch(composed([sleeve(40, [52, 55])]).shown[0]!.text!.full, /By weight/);
  });

  // On typed rows the rule itself skips them; through the adapter, when no sleeve is judged, the rule is NOT EVALUATED (W-60b B2,
  // tested below on the engine), and a mixed scope says "tested on N of M" on the card.
  test('not judged: a passive sleeve, a one-fund sleeve, a sleeve missing a fund\'s figure or with membersWhy', () => {
    assert.equal(run([sleeve(10, [10, 12], { passive: true })]).results[0]!.kind, 'silent');
    assert.equal(run([sleeve(10, [10])]).results[0]!.kind, 'silent');
    const gap = sleeve(10, [10, 12]);
    gap.members![1] = { key: 'f1', label: 'F1 Fund', why: 'coverage 0.4 is below coverage_silent 0.5' };
    assert.equal(run([gap]).results[0]!.kind, 'silent');
    assert.equal(run([sleeve(10, [10, 12], { membersWhy: '1 of the 2 funds gives different category labels' })]).results[0]!.kind, 'silent');
    assert.equal(run([sleeve(10, [10, 12], { equityScheme: false, index: null, why: 'not an equity scheme with an index of its own' })]).results[0]!.kind, 'silent', 'W-60b B1: a sleeve with a non-equity fund');
  });

  test('W-60b H1: a scope with one sleeve judged and one skipped: the card says "tested on 1 of 2" and names the fund without a figure', () => {
    const gap = sleeve(40, [52, 55], { key: 'Flexi Cap Fund', label: 'Flexi Cap Fund', category: 'Flexi Cap Fund' });
    gap.members![1] = { key: 'f1', label: 'F1 Fund', why: 'coverage 0.48 is below coverage_silent 0.5' };
    const c = composed([sleeve(40, [52, 55]), gap]);
    assert.equal(c.shown.length, 1);
    assert.match(c.shown[0]!.observation.fills![CARD_NOTES_FILL]!, /DIV-09 on this scope: tested on 1 of 2 sleeves of two or more active funds; not compared: Flexi Cap Fund: its fund F1 Fund has no figure of its own: coverage 0\.48 is below coverage_silent 0\.5\./);
    assert.equal(div09OutcomeNote([sleeve(40, [52, 55])]), null, 'every sleeve tested: nothing to add');
  });

  test('a figure above 100 or below 0 is refused (not evaluated), never printed', () => {
    assert.equal(run([sleeve(-0.5, [10, 12], { overlap: 100.5 })]).results[0]!.kind, 'not-evaluated');
    assert.equal(run([sleeve(40, [101, 12])]).results[0]!.kind, 'not-evaluated');
    assert.equal(run([sleeve(40, [52, 55])], { 'index.overlap[Nifty 500]': val(100.2) }).results[0]!.kind, 'fired', 'an optional book figure out of range is not used');
    assert.doesNotMatch(composed([sleeve(40, [52, 55])], { 'index.overlap[Nifty 500]': val(100.2) }).shown[0]!.text!.full, /100\.20/);
  });
});

// ---- through the engine -------------------------------------------------------------------------------------------------

const CR = 1e7;
const A = 'Sample Client A';
const B = 'Sample Client B';
const day = present(20757, 'date', { sources: ['VINTAGE'], method: 'test' });
const proxy500: IndexProxy = {
  index: 'Nifty 500', choice: { kind: 'proxy', index: 'Nifty 500', fundKey: 'Test Nifty 500 Index Fund-Reg(G)', aumCr: 10, candidates: 2, ruleVersion: 1 },
  holdings: proxyHoldingsOf({ mcap: { 'Large Cap': 100 }, stocks: [['Romeo Own Company Ltd.', 57.874, 'Large Cap'], ['HDFC Bank Ltd.', 7.126, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap']] }, WORLD.stocks),
  asOn: day, footnote: 'Nifty 500: proxied by Test Nifty 500 Index Fund-Reg(G)',
};
const noProxy = (index: string): IndexProxy => ({ index, choice: chooseProxy(index, []), holdings: null, asOn: day, footnote: `${index}: not available: no proxy fund` });
const book = [
  bookRow({ name: 'Romeo Value Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'HDFC', cat: 'Value / Contra Fund', folio: 'F1', mv: 1 * CR }),
  bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'HDFC', cat: 'Value / Contra Fund', folio: 'F2', mv: 1 * CR }),
  bookRow({ name: 'Quebec Large Cap Fund-Reg(G)', asset: 'Equity', client: B, dist: 'North', amc: 'HDFC', cat: 'Large Cap Fund', folio: 'F3', mv: 1 * CR }),
];
const review = reviewOf(book);
const lt = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const byId = new Map(lt.holdings.map((x) => [x.holdingId, x]));
function scopeRun(label: string | null) {
  const scope = label === null ? lt.scopes.find((s) => s.basis.scope.kind === 'family')! : lt.scopes.find((s) => s.basis.label === label)!;
  const ids = new Set(scope.basis.holdingIds);
  const items = itemsOf(review.holdings.filter((h) => ids.has(h.id)), byId);
  const results = indexResultsOf(scope.basis.key, scope.equity, items, INDEX_NAMES.map((i) => (i === 'Nifty 500' ? proxy500 : noProxy(i))));
  const input = observationInputOf(scope, 'RO', '2026-10-31', undefined, undefined, results);
  return { results, input, c: composeRun(evaluateRules(RULES, input), RULES) };
}
const div09 = (c: ReturnType<typeof scopeRun>['c']) => c.shown.filter((x) => x.observation.ruleId === 'DIV-09');

describe('DIV-09 through the engine, per scope', () => {
  test('the engine\'s category rows: the sleeve with both funds\' own figures against the Nifty 500; Quebec\'s category index has no proxy', () => {
    const rows = categoryIndexRows(scopeRun(null).results);
    const s = rows.find((r) => r.kind === 'sleeve' && r.key === 'Value / Contra Fund')!;
    assert.equal(s.index, 'Nifty 500');
    assert.equal(s.members!.length, 2);
    const as = (c: (typeof rows)[number]['comparison']) => (c!.activeShare.kind === 'value' ? c!.activeShare.v : NaN);
    assert.ok(Math.abs(as(s.comparison) - 42.874) < 1e-9, String(as(s.comparison)));
    assert.deepEqual(s.members!.map((m) => Number(as(m.comparison).toFixed(3))).sort((a, b) => a - b), [35, 72.874]);
    const quebec = rows.find((r) => r.kind === 'fund' && r.label.startsWith('Quebec'))!;
    assert.deepEqual([quebec.index, quebec.comparison], ['Nifty 100', null]);
    assert.match(quebec.why!, /not available: no proxy fund/);
    assert.equal(rows.find((r) => r.label.startsWith('Romeo'))!.category, 'Value / Contra Fund');
  });

  test('family and client A: the same sleeve card (42.87, 35.00 to 72.87, 57.13 duplicated)', () => {
    const fam = div09(scopeRun(null).c);
    const a = div09(scopeRun(A).c);
    assert.equal(fam.length, 1);
    assert.equal(fam[0]!.text!.parts.diagnosis, 'Individually the 2 Value / Contra funds are 35.00% to 72.87% different from the Nifty 500; combined, the sleeve is only 42.87% different.');
    assert.match(fam[0]!.text!.parts.implication, /^So 57\.13% of it now duplicates the index\. By weight, [0-9.]+% of the equity book is held exactly as the Nifty 500 holds it/);
    assert.equal(a[0]!.text!.parts.diagnosis, fam[0]!.text!.parts.diagnosis);
  });

  test('client B (one Large Cap fund, its index without a proxy): DIV-08 and DIV-09 not evaluated, with the engine\'s reasons', () => {
    const { c } = scopeRun(B);
    for (const id of ['DIV-08', 'DIV-09']) {
      const r = c.notFired.find((x) => x.ruleId === id)!;
      assert.equal(r.kind, 'not-evaluated', id);
    }
    const r9 = c.notFired.find((x) => x.ruleId === 'DIV-09')!;
    assert.ok(r9.kind === 'not-evaluated' && /no category sleeve of two or more active funds in the scope/.test(r9.missing[0]!.reason), JSON.stringify(r9));
  });
});

// W-60b B2 (Gate B V-57, the reviewer's case): Papa 1 Cr and Quebec 3 Cr, both labelled Flexi Cap. The sleeve has a figure, but
// Quebec alone lists 48% of its portfolio by company: coverage 0.48, below coverage_silent 0.5, so Quebec has no figure of its
// own and the sleeve's sentence cannot name both funds. The sleeve is not judged: DIV-09 is NOT EVALUATED, naming Quebec, on the
// family, the client and the adviser; never "silent".
describe('W-60b B2: a sleeve skipped for a fund without a figure is not evaluated, never silent', () => {
  const bookB2 = [
    bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'HDFC', cat: 'Flexi Cap Fund', folio: 'H1', mv: 1 * CR }),
    bookRow({ name: 'Quebec Large Cap Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'HDFC', cat: 'Flexi Cap Fund', folio: 'H2', mv: 3 * CR }),
  ];
  const r2 = reviewOf(bookB2);
  const lt2 = lookthroughForReview(r2, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const byId2 = new Map(lt2.holdings.map((x) => [x.holdingId, x]));
  for (const scope of lt2.scopes) {
    test(`${scope.basis.label}: DIV-09 not evaluated, naming Quebec and its coverage`, () => {
      const items = itemsOf(r2.holdings.filter((h) => scope.basis.holdingIds.includes(h.id)), byId2);
      const results = indexResultsOf(scope.basis.key, scope.equity, items, INDEX_NAMES.map((i) => (i === 'Nifty 500' ? proxy500 : noProxy(i))));
      const sl = categoryIndexRows(results).find((x) => x.kind === 'sleeve')!;
      assert.equal(sl.comparison!.activeShare.kind, 'value', 'the sleeve itself has a figure');
      const r = evaluateRules(RULES, observationInputOf(scope, 'RO', '2026-10-31', undefined, undefined, results)).results.find((x) => x.ruleId === 'DIV-09')!;
      assert.equal(r.kind, 'not-evaluated', JSON.stringify(r));
      assert.ok(r.kind === 'not-evaluated' && /Flexi Cap Fund: its fund Quebec Large Cap Fund-Reg\(G\) has no figure of its own: coverage 0\.48/.test(r.missing[0]!.reason), JSON.stringify(r));
    });
  }
});
