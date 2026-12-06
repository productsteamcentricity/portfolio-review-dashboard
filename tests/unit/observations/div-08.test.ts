// covers: E-131 Q-30 M5b D-029 D-039
// W-60: DIV-08 (rule bank §6.1, "Trigger: active fund with active share under `fund_active_share_low_pct`, or a large-cap active
// fund with negative 3Y alpha."). Typed rows first, then through the real look-through and index-proxy engine on a synthetic
// family. Synthetic names and weights only; no vendor index value.
//
// Hand-worked (engine part): Romeo Value Fund lists HDFC Bank 7.126 and Romeo Own Company 80 (87.126 of its equity by company).
// The proxy of the Nifty 500 here lists Romeo Own Company 57.874, HDFC Bank 7.126 and Infosys 30 (95 by company). Overlap =
// min(7.126, 7.126) + min(80, 57.874) = 65.00; active share 35.00, under 40: fires. Coverage min(0.87126, 0.95) = 0.87126, above
// coverage_qualify 0.8; 12.87% of the fund's equity could not be compared. With Romeo Own Company at 52.874: overlap 60.00, active
// share 40.00, not under 40 (the bank says "under"): silent. Papa Flexi Cap (HDFC 30, Infosys 20, Cummins India 10) against the
// same proxy: 7.126 + 20 = 27.126 overlap, active share 72.874: never fires.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { lintObservationText } from '../../../app/src/observations/lint.ts';
import { ALPHA_NOT_TESTED, CARD_NOTES_FILL, CATEGORY_INDEX_DEFAULT, div08OutcomeNote, DIV_08, DIV_08_BANK_TEXT, PROXY_DEFAULT, type CategoryRow } from '../../../app/src/observations/rules/div-08.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { present } from '../../../app/src/engine/value.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { categoryIndexOf, chooseProxy, indexResultsOf, INDEX_NAMES, proxyHoldingsOf, type IndexProxy } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { FUNDS_BY_CATEGORY_INDEX, observationInputOf } from '../../../app/src/observations/adapter.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';

const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['EQUITY_ANALYTICS', 'MF_PERF'], method: 'test', asOf: '2026-10-31' } });
const fund = (key: string, o: Partial<CategoryRow> = {}): CategoryRow => ({
  key, label: `${key} Value Fund`, kind: 'fund', funds: 1, category: 'Value / Contra Fund', passive: false, equityScheme: true, index: 'Nifty 500',
  proxyFund: 'Test Nifty 500 Index Fund-Reg(G)', proxyAsOn: '2026-10-31', activeShare: 35, overlap: 65, ...o,
});
const run = (rows: unknown[], extra: Record<string, Value<unknown>> = {}) =>
  evaluateRules([DIV_08], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [FUNDS_BY_CATEGORY_INDEX]: val(rows), ...extra } });
const composed = (rows: unknown[], extra: Record<string, Value<unknown>> = {}) => composeRun(run(rows, extra), [DIV_08]);

