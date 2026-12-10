// covers: I-34 M5b D-029 D-030
// W-75: six sentences of section 3 that could be untrue beside what is printed with them. Each item is reproduced on the
// base first; the known answers are the ticket's. Synthetic houses, funds and stocks only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { CON_01 } from '../../../app/src/observations/rules/con-01.ts';
import { CON_02 } from '../../../app/src/observations/rules/con-02.ts';
import { PERF_10 } from '../../../app/src/observations/rules/perf-10.ts';
import { DIV_08 } from '../../../app/src/observations/rules/div-08.ts';
import { CON_04 } from '../../../app/src/observations/rules/con-04.ts';
import { PERF_06, behindLine, behindTenors } from '../../../app/src/observations/rules/perf-06.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import { comparedParts } from '../../../app/src/observations/rules/div-03.ts';
import { div08OutcomeNote } from '../../../app/src/observations/rules/div-08.ts';
import { div09OutcomeNote } from '../../../app/src/observations/rules/div-09.ts';
import type { CategoryRow } from '../../../app/src/observations/rules/div-08.ts';
import { countOf, fmtPct } from '../../../app/src/observations/rules/shared.ts';
import { notJudgedList } from '../../../app/src/observations/adapter.ts';
import { noObservationLine, NO_OBSERVATION_SHOWN, observationsVM } from '../../../app/src/views/observations-vm.ts';
import type { ObservationInput, RuleResult } from '../../../app/src/model/observation.ts';
import type { ScopeKey } from '../../../app/src/model/scope.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';

type Metrics = Record<string, Value<unknown>>;
const input = (metrics: Metrics, scopeKey: ScopeKey = 'family'): ObservationInput => ({ scopeKey, mode: 'RO', asOf: '2026-09-30', metrics });
const run1 = (rule: AnyRule, metrics: Metrics, scopeKey: ScopeKey = 'family'): RuleResult => evaluateRules([rule], input(metrics, scopeKey)).results[0]!;
const composed = (rules: AnyRule[], metrics: Metrics, scopeKey: ScopeKey = 'family') => composeRun(evaluateRules(rules, input(metrics, scopeKey)), rules);
const missing: Value<unknown> = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no fund-house file' };

describe('W-75 item 1: a figure that rounds to zero prints no minus sign', () => {
  test('-0.004 prints 0.00%; -0.005 prints -0.01%; 0, -0 and 0.004 print 0.00%', () => {
    assert.equal(fmtPct(-0.004), '0.00%');
    assert.equal(fmtPct(-0.0049999), '0.00%');
    assert.equal(fmtPct(-0.005), '-0.01%');
    assert.equal(fmtPct(-0), '0.00%');
    assert.equal(fmtPct(0), '0.00%');
    assert.equal(fmtPct(0.004), '0.00%');
    assert.equal(fmtPct(-12.345), '-12.35%');
  });
});

