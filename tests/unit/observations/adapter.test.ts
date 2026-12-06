// covers: I-34 I-45 M5b E-23 E-40 OD-1 D-030
// The metric adapter (app/src/observations/adapter.ts): a synthetic family through the REAL engines (look-through, overlap,
// fund houses: engine/lookthrough/review-lookthrough.ts) into the metric paths, and the five registered rules run on it.
// Each sentence and figure is pinned against the engines' own output; each figure no engine produces leaves its rule
// "not evaluated" with the request named. The world is tests/helpers/lookthrough-world.ts; the book, in Crore:
//   Papa 1.0 (HDFC), Quebec 2.0 (HDFC), Papa 1.0 (HDFC), Hotel 1.0 (ICICI), Delta 3.0 (SBI, debt), a share 0.5 (no fund),
//   a fund of funds 0.5 (Axis, no look-through). Mutual-fund book 8.5: HDFC 4/8.5 = 47.06%, SBI 3/8.5 = 35.29%,
//   ICICI Prudential 1/8.5 = 11.76%, Axis 0.5/8.5 = 5.88%. Equity look-through covers 5.5 of 6.0.
// Synthetic names only (house names are the engine's own display names of the synthetic labels).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { PresentValue } from '../../../app/src/model/value.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { ENGINE_REQUESTS, observationInputOf } from '../../../app/src/observations/adapter.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { RULES, shippedRules } from '../../../app/src/observations/rules/index.ts';
import { fmtPct } from '../../../app/src/observations/rules/shared.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, cr: number, client: string, dist: string, amc: string, over: Partial<BookRow> = {}): BookRow =>
  bookRow({ name, asset: 'Equity', client, dist, amc, folio: `S${++folio}`, ...over, mv: cr * CR });
const A = 'Sample Client A';
const B = 'Sample Client B';
const BOOK = [
  row('Papa Flexi Cap Fund-Reg(G)', 1, A, 'North', 'HDFC'), row('Quebec Large Cap Fund-Reg(G)', 2, B, 'North', 'HDFC Mutual Fund'),
  row('Papa Flexi Cap Fund-Reg(G)', 1, B, '', 'HDFC Mutual Fund'), row('Hotel Aggressive Hybrid Fund-Reg(G)', 1, '', 'South', 'ICICI', { asset: 'Hybrid' }),
  row('Delta Corporate Bond Fund-Reg(G)', 3, A, 'South', 'SBI', { asset: 'Debt' }),
  row('HDFC Bank', 0.5, A, 'North', '', { product: 'Direct Equity' }), row('Tango Overseas Fund of Fund', 0.5, A, 'North', 'Axis', { cat: 'FoF' }),
];
const lt = lookthroughForReview(reviewOf(BOOK), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const family = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
const clientA = lt.scopes.find((s) => s.basis.label === A)!;
const AS_OF = '2026-09-30';
const v = <T>(x: { kind: string }): T => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as PresentValue<T>).v; };
const runOn = (s: ScopeLookthrough) => evaluateRules(shippedRules(), observationInputOf(s, 'RO', AS_OF));

