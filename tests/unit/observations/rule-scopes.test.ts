// covers: I-34 M5b OD-1
// The scopes a rule is tested on (app/src/observations/framework.ts `scopes`, `ruleRunsOnScope`): a rule may state the
// scope kinds it runs on, so a screen can tell "not tested on this scope" from "silent: trigger not met" (review V-45 B2).
// Additive: the runner's results are unchanged (a family-only rule on a client's scope is still the engine's "silent"),
// and the declaration agrees with each rule's own guard. Synthetic houses only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, ruleProblems, ruleRunsOnScope, scopeKindOf } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { UNREGISTERED_RULES } from '../../../app/src/observations/rules/unregistered.ts';
import { CON_01 } from '../../../app/src/observations/rules/con-01.ts';
import { CON_02 } from '../../../app/src/observations/rules/con-02.ts';
import { CON_07 } from '../../../app/src/observations/rules/con-07.ts';
import { EXAMPLE_RULE } from '../../helpers/observation-example-rule.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import type { Value } from '../../../app/src/model/value.ts';

const house = (name: string, pct: number) => ({ key: name.toLowerCase().replace(/\s+/g, '-'), name, pct, kind: 'house' as const });

describe('rule scopes', () => {
  test('the scope kind of a scope key', () => {
    assert.equal(scopeKindOf('family'), 'family');
    assert.equal(scopeKindOf('client:c1'), 'client');
    assert.equal(scopeKindOf('advisor:d1,d2'), 'advisor');
  });

  test('a rule without `scopes` runs on every scope', () => {
    const r: AnyRule = EXAMPLE_RULE;
    assert.equal(r.scopes, undefined);
    for (const k of ['family', 'client:c1', 'advisor:d1'] as const) assert.equal(ruleRunsOnScope(r, k), true);
  });

  test('CON-01, CON-02 and CON-07 are tested on the family only (the owner\'s ruling "Family only"); the others on every scope', () => {
    for (const r of [CON_01, CON_02, CON_07]) {
      assert.deepEqual(r.scopes, ['family'], r.id);
      assert.equal(ruleRunsOnScope(r, 'family'), true);
      assert.equal(ruleRunsOnScope(r, 'client:c1'), false);
      assert.equal(ruleRunsOnScope(r, 'advisor:d1'), false);
    }
    const all: AnyRule[] = [...RULES, ...UNREGISTERED_RULES.map((u) => u.rule)];
    for (const r of all.filter((x) => ![CON_01, CON_02, CON_07].includes(x))) assert.equal(r.scopes, undefined, r.id);
  });

  test('a malformed declaration is refused at registration', () => {
    const base: AnyRule = EXAMPLE_RULE;
    assert.deepEqual(ruleProblems({ ...base, scopes: [] }), ['scopes: one or more distinct kinds of family, client, advisor']);
    assert.deepEqual(ruleProblems({ ...base, scopes: ['family', 'family'] }), ['scopes: one or more distinct kinds of family, client, advisor']);
    assert.deepEqual(ruleProblems({ ...base, scopes: ['household' as never] }), ['scopes: one or more distinct kinds of family, client, advisor']);
    assert.deepEqual(ruleProblems({ ...base, scopes: ['family', 'client'] }), []);
  });

  test('additive: the runner is unchanged; the declaration agrees with the rule\'s guard (a house at 80% on a client\'s scope)', () => {
    const metrics = { 'amc.rows': figure([house('House A', 80), house('House B', 20)]), 'amc.top2Pct': figure(100) } as Record<string, Value<unknown>>;
    for (const r of [CON_01, CON_02]) {
      const fam = evaluateRules([r], { scopeKey: 'family', mode: 'RO', asOf: '2026-09-30', metrics }).results[0]!;
      const cli = evaluateRules([r], { scopeKey: 'client:c1', mode: 'RO', asOf: '2026-09-30', metrics }).results[0]!;
      if (r === CON_01) assert.equal(fam.kind, 'fired');
      assert.deepEqual(cli, { kind: 'silent', ruleId: r.id, ruleVersion: 1, status: 'OK', reason: 'trigger not met' });
    }
  });
});
