// covers: I-34 M5b D-030 D-029 Q-68
// Rules batch 2 (rule bank docs/new-build/observation-rule-bank.md §6.3 CON-03, CON-05, CON-07, CON-08, CON-09), built
// and UNREGISTERED (no engine gives their inputs yet): known answers just under, exactly at and just over every threshold
// of the approved table (D-030), absent and partial (bad-shaped) inputs, distinct ids per subject, the bank's text word
// for word, the lint on every sentence and pointer, the driver and quadrants of §6.10. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, ruleProblems } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { lintObservationText, lintPointer } from '../../../app/src/observations/lint.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { UNREGISTERED_RULES } from '../../../app/src/observations/rules/unregistered.ts';
import { CON_03 } from '../../../app/src/observations/rules/con-03.ts';
import { CON_05 } from '../../../app/src/observations/rules/con-05.ts';
import { CON_07 } from '../../../app/src/observations/rules/con-07.ts';
import { CON_08 } from '../../../app/src/observations/rules/con-08.ts';
import { CON_09 } from '../../../app/src/observations/rules/con-09.ts';
import type { ObservationInput, RuleResult } from '../../../app/src/model/observation.ts';
import type { ScopeKey } from '../../../app/src/model/scope.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { figure } from '../../helpers/observation-example-rule.ts';

type Metrics = Record<string, Value<unknown>>;
const input = (metrics: Metrics, scopeKey: ScopeKey = 'family'): ObservationInput => ({ scopeKey, mode: 'RO', asOf: '2026-09-30', metrics });
const run1 = (rule: AnyRule, metrics: Metrics, scopeKey: ScopeKey = 'family'): RuleResult => evaluateRules([rule], input(metrics, scopeKey)).results[0]!;
const composed = (rule: AnyRule, metrics: Metrics) => composeRun(evaluateRules([rule], input(metrics)), [rule]);
const texts = (rule: AnyRule, metrics: Metrics) => composed(rule, metrics).shown.map((c) => c.text?.full);
const fired = (r: RuleResult) => { assert.equal(r.kind, 'fired', JSON.stringify(r)); return r.kind === 'fired' ? r.observations : []; };
const missing: Value<unknown> = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'not in the review' };
const count = (n: number): Value<unknown> => ({ ...figure(n), unit: 'count' });
const notEvaluated = (r: RuleResult, path: string, status: string) => {
  assert.equal(r.kind, 'not-evaluated', JSON.stringify(r));
  assert.deepEqual(r.kind === 'not-evaluated' ? r.missing.map((m) => [m.path, m.status]) : [], [[path, status]]);
};

describe('CON-03 single product structure or several books', () => {
  const m = (topPct: number, books: number[] = [50, 30]): Metrics => ({
    'alloc.product': figure([{ key: 'mf', label: 'Mutual Fund', pct: topPct, schemes: 12 }, { key: 'pms', label: 'PMS', pct: 100 - topPct, schemes: 1 }]),
    'alloc.assetBooks': figure([{ key: 'equity', label: 'equity', products: books.map((p, i) => ({ key: `p${i}`, label: `Product ${String.fromCharCode(65 + i)}`, pct: p })) }]),
  });

  test('one product at 84.99 silent; 85.00 and 85.01 fire with the O pointer (single_product_pct 85)', () => {
    assert.equal(run1(CON_03, m(84.99)).kind, 'silent');
    for (const p of [85, 85.01]) {
      const c = composed(CON_03, m(p));
      assert.deepEqual(c.shown[0]!.observation.swot, ['W', 'O']);
      assert.equal(c.swot.O.pointers[0]!.text, 'Other product structures, such as PMS or AIF strategies, could broaden the styles the portfolio holds.');
    }
    assert.deepEqual(texts(CON_03, m(85)), ['The portfolio is built entirely through Mutual Fund, 12 schemes in one product structure: '
      + 'every return driver and every risk runs through one product type.']);
  });

  test('several books: three products at 5.00 or more fire; 4.99 for the third, or only two, do not (multi_book 3 / 5)', () => {
    assert.equal(run1(CON_03, m(60, [50, 30, 4.99])).kind, 'silent');
    assert.equal(run1(CON_03, m(60, [50, 30])).kind, 'silent');
    assert.deepEqual(texts(CON_03, m(60, [50, 30, 5])), ['The equity allocation is not one book but 3: Product A at 50.00%, Product B at 30.00% and Product C at 5.00%.']);
    const os = fired(run1(CON_03, m(60, [50, 30, 5.01, 4.99])));
    assert.deepEqual([os[0]!.swot, os[0]!.subject, os[0]!.evidence.length], [['W'], 'asset:equity', 3], 'the 4.99 line is not a book');
  });

  test('both cases: two observations, distinct ids', () => {
    const os = fired(run1(CON_03, m(90, [40, 30, 20])));
    assert.deepEqual(os.map((o) => o.subject), ['product:mf', 'asset:equity']);
    assert.notEqual(os[0]!.id, os[1]!.id);
  });

  test('absent and partial inputs: not evaluated', () => {
    notEvaluated(run1(CON_03, { ...m(90), 'alloc.product': missing }), 'alloc.product', STATUS.NOT_AVAILABLE);
    notEvaluated(run1(CON_03, { ...m(90), 'alloc.product': figure([{ key: 'mf', label: 'Mutual Fund', pct: 90 }]) }), 'alloc.product', STATUS.INVALID_SOURCE);
  });
});

