// covers: M5b D-029 D-039 U-61
// W-60 item 5: the wording of DIV-08 and DIV-09. The composer's advice guard is in force (compose.ts ADVICE_WORDS); no
// sentence of the rule bank for these two rules advises (switch, exit, sell, replace, reduce, consolidate, review for exit), so
// none is withheld and no card shows "wording awaiting the owner" for them. No raw template placeholder reaches the screen at any
// severity or mode, with every fill, none, or each one missing (the all-rules test of perf-fix-2.test.ts covers them through
// RULES; repeated here for the two rules by name). Negative figures print with a hyphen-minus (D-029).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ADVICE_WORDS, composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { evaluateRules, type AnyRule } from '../../../app/src/observations/framework.ts';
import { lintObservationText } from '../../../app/src/observations/lint.ts';
import { DIV_08, DIV_08_BANK_TEXT } from '../../../app/src/observations/rules/div-08.ts';
import { DIV_09, DIV_09_BANK_BOOK, DIV_09_BANK_E, DIV_09_BANK_I } from '../../../app/src/observations/rules/div-09.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import type { Observation, ObservationRun, ObservationSeverity } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { FUNDS_BY_CATEGORY_INDEX, SLEEVES_BY_CATEGORY_INDEX } from '../../../app/src/observations/adapter.ts';

const TICKET_ADVICE = /\b(?:switch|exit|sell|replace|reduc|consolidat|review for exit)/i;
const PLACEHOLDER = /\{[A-Za-z_][A-Za-z0-9_]*\}/;
const templatesOf = (r: AnyRule): string[] => [...Object.values(r.templates ?? {}).flatMap((p) => (p ? Object.values(p) : [])), ...Object.values(r.pointerTemplates ?? {})].map(String);

describe('W-60 item 5: DIV-08 and DIV-09 wording', () => {
  test('both rules are registered and no bank sentence or template of theirs advises: nothing is withheld', () => {
    assert.ok(RULES.includes(DIV_08) && RULES.includes(DIV_09));
    for (const t of [DIV_08_BANK_TEXT, DIV_09_BANK_E, DIV_09_BANK_I, DIV_09_BANK_BOOK, ...templatesOf(DIV_08), ...templatesOf(DIV_09)]) {
      assert.doesNotMatch(t, TICKET_ADVICE, t);
      assert.doesNotMatch(t, ADVICE_WORDS, t);
    }
  });

  test('the guard is in force for them: an advising template part would be withheld and shown as "wording awaiting the owner" on the card only', () => {
    const advising: AnyRule = { ...DIV_08, templates: { RO: { ...DIV_08.templates!.RO, implication: 'so the fund should be sold.' } } };
    const metrics: Record<string, Value<unknown>> = { [FUNDS_BY_CATEGORY_INDEX]: { kind: 'value', v: [{ key: 'R', label: 'R Fund', kind: 'fund', funds: 1, category: 'Value / Contra Fund', passive: false, equityScheme: true, index: 'Nifty 500', proxyFund: 'P', proxyAsOn: '2026-10-31', activeShare: 35, overlap: 65 }], unit: 'pct', prov: { sources: [], method: 't' } } };
    const c = composeRun(evaluateRules([advising], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics }), [advising]);
    const x = c.shown[0]!;
    assert.deepEqual(x.withheldParts, ['implication']);
    assert.doesNotMatch(x.text!.full, /sold|wording awaiting/);
    const card = observationsVM(c, {}, [advising]).groups[0]!.items[0]!;
    assert.ok(card.parts.some((p) => p.text === WORDING_AWAITING_OWNER));
    assert.doesNotMatch(card.text ?? '', /wording awaiting/, 'never in the text an analyst edits or exports');
  });

  test('no raw placeholder at any severity or mode, with every fill, none, or each missing', () => {
    const severities: ObservationSeverity[] = ['action', 'attention', 'watch', 'positive'];
    let checked = 0;
    for (const r of [DIV_08, DIV_09]) {
      const keys = [...new Set(templatesOf(r).flatMap((t) => [...t.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]!)))];
      const full = Object.fromEntries(keys.map((k) => [k, 'x']));
      const variants = [full, {}, ...keys.map((k) => Object.fromEntries(keys.filter((j) => j !== k).map((j) => [j, 'x'])))];
      for (const mode of ['RO', 'RB'] as const) {
        const observations: Observation[] = [];
        let n = 0;
        for (const severity of severities) for (const fills of variants) {
          n += 1;
          observations.push({
            id: `${r.id}@1:family:fp_${n}`, ruleId: r.id, ruleVersion: 1, family: r.family, mode, section: r.section, severity, driver: r.driver,
            swot: [...r.swot], affectedShare: 0, subject: `s${n}`, fingerprint: `fp_${n}`, fills,
            evidence: [{ metric: 'm', value: 1, unit: 'pct', source: 's', asOf: '2026-10-31' }], thresholds: { version: 1, values: {} }, dataQuality: { status: 'OK', notes: [] },
          } as unknown as Observation);
        }
        const run = { scopeKey: 'family', mode, asOf: '2026-10-31', thresholdsVersion: 1, results: [{ kind: 'fired', ruleId: r.id, ruleVersion: 1, observations }] } as unknown as ObservationRun;
        const c = composeRun(run, [r]);
        const vm = observationsVM(c, {}, [r]);
        const texts = [
          ...[...c.shown, ...c.suppressed].flatMap((x) => [x.text?.full ?? '', ...Object.values(x.text?.parts ?? {}), x.suppressedReason ?? '']),
          ...vm.groups.flatMap((g) => g.items).flatMap((k) => [k.text ?? '', ...k.parts.map((p) => p.text)]),
          ...vm.suppressed.map((s) => s.reason),
        ];
        for (const t of texts) { assert.doesNotMatch(String(t), PLACEHOLDER, `${r.id} ${mode}: ${t}`); checked += 1; }
      }
    }
    assert.ok(checked > 100, String(checked));
  });

  test('a negative alpha prints with a hyphen-minus, never a Unicode minus or the word "minus"; the text passes the lint', () => {
    const rows = [{ key: 'L', label: 'L Large Cap Fund', kind: 'fund', funds: 1, category: 'Large Cap Fund', passive: false, equityScheme: true, index: 'Nifty 100', proxyFund: 'P', proxyAsOn: '2026-10-31', activeShare: 55, overlap: 45 }];
    const val = (v: unknown): Value<unknown> => ({ kind: 'value', v, unit: 'pct', prov: { sources: [], method: 't' } });
    const c = composeRun(evaluateRules([DIV_08], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [FUNDS_BY_CATEGORY_INDEX]: val(rows), 'risk.byFund.alpha3y': val([{ key: 'L', alpha: -0.5 }]) } }), [DIV_08]);
    const full = c.shown[0]!.text!.full;
    assert.match(full, /three-year alpha is -0\.50:/);
    assert.doesNotMatch(full, /−|minus/);
    assert.deepEqual(lintObservationText(full), []);
  });
});

