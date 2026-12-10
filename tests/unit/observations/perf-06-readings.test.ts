// covers: I-34 M5b D-029 D-039 E-132 U-61
// W-93: PERF-06 by which readings lag (owner's rulings of 8 and 9 Dec 2026; ticket check 5, W-93 amendments 1 to 8).
//   - The gap is the benchmark's figure minus the fund's, both AS PRINTED, in whole hundredths: 0.10 pp or more lags,
//     0.01 to 0.09 is in line (exactly 0.10 lagging: default). Never a raw float difference (12.10 - 12.00 < 0.10 in JS).
//   - Lagging on adjacent readings (3Y with 1Y or 5Y): attention, the owner's sentence (singular for one fund; the plural a
//     default). One reading, or 1Y and 5Y: watch, "continued monitoring" (wording a default). In line on every reading: no
//     card (owner question, option (a)). In-line tenors of a fund with a card: an evidence line "in line (0.09 pp behind)".
//   - Where it shows: the screen card, slide C-13 (deckTextOf), slide C-07's attention slot (partsText) and family line,
//     C-14's Threats status, and the Observations sheet (its slide column is deckTextOf, its evidence column the card's
//     Evidence part). Known answers worked by hand on synthetic names and figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, APPROVED_ADVICE_EXCEPTIONS, composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { lintObservationText } from '../../../app/src/observations/lint.ts';
import { reviewOnlySnapshotSlots } from '../../../app/src/observations/snapshot.ts';
import {
  adjacentReadings, behindLine, inLineLine, PERF_06, PERF_06_LAG_HUNDREDTHS, PERF_06_MONITOR_TEXT, PERF_06_SWITCH_TEXT,
  perfReadings, printedGapHundredths,
} from '../../../app/src/observations/rules/perf-06.ts';
import type { PerfFundRow } from '../../../app/src/observations/rules/perf-06.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import { deckTextOf } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { partsText } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { emptyStatus } from '../../../app/src/exports/pptx/components/C-14-swot.ts';
import type { Value } from '../../../app/src/model/value.ts';

const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const row = (key: string, o: Record<string, unknown>): PerfFundRow => ({ key, name: `${key} Fund`, category: 'Large Cap Fund', bench: 'Sample Benchmark TRI', ...o }) as PerfFundRow;
const run = (funds: unknown[], rule: AnyRule = PERF_06) =>
  composeRun(evaluateRules([rule], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { 'perf.byFund.vsBenchmark': val(funds) } }), [rule]);
const cards = (c: ReturnType<typeof run>, rule: AnyRule = PERF_06) => observationsVM(c, {}, [rule]).groups.flatMap((g) => g.items);
/** What each place prints for each card: severity, subject, the screen card's parts, C-13's text, C-07's attention line. */
const printedOf = (funds: unknown[]) => {
  const c = run(funds);
  return cards(c).map((k) => {
    const d = deckTextOf(k);
    return { severity: k.severity, subject: k.subject, parts: k.parts.map((p) => [p.label, p.text]), c13: 'text' in d ? d.text : null, c07: partsText(k) };
  });
};

const S1 = (t: string) => `Alpha Fund lags on both the ${t} readings, so it warrants a switch review rather than continued monitoring.`;
const L = (tenor: string, a: string, b: string, d: string) => `Alpha Fund ${tenor}: ${a}% against Sample Benchmark TRI ${b}%, ${d} pp behind`;
const IL = (tenor: string, a: string, b: string, d: string) => `Alpha Fund ${tenor}: ${a}% against Sample Benchmark TRI ${b}%, in line (${d} pp behind)`;

