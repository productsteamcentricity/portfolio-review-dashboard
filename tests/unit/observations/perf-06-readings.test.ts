// covers: I-34 M5b D-029 D-039 E-132 U-61
// W-93: PERF-06 by which readings lag (owner's rulings of 8 and 9 Dec 2026; ticket check 5, W-93 amendments 1 to 8).
//   - The gap is the benchmark's figure minus the fund's, both AS PRINTED, in whole hundredths: 0.10 pp or more lags,
//     0.01 to 0.09 is in line (exactly 0.10 lagging: default). Never a raw float difference (12.10 - 12.00 < 0.10 in JS).
//   - W-101 (rulings of 10 Dec 2026; ticket check 6): lagging on any two readings or all three: attention, the owner's
//     sentence (singular for one fund; the plural a default), its readings phrase a value of PERF_06_SWITCH_READINGS.
//     Exactly one reading: watch, "continued monitoring" (wording a default). In line on every reading: no card (owner
//     question, option (a)). In-line tenors of a fund with a card: an evidence line "in line (0.09 pp behind)".
//   - Where it shows: the screen card, slide C-13 (deckTextOf), slide C-07's attention slot (partsText) and family line,
//     C-14's Threats status, and the Observations sheet (its slide column is deckTextOf, its evidence column the card's
//     Evidence part). Known answers worked by hand on synthetic names and figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, fillTemplate } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, APPROVED_ADVICE_EXCEPTIONS, composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { lintObservationText } from '../../../app/src/observations/lint.ts';
import { reviewOnlySnapshotSlots } from '../../../app/src/observations/snapshot.ts';
import {
  aheadOrLevelLine, behindLine, inLineLine, PERF_06, PERF_06_LAG_HUNDREDTHS, PERF_06_MONITOR_TEXT, PERF_06_SWITCH_READINGS, PERF_06_SWITCH_TEXT,
  PERF_TENORS, perfReadings, printedGapHundredths,
} from '../../../app/src/observations/rules/perf-06.ts';
import type { PerfFundRow } from '../../../app/src/observations/rules/perf-06.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import { deckTextOf } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { partsText } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { emptyStatus } from '../../../app/src/exports/pptx/components/C-14-swot.ts';
import { deckWords } from '../../../app/src/commentary/observations.ts'; // CR-0041: the sheet's Slide Text is in the slide's words
import { observationsSheet } from '../../../app/src/exports/xlsx/sheets/observations.ts';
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
const ALL3 = 'Alpha Fund lags on all three readings, 1Y, 3Y and 5Y, so it warrants a switch review rather than continued monitoring.';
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

});