// W-60b C2 (Gate B V-58 F3): the placeholder test on the rules' REAL fills. Each rule runs on rows that exercise every clause
// (alpha, the cash and unmatched part, the proxy's coverage, the book clause); every placeholder of every template must be a key
// of the fills the rule produced (so a missing fill fails here, not only a silent drop), and every severity and mode composes with
// no part dropped and no raw placeholder.
describe('W-60b C2: DIV-08 and DIV-09 on their real fills, every severity and mode', () => {
  const v = (x: unknown): Value<unknown> => ({ kind: 'value', v: x, unit: 'pct', prov: { sources: [], method: 't' } });
  const base = { kind: 'fund', funds: 1, passive: false, equityScheme: true, index: 'Nifty 500', proxyFund: 'P', proxyAsOn: '2026-10-31' };
  const cases: Array<[AnyRule, Record<string, Value<unknown>>]> = [
    [DIV_08, {
      [FUNDS_BY_CATEGORY_INDEX]: v([
        { ...base, key: 'L', label: 'L Large Cap Fund', category: 'Large Cap Fund', index: 'Nifty 100', activeShare: 30, overlap: 70, unkeyedShare: 0.05, coverage: 0.7 },
        { ...base, key: 'M', label: 'M Value Fund', category: 'Value / Contra Fund', activeShare: 41, overlap: 59 },
        { ...base, key: 'N', label: 'N Mid Cap Fund', category: 'Mid Cap Fund', index: 'Nifty Midcap 150', why: 'not available: no proxy fund' },
      ]),
      'risk.byFund.alpha3y': v([{ key: 'L', alpha: -1 }]),
    }],
    [DIV_09, {
      [SLEEVES_BY_CATEGORY_INDEX]: v([{ ...base, kind: 'sleeve', key: 'S', label: 'Flexi Cap Fund', category: 'Flexi Cap Fund', funds: 2, activeShare: 40, overlap: 60, unkeyedShare: 0.05, coverage: 0.7,
        members: [{ key: 'a', label: 'A', activeShare: 52, overlap: 48 }, { key: 'b', label: 'B', activeShare: 55, overlap: 45 }] }]),
      'index.overlap[Nifty 500]': v(61.5), 'index.scopeUnkeyed[Nifty 500]': v({ book: 0.2, proxy: 0 }),
    }],
  ];
  for (const [rule, metrics] of cases) {
    test(`${rule.id}: every placeholder filled by the rule itself; no part dropped at any severity or mode`, () => {
      const res = evaluateRules([rule], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics }).results[0]!;
      assert.equal(res.kind, 'fired', JSON.stringify(res));
      const obs = res.kind === 'fired' ? res.observations : [];
      const keys = [...new Set(templatesOf(rule).flatMap((t) => [...t.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]!)))];
      for (const o of obs) for (const k of keys) assert.ok(Object.hasOwn(o.fills ?? {}, k), `${rule.id}: the rule gives no fill ${k}`);
      for (const mode of ['RO', 'RB'] as const) {
        for (const severity of ['action', 'attention', 'watch', 'positive'] as const) {
          const observations = obs.map((o) => ({ ...o, mode, severity }));
          const run = { scopeKey: 'family', mode, asOf: '2026-10-31', thresholdsVersion: 1, results: [{ ...res, observations }] } as unknown as ObservationRun;
          const c = composeRun(run, [rule]);
          assert.equal(c.suppressed.length, 0, `${rule.id} ${mode} ${severity}`);
          for (const x of c.shown) {
            const tpl = rule.templates!.RO;
            for (const part of ['evidence', 'diagnosis', 'implication'] as const) {
              if (tpl[part] !== '') assert.notEqual(x.text!.parts[part], '', `${rule.id} ${mode} ${severity}: the ${part} was dropped`);
            }
            assert.doesNotMatch(x.text!.full, PLACEHOLDER);
          }
          for (const card of observationsVM(c, {}, [rule]).groups.flatMap((g) => g.items)) for (const p of card.parts) assert.doesNotMatch(p.text, PLACEHOLDER);
        }
      }
    });
  }
});