describe('W-93 amendment 1: the gap on the printed figures, in whole hundredths', () => {
  test('hand-worked gaps: 0.09 in line, 0.10 lagging, 12.104 and 12.095 print 12.10 (lagging), 12.005 v 12.10 in line', () => {
    const g = (a: number, b: number) => printedGapHundredths(row('A', { r1y: a, bm1y: b }), '1Y');
    assert.equal(PERF_06_LAG_HUNDREDTHS, 10);
    assert.equal(g(14, 14.09), 9);
    assert.ok(12.1 - 12 < 0.1, 'the float difference is below 0.10, which is why it is never used');
    assert.equal(g(12, 12.1), 10);
    assert.equal(g(12, 12.104), 10);
    assert.equal(g(12, 12.095), 10);
    assert.equal(g(12.005, 12.1), 9);
    assert.equal(g(11.996, 12.004), 0);
    assert.equal(g(10, 9), -100);
    assert.equal(printedGapHundredths(row('A', { bm1y: 9 }), '1Y'), null);
    assert.deepEqual(perfReadings(row('A', { r1y: 12, bm1y: 12.1, r3y: 14, bm3y: 14.09, r5y: 15, bm5y: 14 })), { lagging: ['1Y'], inLine: ['3Y'] });
    assert.equal(behindLine(row('Alpha', { r1y: 12, bm1y: 12.1 }), '1Y'), L('1Y', '12.00', '12.10', '0.10'));
    assert.equal(inLineLine(row('Alpha', { r5y: 14, bm5y: 14.09 }), '5Y'), IL('5Y', '14.00', '14.09', '0.09'));
  });

  test('over a grid of figures: the printed difference of every line equals the gap, and "0.10" or more is never in line', () => {
    let n = 0;
    for (let i = 0; i < 400; i += 1) {
      const a = 11.9 + i * 0.0007;
      for (const d of [0.0049, 0.005, 0.0951, 0.0949, 0.095, 0.0999, 0.1, 0.1001, 0.105, 0.11]) {
        const f = row('Alpha', { r3y: a, bm3y: a + d });
        const gap = printedGapHundredths(f, '3Y')!;
        const { lagging, inLine } = perfReadings(f);
        if (gap <= 0) { assert.deepEqual([lagging, inLine], [[], []]); continue; }
        const line = lagging.length > 0 ? behindLine(f, '3Y') : inLineLine(f, '3Y');
        const shown = /(\d+\.\d\d) pp behind/.exec(line)![1]!;
        assert.equal(shown, (gap / 100).toFixed(2), line);
        assert.equal(lagging.length > 0, Number(shown) >= 0.1, line);
        n += 1;
      }
    }
    assert.ok(n > 2000, String(n));
  });

  test('adjacency on the ladder 1Y, 3Y, 5Y', () => {
    assert.equal(adjacentReadings(['1Y', '3Y']), true);
    assert.equal(adjacentReadings(['3Y', '5Y']), true);
    assert.equal(adjacentReadings(['1Y', '3Y', '5Y']), true);
    assert.equal(adjacentReadings(['1Y', '5Y']), false);
    assert.equal(adjacentReadings(['3Y']), false);
  });
});