describe('W-93: the hand-worked cases on the real composer (screen card, C-13, C-07)', () => {
  test('A: 1Y 1.00 and 3Y 1.50 lag: attention, the owner\'s singular sentence, two lines', () => {
    const want = `${S1('1Y and 3Y')} ${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}.`;
    assert.deepEqual(printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })]), [{
      severity: 'attention', subject: 'behind on 1Y+3Y',
      parts: [['Evidence', `${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}.`], ['Diagnosis', S1('1Y and 3Y')]],
      c13: want, c07: `Diagnosis: ${S1('1Y and 3Y')} Evidence: ${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}.`,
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
      severity: 'watch', subject: 'behind on 3Y', parts: [['Evidence', ev], ['Implication', imp]], c13: `${ev} ${imp}`, c07: `Implication: ${imp} Evidence: ${ev}`,
    }]);
  });

  test('D and E: 1Y and 5Y lag, 3Y ahead (D) or missing (E): attention "behind on 1Y+5Y", the owner\'s "Switch review" (W-101); D prints its 3Y ahead line, so the two cards differ (fix 1)', () => {
    const ahead = `Alpha Fund 3Y: 14.00% against Sample Benchmark TRI 13.00%, 1.00 pp ahead`;
    const want = {
      D: { ev: `${L('1Y', '8.00', '9.00', '1.00')}; ${ahead}; ${L('5Y', '14.00', '15.00', '1.00')}.`, items: [['perf.byFund[Alpha].r1y-vs-bm1y', L('1Y', '8.00', '9.00', '1.00'), 'label'], ['perf.byFund[Alpha].r3y-vs-bm3y', ahead, 'label'], ['perf.byFund[Alpha].r5y-vs-bm5y', L('5Y', '14.00', '15.00', '1.00'), 'label']] },
      E: { ev: `${L('1Y', '8.00', '9.00', '1.00')}; ${L('5Y', '14.00', '15.00', '1.00')}.`, items: [['perf.byFund[Alpha].r1y-vs-bm1y', L('1Y', '8.00', '9.00', '1.00'), 'label'], ['perf.byFund[Alpha].r5y-vs-bm5y', L('5Y', '14.00', '15.00', '1.00'), 'label']] },
    };
    const full: string[] = [];
    for (const [k, r3] of [['D', { r3y: 14, bm3y: 13 }], ['E', { bm3y: 13 }]] as const) {
      const c = run([row('Alpha', { r1y: 8, bm1y: 9, r5y: 14, bm5y: 15, ...r3 })]);
      assert.equal(c.shown.length, 1);
      const x = c.shown[0]!;
      assert.deepEqual([x.observation.severity, x.observation.subject, x.materiality], ['attention', 'behind on 1Y+5Y', 0], 'materiality 0 without shares');
      assert.deepEqual(x.text!.parts, { diagnosis: S1('1Y and 5Y'), evidence: want[k].ev, implication: '' }, k);
      assert.deepEqual(x.observation.evidence.map((e) => [e.metric, e.value, e.unit]), want[k].items, k);
      assert.equal(x.text!.full, `${S1('1Y and 5Y')} ${want[k].ev}`, k);
      full.push(x.text!.full);
    }
    assert.notEqual(full[0], full[1], 'a reading ahead never prints as a missing figure');
  });

  test('3Y and 5Y lag: attention on 3Y and 5Y', () => {
    const [p] = printedOf([row('Alpha', { r3y: 12, bm3y: 14, r5y: 14, bm5y: 15 })]);
    assert.deepEqual([p!.severity, p!.subject], ['attention', 'behind on 3Y+5Y']);
    assert.equal(p!.c13, `${S1('3Y and 5Y')} ${L('3Y', '12.00', '14.00', '2.00')}; ${L('5Y', '14.00', '15.00', '1.00')}.`);
  });

  test('F: all three lag: attention "behind on 1Y+3Y+5Y", the owner\'s "Name all three" sentence (W-101), three lines', () => {
    const [p] = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 })]);
    assert.deepEqual([p!.severity, p!.subject], ['attention', 'behind on 1Y+3Y+5Y']);
    assert.equal(p!.c13, `${ALL3} ${L('1Y', '8.00', '9.00', '1.00')}; ${L('3Y', '12.00', '13.50', '1.50')}; ${L('5Y', '14.00', '15.00', '1.00')}.`);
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

  test('K: equal, ahead, or 11.996 v 12.004 (prints 12.00 v 12.00): not behind, no card alone; beside a lagging reading an ahead and a level line (fix 1)', () => {
    assert.deepEqual(printedOf([row('Alpha', { r1y: 9, bm1y: 9, r3y: 14, bm3y: 13, r5y: 11.996, bm5y: 12.004 })]), []);
    const [p] = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 11.996, bm5y: 12.004 })]);
    assert.deepEqual([p!.severity, p!.subject], ['watch', 'behind on 1Y']);
    assert.equal(p!.c13, `${L('1Y', '8.00', '9.00', '1.00')}; Alpha Fund 3Y: 14.00% against Sample Benchmark TRI 13.00%, 1.00 pp ahead; `
      + 'Alpha Fund 5Y: 12.00% against Sample Benchmark TRI 12.00%, level. Alpha Fund lags on the 1Y reading only, so it warrants continued monitoring.');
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

  test('N and O: Alpha and Beta both 1Y only (N): one watch, plural; both 1Y+5Y (O): one attention, plural; one finding per set', () => {
    const n = printedOf([row('Alpha', { r1y: 8, bm1y: 9 }), row('Beta', { r1y: 7, bm1y: 9, r3y: 13, bm3y: 13.05 })]);
    assert.equal(n.length, 1);
    assert.equal(n[0]!.c13, 'Alpha Fund 1Y: 8.00% against Sample Benchmark TRI 9.00%, 1.00 pp behind; Beta Fund 1Y: 7.00% against Sample Benchmark TRI 9.00%, 2.00 pp behind; '
      + 'Beta Fund 3Y: 13.00% against Sample Benchmark TRI 13.05%, in line (0.05 pp behind). Alpha Fund and Beta Fund lag on the 1Y reading only, so they warrant continued monitoring.');
    const o = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 13, bm5y: 15 })]);
    assert.deepEqual(o.map((x) => [x.severity, x.subject, x.parts[1]![1]]), [['attention', 'behind on 1Y+5Y', 'Alpha Fund and Beta Fund lag on both the 1Y and 5Y readings, so they warrant a switch review rather than continued monitoring.']]);
    // attention groups first, then watch groups, each in order of first fund (ticket check 6 amendment 2)
    const sets = run([row('Alpha', { r1y: 8, bm1y: 9 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 13, bm5y: 15 }), row('Gamma', { r3y: 7, bm3y: 9 })]);
    assert.deepEqual(sets.shown.map((x) => x.observation.subject).sort(), ['behind on 1Y', 'behind on 1Y+5Y', 'behind on 3Y']);
    const f = PERF_06.evaluate({ t: { persistence_tenors: 2 }, values: { funds: [row('Alpha', { r1y: 8, bm1y: 9 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 13, bm5y: 15 }), row('Gamma', { r3y: 7, bm3y: 9 })] }, evidence: (_k: string, e: unknown) => e } as never);
    assert.deepEqual(f.map((x) => x.subject), ['behind on 1Y+5Y', 'behind on 1Y', 'behind on 3Y']);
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
      ...printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, r3y: 11, bm3y: 13.5, r5y: 13, bm5y: 15 })]).map((p) => p.c13!),
      ...printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 14.09 })]).map((p) => p.c13!),
      ...printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 13, bm5y: 15 })]).map((p) => p.c13!),
      ...printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 12.09 })]).map((p) => p.c13!),
    ];
    assert.equal(texts.length, 4);
    for (const t of texts) assert.deepEqual(lintObservationText(t), [], t);
  });

  test('C-07: an attention finding fills the attention slot; a watch leaves it but still counts as a fired fund-quality fact', () => {
    const att = reviewOnlySnapshotSlots(run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })]));
    assert.deepEqual(att.attention.map((x) => x.observation.subject), ['behind on 1Y+3Y']);
    const a15 = reviewOnlySnapshotSlots(run([row('Alpha', { r1y: 8, bm1y: 9, r5y: 14, bm5y: 15 })]));
    assert.deepEqual(a15.attention.map((x) => x.observation.subject), ['behind on 1Y+5Y'], 'W-101: 1Y and 5Y now FILLS the attention slot');
    const w = reviewOnlySnapshotSlots(run([row('Alpha', { r1y: 8, bm1y: 9 })]));
    assert.deepEqual(w.attention, [], 'one reading: a watch, out of the attention slot');
    assert.equal(w.families.find((f) => f.family === 'fund-quality')!.neutralFactNeeded, false);
  });

  test('in line on every reading: no PERF-06 finding, so C-07 needs the fund-quality fact line and C-14 says "did not fire: PERF-06"', () => {
    const c = run([row('Alpha', { r1y: 9.95, bm1y: 10, r3y: 12, bm3y: 12.09 })]);
    assert.equal(c.shown.length, 0);
    assert.equal(reviewOnlySnapshotSlots(c).families.find((f) => f.family === 'fund-quality')!.neutralFactNeeded, true);
    const vm = observationsVM(c, {}, [PERF_06]);
    // W-115a2 (D102, D103: counts, no rule id on the deck; nothing fired feeds Threats): was "Threats, the rules that feed it
    // and did not fire: did not fire: PERF-06."
    // One voice on the deck: 'found nothing' for 'did not fire'; the one rule passed here is every test behind the quadrant, so 'the test behind it'.
    assert.equal(emptyStatus('T', { composition: c, vm, rules: [PERF_06] }), 'Threats: no finding on the data supplied; the test behind it found nothing.');
  });
});