describe('CON-05 top-10 dilution with a long tail', () => {
  const m = (top10: number, div01: boolean, coverage?: number): Metrics => {
    const c = coverage === undefined ? {} : { coverage };
    return {
      'lookthrough.equity.top10Pct': figure(top10, c),
      'lookthrough.equity.tailUnder1Pct': { ...count(140), ...c },
      'observations.DIV-01.fired': figure(div01),
    };
  };

  test('top 10 at 20.01 silent; 20.00 and 19.99 fire when DIV-01 fired (top10_low_pct 20, "at most")', () => {
    assert.equal(run1(CON_05, m(20.01, true)).kind, 'silent');
    assert.deepEqual(texts(CON_05, m(20, true)), ['The top 10 underlying stocks are only 20.00% of equity, with 140 stocks under 1%, so the '
      + 'real risk is not concentration but fragmentation: no single idea is large enough to lift the result.']);
    assert.equal(run1(CON_05, m(19.99, true)).kind, 'fired');
  });

  test('DIV-01 did not fire: silent', () => {
    assert.equal(run1(CON_05, m(15, false)).kind, 'silent');
  });

  test('coverage 0.70 qualifies the text; 0.49 silences the rule', () => {
    assert.match(texts(CON_05, m(15, true, 0.7))[0]!, /only 15\.00% of equity across the 70\.00% of the equity holdings with look-through data, with 140/);
    assert.equal(run1(CON_05, m(15, true, 0.49)).kind, 'silent');
  });

  test('absent and partial inputs: not evaluated', () => {
    notEvaluated(run1(CON_05, { ...m(15, true), 'observations.DIV-01.fired': missing }), 'observations.DIV-01.fired', STATUS.NOT_AVAILABLE);
    notEvaluated(run1(CON_05, { ...m(15, true), 'lookthrough.equity.tailUnder1Pct': figure(12.5) }), 'lookthrough.equity.tailUnder1Pct', STATUS.INVALID_SOURCE);
  });
});

describe('CON-07 entity concentration (family only, labels only)', () => {
  const mix = (...xs: Array<[string, number]>) => xs.map(([label, pct]) => ({ key: label.toLowerCase(), label, pct }));
  const ent = (key: string, share: number, rest: number, m = mix(['Equity', 70], ['Debt', 30])) => ({ key, label: `Client ${key}`, sharePct: share, restPct: rest, assetMix: m });
  const m = (...rows: ReturnType<typeof ent>[]): Metrics => ({ 'clients.rows': figure(rows) });

  test('one entity at 59.99 silent; 60.00 and 60.01 fire (entity_dominance_pct 60)', () => {
    assert.equal(run1(CON_07, m(ent('A', 59.99, 40.01), ent('B', 40.01, 59.99))).kind, 'silent');
    assert.deepEqual(texts(CON_07, m(ent('A', 60, 40), ent('B', 40, 60))), ['Client A holds 60.00% of the family book; the other accounts hold 40.00%.']);
    assert.deepEqual(fired(run1(CON_07, m(ent('A', 60.01, 39.99), ent('B', 39.99, 60.01)))).map((o) => o.subject), ['A']);
  });

  test('an entity in a single asset class fires with the mix note; two observations keep distinct ids', () => {
    const os = fired(run1(CON_07, m(ent('A', 65, 35), ent('B', 35, 65, mix(['Debt', 100], ['Equity', 0])))));
    assert.deepEqual(os.map((o) => o.subject), ['A', 'B']);
    assert.notEqual(os[0]!.id, os[1]!.id);
    assert.equal(texts(CON_07, m(ent('A', 50, 50), ent('B', 50, 50, mix(['Debt', 100]))))[0], 'Client B holds 50.00% of the family book, all of it in Debt; the other accounts hold 50.00%.');
  });

  test('one entity only, or a client\'s scope: silent', () => {
    assert.equal(run1(CON_07, m(ent('A', 100, 0, mix(['Debt', 100])))).kind, 'silent');
    assert.equal(run1(CON_07, m(ent('A', 70, 30), ent('B', 30, 70)), 'client:c1').kind, 'silent');
  });

  test('absent and partial inputs: not evaluated', () => {
    notEvaluated(run1(CON_07, { 'clients.rows': missing }), 'clients.rows', STATUS.NOT_AVAILABLE);
    notEvaluated(run1(CON_07, { 'clients.rows': figure([{ key: 'A', label: 'Client A', sharePct: 70, assetMix: [] }]) }), 'clients.rows', STATUS.INVALID_SOURCE);
  });
});