describe('W-93: the hand-worked cases on the real composer (screen card, C-13, C-07)', () => {
  test('A: 1Y 1.00 and 3Y 1.50 lag: attention, the owner\'s singular sentence, two lines', () => {
    const want = `${S1('1Y and 3Y')} ${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}.`;
    assert.deepEqual(printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })]), [{
      severity: 'attention', subject: 'behind on 1Y+3Y',
      parts: [['Evidence', `${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}.`], ['Diagnosis', S1('1Y and 3Y')]],
      c13: want, c07: `Evidence: ${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}. Diagnosis: ${S1('1Y and 3Y')}`,
    }]);
  });

  test('B: 3Y 2.00 and 5Y exactly 0.10 (14.00 v 14.10): lagging, attention on 3Y and 5Y, the line reads "0.10 pp behind"', () => {
    const [p] = printedOf([row('Alpha', { r3y: 12, bm3y: 14, r5y: 14, bm5y: 14.1 })]);
    assert.equal(p!.severity, 'attention');
    assert.equal(p!.subject, 'behind on 3Y+5Y');
    assert.equal(p!.c13, `${S1('3Y and 5Y')} ${L('3Y', '12.00', '14.00', '2.00')}; ${L('5Y', '14.00', '14.10', '0.10')}.`);
  });

  test('L, 0.104 and 0.095: 1Y 12.00 against 12.10 (or 12.104, 12.095, which print 12.10) lags: attention on 1Y and 3Y', () => {
    for (const bm1y of [12.1, 12.104, 12.095]) {
      const [p, more] = printedOf([row('Alpha', { r1y: 12, bm1y, r3y: 12, bm3y: 13.5 })]);
      assert.equal(more, undefined);
      assert.equal(p!.severity, 'attention', String(bm1y));
      assert.equal(p!.c13, `${S1('1Y and 3Y')} ${L('1Y', '12.00', '12.10', '0.10')}; ${L('3Y', '12.00', '13.50', '1.50')}.`, String(bm1y));
    }
  });

  test('C: 3Y 2.00 lags, 5Y 0.09 in line: watch on 3Y, the monitoring sentence, the 5Y in-line line', () => {
    const ev = `${L('3Y', '12.00', '14.00', '2.00')}; ${IL('5Y', '14.00', '14.09', '0.09')}.`;
    const imp = 'Alpha Fund lags on the 3Y reading only, so it warrants continued monitoring.';
    assert.deepEqual(printedOf([row('Alpha', { r3y: 12, bm3y: 14, r5y: 14, bm5y: 14.09 })]), [{
      severity: 'watch', subject: 'behind on 3Y', parts: [['Evidence', ev], ['Implication', imp]], c13: `${ev} ${imp}`, c07: `Evidence: ${ev} Implication: ${imp}`,
    }]);
  });

  test('D and E: 1Y and 5Y lag, 3Y ahead (D) or missing (E): watch "behind on 1Y+5Y", not consecutive', () => {
    const ev = `${L('1Y', '8.00', '9.00', '1.00')}; ${L('5Y', '14.00', '15.00', '1.00')}.`;
    const imp = 'Alpha Fund lags on the 1Y and 5Y readings, which are not consecutive, so it warrants continued monitoring.';
    for (const r3 of [{ r3y: 14, bm3y: 13 }, { bm3y: 13 }]) {
      const c = run([row('Alpha', { r1y: 8, bm1y: 9, r5y: 14, bm5y: 15, ...r3 })]);
      assert.equal(c.shown.length, 1);
      const x = c.shown[0]!;
      assert.deepEqual([x.observation.severity, x.observation.subject, x.materiality], ['watch', 'behind on 1Y+5Y', 0], 'materiality 0 without shares');
      assert.deepEqual(x.text!.parts, { diagnosis: '', evidence: ev, implication: imp });
      // amendment 4: the subject and the evidence are the lagging lines as before, so the edit key and fingerprint hold
      assert.deepEqual(x.observation.evidence.map((e) => [e.metric, e.value, e.unit]), [
        ['perf.byFund[Alpha].r1y-vs-bm1y', L('1Y', '8.00', '9.00', '1.00'), 'label'], ['perf.byFund[Alpha].r5y-vs-bm5y', L('5Y', '14.00', '15.00', '1.00'), 'label'],
      ]);
    }
  });

  test('3Y and 5Y lag: attention on 3Y and 5Y', () => {
    const [p] = printedOf([row('Alpha', { r3y: 12, bm3y: 14, r5y: 14, bm5y: 15 })]);
    assert.deepEqual([p!.severity, p!.subject], ['attention', 'behind on 3Y+5Y']);
    assert.equal(p!.c13, `${S1('3Y and 5Y')} ${L('3Y', '12.00', '14.00', '2.00')}; ${L('5Y', '14.00', '15.00', '1.00')}.`);
  });

  test('F: all three lag: attention quoted on 3Y and 5Y (true), three lines', () => {
    const [p] = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 })]);
    assert.deepEqual([p!.severity, p!.subject], ['attention', 'behind on 3Y+5Y']);
    assert.equal(p!.c13, `${S1('3Y and 5Y')} ${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}; ${L('5Y', '14.00', '15.00', '1.00')}.`);
  });

  test('G and H: in line on one or two readings and lagging on none: no card, the rule is silent (option (a))', () => {
    for (const f of [row('Alpha', { r1y: 9.95, bm1y: 10 }), row('Alpha', { r1y: 9.95, bm1y: 10, r3y: 12, bm3y: 12.09, r5y: 15, bm5y: 14 })]) {
      const r = evaluateRules([PERF_06], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { 'perf.byFund.vsBenchmark': val([f]) } }).results[0]!;
      assert.equal(r.kind, 'silent');
      assert.deepEqual(printedOf([f]), []);
    }
  });

  test('I: 1Y exactly 0.10 only: watch, the monitoring sentence', () => {
    const [p] = printedOf([row('Alpha', { r1y: 12, bm1y: 12.1 })]);
    assert.deepEqual([p!.severity, p!.subject], ['watch', 'behind on 1Y']);
    assert.equal(p!.c13, `${L('1Y', '12.00', '12.10', '0.10')}. Alpha Fund lags on the 1Y reading only, so it warrants continued monitoring.`);
  });

  test('J: 1Y 1.00 lags, 3Y 0.09 in line: watch on 1Y, the in-line line in tenor order', () => {
    const [p] = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 12.09 })]);
    assert.deepEqual([p!.severity, p!.subject], ['watch', 'behind on 1Y']);
    assert.equal(p!.c13, `${L('1Y', '8.00', '9.00', '1.00')}; ${IL('3Y', '12.00', '12.09', '0.09')}. Alpha Fund lags on the 1Y reading only, so it warrants continued monitoring.`);
  });

  test('K: equal, ahead, or 11.996 v 12.004 (prints 12.00 v 12.00): not behind, no line', () => {
    assert.deepEqual(printedOf([row('Alpha', { r1y: 9, bm1y: 9, r3y: 14, bm3y: 13, r5y: 11.996, bm5y: 12.004 })]), []);
    const c = run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 11.996, bm5y: 12.004 })]);
    assert.equal(c.shown[0]!.observation.evidence.length, 1, 'only the 1Y line');
  });

  test('M: Alpha and Beta both 1Y+3Y: one attention, plural; Alpha 1Y+3Y and Beta 3Y+5Y: two findings, singular each', () => {
    const [p, none] = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 }), row('Beta', { r1y: 7, bm1y: 9, r3y: 11, bm3y: 13.5 })]);
    assert.equal(none, undefined);
    assert.equal(p!.parts[1]![1], 'Alpha Fund and Beta Fund lag on both the 1Y and 3Y readings, so they warrant a switch review rather than continued monitoring.');
    const two = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 }), row('Beta', { r3y: 11, bm3y: 13.5, r5y: 9, bm5y: 10 })]);
    assert.deepEqual(two.map((x) => x.parts.find((q) => q[0] === 'Diagnosis')![1]), [
      S1('1Y and 3Y'), 'Beta Fund lags on both the 3Y and 5Y readings, so it warrants a switch review rather than continued monitoring.',
    ]);
  });

  test('N and O: Alpha and Beta both 1Y only (N) or both 1Y+5Y (O): one watch each, plural; different sets: one finding per set', () => {
    const n = printedOf([row('Alpha', { r1y: 8, bm1y: 9 }), row('Beta', { r1y: 7, bm1y: 9, r3y: 13, bm3y: 13.05 })]);
    assert.equal(n.length, 1);
    assert.equal(n[0]!.c13, 'Alpha Fund 1Y: 8.00% against Sample Benchmark TRI 9.00%, 1.00 pp behind; Beta Fund 1Y: 7.00% against Sample Benchmark TRI 9.00%, 2.00 pp behind; '
      + 'Beta Fund 3Y: 13.00% against Sample Benchmark TRI 13.05%, in line (0.05 pp behind). Alpha Fund and Beta Fund lag on the 1Y reading only, so they warrant continued monitoring.');
    const o = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 13, bm5y: 15 })]);
    assert.deepEqual(o.map((x) => [x.subject, x.parts[1]![1]]), [['behind on 1Y+5Y', 'Alpha Fund and Beta Fund lag on the 1Y and 5Y readings, which are not consecutive, so they warrant continued monitoring.']]);
    const sets = printedOf([row('Alpha', { r1y: 8, bm1y: 9 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 13, bm5y: 15 }), row('Gamma', { r3y: 7, bm3y: 9 })]);
    assert.deepEqual(sets.map((x) => x.subject), ['behind on 1Y', 'behind on 1Y+5Y', 'behind on 3Y']);
  });

  test('P: no comparable reading: "not evaluated", as before', () => {
    const r = evaluateRules([PERF_06], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { 'perf.byFund.vsBenchmark': { kind: 'missing', status: 'NOT AVAILABLE', reason: 'no benchmark' } as never } }).results[0]!;
    assert.equal(r.kind, 'not-evaluated');
  });

  test('amendment 3: an in-line line is an evidence item too (metric and unit as a lagging one), in tenor order', () => {
    const c = run([row('Alpha', { r1y: 9.95, bm1y: 10, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 })]);
    assert.deepEqual(c.shown[0]!.observation.evidence.map((e) => [e.metric, e.value, e.unit]), [
      ['perf.byFund[Alpha].r1y-vs-bm1y', IL('1Y', '9.95', '10.00', '0.05'), 'label'],
      ['perf.byFund[Alpha].r3y-vs-bm3y', L('3Y', '12.00', '13.50', '1.50'), 'label'],
      ['perf.byFund[Alpha].r5y-vs-bm5y', L('5Y', '14.00', '15.00', '1.00'), 'label'],
    ]);
    // a finding that gains an in-line line gets a new fingerprint (a stored edit on it is set aside)
    const without = run([row('Alpha', { r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 })]).shown[0]!.observation;
    assert.equal(without.subject, c.shown[0]!.observation.subject);
    assert.notEqual(without.fingerprint, c.shown[0]!.observation.fingerprint);
  });
});