// ---- W-101 (owner's rulings of 10 Dec 2026; ticket check 6 amendments 1 to 8): any two readings or all three = attention,
// the switch-review sentence with its readings phrase from the frozen record; exactly one = watch, continued monitoring.
const W93_OLD = '{fund_list} {lag_verb} on both the {tenor_a} and {tenor_b} readings, so {pronoun} {warrant_verb} a switch review rather than continued monitoring.';
const B = (name: string) => (tenor: string, a: string, b: string, d: string) => `${name} Fund ${tenor}: ${a}% against Sample Benchmark TRI ${b}%, ${d} pp behind`;
const SW = (subj: string, readings: string, n = 1) => `${subj} ${n === 1 ? 'lags' : 'lag'} on ${readings}, so ${n === 1 ? 'it warrants' : 'they warrant'} a switch review rather than continued monitoring.`;
const MON = (t: string) => `Alpha Fund lags on the ${t} reading only, so it warrants continued monitoring.`;
const sheetRowsOf = (funds: unknown[]) => {
  const c = run(funds);
  const sh = observationsSheet({ scopeLabel: 'Family', vm: observationsVM(c, {}, [PERF_06]), lead: null }, { asOnText: '31 Oct 2026', label: (id: string) => id });
  const keys = sh.columns.map((col) => col.key);
  return sh.rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] && r[i]!.kind === 'str' ? r[i]!.v : null])))
    .filter((r) => r.row === 'Observation');
};