describe('W-75 item 2: a gap is judged and printed on the printed figures', () => {
  const row = (r3y: number, bm3y: number) => ({ key: 'a', name: 'Alpha Fund', category: 'Flexi Cap Fund', bench: 'Index X', r3y, bm3y });
  test('PERF-06: fund 12.004 against 12.0041 prints 12.00 against 12.00: not behind, no gap', () => {
    assert.deepEqual(behindTenors(row(12.004, 12.0041)), []);
    assert.equal(run1(PERF_06, { 'perf.byFund.vsBenchmark': figure([row(12.004, 12.0041)]) }).kind, 'silent');
  });
  test('PERF-06: fund 11.994 against 12.004 prints 11.99 against 12.00: "0.01 pp behind"', () => {
    assert.deepEqual(behindTenors(row(11.994, 12.004)), ['3Y']);
    assert.equal(behindLine(row(11.994, 12.004), '3Y'), 'Alpha Fund 3Y: 11.99% against Index X 12.00%, 0.01 pp behind');
  });
  // PERF-07 states that the weak funds "lag" the benchmark and the strong ones "beat" it; PERF-06 judges behind at the printed
  // precision, so PERF-07 must too, or one card says "lag" where the other finds the fund level with its benchmark.
  const p7 = (hiR3y: number, bm: number, loR3y: number) => ({
    'perf.byFund': figure([
      { key: 'h', name: 'Heavy Fund', category: 'Flexi Cap Fund', bench: 'Index X', r3y: hiR3y, bm3y: bm },
      { key: 'l', name: 'Light Fund', category: 'Flexi Cap Fund', bench: 'Index X', r3y: loR3y, bm3y: bm },
    ]),
    'quants.fundShare': figure([{ key: 'h', pct: 60 }, { key: 'l', pct: 40 }]),
  });
  test('PERF-07: a weak fund at 12.004 against 12.0041 (12.00 against 12.00) is not said to lag: the sentence is withheld', () => {
    const c = composed([PERF_07], p7(12.004, 12.0041, 15.01));
    assert.equal(c.shown.length, 0, JSON.stringify(c.shown.map((x) => x.text?.full)));
    assert.equal(c.suppressed[0]!.observation.ruleId, 'PERF-07');
  });
  test('PERF-07: a strong fund at 12.0049 against 12.004 (12.00 against 12.00) is not said to beat it', () => {
    const c = composed([PERF_07], p7(9.0, 12.004, 12.0049));
    assert.equal(c.shown.length, 0, JSON.stringify(c.shown.map((x) => x.text?.full)));
  });
  // W-116 (D29, the Moderator's decision of 10 Dec 2026, a rule threshold): 0.01 pp behind is inside PERF-06's "in line"
  // band, so PERF-07 no longer says Heavy lags: no weak fund remains and the sentence is withheld. Before W-116 it printed
  // "Heavy Fund lag the same benchmark that Light Fund beat." while PERF-06 called the same gap "in line".
  test('PERF-07: 11.99 against 12.00 is in line (PERF-06\'s band), so the sentence is withheld; 11.89 (0.11 pp) lags and prints', () => {
    const c = composed([PERF_07], p7(11.994, 12.004, 15.01));
    assert.equal(c.shown.length, 0, JSON.stringify(c.shown.map((x) => x.text?.full)));
    assert.equal(c.suppressed[0]!.observation.ruleId, 'PERF-07');
    assert.equal(composed([PERF_07], p7(11.894, 12.004, 15.01)).shown[0]!.text?.full,
      'Heavy Fund lag the same benchmark that Light Fund beat. Heavy Fund 3Y: 11.89% against Index X 12.00%, 0.11 pp behind; Light Fund 3Y: 15.01% against Index X 12.00%, 3.01 pp ahead.');
  });
});

describe('W-75 item 3: CON-02 "more than a third" only where it is true at two decimals', () => {
  const m = (top2: number): Metrics => ({
    'amc.rows': figure([{ key: 'a', name: 'House A', pct: 17.5 }, { key: 'b', name: 'House B', pct: top2 - 17.5 }]),
    'amc.top2Pct': figure(top2),
  });
  for (const t of [33, 33.33, 33.334]) {
    test(`${t}: fires; the diagnosis (with the phrase) and its "so" implication are withheld, never in the text`, () => {
      const r = run1(CON_02, m(t));
      assert.equal(r.kind, 'fired');
      const c = composed([CON_02], m(t));
      assert.equal(c.shown.length, 0);
      const s = c.suppressed[0]!;
      assert.equal(s.suppressedReason, WORDING_AWAITING_OWNER);
      assert.deepEqual(s.withheldParts, ['diagnosis', 'implication']);
      assert.equal(s.text, null);
      const vm = observationsVM(c, {}, [CON_02]);
      assert.match(vm.suppressed[0]!.reason, /^wording awaiting the owner; evidence: /);
      assert.ok(!JSON.stringify(vm).includes('more than a third'));
    });
  }
  test('33.34 and 33.335: fires, the phrase is printed', () => {
    for (const t of [33.34, 33.335]) {
      const c = composed([CON_02], m(t));
      assert.match(c.shown[0]!.text!.full, /together they are more than a third of the mutual fund book, so new money/);
    }
  });
  test('32.99: silent', () => assert.equal(run1(CON_02, m(32.99)).kind, 'silent'));
  test('the near-cap clause (top two under the bar) is not touched', () => {
    const c = composed([CON_02], { 'amc.rows': figure([{ key: 'a', name: 'House A', pct: 18.5 }, { key: 'b', name: 'House B', pct: 10 }]), 'amc.top2Pct': figure(28.5) });
    assert.match(c.shown[0]!.text!.full, /House A is within 2 percentage points of the 20% cap/);
  });
});