describe('CON-08 same scheme across accounts (watch)', () => {
  const sch = (label: string, accounts: number, cmvPct: number) => ({ key: label.toLowerCase().replace(/ /g, '-'), label, accounts, cmvPct });
  const m = (...rows: ReturnType<typeof sch>[]): Metrics => ({ schemes: figure(rows), 'scope.accounts': count(5) });

  test('a scheme in 1 account silent; in 2 fires, word for word, watch', () => {
    assert.equal(run1(CON_08, m(sch('Fund A', 1, 10))).kind, 'silent');
    assert.deepEqual(texts(CON_08, m(sch('Fund A', 2, 10), sch('Fund B', 2, 20), sch('Fund C', 1, 5))), ['Fund B and Fund A each sit in 2 of the 5 accounts.']);
    assert.equal(fired(run1(CON_08, m(sch('Fund A', 2, 10))))[0]!.severity, 'watch');
  });

  test('schemes in 3 and in 2 accounts: two observations, distinct ids, the larger n first', () => {
    const c = composed(CON_08, m(sch('Fund A', 2, 10), sch('Fund B', 3, 5), sch('Fund C', 3, 8)));
    assert.deepEqual(c.shown.map((x) => [x.observation.subject, x.text?.full]).sort(), [
      ['accounts:2', 'Fund A each sit in 2 of the 5 accounts.'], ['accounts:3', 'Fund C and Fund B each sit in 3 of the 5 accounts.'],
    ]);
    assert.notEqual(c.shown[0]!.observation.id, c.shown[1]!.observation.id);
  });

  test('absent and partial inputs: not evaluated', () => {
    notEvaluated(run1(CON_08, { schemes: figure([sch('Fund A', 2, 10)]), 'scope.accounts': missing }), 'scope.accounts', STATUS.NOT_AVAILABLE);
    notEvaluated(run1(CON_08, { schemes: figure([sch('Fund A', 2.5, 10)]), 'scope.accounts': count(5) }), 'schemes', STATUS.INVALID_SOURCE);
  });
});

describe('CON-09 an account\'s largest position is a weak fund', () => {
  const acc = (key: string, pct: number, gapBp: number) => ({ key, label: `Account ${key}`, largest: { key: `f-${key}`, fund: `Fund ${key}`, pct, gapBp } });
  const m = (...rows: ReturnType<typeof acc>[]): Metrics => ({ 'irr.accounts': figure(rows) });

  test('position 9.99 silent; 10.00 and 10.01 fire (account_largest_pct 10)', () => {
    assert.equal(run1(CON_09, m(acc('A', 9.99, 250))).kind, 'silent');
    for (const p of [10, 10.01]) assert.equal(run1(CON_09, m(acc('A', p, 250))).kind, 'fired');
  });

  test('gap 99.99 bp silent; 100 and 100.01 fire (account_laggard_gap_pp 1.0); the text word for word', () => {
    assert.equal(run1(CON_09, m(acc('A', 20, 99.99))).kind, 'silent');
    assert.equal(run1(CON_09, m(acc('A', 20, 100.01))).kind, 'fired');
    assert.deepEqual(texts(CON_09, m(acc('A', 20, 100))), ['In Account A, the single largest position, at 20.00%, is Fund A, which trails its own benchmark by about 100 basis points since purchase.']);
    assert.match(texts(CON_09, m(acc('A', 20, 312.5)))[0]!, /by about 313 basis points/, 'whole basis points, Excel\'s rounding');
  });

  test('two accounts: distinct ids; a fund ahead of its benchmark (negative gap) is silent', () => {
    const os = fired(run1(CON_09, m(acc('A', 20, 150), acc('B', 30, 200), acc('C', 40, -50))));
    assert.deepEqual(os.map((o) => o.subject), ['A', 'B']);
    assert.notEqual(os[0]!.id, os[1]!.id);
  });

  test('absent and partial inputs: not evaluated', () => {
    notEvaluated(run1(CON_09, { 'irr.accounts': missing }), 'irr.accounts', STATUS.NOT_AVAILABLE);
    notEvaluated(run1(CON_09, { 'irr.accounts': figure([{ key: 'A', label: 'Account A', largest: { fund: 'Fund A', pct: 20 } }]) }), 'irr.accounts', STATUS.INVALID_SOURCE);
  });
});