describe('W-101: any two readings or all three, the frozen readings phrase, one exception', () => {
  test('amendment 7: the ladder is 1Y, 3Y and 5Y only', () => {
    assert.deepEqual(PERF_TENORS.map((t) => t[0]), ['1Y', '3Y', '5Y'], 'a new tenor reopens the owner question on far-apart readings (8 Dec)');
  });

  test('amendments 1 and 6: the template, the frozen record of four phrases (none advising), and exactly one guard exception', () => {
    assert.equal(PERF_06_SWITCH_TEXT, '{fund_list} {lag_verb} on {lag_readings}, so {pronoun} {warrant_verb} a switch review rather than continued monitoring.');
    assert.deepEqual({ ...PERF_06_SWITCH_READINGS }, {
      '1Y+3Y': 'both the 1Y and 3Y readings', '3Y+5Y': 'both the 3Y and 5Y readings', '1Y+5Y': 'both the 1Y and 5Y readings', '1Y+3Y+5Y': 'all three readings, 1Y, 3Y and 5Y',
    });
    assert.ok(Object.isFrozen(PERF_06_SWITCH_READINGS));
    for (const v of Object.values(PERF_06_SWITCH_READINGS)) assert.doesNotMatch(v, ADVICE_WORDS, v);
    assert.equal(APPROVED_ADVICE_EXCEPTIONS.length, 1);
    assert.deepEqual(APPROVED_ADVICE_EXCEPTIONS.map((x) => [x.ruleId, x.part, x.template]), [['PERF-06', 'diagnosis', PERF_06_SWITCH_TEXT]]);
  });

  test('the 1Y+3Y and 3Y+5Y sentences are byte-identical to W-93\'s template filled with the same two tenors', () => {
    for (const [o, a, b] of [[{ r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 }, '1Y', '3Y'], [{ r3y: 12, bm3y: 14, r5y: 14, bm5y: 15 }, '3Y', '5Y']] as const) {
      for (const funds of [[row('Alpha', o)], [row('Alpha', o), row('Beta', o)]]) {
        const x = run(funds).shown[0]!;
        const old = fillTemplate(W93_OLD, { ...x.observation.fills!, tenor_a: a, tenor_b: b });
        assert.deepEqual(old, { text: x.text!.parts.diagnosis }, `${a}+${b}, ${funds.length} fund(s)`);
      }
    }
  });

  test('one fund, the truth table: level, subject, the C-13 text (diagnosis then evidence, or evidence then implication)', () => {
    const L1 = L('1Y', '8.00', '9.00', '1.00');
    const L3 = L('3Y', '12.00', '13.50', '1.50');
    const L5 = L('5Y', '14.00', '15.00', '1.00');
    const cases: Array<[string, Record<string, number>, [string, string, string] | null]> = [
      ['none lagging', { r1y: 10, bm1y: 9, r3y: 14, bm3y: 13, r5y: 15, bm5y: 14 }, null],
      ['1Y alone', { r1y: 8, bm1y: 9 }, ['watch', 'behind on 1Y', `${L1}. ${MON('1Y')}`]],
      ['3Y alone', { r3y: 12, bm3y: 13.5 }, ['watch', 'behind on 3Y', `${L3}. ${MON('3Y')}`]],
      ['5Y alone', { r5y: 14, bm5y: 15 }, ['watch', 'behind on 5Y', `${L5}. ${MON('5Y')}`]],
      ['1Y+3Y, 5Y missing', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 }, ['attention', 'behind on 1Y+3Y', `${S1('1Y and 3Y')} ${L1}; ${L3}.`]],
      ['1Y+3Y, 5Y in line', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 14.09 }, ['attention', 'behind on 1Y+3Y', `${S1('1Y and 3Y')} ${L1}; ${L3}; ${IL('5Y', '14.00', '14.09', '0.09')}.`]],
      ['3Y+5Y, 1Y missing', { r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 }, ['attention', 'behind on 3Y+5Y', `${S1('3Y and 5Y')} ${L3}; ${L5}.`]],
      ['3Y+5Y, 1Y in line', { r1y: 8.95, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 }, ['attention', 'behind on 3Y+5Y', `${S1('3Y and 5Y')} ${IL('1Y', '8.95', '9.00', '0.05')}; ${L3}; ${L5}.`]],
      ['1Y+5Y, 3Y ahead', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 14, bm5y: 15 }, ['attention', 'behind on 1Y+5Y', `${S1('1Y and 5Y')} ${L1}; Alpha Fund 3Y: 14.00% against Sample Benchmark TRI 13.00%, 1.00 pp ahead; ${L5}.`]],
      ['1Y+5Y, 3Y in line', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 12.09, r5y: 14, bm5y: 15 }, ['attention', 'behind on 1Y+5Y', `${S1('1Y and 5Y')} ${L1}; ${IL('3Y', '12.00', '12.09', '0.09')}; ${L5}.`]],
      ['1Y+5Y, no 3Y figure', { r1y: 8, bm1y: 9, bm3y: 13, r5y: 14, bm5y: 15 }, ['attention', 'behind on 1Y+5Y', `${S1('1Y and 5Y')} ${L1}; ${L5}.`]],
      ['all three', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 }, ['attention', 'behind on 1Y+3Y+5Y', `${ALL3} ${L1}; ${L3}; ${L5}.`]],
    ];
    for (const [name, o, want] of cases) {
      const got = printedOf([row('Alpha', o)]);
      if (want === null) { assert.deepEqual(got, [], name); continue; }
      assert.equal(got.length, 1, name);
      assert.deepEqual([got[0]!.severity, got[0]!.subject, got[0]!.c13], want, name);
    }
  });

  test('several funds: the all-three plural (amendment 4), six lines Alpha then Beta; 1Y+5Y plural', () => {
    const a = B('Alpha');
    const b = B('Beta');
    const [p, none] = printedOf([
      row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, r3y: 11, bm3y: 13.5, r5y: 13, bm5y: 15 }),
    ]);
    assert.equal(none, undefined);
    assert.deepEqual([p!.severity, p!.subject], ['attention', 'behind on 1Y+3Y+5Y']);
    assert.equal(p!.c13, 'Alpha Fund and Beta Fund lag on all three readings, 1Y, 3Y and 5Y, so they warrant a switch review rather than continued monitoring. '
      + `${a('1Y', '8.00', '9.00', '1.00')}; ${a('3Y', '12.00', '13.50', '1.50')}; ${a('5Y', '14.00', '15.00', '1.00')}; `
      + `${b('1Y', '7.00', '9.00', '2.00')}; ${b('3Y', '11.00', '13.50', '2.50')}; ${b('5Y', '13.00', '15.00', '2.00')}.`);
    const [q] = printedOf([row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, bm3y: 13, r5y: 13, bm5y: 15 })]);
    assert.deepEqual([q!.severity, q!.subject, q!.parts.find((x) => x[0] === 'Diagnosis')![1]], ['attention', 'behind on 1Y+5Y', SW('Alpha Fund and Beta Fund', 'both the 1Y and 5Y readings', 2)]);
  });

  test('the mixed book: Alpha 1Y+3Y, Beta 1Y+5Y, Gamma all three: three attention cards, singular each; C-07 takes three PERF-06 slots (amendment 8)', () => {
    const funds = [
      row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 }),
      row('Beta', { r1y: 7, bm1y: 9, r3y: 14, bm3y: 13, r5y: 13, bm5y: 15 }),
      row('Gamma', { r1y: 6, bm1y: 9, r3y: 10, bm3y: 13.5, r5y: 12, bm5y: 15 }),
    ];
    const got = printedOf(funds).map((p) => [p.severity, p.subject, p.parts.find((x) => x[0] === 'Diagnosis')![1]]).sort((x, y) => x[1]!.localeCompare(y[1]!));
    assert.deepEqual(got, [
      ['attention', 'behind on 1Y+3Y', SW('Alpha Fund', 'both the 1Y and 3Y readings')],
      ['attention', 'behind on 1Y+3Y+5Y', SW('Gamma Fund', 'all three readings, 1Y, 3Y and 5Y')],
      ['attention', 'behind on 1Y+5Y', SW('Beta Fund', 'both the 1Y and 5Y readings')],
    ]);
    const slots = reviewOnlySnapshotSlots(run(funds)).attention.filter((x) => x.observation.ruleId === 'PERF-06');
    assert.equal(slots.length, 3);
  });

  test('amendment 6: over all 4^3 states of a fund (lag, in line, ahead, missing per tenor), the level follows the count of lagging readings', () => {
    const states = { lag: [8, 9], inline: [8.95, 9], ahead: [10, 9], missing: null } as const;
    const keys = Object.keys(states) as Array<keyof typeof states>;
    const values = new Set(Object.values(PERF_06_SWITCH_READINGS));
    let n = 0;
    for (const s1 of keys) for (const s3 of keys) for (const s5 of keys) {
      const o: Record<string, number> = {};
      for (const [t, s] of [['1y', s1], ['3y', s3], ['5y', s5]] as const) {
        const v = states[s];
        if (v !== null) { o[`r${t}`] = v[0]; o[`bm${t}`] = v[1]; }
      }
      const lagging = (['1Y', '3Y', '5Y'] as const).filter((_, i) => [s1, s3, s5][i] === 'lag');
      const f = PERF_06.evaluate({ t: { persistence_tenors: 2 }, values: { funds: [row('Alpha', o)] }, evidence: (_k: string, e: unknown) => e } as never);
      const label = `${s1}/${s3}/${s5}`;
      n += 1;
      if (lagging.length === 0) { assert.deepEqual(f, [], label); continue; }
      assert.equal(f.length, 1, label);
      const x = f[0]!;
      assert.equal(x.subject, `behind on ${lagging.join('+')}`, label);
      if (lagging.length >= 2) {
        assert.equal(x.severity, 'attention', label);
        assert.ok(values.has(x.fills!.lag_readings!), label);
        assert.equal(x.fills!.lag_readings, PERF_06_SWITCH_READINGS[lagging.join('+')], label);
        assert.equal(x.fills!.monitor_readings, undefined, label);
      } else {
        assert.equal(x.severity, 'watch', label);
        assert.equal(x.fills!.lag_readings, undefined, label);
        assert.equal(x.fills!.monitor_readings, `the ${lagging[0]} reading only`, label);
      }
      assert.equal(x.fills!.tenor_a, undefined, label);
      assert.equal(x.fills!.tenor_b, undefined, label);
      // amendment 4: the all-three phrase needs a figure on every tenor
      if (x.fills!.lag_readings === PERF_06_SWITCH_READINGS['1Y+3Y+5Y']) assert.deepEqual([s1, s3, s5], ['lag', 'lag', 'lag'], label);
    }
    assert.equal(n, 64);
  });

  test('the record holds exactly the four sets two or three tenors can make; any other key has no phrase (evaluate then throws)', () => {
    assert.equal(PERF_06_SWITCH_READINGS['1Y+10Y' as string], undefined);
    assert.equal(Object.keys(PERF_06_SWITCH_READINGS).length, 4);
  });

  test('one fixture (1Y+5Y, 3Y in line): the screen card, C-07\'s attention slot, C-13 and the Observations sheet read the same', () => {
    const funds = [row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 12.09, r5y: 14, bm5y: 15 })];
    const ev = `${L('1Y', '8.00', '9.00', '1.00')}; ${IL('3Y', '12.00', '12.09', '0.09')}; ${L('5Y', '14.00', '15.00', '1.00')}.`;
    const dia = S1('1Y and 5Y');
    const [p] = printedOf(funds);
    assert.deepEqual(p!.parts, [['Evidence', ev], ['Diagnosis', dia]]);
    assert.equal(p!.c13, `${dia} ${ev}`);
    assert.equal(p!.c07, `Diagnosis: ${dia} Evidence: ${ev}`);
    const slot = reviewOnlySnapshotSlots(run(funds)).attention;
    assert.deepEqual(slot.map((x) => x.observation.subject), ['behind on 1Y+5Y']);
    const rows = sheetRowsOf(funds);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0]!.ruleId, rows[0]!.subject, rows[0]!.severity, rows[0]!.evidence, rows[0]!.generated, rows[0]!.slide], ['PERF-06', 'behind on 1Y+5Y', 'attention', ev, `${dia} ${ev}`, deckWords(`${dia} ${ev}`)]);
  });
});