describe('W-75 item 4: a family-only rule whose input is missing', () => {
  const metrics: Metrics = { 'amc.rows': figure([{ key: 'a', name: 'House A', pct: 19 }]), 'amc.top2Pct': missing };
  test('on the family view it reads "not evaluated" with the input and reason, never "not tested"', () => {
    const vm = observationsVM(composed([CON_02], metrics), {}, [CON_02]);
    assert.deepEqual(vm.notTested, []);
    // not reproduced on the base: the line and its list already name the input, its status and its reason
    assert.equal(vm.notFired[0]!.line, 'CON-02, not evaluated: missing input top2Pct (amc.top2Pct: ' + STATUS.NOT_AVAILABLE + ')');
    assert.deepEqual(vm.notFired[0]!.missing, [`amc.top2Pct: ${STATUS.NOT_AVAILABLE}: no fund-house file`]);
  });
  test('on a client\'s and an adviser\'s view it reads "not tested on this scope"', () => {
    for (const k of ['client:c1', 'advisor:d1'] as const) {
      const vm = observationsVM(composed([CON_02], metrics, k), {}, [CON_02]);
      assert.deepEqual(vm.notFired, []);
      assert.equal(vm.notTested[0]!.line, 'CON-02, not tested on this scope: this rule is tested on the family only');
    }
  });
});

describe('W-75 item 5: "No observation is shown" says when rules could not be evaluated', () => {
  test('every rule evaluated: the sentence as it is', () => {
    const vm = observationsVM(composed([CON_02], { 'amc.rows': figure([{ key: 'a', name: 'House A', pct: 10 }, { key: 'b', name: 'House B', pct: 9 }]), 'amc.top2Pct': figure(19) }), {}, [CON_02]);
    assert.equal(noObservationLine(vm), NO_OBSERVATION_SHOWN);
    assert.equal(NO_OBSERVATION_SHOWN, 'No observation is shown for this scope.');
  });
  test('one rule not evaluated: singular; two: plural; N equals the not-evaluated lines listed', () => {
    const one = observationsVM(composed([CON_02], { 'amc.rows': missing, 'amc.top2Pct': missing }), {}, [CON_02]);
    assert.equal(noObservationLine(one), 'No observation is shown for this scope. 1 rule could not be evaluated; it is listed below.');
    const two = observationsVM(composed([CON_02, CON_04], { 'amc.rows': missing, 'amc.top2Pct': missing }), {}, [CON_02, CON_04]);
    assert.equal(noObservationLine(two), 'No observation is shown for this scope. 2 rules could not be evaluated; they are listed below.');
    assert.equal(two.notFired.filter((r) => r.outcome === 'not evaluated').length, 2);
  });
  test('a family-only rule not tested on a client\'s scope is not counted as "could not be evaluated"', () => {
    const vm = observationsVM(composed([CON_02], { 'amc.rows': missing, 'amc.top2Pct': missing }, 'client:c1'), {}, [CON_02]);
    assert.equal(noObservationLine(vm), NO_OBSERVATION_SHOWN);
  });
  test('the section prints the view-model sentence (observation-list.tsx, #observations-none)', async () => {
    const List = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'observation-list.tsx')))['ObservationList'] as (p: unknown) => unknown;
    const vm = observationsVM(composed([CON_02], { 'amc.rows': missing, 'amc.top2Pct': missing }), {}, [CON_02]);
    const fns = { onSave: () => undefined, onRevert: () => undefined, onRemove: () => undefined };
    const r = render(h(List as never, { vm, lead: null, scopeLabel: 'Family', fns } as never));
    assert.equal(r.byId.get('observations-none'), 'No observation is shown for this scope. 1 rule could not be evaluated; it is listed below.');
    assert.match(r.byId.get('obs-not-fired') ?? '', /^CON-02, not evaluated: /);
  });
  test('an observation shown: no sentence', () => {
    const vm = observationsVM(composed([CON_02], { 'amc.rows': figure([{ key: 'a', name: 'House A', pct: 19 }, { key: 'b', name: 'House B', pct: 15 }]), 'amc.top2Pct': figure(34) }), {}, [CON_02]);
    assert.equal(noObservationLine(vm), null);
  });
});