describe('W-93: the guard, the lint, and the other places the change shows (amendment 5)', () => {
  test('the approved exception is exactly the template the rule prints; one word changed is withheld; the monitoring sentence needs no exception', () => {
    assert.deepEqual(APPROVED_ADVICE_EXCEPTIONS.map((x) => [x.ruleId, x.part, x.template]), [['PERF-06', 'diagnosis', PERF_06_SWITCH_TEXT]]);
    assert.equal(PERF_06.templates!.RO.diagnosis, PERF_06_SWITCH_TEXT);
    assert.equal(PERF_06.templates!.RO.implication, PERF_06_MONITOR_TEXT);
    assert.doesNotMatch(PERF_06_MONITOR_TEXT, ADVICE_WORDS);
    const tpl = PERF_06.templates!.RO;
    const changed = { ...PERF_06, templates: { RO: { ...tpl, diagnosis: tpl.diagnosis.replace('rather than', 'instead of') } } } as AnyRule;
    const c = run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })], changed);
    assert.deepEqual(c.shown[0]!.withheldParts, ['diagnosis']);
    assert.ok(cards(c, changed)[0]!.parts.some((p) => p.text === WORDING_AWAITING_OWNER));
  });

  test('every sentence and line passes the text lint', () => {
    const texts = [
      ...printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 14.09 })]).map((p) => p.c13!),
      ...printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 13, bm5y: 15 })]).map((p) => p.c13!),
      ...printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 12.09 })]).map((p) => p.c13!),
    ];
    assert.equal(texts.length, 3);
    for (const t of texts) assert.deepEqual(lintObservationText(t), [], t);
  });

  test('C-07: an attention finding fills the attention slot; a watch leaves it but still counts as a fired fund-quality fact', () => {
    const att = reviewOnlySnapshotSlots(run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })]));
    assert.deepEqual(att.attention.map((x) => x.observation.subject), ['behind on 1Y+3Y']);
    const w = reviewOnlySnapshotSlots(run([row('Alpha', { r1y: 8, bm1y: 9, r5y: 14, bm5y: 15 })]));
    assert.deepEqual(w.attention, [], '1Y and 5Y: a watch now, out of the attention slot');
    assert.equal(w.families.find((f) => f.family === 'fund-quality')!.neutralFactNeeded, false);
  });

  test('in line on every reading: no PERF-06 finding, so C-07 needs the fund-quality fact line and C-14 says "did not fire: PERF-06"', () => {
    const c = run([row('Alpha', { r1y: 9.95, bm1y: 10, r3y: 12, bm3y: 12.09 })]);
    assert.equal(c.shown.length, 0);
    assert.equal(reviewOnlySnapshotSlots(c).families.find((f) => f.family === 'fund-quality')!.neutralFactNeeded, true);
    const vm = observationsVM(c, {}, [PERF_06]);
    assert.equal(emptyStatus('T', { composition: c, vm, rules: [PERF_06] }), 'Threats, the rules that feed it and did not fire: did not fire: PERF-06.');
  });
});