describe('batch 2 together', () => {
  const BATCH2 = [CON_03, CON_05, CON_07, CON_08, CON_09];

  test('built, well-formed and NOT registered: each with its reason', () => {
    for (const r of BATCH2) assert.deepEqual(ruleProblems(r), [], r.id);
    assert.deepEqual(UNREGISTERED_RULES.map((u) => u.rule.id), ['CON-03', 'CON-05', 'CON-07', 'CON-08', 'CON-09']);
    for (const u of UNREGISTERED_RULES) assert.match(u.reason, /^no engine gives /);
    assert.deepEqual(RULES.map((r) => r.id), ['DIV-03', 'CON-01', 'CON-02', 'CON-04', 'CON-06', 'PERF-06', 'PERF-07', 'PERF-10', 'DIV-08', 'DIV-09']); // W-60: appended
  });

  test('driver and quadrants as §6.10 (lines 585, 586, 591)', () => {
    assert.deepEqual(BATCH2.map((r) => [r.id, r.driver, r.swot]), [
      ['CON-03', 'risk', ['W', 'O']], ['CON-05', 'return', ['W']], ['CON-07', 'risk', ['W']], ['CON-08', 'risk', ['W']], ['CON-09', 'return', ['W']],
    ]);
  });

  test('no template advises, and every produced sentence and pointer passes the lint', () => {
    const all = BATCH2.flatMap((r) => [...Object.values(r.templates ?? {}).flatMap((p) => Object.values(p ?? {})), ...Object.values(r.pointerTemplates ?? {})]);
    for (const t of all) assert.doesNotMatch(String(t), /\b(should|consider|recommend|buy|sell|switch)\b/i, String(t));
    const produced = [
      composed(CON_03, { 'alloc.product': figure([{ key: 'mf', label: 'Mutual Fund', pct: 90, schemes: 8 }]), 'alloc.assetBooks': figure([{ key: 'eq', label: 'equity', products: [{ key: 'a', label: 'Product A', pct: 40 }, { key: 'b', label: 'Product B', pct: 30 }, { key: 'c', label: 'Product C', pct: 20 }] }]) }),
    ].flatMap((c) => [...c.shown.map((x) => x.text!.full), ...c.swot.O.pointers.map((p) => p.text)]);
    for (const [rule, m] of [
      [CON_05, { 'lookthrough.equity.top10Pct': figure(15), 'lookthrough.equity.tailUnder1Pct': count(140), 'observations.DIV-01.fired': figure(true) }],
      [CON_07, { 'clients.rows': figure([{ key: 'a', label: 'Client A', sharePct: 70, restPct: 30, assetMix: [{ key: 'd', label: 'Debt', pct: 100 }] }, { key: 'b', label: 'Client B', sharePct: 30, restPct: 70, assetMix: [] }]) }],
      [CON_08, { schemes: figure([{ key: 'a', label: 'Fund A', accounts: 3, cmvPct: 9 }]), 'scope.accounts': count(4) }],
      [CON_09, { 'irr.accounts': figure([{ key: 'a', label: 'Account A', largest: { key: 'f', fund: 'Fund A', pct: 25, gapBp: 180 } }]) }],
    ] as const) produced.push(...texts(rule, m as Metrics).map((t) => t!));
    assert.equal(produced.length, 7);
    for (const t of produced) assert.deepEqual(lintObservationText(t), [], t);
    assert.deepEqual(lintPointer(produced[2]!), [], 'the O pointer is at most 18 words');
  });
});
