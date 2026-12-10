// covers: U-22 E-121 E-132 E-147 M5b I-45
// Section 3 evaluates PERF-06, PERF-07 and PERF-10 (W-53b, the wiring of review V-50 item 8): each scope's returns are built
// from the SAME scope's complete included holdings as its look-through, through the engines (portfolioQuants over the
// store's performance tables); a family figure never reaches a client or advisor scope. Known answers worked by hand on a
// synthetic family (the repository's makers; names and figures synthetic):
//   MF book 20 Cr: Papa Flexi 4 (client A, 20%), Romeo (Flexi Cap label) 1 (client B, 5%), Quebec Large Cap 15 (client A).
//   PERF-06: Quebec 3Y 12.00 vs Nifty 100 - TRI 13.50 and 1Y 8.00 vs 9.00 -> attention, both tenors, both figures, the name.
//   PERF-07: Papa 20% at 3Y 10.00 trails Romeo 5% at 13.50 by 3.50 -> fires on the family; client B holds Romeo only and
//   client A holds Papa only in the category -> no PERF-07 on either client.
//   PERF-10: no E-148 on screen -> not evaluated, naming it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import type { BenchRecord, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { portfolioQuants } from '../../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import type { Composition } from '../../../app/src/observations/compose.ts';
import { compositionFor, DE_NOT_COMPUTED, observationsVM, RETURNS_NOT_COMPUTED } from '../../../app/src/views/observations-vm.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, cr: number, client: string, cat: string): BookRow =>
  bookRow({ name, asset: 'Equity', client, dist: 'North', amc: 'Sample House', cat, folio: `W${++folio}`, mv: cr * CR });
const A = 'Sample Client A';
const B = 'Sample Client B';
const BOOK = [
  row('Papa Flexi Cap Fund-Reg(G)', 4, A, 'Flexi Cap Fund'),
  row('Romeo Value Fund-Reg(G)', 1, B, 'Flexi Cap Fund'),
  row('Quebec Large Cap Fund-Reg(G)', 15, A, 'Large Cap Fund'),
];
const REVIEW = reviewOf(BOOK);
const LT = lookthroughForReview(REVIEW, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const AS_OF = '2026-10-31';
const OCT31 = 20757;
const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
const MF: Record<string, PerfRecord> = {
  'Papa Flexi Cap Fund-Reg(G)': rec({ '1Y': 10, '3Y': 10, '5Y': null }),
  'Romeo Value Fund-Reg(G)': rec({ '1Y': 10, '3Y': 13.5, '5Y': null }),
  'Quebec Large Cap Fund-Reg(G)': rec({ '1Y': 8, '3Y': 12, '5Y': null }),
};
const BENCH: Record<string, BenchRecord> = {
  nifty100: { name: 'Nifty 100 - TRI', r: { '1Y': 9, '3Y': 13.5, '5Y': 12 } },
  nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 9, '3Y': 12, '5Y': 11 } },
};
const SRC: PerformanceSources = {
  MF, MF_DIRECT: null, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH,
  asOn: { MF: day(OCT31), BENCH: day(OCT31) }, rules: parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES')),
};
// What the store holds: the performance tables of ALL the review's holdings (ui/store.ts performanceOf).
const PERF = computePerformance(REVIEW.holdings, SRC);
const RET = { performance: PERF, holdings: REVIEW.holdings };
const keyOf = (label: string): string => LT.scopes.find((s) => s.basis.label === label)!.basis.key;
const run = (scopeKey: string, r: typeof RET | undefined = RET): Composition => compositionFor({ result: LT, error: null }, scopeKey, 'RO', AS_OF, r).composition;
const perf = (c: Composition, id: string) => [...c.shown, ...c.suppressed].filter((x) => x.observation.ruleId === id);
const notFired = (c: Composition, id: string) => c.notFired.find((r) => r.ruleId === id);

