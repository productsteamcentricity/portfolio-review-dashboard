// covers: I-34 M5b D-029 E-132 U-61
// W-82: PERF-06's switch-review sentence prints as the diagnosis, the one approved exception to the no-advice check
// (owner's ruling of 7 Dec 2026). W-93: the sentence is now the owner's singular of 8 Dec 2026 ("Singular for one fund
// (Recommended)"), with grammar fills giving the plural for two or more funds (a default); W-101 (rulings of 10 Dec 2026):
// for funds lagging on any two or all three readings, its {lag_readings} fill a value of a frozen record; a watch (one
// reading) prints "continued monitoring" as its implication (wording a default). The exception is matched by identity
// (rule id, part, exact template text); every other rule and text stays withheld exactly as before, W-93's old template
// included.
// Known answers worked by hand on synthetic names and figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, APPROVED_ADVICE_EXCEPTIONS, composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { lintObservationText } from '../../../app/src/observations/lint.ts';
import { PERF_06, PERF_06_MONITOR_TEXT, PERF_06_SWITCH_TEXT } from '../../../app/src/observations/rules/perf-06.ts';
import { observationsVM, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { deckTextOf, hasWithheld } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import type { ObservationMode } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';

const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const row = (key: string, o: Record<string, unknown>) => ({ key, name: `${key} Fund`, category: 'Large Cap Fund', bench: 'Sample Benchmark TRI', ...o });
const run = (funds: unknown[], rule: AnyRule = PERF_06, mode: ObservationMode = 'RO') =>
  composeRun(evaluateRules([rule], { scopeKey: 'family', mode, asOf: '2026-10-31', metrics: { 'perf.byFund.vsBenchmark': val(funds) } }), [rule]);
const cards = (c: ReturnType<typeof run>, rule: AnyRule = PERF_06, edits: Record<string, ObservationEdit> = {}) =>
  observationsVM(c, edits, [rule]).groups.flatMap((g) => g.items);
/** W-93's diagnosis template, replaced by W-101: still withheld as the diagnosis. */
const W93_OLD = '{fund_list} {lag_verb} on both the {tenor_a} and {tenor_b} readings, so {pronoun} {warrant_verb} a switch review rather than continued monitoring.';
const TAIL = ', so they warrant a switch review rather than continued monitoring.';
const ALPHA = 'Alpha Fund lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring. '
  + 'Alpha Fund 1Y: 8.00% against Sample Benchmark TRI 9.00%, 1.00 pp behind; Alpha Fund 3Y: 12.00% against Sample Benchmark TRI 13.50%, 1.50 pp behind.';

describe('W-82, W-93: the owner\'s switch-review sentence prints whole (singular for one fund)', () => {
  test('a) Alpha 1Y 8 vs 9, 3Y 12 vs 13.5: the full text, nothing withheld, card [Evidence, Diagnosis], no mark, the same on C-13', () => {
    for (const mode of ['RO', 'RB'] as const) {
      const c = run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })], PERF_06, mode);
      assert.equal(c.shown.length, 1, mode);
      const x = c.shown[0]!;
      assert.equal(x.text!.full, ALPHA, mode);
      assert.equal(x.withheldParts, undefined);
      assert.deepEqual(x.lint, []);
      const [k] = cards(c);
      assert.deepEqual(k!.parts.map((p) => p.label), ['Evidence', 'Diagnosis']);
      assert.ok(k!.parts.every((p) => !p.text.includes(WORDING_AWAITING_OWNER)));
      assert.equal(k!.text, ALPHA);
      assert.equal(hasWithheld(k!), false, 'no "A part of PERF-06 is withheld" sentence on C-07 or C-13');
      assert.deepEqual(deckTextOf(k!), { text: ALPHA, edited: false, setAside: null });
    }
  });

  test('b) Alpha and Beta both behind on 3Y and 5Y: one finding naming both', () => {
    const c = run([row('Alpha', { r3y: 10, bm3y: 11, r5y: 9, bm5y: 10 }), row('Beta', { r3y: 8, bm3y: 11, r5y: 7, bm5y: 10 })]);
    assert.equal(c.shown.length, 1);
    assert.equal(c.shown[0]!.text!.parts.diagnosis, `Alpha Fund and Beta Fund lag on both the 3Y and 5Y readings${TAIL}`);
  });

  test('c) 1Y missing, 3Y 12 vs 13.5, 5Y 14 vs 15: quoted on 3Y and 5Y; the missing tenor is never behind', () => {
    const c = run([row('Alpha', { bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 })]);
    assert.equal(c.shown[0]!.text!.parts.diagnosis, 'Alpha Fund lags on both the 3Y and 5Y readings, so it warrants a switch review rather than continued monitoring.');
    assert.equal(c.shown[0]!.text!.parts.evidence, 'Alpha Fund 3Y: 12.00% against Sample Benchmark TRI 13.50%, 1.50 pp behind; Alpha Fund 5Y: 14.00% against Sample Benchmark TRI 15.00%, 1.00 pp behind.');
  });

  test('d) behind on 1Y, 3Y and 5Y: the owner\'s "Name all three" sentence (W-101), three evidence lines', () => {
    const c = run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 15 })]);
    const x = c.shown[0]!;
    assert.equal(x.observation.subject, 'behind on 1Y+3Y+5Y');
    assert.equal(x.text!.parts.diagnosis, 'Alpha Fund lags on all three readings, 1Y, 3Y and 5Y, so it warrants a switch review rather than continued monitoring.');
    assert.equal(x.observation.evidence.length, 3);
    assert.equal(x.text!.parts.evidence.split('; ').length, 3);
  });

  test('e) one tenor behind (Papa 3Y 10 vs 12): a watch, no switch sentence, no mark, card [Evidence, Implication] (W-93)', () => {
    const c = run([row('Papa', { r1y: 10, bm1y: 9, r3y: 10, bm3y: 12 })]);
    const x = c.shown[0]!;
    assert.equal(x.observation.severity, 'watch');
    assert.equal(x.withheldParts, undefined);
    assert.equal(x.text!.full, 'Papa Fund 1Y: 10.00% against Sample Benchmark TRI 9.00%, 1.00 pp ahead; Papa Fund 3Y: 10.00% against Sample Benchmark TRI 12.00%, 2.00 pp behind. Papa Fund lags on the 3Y reading only, so it warrants continued monitoring.');
    assert.doesNotMatch(x.text!.full, ADVICE_WORDS);
    const [k] = cards(c);
    assert.deepEqual(k!.parts.map((p) => p.label), ['Evidence', 'Implication']);
    assert.equal(hasWithheld(k!), false);
  });

  test('f) scope: one entry; another rule with the same template, or PERF-06 with one word changed, is withheld', () => {
    assert.equal(APPROVED_ADVICE_EXCEPTIONS.length, 1);
    assert.deepEqual(APPROVED_ADVICE_EXCEPTIONS[0], {
      ruleId: 'PERF-06', part: 'diagnosis', template: PERF_06_SWITCH_TEXT,
      ruling: 'owner\'s rulings of 8, 9 and 10 Dec 2026 ("Singular for one fund (Recommended)"; "Name all three (Recommended)"; "Switch review" for a fund behind on 1Y and 5Y)',
    });
    assert.equal(PERF_06.templates!.RO.diagnosis, PERF_06_SWITCH_TEXT);
    assert.equal(PERF_06.templates!.RO.implication, PERF_06_MONITOR_TEXT);
    assert.equal(PERF_06.version, 1, 'kept at 1: ids and edit keys unchanged');
    assert.equal(ADVICE_WORDS.source, '\\b(?:should|consider|recommend|buy|sell|switch)');
    assert.equal(ADVICE_WORDS.flags, 'i');
    const funds = [row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })];
    const tpl = PERF_06.templates!.RO;
    const variants: AnyRule[] = [
      { ...PERF_06, id: 'PERF-99' } as AnyRule,
      { ...PERF_06, templates: { RO: { ...tpl, diagnosis: tpl.diagnosis.replace('{pronoun} {warrant_verb}', 'they warrant') } } } as AnyRule,
      { ...PERF_06, templates: { RO: { ...tpl, diagnosis: tpl.diagnosis.replace('a switch review', 'a switching review') } } } as AnyRule,
      // the same words in another part are not the approved entry either
      { ...PERF_06, templates: { RO: { ...tpl, diagnosis: '{fund_list} lag.', implication: PERF_06_SWITCH_TEXT } } } as AnyRule,
      // W-101: W-93's old template is no longer the approved entry (filled here so the part is not left out unfilled)
      {
        ...PERF_06, templates: { RO: { ...tpl, diagnosis: W93_OLD } },
        evaluate: (ctx: Parameters<typeof PERF_06.evaluate>[0]) => PERF_06.evaluate(ctx).map((f) => ({ ...f, fills: { ...f.fills, tenor_a: '1Y', tenor_b: '3Y' } })),
      } as AnyRule,
    ];
    const want = [['diagnosis'], ['diagnosis'], ['diagnosis'], ['implication'], ['diagnosis']];
    for (const [i, r] of variants.entries()) {
      const c = run(funds, r);
      const x = c.shown[0]!;
      assert.deepEqual(x.withheldParts, want[i], r.id);
      assert.doesNotMatch(x.text!.full, ADVICE_WORDS, r.id);
      assert.ok(cards(c, r)[0]!.parts.some((p) => p.text === WORDING_AWAITING_OWNER), r.id);
    }
  });

  test('g) an analyst edit with "switch" is free text: printed as typed when it passes the lint (the guard reads templates only)', () => {
    const c = run([row('Alpha', { r1y: 8, bm1y: 9, r3y: 12, bm3y: 13.5 })]);
    const [k0] = cards(c);
    const typed = 'Alpha Fund trails on two readings; a switch review is worth discussing.';
    assert.deepEqual(lintObservationText(typed), []);
    const edit: ObservationEdit = { key: k0!.key, scopeKey: 'family', ruleId: 'PERF-06', fingerprint: k0!.fingerprint, textGenerated: k0!.text!, text: typed, editedAt: '2026-12-07' };
    const [k] = cards(c, PERF_06, { [k0!.key]: edit });
    assert.equal(k!.edit!.text, typed);
    assert.deepEqual(k!.edit!.lint, []);
    assert.equal(k!.edit!.stale, false);
    assert.deepEqual(deckTextOf(k!), { text: typed, edited: true, setAside: null });
    // a stale edit is set aside and the generated text, now the approved words, prints
    const [s] = cards(c, PERF_06, { [k0!.key]: { ...edit, fingerprint: 'other' } });
    assert.deepEqual(deckTextOf(s!), { text: ALPHA, edited: false, setAside: 'stale' });
  });
});