describe('W-75 item 6: one count-plus-noun helper, used everywhere', () => {
  test('countOf at 0, 1 and 2', () => {
    assert.deepEqual([0, 1, 2].map((n) => countOf(n, 'fund')), ['0 funds', '1 fund', '2 funds']);
    assert.deepEqual([0, 1, 2].map((n) => countOf(n, 'company', 'companies')), ['0 companies', '1 company', '2 companies']);
  });
  const uRow = (label: string, why: string): CategoryRow => ({ key: label, label, kind: 'fund', funds: 1, category: null, passive: false, equityScheme: true, index: null, proxyFund: null, proxyAsOn: null, why });
  test('the folded reasons: "and 1 other reason (1 fund)", never "(1 funds)"', () => {
    const rows = Array.from({ length: 7 }, (_, i) => uRow(`Fund ${i}`, `reason ${i}`));
    assert.match(notJudgedList(rows), /; and 1 other reason \(1 fund\)$/);
    const nine = Array.from({ length: 8 }, (_, i) => uRow(`Fund ${i}`, `reason ${i}`));
    assert.match(notJudgedList(nine), /; and 2 other reasons \(2 funds\)$/);
  });
  test('DIV-08 note: "tested on 0 of 1 active equity fund"', () => {
    assert.match(div08OutcomeNote([uRow('Fund A', 'r1')], true)!, /^tested on 0 of 1 active equity fund; /);
    assert.match(div08OutcomeNote([uRow('Fund A', 'r1'), uRow('Fund B', 'r2')], true)!, /^tested on 0 of 2 active equity funds; /);
  });
  test('DIV-09 note: "tested on 0 of 1 sleeve of two or more active funds"', () => {
    const s = (label: string): CategoryRow => ({ ...uRow(label, 'r'), kind: 'sleeve', funds: 2 });
    assert.match(div09OutcomeNote([s('Sleeve A')])!, /^tested on 0 of 1 sleeve of two or more active funds; /);
    assert.match(div09OutcomeNote([s('Sleeve A'), s('Sleeve B')])!, /^tested on 0 of 2 sleeves of two or more active funds; /);
  });
  test('DIV-03 note: "the 1 fund with a company list"', () => {
    assert.equal(comparedParts(1, undefined).head, 'the 1 fund with a company list');
    assert.equal(comparedParts(2, undefined).head, 'the 2 funds with a company list');
  });
  test('CON-04: one ranked company is never "The top 1 holdings are ..., so a few companies drive the result"', () => {
    const c = composed([CON_04], {
      'lookthrough.equity.top10Pct': figure(50),
      'lookthrough.equity.positions.unique': figure(1),
      'lookthrough.equity.companies': figure([{ key: 'k:a', label: 'Stock A', pct: 50, kind: 'component' }, { key: 'k:c', label: 'Cash and others', pct: 50, kind: 'not-itemised' }]),
    });
    assert.ok(!JSON.stringify(c.shown).includes('top 1 holdings'), JSON.stringify(c.shown.map((x) => x.text?.full)));
    assert.equal(c.suppressed[0]!.suppressedReason, WORDING_AWAITING_OWNER);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// W-75b: the Gate B fix round (financial review B1, F1; code review F1, F3, F4)

describe('W-75b fix 1: a rule judges the figure it prints (CON-01, CON-02, PERF-07, PERF-10)', () => {
  const houses2 = (a: number, b: number) => figure([{ key: 'a', name: 'House A', pct: a }, { key: 'b', name: 'House B', pct: b }]);
  // W-75c replaces W-75b's two tests here: the verdict is the engine's, as the fund-house table shows it, and the share prints with
  // the table's decimals (tests/unit/observations/obs-cap-agreement.test.ts runs the same through the engine and the table)
  test('CON-01: 20.004 is past the cap and prints "20.004%"; 19.995 is within; 20.005 prints "20.01%"', () => {
    assert.match(composed([CON_01], { 'amc.rows': houses2(20.004, 10) }).shown[0]!.text!.full, /^House A runs 20\.004% of the mutual fund book, past the 20% per-house cap\./);
    assert.equal(run1(CON_01, { 'amc.rows': houses2(19.995, 10) }).kind, 'silent');
    assert.match(composed([CON_01], { 'amc.rows': houses2(20.005, 10) }).shown[0]!.text!.full, /^House A runs 20\.01% of the mutual fund book/);
  });
  test('CON-02 uses the same test: silent at 20.004 (never "neither breaches the cap"); at 19.995 it prints "19.995%"', () => {
    assert.equal(run1(CON_02, { 'amc.rows': houses2(20.004, 14), 'amc.top2Pct': figure(34.004) }).kind, 'silent');
    const c = composed([CON_02], { 'amc.rows': houses2(19.995, 14), 'amc.top2Pct': figure(33.995) });
    assert.match(c.shown[0]!.text!.full, /^House A at 19\.995% and House B at 14\.00%: neither breaches the cap, but together/);
  });
  test('CON-02 near the cap is judged on the printed share: 17.995 prints 18.00, within 2 pp of 20', () => {
    const c = composed([CON_02], { 'amc.rows': houses2(17.995, 10), 'amc.top2Pct': figure(27.995) });
    assert.match(c.shown[0]!.text!.full, /^House A at 18\.00% and House B at 10\.00%: neither breaches the cap, but House A is within 2 percentage points of the 20% cap/);
    assert.equal(run1(CON_02, { 'amc.rows': houses2(17.994, 10), 'amc.top2Pct': figure(27.994) }).kind, 'silent');
  });
  test('PERF-07: two shares that print the same (40.004 and 40.00) are not "higher weight" and "smaller cheques"', () => {
    const m = {
      'perf.byFund': figure([
        { key: 'h', name: 'Heavy Fund', category: 'Flexi Cap Fund', bench: 'Index X', r3y: 8, bm3y: 10 },
        { key: 'l', name: 'Light Fund', category: 'Flexi Cap Fund', bench: 'Index X', r3y: 15, bm3y: 10 },
      ]),
      'quants.fundShare': figure([{ key: 'h', pct: 40.004 }, { key: 'l', pct: 40 }]),
    };
    assert.equal(run1(PERF_07, m).kind, 'silent');
  });
  const p10 = (de: number, mf: number): Metrics => ({ 'de.portfolio.r3y': figure(de), 'perf.portfolio.r3y': figure(mf), 'de.shareOfEquity': figure(20) });
  test('PERF-10: the gap between the printed returns decides: 10.00 against 13.00 fires (raw 10.004 / 13.00); 10.01 against 13.00 is silent', () => {
    assert.match(composed([PERF_10], p10(10.004, 13)).shown[0]!.text!.full, /shows 10\.00% against 13\.00% for the mutual fund book/);
    assert.equal(run1(PERF_10, p10(10.005, 13.004)).kind, 'silent');
  });
});

describe('W-75b fix 2: CON-02 judges "more than a third" on the shares it prints', () => {
  const m = (a: number, b: number, top2: number): Metrics => ({
    'amc.rows': figure([{ key: 'a', name: 'House A', pct: a }, { key: 'b', name: 'House B', pct: b }]), 'amc.top2Pct': figure(top2),
  });
  test('16.674 and 16.664 print 16.67 + 16.66 = 33.33: withheld (top two 33.338)', () => {
    const c = composed([CON_02], m(16.674, 16.664, 33.338));
    assert.equal(c.shown.length, 0);
    assert.equal(c.suppressed[0]!.suppressedReason, WORDING_AWAITING_OWNER);
  });
  test('16.67 + 16.67 = 33.34 with the top two at 33.34: printed', () => {
    assert.match(composed([CON_02], m(16.67, 16.67, 33.34)).shown[0]!.text!.full, /^House A at 16\.67% and House B at 16\.67%: .*more than a third/);
  });
  test('16.665 + 16.665 prints 33.34, but the top two is 33.33 (under a third): still withheld (both readings must exceed 33.33)', () => {
    assert.equal(composed([CON_02], m(16.665, 16.665, 33.33)).shown.length, 0);
  });
});

describe('W-75b fix 3: the low follow-ups', () => {
  test('"not applicable" lines are not counted in "N rules could not be evaluated"', () => {
    const na: Value<unknown> = { kind: 'missing', status: STATUS.NOT_APPLICABLE, reason: 'fewer than two funds' };
    const vm = observationsVM(composed([DIV_08], { 'index.fundsByCategoryIndex': na }), {}, [DIV_08]);
    assert.equal(vm.notFired[0]!.outcome, 'not applicable');
    assert.equal(noObservationLine(vm), NO_OBSERVATION_SHOWN);
  });
  test('countOf never throws: a count that is not a non-negative whole number prints as given, with the plural', () => {
    assert.deepEqual([-1, 1.5, Number.NaN].map((n) => countOf(n, 'fund')), ['-1 funds', '1.5 funds', 'NaN funds']);
  });
});