describe('the adapter copies the engines\' figures and their coverage', () => {
  const input = observationInputOf(family, 'RO', AS_OF);

  test('amc.rows: the houses as the engine orders them, each share the engine\'s unrounded figure', () => {
    const rows = v<Array<{ key: string; name: string; pct: number; kind: string }>>(input.metrics['amc.rows']!);
    assert.deepEqual(rows.map((r) => [r.key, r.name, r.kind]), family.amc.houses.map((h) => [h.key, h.name, 'house']));
    assert.deepEqual(rows.map((r) => r.pct), family.amc.houses.map((h) => v<number>(h.pct)));
    assert.deepEqual(rows.map((r) => fmtPct(r.pct)), ['47.06%', '35.29%', '11.76%', '5.88%']);
  });

  test('equity series and the company count carry the sleeve\'s coverage (5.5 of 6.0)', () => {
    const share = v<number>(family.equity.coverage.share);
    assert.ok(Math.abs(share - 5.5 / 6) < 1e-12);
    for (const [path, series] of [['lookthrough.equity.companies', family.equity.companies], ['lookthrough.equity.sectors', family.equity.sectors]] as const) {
      const m = input.metrics[path]!;
      assert.equal(m.kind === 'value' && m.coverage, share, path);
      assert.deepEqual(v<unknown[]>(m), series.lines.map((l) => ({ key: l.key, label: l.label, kind: l.kind, pct: v<number>(l.pct) })), path);
    }
    const u = input.metrics['lookthrough.equity.positions.unique']!;
    assert.deepEqual([v<number>(u), u.kind === 'value' && u.coverage], [v<number>(family.equity.positions.unique), share]);
  });

  test('overlap.pairs: the engine\'s pairs; a scope without a pair gives the engine\'s own reason', () => {
    assert.deepEqual(v<unknown[]>(input.metrics['overlap.pairs']!), family.overlap.pairs.map((p) => ({ a: p.a, b: p.b, pct: v<number>(p.pct), commonCompanies: p.commonCompanies })));
    assert.deepEqual(observationInputOf(clientA, 'RO', AS_OF).metrics['overlap.pairs'], clientA.overlap.unavailable);
  });

  test('every figure no engine produces is NOT AVAILABLE with the request named, never a figure made here', () => {
    /* W-38: the four top shares are now engine figures (tests/unit/observations/engine-metrics.test.ts); W-71: so are the fund
       weights (overlap.funds, tests/unit/observations/div-03-feed.test.ts): no request is left */
    assert.deepEqual(Object.keys(ENGINE_REQUESTS).sort(), []);
    for (const path of Object.keys(ENGINE_REQUESTS)) {
      const m = input.metrics[path]!;
      assert.equal(m.kind, 'missing', path);
      assert.match(m.kind === 'missing' ? m.reason : '', /^not produced by any engine yet: .*\(requested of the engine's owner\)$/, path);
    }
  });

  test('a missing engine figure stays missing with its status (a scope with no mutual fund)', () => {
    const noBook = { ...family, amc: { ...family.amc, book: { kind: 'missing' as const, status: 'NOT APPLICABLE' as const, reason: 'the scope holds no mutual fund' } } };
    const m = observationInputOf(noBook, 'RO', AS_OF).metrics['amc.rows']!;
    assert.deepEqual(m, { kind: 'missing', status: 'NOT APPLICABLE', reason: 'AmcConcentration.book: the scope holds no mutual fund' });
  });
});

describe('the five registered rules on the real engines\' output', () => {
  test('family: CON-01 fires on HDFC and SBI with the engine\'s figures, word for word', () => {
    const run = runOn(family);
    assert.deepEqual(run.results.map((r) => [r.ruleId, r.kind]), [
      /* W-71: DIV-03 is fed; the family's highest pair is Papa and Quebec, 30.00, below 35 */
      ['DIV-03', 'silent'], ['CON-01', 'fired'], ['CON-02', 'silent'], ['CON-04', 'fired'], ['CON-06', 'fired'],
      /* batch 3 (A26): no returns results passed to the adapter, so the PERF rules are not evaluated */
      ['PERF-06', 'not-evaluated'], ['PERF-07', 'not-evaluated'], ['PERF-10', 'not-evaluated'],
      /* W-60 (A27): no index results passed to the adapter, so DIV-08 and DIV-09 are not evaluated */
      ['DIV-08', 'not-evaluated'], ['DIV-09', 'not-evaluated'],
    ]);
    const con01 = run.results[1]!;
    assert.ok(con01.kind === 'fired');
    const houses = family.amc.houses.filter((h) => h.breach === true);
    assert.deepEqual(con01.observations.map((o) => o.subject), houses.map((h) => h.key));
    assert.deepEqual(con01.observations.map((o) => o.evidence[0]!.value), houses.map((h) => v<number>(h.pct)), 'the evidence is the engine\'s figure');
    const c = composeRun(run, RULES);
    const tail = ' A manager exit, process change or strategy drift at that house would move the whole portfolio. Trimming toward '
      + 'the cap would cut house-level risk without disturbing the asset mix.';
    assert.deepEqual(c.shown.filter((x) => x.observation.ruleId === 'CON-01').map((x) => x.text?.full), [
      `HDFC runs 47.06% of the mutual fund book, past the 20% per-house cap.${tail}`,
      `SBI runs 35.29% of the mutual fund book, past the 20% per-house cap.${tail}`,
    ]);
    assert.equal(c.swot.T.pointers.some((p) => p.observationId.startsWith('CON-01')), false, 'CON-01 has no pointer wording yet (owner question Q7 of batch 1)');
  });

  test('family: each rule left out names the figure no engine produces', () => {
    const run = runOn(family);
    const missingOf = (id: string) => {
      const r = run.results.find((x) => x.ruleId === id)!;
      return r.kind === 'not-evaluated' ? r.missing.map((m) => [m.path, m.status]) : r.kind;
    };
    assert.deepEqual(missingOf('DIV-03'), 'silent', 'W-71: the fund weights come from the overlap engine now');
    /* W-38: CON-02, CON-04 and CON-06 now read engine figures and are evaluated */
    assert.deepEqual(['CON-02', 'CON-04', 'CON-06'].map(missingOf), ['silent', 'fired', 'fired']);
    const c = composeRun(run, RULES);
    assert.deepEqual(c.notFired.map((r) => r.ruleId), ['DIV-03', 'CON-02', 'PERF-06', 'PERF-07', 'PERF-10', 'DIV-08', 'DIV-09']);
  });

  test('a client\'s scope: the same shares, no cap test, so CON-01 is silent (the owner\'s ruling "Family only")', () => {
    const r = runOn(clientA).results.find((x) => x.ruleId === 'CON-01')!;
    assert.deepEqual([r.kind, r.kind === 'silent' && r.reason], ['silent', 'trigger not met']);
    assert.equal(v<number>(clientA.amc.houses[0]!.pct) > 20, true, 'SBI is 66.67% of client A\'s book, above the cap, and no breach is told');
  });

  test('when an engine supplies a requested figure, the rule fires on the real lines beside it (CON-06, typed top-two share)', () => {
    const input = observationInputOf(family, 'RO', AS_OF);
    const sectors = v<Array<{ kind: string; pct: number }>>(input.metrics['lookthrough.equity.sectors']!).filter((l) => l.kind === 'component');
    const typed = (x: number) => ({ kind: 'value' as const, v: x, unit: 'pct' as const, prov: { sources: [], method: 'test: as if the engine gave it' }, coverage: v<number>(family.equity.coverage.share) });
    const metrics = { ...input.metrics, 'lookthrough.equity.sectorTop2Pct': typed(99), 'lookthrough.equity.sectorTop3Pct': typed(99.5) };
    const r = evaluateRules(RULES.filter((x) => x.id === 'CON-06'), { ...input, metrics }).results[0]!;
    assert.equal(r.kind, 'fired', JSON.stringify(r));
    assert.ok(r.kind === 'fired');
    assert.equal(r.observations[0]!.evidence[0]!.value, Math.max(...sectors.map((l) => l.pct)), 'the first sector is the engine\'s largest line');
    assert.equal(r.observations[0]!.dataQuality.status, 'OK', 'coverage 0.9167 is above coverage_qualify 0.80');
  });
});