// ---- W-101 fix 1 (financial review): every tenor with both figures of a fund that has a card prints a line (the owner's
// ruling of 10 Dec 2026, 'Accept both (Recommended)'); the words of the ahead and level lines are the Moderator's default
// wording, awaiting the owner. "in line" stays reserved for behind by under 0.10.
describe('W-101 fix 1: ahead and level lines', () => {
  const AH = (n: string, t: string, a: string, b: string, d: string) => `${n} Fund ${t}: ${a}% against Sample Benchmark TRI ${b}%, ${d} pp ahead`;
  const LV = (n: string, t: string, a: string) => `${n} Fund ${t}: ${a}% against Sample Benchmark TRI ${a}%, level`;

  test('the line forms: ahead (0.05 prints "0.05 pp ahead", never "in line"), level on the printed figures, none for a missing figure', () => {
    assert.equal(aheadOrLevelLine(row('Alpha', { r3y: 14, bm3y: 13 }), '3Y'), AH('Alpha', '3Y', '14.00', '13.00', '1.00'));
    assert.equal(aheadOrLevelLine(row('Alpha', { r3y: 13.05, bm3y: 13 }), '3Y'), AH('Alpha', '3Y', '13.05', '13.00', '0.05'));
    assert.equal(aheadOrLevelLine(row('Alpha', { r3y: 12.004, bm3y: 11.996 }), '3Y'), LV('Alpha', '3Y', '12.00'));
    assert.equal(aheadOrLevelLine(row('Alpha', { r1y: -1, bm1y: -3.5 }), '1Y'), AH('Alpha', '1Y', '-1.00', '-3.50', '2.50'));
  });

  test('watch, one fund: 3Y lags, 1Y ahead by 0.05, 5Y level', () => {
    const [p] = printedOf([row('Alpha', { r1y: 9.05, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 15, bm5y: 15 })]);
    assert.deepEqual([p!.severity, p!.subject], ['watch', 'behind on 3Y']);
    assert.equal(p!.c13, `${AH('Alpha', '1Y', '9.05', '9.00', '0.05')}; ${L('3Y', '12.00', '13.50', '1.50')}; ${LV('Alpha', '5Y', '15.00')}. ${MON('3Y')}`);
  });

  test('attention, several funds: Alpha and Beta lag on 1Y and 5Y; Alpha 3Y ahead, Beta 3Y level; lines grouped by fund in tenor order', () => {
    const [p, none] = printedOf([
      row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 14, bm5y: 15 }), row('Beta', { r1y: 7, bm1y: 9, r3y: 13, bm3y: 13, r5y: 13, bm5y: 15 }),
    ]);
    assert.equal(none, undefined);
    const b = B('Beta');
    assert.deepEqual([p!.severity, p!.subject], ['attention', 'behind on 1Y+5Y']);
    assert.equal(p!.c13, `${SW('Alpha Fund and Beta Fund', 'both the 1Y and 5Y readings', 2)} ${L('1Y', '8.00', '9.00', '1.00')}; ${AH('Alpha', '3Y', '14.00', '13.00', '1.00')}; `
      + `${L('5Y', '14.00', '15.00', '1.00')}; ${b('1Y', '7.00', '9.00', '2.00')}; ${LV('Beta', '3Y', '13.00')}; ${b('5Y', '13.00', '15.00', '2.00')}.`);
  });

  test('watch, several funds: Alpha and Beta lag on 1Y only; Beta ahead on 5Y', () => {
    const [p] = printedOf([row('Alpha', { r1y: 8, bm1y: 9 }), row('Beta', { r1y: 7, bm1y: 9, r5y: 16, bm5y: 15 })]);
    assert.equal(p!.c13, `${L('1Y', '8.00', '9.00', '1.00')}; ${B('Beta')('1Y', '7.00', '9.00', '2.00')}; ${AH('Beta', '5Y', '16.00', '15.00', '1.00')}. `
      + 'Alpha Fund and Beta Fund lag on the 1Y reading only, so they warrant continued monitoring.');
  });

  test('ahead or level lines never create a card: a fund ahead on every reading, or level and in line, gets none; another fund\'s card does not print it', () => {
    assert.deepEqual(printedOf([row('Alpha', { r1y: 10, bm1y: 9, r3y: 14, bm3y: 13, r5y: 16, bm5y: 15 })]), []);
    assert.deepEqual(printedOf([row('Alpha', { r1y: 9, bm1y: 9, r3y: 12, bm3y: 12.09 })]), []);
    const [p, none] = printedOf([row('Alpha', { r1y: 8, bm1y: 9 }), row('Zulu', { r1y: 10, bm1y: 9, r3y: 14, bm3y: 13 })]);
    assert.equal(none, undefined);
    assert.equal(p!.c13, `${L('1Y', '8.00', '9.00', '1.00')}. ${MON('1Y')}`);
  });

  test('a card that gains an ahead line gets a new fingerprint (a stored edit on it is set aside); subject unchanged', () => {
    const withAhead = run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 14, bm5y: 15 })]).shown[0]!.observation;
    const noFigure = run([row('Alpha', { r1y: 8, bm1y: 9, r5y: 14, bm5y: 15 })]).shown[0]!.observation;
    assert.equal(withAhead.subject, noFigure.subject);
    assert.notEqual(withAhead.fingerprint, noFigure.fingerprint);
  });
});