describe('section 3 evaluates PERF-06, PERF-07 and PERF-10 on each scope', () => {
  test('the family: PERF-06 attention on Quebec with both tenors, both figures and the benchmark\'s name', () => {
    const c = run('family');
    const all6 = c.shown.filter((x) => x.observation.ruleId === 'PERF-06');
    // W-53c: Papa (3Y 10.00 against Nifty 500 - TRI 12.00, 1Y ahead) is a watch, shown with its evidence
    assert.deepEqual(all6.filter((x) => x.observation.severity === 'watch').map((x) => [x.text!.parts.evidence, x.text!.parts.implication]),
      [['Papa Flexi Cap Fund-Reg(G) 1Y: 10.00% against Nifty 500 - TRI 9.00%, 1.00 pp ahead; Papa Flexi Cap Fund-Reg(G) 3Y: 10.00% against Nifty 500 - TRI 12.00%, 2.00 pp behind.',
        'Papa Flexi Cap Fund-Reg(G) lags on the 3Y reading only, so it warrants continued monitoring.']], 'W-93: the watch says continued monitoring');
    const p6 = all6.filter((x) => x.observation.severity === 'attention');
    assert.equal(p6.length, 1);
    const x = p6[0]!;
    assert.equal(x.observation.severity, 'attention');
    assert.equal(x.text!.parts.diagnosis, 'Quebec Large Cap Fund-Reg(G) lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring.');
    assert.equal(x.text!.parts.evidence, 'Quebec Large Cap Fund-Reg(G) 1Y: 8.00% against Nifty 100 - TRI 9.00%, 1.00 pp behind; Quebec Large Cap Fund-Reg(G) 3Y: 12.00% against Nifty 100 - TRI 13.50%, 1.50 pp behind.');
    assert.equal(x.text!.parts.implication, '', 'W-93: an attention finding leaves the monitoring sentence out');
    assert.equal(x.withheldParts, undefined, 'W-82: the bank\'s words print (owner\'s ruling)');
    const vm = observationsVM(c, {});
    const card = vm.groups.flatMap((g) => g.items).find((k) => k.ruleId === 'PERF-06' && k.severity === 'attention')!;
    assert.deepEqual(card.parts.map((p) => p.label), ['Evidence', 'Diagnosis']);
    assert.ok(card.parts.every((p) => p.text !== WORDING_AWAITING_OWNER), 'no PERF-06 card carries the mark');
  });

  test('the family: PERF-07 fires with the gap 3.50 (Papa 20% at 10.00, Romeo 5% at 13.50)', () => {
    const p7 = perf(run('family'), 'PERF-07');
    assert.equal(p7.length, 1);
    // W-116 (D28): each fund gains a label item, PERF-06's own 3Y line, after its share item
    const ev = p7[0]!.observation.evidence.map((e) => [e.metric.replace(/\[.*\]/, '[]'), typeof e.value === 'string' ? e.value : Math.round(Number(e.value) * 1e6) / 1e6]);
    const lines = ev.filter(([m]) => m === 'perf.byFund[].r3y-vs-bm3y').map(([, v]) => v as string);
    assert.deepEqual(ev.filter(([m]) => m !== 'perf.byFund[].r3y-vs-bm3y'), [['perf.byFund[].r3y', 10], ['quants.fundShare[]', 20], ['perf.byFund[].r3y', 13.5], ['quants.fundShare[]', 5]]);
    assert.deepEqual(ev.map(([m]) => m), ['perf.byFund[].r3y', 'quants.fundShare[]', 'perf.byFund[].r3y-vs-bm3y', 'perf.byFund[].r3y', 'quants.fundShare[]', 'perf.byFund[].r3y-vs-bm3y']);
    // W-116: the evidence part (D18/D28) follows the unchanged sentence; its lines are the items' lines
    assert.equal(p7[0]!.text!.full, `Papa Flexi Cap Fund-Reg(G) lag the same benchmark that Romeo Value Fund-Reg(G) beat. ${lines.join('; ')}.`);
    assert.deepEqual(lines, [
      'Papa Flexi Cap Fund-Reg(G) 3Y: 10.00% against Nifty 500 - TRI 12.00%, 2.00 pp behind',
      'Romeo Value Fund-Reg(G) 3Y: 13.50% against Nifty 500 - TRI 12.00%, 1.50 pp ahead',
    ]);
  });

  test('a client holding only one fund of the category shows no PERF-07; each client\'s shares are over its own book', () => {
    for (const label of [A, B]) {
      const c = run(keyOf(label));
      assert.deepEqual(perf(c, 'PERF-07'), [], label);
      assert.equal(notFired(c, 'PERF-07')?.kind, 'silent', label);
    }
    const a = run(keyOf(A));
    assert.equal(perf(a, 'PERF-06').filter((x) => x.observation.severity === 'attention').length, 1, 'Quebec is client A\'s');
    assert.equal(perf(run(keyOf(B)), 'PERF-06').length, 0, 'Romeo is ahead of its benchmark');
  });

  test('an advisor scope is evaluated on its own holdings too', () => {
    const adv = LT.scopes.find((s) => s.basis.key.startsWith('advisor:'))!;
    assert.equal(perf(run(adv.basis.key), 'PERF-07').length, 1, 'the one distributor holds all three');
  });

  test('a client\'s Quants from the store\'s tables equal a run of the engine on the client\'s holdings alone', () => {
    const s = LT.scopes.find((x) => x.basis.key === keyOf(A))!;
    const ids = new Set(s.basis.holdingIds);
    const H = REVIEW.holdings.filter((h) => ids.has(h.id));
    assert.deepEqual(
      portfolioQuants(H, PERF, { scope: s.basis.key, perfCoversMore: true }),
      portfolioQuants(H, computePerformance(H, SRC), { scope: s.basis.key }),
    );
  });

  test('PERF-10 is not evaluated on any scope: E-148 is not computed on screen, named', () => {
    for (const k of LT.scopes.map((s) => s.basis.key)) {
      const r = notFired(run(k), 'PERF-10');
      assert.equal(r?.kind, 'not-evaluated', k);
      assert.ok(r?.kind === 'not-evaluated' && r.missing.some((m) => m.reason.includes(DE_NOT_COMPUTED)), k);
    }
  });

  test('no performance tables: the three rules not evaluated, naming the missing input', () => {
    const c = run('family', { performance: null, holdings: REVIEW.holdings } as never);
    for (const id of ['PERF-06', 'PERF-07', 'PERF-10']) {
      const r = notFired(c, id);
      assert.ok(r?.kind === 'not-evaluated' && r.missing.some((m) => m.reason.includes(RETURNS_NOT_COMPUTED)), id);
    }
  });

  test('the five earlier rules print the same with and without the returns, on every scope', () => {
    const earlier = (c: Composition) => JSON.stringify({
      shown: c.shown.filter((x) => !x.observation.ruleId.startsWith('PERF-')).map((x) => [x.observation.id, x.text?.full ?? null]),
      suppressed: c.suppressed.filter((x) => !x.observation.ruleId.startsWith('PERF-')).map((x) => [x.observation.id, x.suppressedReason]),
      notFired: c.notFired.filter((r) => !r.ruleId.startsWith('PERF-')),
    });
    for (const k of LT.scopes.map((s) => s.basis.key)) assert.equal(earlier(run(k)), earlier(run(k, undefined)), k);
  });
});