describe('DIV-08 on typed rows', () => {
  test('the threshold is the table\'s (40), never a literal; 35.00 fires', () => {
    assert.equal(OBSERVATION_THRESHOLDS.values.fund_active_share_low_pct, 40);
    assert.deepEqual(DIV_08.thresholds.includes('fund_active_share_low_pct'), true);
    const r = run([fund('Romeo')]).results[0]!;
    assert.equal(r.kind, 'fired');
  });

  // The bank: "active share under `fund_active_share_low_pct`": strictly below, at the printed precision (two decimals).
  test('"under": 40.00 does not fire, 39.99 fires; 39.996 prints 40.00 and does not fire; 39.994 prints 39.99 and fires', () => {
    assert.equal(run([fund('A', { activeShare: 40, overlap: 60 })]).results[0]!.kind, 'silent');
    assert.equal(run([fund('A', { activeShare: 39.99, overlap: 60.01 })]).results[0]!.kind, 'fired');
    assert.equal(run([fund('A', { activeShare: 39.996, overlap: 60.004 })]).results[0]!.kind, 'silent');
    const c = composed([fund('A', { activeShare: 39.994, overlap: 60.006 })]);
    assert.match(c.shown[0]!.text!.full, /active share 39\.99% of its portfolio against the Nifty 500/);
  });

  test('a passive fund at 2.00 never fires; a fund with no figure is not judged', () => {
    assert.equal(run([fund('P', { passive: true, activeShare: 2, overlap: 98 })]).results[0]!.kind, 'silent');
    assert.equal(run([fund('W', { activeShare: undefined, overlap: undefined, why: 'coverage 0.4 is below coverage_silent 0.5' })]).results[0]!.kind, 'silent');
  });

  test('the text: the bank\'s sentence word for word (alpha clause dropped), the evidence names the proxy fund and its date, a default', () => {
    const c = composed([fund('Romeo', { unkeyedShare: 0.12874, coverage: 0.87126 })]);
    const x = c.shown[0]!;
    assert.equal(x.text!.parts.diagnosis, 'Romeo Value Fund holds about 65.00% of its portfolio in line with the Nifty 500: active fees for index-like holdings.');
    assert.equal(DIV_08_BANK_TEXT.replace(', and its three-year alpha is {alpha}', '').replace('{fund}', 'Romeo Value Fund').replace('{index_like_pct}', '65.00%').replace('{index}', 'Nifty 500'), x.text!.parts.diagnosis);
    // W-60b M1: the uncompared part said once, as what it is (cash or unmatched holdings), and what the active share is a share of
    assert.equal(x.text!.parts.evidence, 'Romeo Value Fund: active share 35.00% of its portfolio against the Nifty 500, its category index (index proxied by Test Nifty 500 Index Fund-Reg(G), holdings of 2026-10-31); 12.87% of the fund is cash or holdings that cannot be matched to a listed company, and counts as different from the index.');
    assert.doesNotMatch(x.text!.full, /default awaiting|across the/, 'W-60b M2: the default markers are not in the text; M1: no second coverage clause');
    assert.deepEqual(x.observation.fills![CARD_NOTES_FILL]!.split(String.fromCharCode(10)).slice(0, 2), [CATEGORY_INDEX_DEFAULT, PROXY_DEFAULT]);
    assert.deepEqual(lintObservationText(x.text!.full), []);
    assert.equal(x.withheldParts, undefined, 'no sentence of DIV-08 advises: nothing withheld');
    assert.equal(x.observation.severity, 'watch');
    assert.deepEqual([x.observation.driver, x.observation.swot], ['return', ['W']]);
  });

  test('W-60c B3 (a): the fund\'s own unmatched part in its clause; the proxy\'s only from the engine\'s unkeyed.proxy, never from the coverage', () => {
    const own = composed([fund('Romeo', { coverage: 0.7, unkeyedShare: 0.3 })]).shown[0]!.text!.parts.evidence;
    assert.match(own, /30\.00% of the fund is cash or holdings/);
    assert.doesNotMatch(own, /proxy fund's portfolio/);
    const inferred = composed([fund('Romeo', { coverage: 0.7, unkeyedShare: 0.1 })]).shown[0]!.text!.parts.evidence;
    assert.doesNotMatch(inferred, /proxy fund's portfolio|70\.00%/, 'no proxy figure from the engine: nothing is inferred from the coverage');
    const proxy = composed([fund('Romeo', { coverage: 0.7, unkeyedShare: 0.1, proxyUnkeyedShare: 0.25 })]).shown[0]!.text!.parts.evidence;
    assert.match(proxy, /; 25\.00% of the proxy fund's portfolio is cash or holdings that cannot be matched to a listed company\.$/);
  });

  test('the large-cap clause: no alpha = not evaluated, said so on a large-cap card; with alpha below 0.00 it fires alone', () => {
    const lc = fund('Lima', { label: 'Lima Large Cap Fund', category: 'Large Cap Fund', index: 'Nifty 100' });
    const c = composed([lc]);
    assert.ok(c.shown[0]!.observation.fills![CARD_NOTES_FILL]!.includes(ALPHA_NOT_TESTED), 'W-60b H1: said on the card (card-only line)');
    assert.equal(div08OutcomeNote([{ ...lc, activeShare: 55, overlap: 45 }], false), ALPHA_NOT_TESTED, 'and on a silent outcome');
    assert.ok(c.shown[0]!.observation.dataQuality.notes.some((n) => /optional input alpha not used/.test(n)));
    const high = { ...lc, activeShare: 55, overlap: 45 };
    assert.equal(run([high]).results[0]!.kind, 'silent', 'no alpha: the clause cannot fire');
    const alpha = (a: number) => ({ 'risk.byFund.alpha3y': val([{ key: 'Lima', alpha: a }]) });
    const fired = composed([high], alpha(-1.234));
    assert.equal(fired.shown[0]!.text!.parts.diagnosis, 'Lima Large Cap Fund holds about 45.00% of its portfolio in line with the Nifty 100, and its three-year alpha is -1.23: active fees for index-like holdings.');
    assert.equal(run([high], alpha(-0.004)).results[0]!.kind, 'silent', '-0.004 prints 0.00: not negative');
    assert.equal(run([high], alpha(0.5)).results[0]!.kind, 'silent');
    assert.equal(run([{ ...high, category: 'Flexi Cap Fund' }], alpha(-2)).results[0]!.kind, 'silent', 'the alpha clause is for large-cap funds only');
  });

  test('a figure above 100 or below 0 is never printed: the input is refused, the rule not evaluated', () => {
    for (const bad of [fund('X', { activeShare: 100.5, overlap: -0.5 }), fund('X', { activeShare: -1, overlap: 101 }), fund('X', { unkeyedShare: 1.2 })]) {
      const r = run([bad]).results[0]!;
      assert.equal(r.kind, 'not-evaluated', JSON.stringify(bad));
    }
  });

  test('the path missing (no proxy, coverage, no look-through): not evaluated with the engine\'s reason, never silent', () => {
    const r = evaluateRules([DIV_08], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [FUNDS_BY_CATEGORY_INDEX]: { kind: 'missing', status: 'NOT AVAILABLE', reason: 'not available: no proxy fund for any index, so no equity fund is compared' } } }).results[0]!;
    assert.equal(r.kind, 'not-evaluated');
    assert.match(r.reason, /index\.fundsByCategoryIndex/);
  });

  test('registered, appended after the earlier rules (their run positions hold; the composition orders by materiality and section)', () => {
    assert.ok(RULES.some((r) => r.id === 'DIV-08'));
    assert.deepEqual(RULES.slice(0, 8).map((r) => r.id), ['DIV-03', 'CON-01', 'CON-02', 'CON-04', 'CON-06', 'PERF-06', 'PERF-07', 'PERF-10']);
  });
});

// ---- through the engine -------------------------------------------------------------------------------------------------

const CR = 1e7;
const A = 'Sample Client A';
const B = 'Sample Client B';
const day = present(20757, 'date', { sources: ['VINTAGE'], method: 'test' });
const proxyWith = (romeo: number): IndexProxy => {
  const holdings = proxyHoldingsOf({ mcap: { 'Large Cap': 100 }, stocks: [['Romeo Own Company Ltd.', romeo, 'Large Cap'], ['HDFC Bank Ltd.', 7.126, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap']] }, WORLD.stocks);
  return {
    index: 'Nifty 500', choice: { kind: 'proxy', index: 'Nifty 500', fundKey: 'Test Nifty 500 Index Fund-Reg(G)', aumCr: 10, candidates: 2, ruleVersion: 1 },
    holdings, asOn: day, footnote: 'Nifty 500: proxied by Test Nifty 500 Index Fund-Reg(G)',
  };
};
const noProxy = (index: string): IndexProxy => ({ index, choice: chooseProxy(index, []), holdings: null, asOn: day, footnote: `${index}: not available: no proxy fund` });
const book = [
  bookRow({ name: 'Romeo Value Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'HDFC', cat: 'Value / Contra Fund', folio: 'F1', mv: 1 * CR }),
  bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', client: B, dist: 'North', amc: 'HDFC', cat: 'Flexi Cap Fund', folio: 'F2', mv: 2 * CR }),
];
const review = reviewOf(book);
const lt = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const byId = new Map(lt.holdings.map((x) => [x.holdingId, x]));
function scopeRun(label: string | null, romeo = 57.874, opts: { coverageSilent?: number } = {}) {
  const scope = label === null ? lt.scopes.find((s) => s.basis.scope.kind === 'family')! : lt.scopes.find((s) => s.basis.label === label)!;
  const ids = new Set(scope.basis.holdingIds);
  const items = itemsOf(review.holdings.filter((h) => ids.has(h.id)), byId);
  const proxies = INDEX_NAMES.map((i) => (i === 'Nifty 500' ? proxyWith(romeo) : noProxy(i)));
  const input = observationInputOf(scope, 'RO', '2026-10-31', undefined, undefined, indexResultsOf(scope.basis.key, scope.equity, items, proxies, opts));
  return { input, c: composeRun(evaluateRules(RULES, input), RULES) };
}
const div08 = (c: ReturnType<typeof scopeRun>['c']) => c.shown.filter((x) => x.observation.ruleId === 'DIV-08');

describe('DIV-08 through the engine, per scope', () => {
  test('the category index is the documented benchmark\'s: Value / Contra -> Nifty 500, Large Cap -> Nifty 100; Multi Cap has two', () => {
    assert.deepEqual(categoryIndexOf('Value / Contra Fund'), { index: 'Nifty 500' });
    assert.deepEqual(categoryIndexOf('Large Cap Fund'), { index: 'Nifty 100' });
    assert.match((categoryIndexOf('Multi Cap Fund') as { why: string }).why, /different indexes/);
    assert.match((categoryIndexOf(null) as { why: string }).why, /category is not given/);
  });

  test('family: Romeo at 35.00 fires with the proxy and its date; Papa at 72.87 does not', () => {
    const { c, input } = scopeRun(null);
    const cards = div08(c);
    assert.equal(cards.length, 1);
    assert.equal(cards[0]!.text!.parts.diagnosis, 'Romeo Value Fund-Reg(G) holds about 65.00% of its portfolio in line with the Nifty 500: active fees for index-like holdings.');
    assert.match(cards[0]!.text!.parts.evidence, /active share 35\.00% of its portfolio against the Nifty 500, its category index \(index proxied by Test Nifty 500 Index Fund-Reg\(G\), holdings of 2026-10-31\); 12\.87% of the fund is cash or holdings that cannot be matched to a listed company, and counts as different from the index\.$/);
    const rows = (input.metrics[FUNDS_BY_CATEGORY_INDEX] as { v: CategoryRow[] }).v;
    const papa = rows.find((r) => r.label.startsWith('Papa'))!;
    assert.ok(Math.abs(papa.activeShare! - 72.874) < 1e-9);
  });

  test('family and client A show the same fund figure; client B shows none', () => {
    const fam = div08(scopeRun(null).c)[0]!;
    const a = div08(scopeRun(A).c)[0]!;
    assert.equal(a.text!.full, fam.text!.full);
    assert.deepEqual(a.observation.evidence.map((e) => e.value), fam.observation.evidence.map((e) => e.value));
    assert.equal(div08(scopeRun(B).c).length, 0);
    assert.equal(scopeRun(B).c.notFired.find((r) => r.ruleId === 'DIV-08')!.kind, 'silent');
  });

  test('at 40.00 (Romeo Own Company 52.874 in the proxy) the fund does not fire', () => {
    assert.equal(div08(scopeRun(null, 52.874).c).length, 0);
  });

  test('35.00 with coverage below the engine\'s threshold is not evaluated, with the engine\'s reason', () => {
    const { c } = scopeRun(A, 57.874, { coverageSilent: 0.9 });
    const r = c.notFired.find((x) => x.ruleId === 'DIV-08')!;
    assert.equal(r.kind, 'not-evaluated');
    assert.match(r.reason, /index\.fundsByCategoryIndex/);
    assert.ok(r.kind === 'not-evaluated' && /below coverage_silent 0\.9/.test(r.missing[0]!.reason), JSON.stringify(r));
  });
});

// W-60b B1 (Gate B V-57): only equity schemes are judged. The Quebec record held as an arbitrage fund (asset class Hybrid,
// category "Arbitrage Fund") is never judged and is listed as not compared. A hybrid fund
// (Hotel Aggressive Hybrid, category "Hybrid", which the documented table maps to the Nifty 500) likewise. The equity Romeo still
// fires at 35.00, and its card says it was tested on 1 of 1 active equity funds, the other two named as not compared.
describe('W-60b B1: only equity schemes with an index of their own are judged', () => {
  const book2 = [
    bookRow({ name: 'Quebec Large Cap Fund-Reg(G)', asset: 'Hybrid', client: A, dist: 'North', amc: 'HDFC', cat: 'Arbitrage Fund', folio: 'G1', mv: 1 * CR }),
    bookRow({ name: 'Hotel Aggressive Hybrid Fund-Reg(G)', asset: 'Hybrid', client: A, dist: 'North', amc: 'HDFC', cat: 'Hybrid', folio: 'G2', mv: 1 * CR }),
    bookRow({ name: 'Romeo Value Fund-Reg(G)', asset: 'Equity', client: B, dist: 'North', amc: 'HDFC', cat: 'Value / Contra Fund', folio: 'G3', mv: 1 * CR }),
  ];
  const review2 = reviewOf(book2);
  const lt2 = lookthroughForReview(review2, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const byId2 = new Map(lt2.holdings.map((x) => [x.holdingId, x]));
  const run2 = (label: string | null) => {
    const scope = label === null ? lt2.scopes.find((s) => s.basis.scope.kind === 'family')! : lt2.scopes.find((s) => s.basis.label === label)!;
    const items = itemsOf(review2.holdings.filter((h) => scope.basis.holdingIds.includes(h.id)), byId2);
    const input = observationInputOf(scope, 'RO', '2026-10-31', undefined, undefined, indexResultsOf(scope.basis.key, scope.equity, items, INDEX_NAMES.map((i) => (i === 'Nifty 500' ? proxyWith(57.874) : noProxy(i)))));
    return { input, c: composeRun(evaluateRules(RULES, input), RULES) };
  };

  test('client A (an arbitrage fund and a hybrid fund only): DIV-08 never fires; not evaluated, both "not an equity scheme with an index of its own"', () => {
    const { c } = run2(A);
    assert.equal(div08(c).length, 0);
    const r = c.notFired.find((x) => x.ruleId === 'DIV-08')!;
    assert.ok(r.kind === 'not-evaluated', JSON.stringify(r));
    const why = r.kind === 'not-evaluated' ? r.missing[0]!.reason : '';
    assert.match(why, /Hotel Aggressive Hybrid Fund-Reg\(G\): not an equity scheme with an index of its own/);
    assert.match(why, /Quebec Large Cap Fund-Reg\(G\): not an equity scheme with an index of its own/);
  });

  test('the family: the equity Romeo fires at 35.00; the arbitrage and hybrid funds are named on its card, outside the rule', () => {
    const { c } = run2(null);
    const cards = div08(c);
    assert.equal(cards.length, 1, 'one card: the equity Romeo');
    assert.match(cards[0]!.text!.full, /active share 35\.00% of its portfolio/);
    const notes = cards[0]!.observation.fills![CARD_NOTES_FILL]!;
    // W-60c H2: the two hybrids are not counted in M (not equity schemes of a judged category); they are named apart
    assert.match(notes, /DIV-08 on this scope: tested on 1 of 1 active equity funds; outside this rule: .*Hotel Aggressive Hybrid Fund-Reg\(G\): not an equity scheme with an index of its own/);
  });
});
