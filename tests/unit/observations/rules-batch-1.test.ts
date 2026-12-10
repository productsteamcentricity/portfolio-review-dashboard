// covers: I-34 M5b D-030 D-029 OD-1
// Rules batch 1 (rule bank docs/new-build/observation-rule-bank.md §6.1 DIV-03, §6.3 CON-01, CON-02, CON-04, CON-06):
// known answers just under, exactly at and just over every threshold of the approved table (D-030), an absent input,
// a partial input, two findings on different subjects with distinct ids, the text word for word, the D-029/§5 lint on
// every produced sentence, the driver and quadrants of §6.10, and every printed percentage equal to its evidence.
// Synthetic books only: house, fund, stock and sector names are placeholders.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, evaluateRules } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, APPROVED_ADVICE_EXCEPTIONS, composeRun } from '../../../app/src/observations/compose.ts';
import { CARD_NOTES_FILL } from '../../../app/src/observations/rules/div-08.ts';
import { PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { lintObservationText, lintPointer } from '../../../app/src/observations/lint.ts';
import { RULES, shippedRules } from '../../../app/src/observations/rules/index.ts';
import { CON_01 } from '../../../app/src/observations/rules/con-01.ts';
import { CON_02 } from '../../../app/src/observations/rules/con-02.ts';
import { CON_04 } from '../../../app/src/observations/rules/con-04.ts';
import { CON_06 } from '../../../app/src/observations/rules/con-06.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { fmtPct } from '../../../app/src/observations/rules/shared.ts';
import type { ObservationInput, ObservationMode, RuleResult } from '../../../app/src/model/observation.ts';
import type { ScopeKey } from '../../../app/src/model/scope.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { figure } from '../../helpers/observation-example-rule.ts';

type Metrics = Record<string, Value<unknown>>;
const input = (metrics: Metrics, scopeKey: ScopeKey = 'family', mode: ObservationMode = 'RO'): ObservationInput =>
  ({ scopeKey, mode, asOf: '2026-09-30', metrics });
const run1 = (rule: AnyRule, metrics: Metrics, scopeKey: ScopeKey = 'family', mode: ObservationMode = 'RO'): RuleResult =>
  evaluateRules([rule], input(metrics, scopeKey, mode)).results[0]!;
const composed = (rule: AnyRule, metrics: Metrics, scopeKey: ScopeKey = 'family', mode: ObservationMode = 'RO') =>
  composeRun(evaluateRules([rule], input(metrics, scopeKey, mode)), [rule]);
const fired = (r: RuleResult) => {
  assert.equal(r.kind, 'fired', JSON.stringify(r));
  return r.kind === 'fired' ? r.observations : [];
};
const texts = (rule: AnyRule, metrics: Metrics, scopeKey: ScopeKey = 'family', mode: ObservationMode = 'RO') =>
  composed(rule, metrics, scopeKey, mode).shown.map((c) => c.text?.full);
const missing: Value<unknown> = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no look-through file' };

// ---------------------------------------------------------------------------------------------------------------
// CON-01

const houses = (...rows: Array<[string, number, ('house' | 'total' | 'not-given')?]>) =>
  figure(rows.map(([name, pct, kind]) => ({ key: name.toLowerCase().replace(/ /g, '-'), name, pct, ...(kind ? { kind } : {}) })));

describe('CON-01 AMC cap breach (strictly above 20.00%, family only)', () => {
  test('20.01 fires; 20.00 exactly and 20 plus float noise do not (D-030 amc_cap_pct 20)', () => {
    const r = run1(CON_01, { 'amc.rows': houses(['House A', 20.01], ['House B', 20], ['House C', 20 + 1e-12], ['House D', 19.99]) });
    assert.deepEqual(fired(r).map((o) => o.subject), ['house-a']);
  });

  test('the text word for word, RO: no action sentence (the owner\'s ruling of 8 Dec 2026, "Drop it in Review Only")', () => {
    assert.deepEqual(texts(CON_01, { 'amc.rows': houses(['House A', 24.567]) }), [
      'House A runs 24.57% of the mutual fund book, past the 20% per-house cap. A manager exit, process change or strategy '
      + 'drift at that house would move the whole portfolio.',
    ]);
  });

  test('the text word for word, RB: the action sentence stays for the rebalancing review', () => {
    assert.deepEqual(texts(CON_01, { 'amc.rows': houses(['House A', 24.567]) }, 'family', 'RB'), [
      'House A runs 24.57% of the mutual fund book, past the 20% per-house cap. A manager exit, process change or strategy '
      + 'drift at that house would move the whole portfolio. Trimming toward the cap would cut house-level risk without '
      + 'disturbing the asset mix.',
    ]);
  });

  test('two houses above the cap: two observations, distinct ids, largest first', () => {
    const os = fired(run1(CON_01, { 'amc.rows': houses(['House A', 24], ['House B', 21]) }));
    assert.deepEqual(os.map((o) => o.subject), ['house-a', 'house-b']);
    assert.notEqual(os[0]!.id, os[1]!.id);
    assert.deepEqual(os.map((o) => o.affectedShare), [0.24, 0.21]);
  });

  test('a client\'s or an advisor\'s scope: shares only, no breach observation (the owner\'s ruling "Family only")', () => {
    for (const scope of ['client:c1', 'advisor:d1'] as const) {
      assert.deepEqual(run1(CON_01, { 'amc.rows': houses(['House A', 30]) }, scope), {
        kind: 'silent', ruleId: 'CON-01', ruleVersion: 1, status: 'OK', reason: 'trigger not met',
      });
    }
  });

  test('the total row and "house not given" are never a fund house', () => {
    const r = run1(CON_01, { 'amc.rows': houses(['House A', 15], ['Total', 100, 'total'], ['House not given', 25, 'not-given']) });
    assert.equal(r.kind, 'silent');
  });

  test('absent input: not evaluated with the reason, never silent', () => {
    const r = run1(CON_01, {});
    assert.equal(r.kind, 'not-evaluated');
    assert.equal(r.kind === 'not-evaluated' && r.reason, 'not evaluated: missing input houses (amc.rows: NOT AVAILABLE IN SUPPLIED DATA)');
    assert.equal(run1(CON_01, { 'amc.rows': missing }).kind, 'not-evaluated');
  });

  test('partial input (a house whose share is missing): not evaluated, invalid source', () => {
    const r = run1(CON_01, { 'amc.rows': figure([{ key: 'a', name: 'House A', pct: 25 }, { key: 'b', name: 'House B', pct: null }]) });
    assert.equal(r.kind, 'not-evaluated');
    assert.equal(r.kind === 'not-evaluated' && r.missing[0]!.status, STATUS.INVALID_SOURCE);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// CON-02

describe('CON-02 top two houses or near the cap (watch)', () => {
  const m = (h1: number, h2: number, top2: number): Metrics =>
    ({ 'amc.rows': houses(['House A', h1], ['House B', h2], ['House C', 10]), 'amc.top2Pct': figure(top2) });

  test('top two 32.99 and the largest 17.99: silent; top two 33.00 and 33.01: fire (amc_top2_watch_pct 33)', () => {
    assert.equal(run1(CON_02, m(17.99, 15, 32.99)).kind, 'silent');
    for (const t of [33, 33.01]) assert.equal(fired(run1(CON_02, m(17.99, 15, t)))[0]!.severity, 'watch');
  });

  test('near the cap: 18.00 is within 2 pp of 20 and fires, 17.99 is not (amc_near_cap_pp 2)', () => {
    assert.equal(fired(run1(CON_02, m(18, 10, 28))).length, 1);
    assert.equal(run1(CON_02, m(17.99, 10, 27.99)).kind, 'silent');
  });

  test('the text: the bank\'s top-two clause, and the default near-cap clause', () => {
    assert.deepEqual(texts(CON_02, m(19, 15, 34)), [
      'House A at 19.00% and House B at 15.00%: neither breaches the cap, but together they are more than a third of the '
      + 'mutual fund book, so new money is better directed to other houses.',
    ]);
    assert.deepEqual(texts(CON_02, m(18.5, 10, 28.5)), [
      'House A at 18.50% and House B at 10.00%: neither breaches the cap, but House A is within 2 percentage points of the '
      + '20% cap, so new money is better directed to other houses.',
    ]);
  });

  test('silent when the largest house is above the cap (CON-01 speaks), and on a client\'s scope', () => {
    assert.equal(run1(CON_02, m(20.01, 15, 35.01)).kind, 'silent');
    assert.equal(run1(CON_02, m(19, 15, 34), 'client:c1').kind, 'silent');
  });

  test('the total row is not one of the top two', () => {
    const r = run1(CON_02, { 'amc.rows': houses(['Total', 100, 'total'], ['House A', 19], ['House B', 15]), 'amc.top2Pct': figure(34) });
    assert.equal(fired(r)[0]!.fills?.amc_1, 'House A');
  });

  test('absent top-two figure: not evaluated', () => {
    const r = run1(CON_02, { 'amc.rows': houses(['House A', 19], ['House B', 15]) });
    assert.equal(r.kind, 'not-evaluated');
    assert.deepEqual(r.kind === 'not-evaluated' && r.missing.map((x) => x.path), ['amc.top2Pct']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// CON-04

const lines = (...ls: Array<[string, number, ('component' | 'folded' | 'not-itemised')?]>) =>
  ls.map(([label, pct, kind]) => ({ key: `k:${label}`, label, pct, kind: kind ?? 'component' }));

describe('CON-04 top-10 stock concentration', () => {
  const m = (top10: number, unique: number, largest: number, coverage?: number): Metrics => {
    const c = coverage === undefined ? {} : { coverage };
    return {
      'lookthrough.equity.top10Pct': figure(top10, c),
      'lookthrough.equity.positions.unique': figure(unique),
      'lookthrough.equity.companies': figure(lines(['Stock A', largest], ['Stock B', 4], ['Cash and others', 15, 'not-itemised']), c),
    };
  };

  test('top 10 at 59.99 silent; 60.00 and 60.01 fire (top10_high_pct 60)', () => {
    assert.equal(run1(CON_04, m(59.99, 50, 9.99)).kind, 'silent');
    for (const t of [60, 60.01]) assert.deepEqual(fired(run1(CON_04, m(t, 50, 9.99)))[0]!.swot, ['W']);
  });

  test('one stock at 9.99 silent; 10.00 and 10.01 fire with the T pointer (single_stock_pct 10)', () => {
    assert.equal(run1(CON_04, m(40, 50, 9.99)).kind, 'silent');
    for (const s of [10, 10.01]) {
      const c = composed(CON_04, m(60, 50, s));
      assert.deepEqual(c.shown[0]!.observation.swot, ['W', 'T']);
      assert.equal(c.swot.T.pointers[0]!.text, `Stock A at ${fmtPct(s)} of equity: a fall in one company would move the portfolio.`);
      // The stock test alone (top 10 at 40): the observation fires and its text is withheld (review V-21 R1), so its
      // T pointer is not printed either (the composition prints the pointers of shown observations only).
      const alone = composed(CON_04, m(40, 50, s));
      assert.deepEqual(alone.suppressed[0]!.observation.swot, ['W', 'T']);
      assert.deepEqual([alone.shown.length, alone.swot.T.empty], [0, true]);
    }
  });

  test('a not-itemised line (cash) of 15% is never a stock', () => {
    assert.equal(run1(CON_04, m(40, 50, 9)).kind, 'silent');
  });

  test('fewer than 10 listed: the top N at 39.99 silent, 40.00 fires as "the top 8" (top_n_small_list_pct 40)', () => {
    assert.equal(run1(CON_04, m(39.99, 8, 9)).kind, 'silent');
    assert.deepEqual(texts(CON_04, m(40, 8, 9)), ['The top 8 holdings are 40.00% of the equity portfolio, so a few companies drive the result.']);
  });

  test('the text word for word with 10 or more stocks', () => {
    assert.deepEqual(texts(CON_04, m(62.345, 120, 5)), ['The top 10 holdings are 62.35% of the equity portfolio, so a few companies drive the result.']);
  });

  test('partial coverage 0.70: qualified in the text and the status; 0.40: silent (coverage_qualify 0.8, coverage_silent 0.5)', () => {
    const c = composed(CON_04, m(62, 120, 5, 0.7));
    assert.equal(c.shown[0]!.text?.full, 'The top 10 holdings are 62.00% of the equity portfolio across the 70.00% of the equity '
      + 'holdings with look-through data, so a few companies drive the result.');
    assert.equal(c.shown[0]!.observation.dataQuality.status, 'PARTIAL COVERAGE');
    const r = run1(CON_04, m(62, 120, 5, 0.4));
    assert.equal(r.kind === 'silent' && r.status, 'PARTIAL COVERAGE');
    // At 0.80 exactly the figure is not qualified.
    assert.deepEqual(texts(CON_04, m(62, 120, 5, 0.8)), ['The top 10 holdings are 62.00% of the equity portfolio, so a few companies drive the result.']);
  });

  test('absent input: not evaluated', () => {
    const r = run1(CON_04, { ...m(62, 120, 5), 'lookthrough.equity.top10Pct': missing });
    assert.equal(r.kind, 'not-evaluated');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// CON-06

describe('CON-06 sector concentration', () => {
  const m = (s: [number, number, number], top2: number, top3: number, coverage?: number): Metrics => {
    const c = coverage === undefined ? {} : { coverage };
    return {
      'lookthrough.equity.sectors': figure(lines(['Sector A', s[0]], ['Sector B', s[1]], ['Sector C', s[2]], ['Not classified', 60, 'not-itemised']), c),
      'lookthrough.equity.sectorTop2Pct': figure(top2, c),
      'lookthrough.equity.sectorTop3Pct': figure(top3, c),
    };
  };

  test('all three just under (34.99, 44.99, 49.99): silent; a not-itemised line of 60% is not a sector', () => {
    assert.equal(run1(CON_06, m([34.99, 10, 5], 44.99, 49.99)).kind, 'silent');
  });

  test('top two at 45.00 and 45.01 fire as a 2-sector portfolio (top2_sector_pct 45)', () => {
    assert.deepEqual(texts(CON_06, m([30, 15, 4], 45, 49)), [
      'Sector A at 30.00% and Sector B at 15.00% together make 45.00%, so the portfolio effectively operates as a 2-sector portfolio.',
    ]);
    assert.equal(fired(run1(CON_06, m([30, 15.01, 4], 45.01, 49.01))).length, 1);
  });

  test('top three at 50.00 alone: the default {and_s3} clause, a 3-sector portfolio (top3_sector_pct 50)', () => {
    assert.deepEqual(texts(CON_06, m([25, 15, 10], 40, 50)), [
      'Sector A at 25.00% and Sector B at 15.00% together make 40.00%, and with Sector C at 10.00% the top three make '
      + '50.00%, so the portfolio effectively operates as a 3-sector portfolio.',
    ]);
  });

  test('one sector at 35.00 alone fires; the bank gives no wording, so the text is withheld and the evidence stands', () => {
    const c = composed(CON_06, m([35, 5, 4], 40, 44));
    assert.equal(c.shown.length, 0);
    assert.equal(c.suppressed[0]!.suppressedReason, 'gate failed: the diagnosis part needs the fill n, which is not available'); // W-53c: never a raw placeholder
    assert.equal(c.suppressed[0]!.observation.evidence[0]!.value, 35);
    assert.equal(run1(CON_06, m([34.99, 5, 4], 39.99, 43.99)).kind, 'silent');
  });

  test('partial coverage 0.6: qualified; 0.49: silent', () => {
    assert.deepEqual(texts(CON_06, m([30, 15, 4], 45, 49, 0.6)), [
      'Sector A at 30.00% and Sector B at 15.00% together make 45.00% across the 60.00% of the equity holdings with '
      + 'look-through data, so the portfolio effectively operates as a 2-sector portfolio.',
    ]);
    assert.equal(run1(CON_06, m([30, 15, 4], 45, 49, 0.49)).kind, 'silent');
  });

  test('absent input: not evaluated', () => {
    const { 'lookthrough.equity.sectorTop3Pct': _drop, ...rest } = m([30, 15, 4], 45, 49);
    assert.equal(run1(CON_06, rest).kind, 'not-evaluated');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// DIV-03

const funds = (n: number, weight = 10) => figure(Array.from({ length: n }, (_, i) =>
  ({ index: i, sourceKey: `scheme-${i}`, label: `Fund ${String.fromCharCode(65 + i)}`, weightPct: weight, passive: false })));

describe('DIV-03 high-overlap pair', () => {
  const m = (...pairs: Array<[number, number, number]>): Metrics =>
    ({ 'overlap.pairs': figure(pairs.map(([a, b, pct]) => ({ a, b, pct, commonCompanies: 30 }))), 'overlap.funds': funds(4) });

  test('34.99 silent; 35.00 and 49.99 watch; 50.00 attention (D-030: 35 and 50)', () => {
    assert.equal(run1(DIV_03, m([0, 1, 34.99])).kind, 'silent');
    const os = fired(run1(DIV_03, m([0, 1, 35], [0, 2, 49.99], [1, 2, 50], [2, 3, 50.01])));
    assert.deepEqual(os.map((o) => [o.subject, o.severity]), [
      ['scheme-0|scheme-1', 'watch'], ['scheme-0|scheme-2', 'watch'], ['scheme-1|scheme-2', 'attention'], ['scheme-2|scheme-3', 'attention'],
    ]);
    assert.equal(new Set(os.map((o) => o.id)).size, 4);
    assert.equal(os[0]!.affectedShare, 0.2);
  });

  test('the text word for word, RO; in RB the action needs {stronger_fund} and is dropped', () => {
    const ro = 'Two active fees are being paid for substantially the same portfolio. Fund A and Fund B share 41.26% of their '
      + 'holdings. The second fund adds little diversification.';
    // W-71: the RO action advises and is withheld (wording awaiting the owner; tests/unit/observations/div-03-feed.test.ts)
    assert.deepEqual(texts(DIV_03, m([0, 1, 41.255])), [ro]);
    assert.deepEqual(texts(DIV_03, m([0, 1, 41.255]), 'family', 'RB'), [ro]);
  });

  test('two pairs with the same figure keep distinct ids (subject in the fingerprint)', () => {
    const os = fired(run1(DIV_03, m([0, 1, 40], [2, 3, 40])));
    assert.equal(os.length, 2);
    assert.notEqual(os[0]!.id, os[1]!.id);
  });

  test('absent pairs: not evaluated; a fund without its weight (partial input): not evaluated', () => {
    assert.equal(run1(DIV_03, { 'overlap.funds': funds(2) }).kind, 'not-evaluated');
    const partial = { ...m([0, 1, 40]), 'overlap.funds': figure([{ index: 0, sourceKey: 's0', label: 'Fund A', weightPct: 10 }, { index: 1, sourceKey: 's1', label: 'Fund B' }]) };
    const r = run1(DIV_03, partial);
    assert.equal(r.kind === 'not-evaluated' && r.missing[0]!.path, 'overlap.funds');
  });

  test('a pair naming a fund the list lacks is an error, never a sentence with a hole', () => {
    const r = run1(DIV_03, { ...m([0, 9, 40]) });
    assert.equal(r.kind, 'error');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The batch as a whole

describe('batch 1 together', () => {
  test('registered in the rule bank\'s order; the registry accepts every definition', () => {
    assert.deepEqual(shippedRules().list().map((r) => r.id).slice(0, 5), ['DIV-03', 'CON-01', 'CON-02', 'CON-04', 'CON-06']);
    assert.doesNotThrow(() => createRegistry(RULES));
  });

  test('driver and quadrants equal §6.10', () => {
    const want: Record<string, [string, string[]]> = {
      'DIV-03': ['risk', ['W', 'O']], 'CON-01': ['risk', ['W', 'T']], 'CON-02': ['risk', ['T']],
      'CON-04': ['risk', ['W', 'T']], 'CON-06': ['risk', ['W', 'T']],
      'DIV-08': ['return', ['W']], 'DIV-09': ['return', ['W']], // W-60
    };
    for (const r of RULES.filter((x) => !x.id.startsWith('PERF-'))) assert.deepEqual([r.driver, [...r.swot]], want[r.id], r.id); // PERF: perf.test.ts
  });

  test('no template advises: no should, consider, recommend, buy, sell or switch', () => {
    const all = RULES.flatMap((r) => [
      ...Object.values(r.templates ?? {}).flatMap((p) => (p ? Object.values(p) : [])),
      ...Object.values(r.pointerTemplates ?? {}),
    ]);
    // W-82, W-93, W-101: the one template part that advises is PERF-06's diagnosis, the owner's sentences as one template,
    // which prints as the one approved exception (owner's rulings of 7, 8, 9 and 10 Dec 2026; compose.ts
    // APPROVED_ADVICE_EXCEPTIONS)
    const advising = all.filter((t) => /\b(?:should|consider|recommend|buy|sell|switch)/i.test(String(t)));
    assert.deepEqual(advising, [PERF_06.templates!.RO.diagnosis]);
    assert.deepEqual(APPROVED_ADVICE_EXCEPTIONS.map((x) => [x.ruleId, x.part, x.template]), [['PERF-06', 'diagnosis', PERF_06.templates!.RO.diagnosis]]);
    for (const t of all) assert.equal(ADVICE_WORDS.test(String(t)), advising.includes(t), String(t));
  });

  // One family book that fires every rule, composed together: every sentence and pointer passes the lint, and every
  // percentage in the evidence is printed as the evidence gives it (review V-11 F8: fill against evidence).
  const book: Metrics = {
    'amc.rows': houses(['House A', 24], ['House B', 19], ['House C', 12]),
    'amc.top2Pct': figure(45),
    'lookthrough.equity.top10Pct': figure(63.2, { coverage: 0.75 }),
    'lookthrough.equity.positions.unique': figure(140),
    'lookthrough.equity.companies': figure(lines(['Stock A', 11.5], ['Stock B', 6]), { coverage: 0.75 }),
    'lookthrough.equity.sectors': figure(lines(['Sector A', 31], ['Sector B', 16], ['Sector C', 8]), { coverage: 0.75 }),
    'lookthrough.equity.sectorTop2Pct': figure(47),
    'lookthrough.equity.sectorTop3Pct': figure(55),
    'overlap.pairs': figure([{ a: 0, b: 1, pct: 52 }, { a: 1, b: 2, pct: 34 }]),
    'overlap.funds': funds(3, 8),
  };

  test('every rule fires once or more on one book; the lint passes on every produced text and pointer', () => {
    const c = composeRun(evaluateRules(shippedRules(), input(book)), shippedRules());
    assert.deepEqual([...new Set(c.shown.map((x) => x.observation.ruleId))].sort(), ['CON-01', 'CON-04', 'CON-06', 'DIV-03']);
    // CON-02 is silent here: House A is above the cap, and CON-02's text says neither breaches it.
    assert.deepEqual(c.notFired.filter((r) => !r.ruleId.startsWith('PERF-') && !/^DIV-0[89]$/.test(r.ruleId)).map((r) => [r.ruleId, r.kind]), [['CON-02', 'silent']]); // PERF: perf.test.ts; DIV-08, DIV-09 (W-60): div-08.test.ts, div-09.test.ts
    assert.deepEqual(c.lint, []);
    for (const x of c.shown) {
      assert.deepEqual(lintObservationText(x.text!.full), [], x.text!.full);
      for (const p of Object.values(x.pointers)) assert.deepEqual(lintPointer(p), [], p);
    }
    assert.deepEqual(c.problems, []);
  });

  test('every percentage evidence is printed as the evidence gives it, rounded once', () => {
    const c = composeRun(evaluateRules(shippedRules(), input(book)), shippedRules());
    for (const x of c.shown) {
      const printed = [x.text!.full, ...Object.values(x.pointers)].join(' ');
      for (const e of x.observation.evidence) {
        // W-80: DIV-03's passive-flag lines are internal (they widen the fingerprint); its weights print in the card's note
        // ("Fund weights: ..", the CARD_NOTES_FILL fill), not in the text (W-82, review F1: checked there)
        if (/^overlap\.funds\[\d+\]\.passive$/.test(e.metric)) continue;
        if (/^overlap\.funds\[\d+\]\.weightPct$/.test(e.metric)) {
          assert.ok(typeof e.value === 'number' && (x.observation.fills?.[CARD_NOTES_FILL] ?? '').includes(fmtPct(e.value)), `${x.observation.ruleId}: weight ${String(e.value)} in the card's note`);
          continue;
        }
        if (e.unit === 'pct' && typeof e.value === 'number') assert.ok(printed.includes(fmtPct(e.value)), `${x.observation.ruleId}: ${fmtPct(e.value)} in "${printed}"`);
        if (e.unit === 'label' && typeof e.value === 'string') assert.ok(printed.includes(e.value), `${x.observation.ruleId}: ${e.value}`);
      }
    }
  });

  test('a rule firing on two subjects repeats its fixed sentences: the composition lint reports it (owner question)', () => {
    const two = { ...book, 'amc.rows': houses(['House A', 24], ['House B', 21]) };
    const c = composeRun(evaluateRules([CON_01], input(two)), [CON_01]);
    assert.equal(c.shown.length, 2);
    // W-96: the Review Only set has no action sentence, so only the implication repeats
    assert.deepEqual(c.lint.map((f) => f.rule), ['repeated sentence']);
  });

  test('CON-02 fires on a book with no breach and its text passes the lint', () => {
    const noBreach = { ...book, 'amc.rows': houses(['House A', 19], ['House B', 17], ['House C', 12]), 'amc.top2Pct': figure(36) };
    const c = composeRun(evaluateRules([CON_02], input(noBreach)), [CON_02]);
    assert.equal(c.shown.length, 1);
    assert.deepEqual(c.lint, []);
  });
});
