// covers: I-34 M5b D-029 D-039 E-132 U-61
// Reviews V-50b and V-52 of rules batch 3, fixed (W-53c):
//   1. PERF-06 at watch (one tenor behind) is shown with its evidence; a part needing a fill that does not exist is left
//      out (rule bank §4 item 1: "a sentence is emitted only if every placeholder is filled"); no text, reason or "Not
//      shown" line of any rule at any severity ever carries a raw {placeholder}.
//   2. "Behind" and "pp behind" at the printed precision: the difference reconciles with the two figures printed.
//   3. "wording awaiting the owner" is a line on the card only: never in the full text, the editor's prefill or an edit
//      (on a synthetic rule since W-82: PERF-06 withholds no part any more).
//   6. The advice guard keeps no closing word boundary: every inflected advising form is caught.
// Synthetic names and figures only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { defineRule, evaluateRules, isNumber } from '../../../app/src/observations/framework.ts';
import { exampleInput, figure } from '../../helpers/observation-example-rule.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { reviewOnlySnapshotSlots } from '../../../app/src/observations/snapshot.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { UNREGISTERED_RULES } from '../../../app/src/observations/rules/unregistered.ts';
import { behindLine, behindTenors, PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { observationsVM, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import type { Observation, ObservationRun, ObservationSeverity } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx } from '../../helpers/render-tsx.ts';

const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const row = (key: string, o: Record<string, unknown>) => ({ key, name: `${key} Fund`, category: 'Large Cap Fund', bench: 'Sample Benchmark TRI', ...o });
const run06 = (funds: unknown[]) => composeRun(evaluateRules([PERF_06], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { 'perf.byFund.vsBenchmark': val(funds) } }), [PERF_06]);
const PLACEHOLDER = /\{[A-Za-z_][A-Za-z0-9_]*\}/;

describe('1. PERF-06 at watch is shown with its evidence', () => {
  test('3Y 10.00 against 12.00, 1Y not behind: one card at watch naming the fund and "3Y 10.00% against <benchmark> 12.00%, 2.00 pp behind"', () => {
    const c = run06([row('Papa', { r1y: 10, bm1y: 9, r3y: 10, bm3y: 12 })]);
    assert.equal(c.shown.length, 1);
    assert.deepEqual(c.suppressed, []);
    const x = c.shown[0]!;
    assert.equal(x.observation.severity, 'watch');
    assert.equal(x.text!.parts.diagnosis, '', 'the bank words no one-tenor sentence: left out');
    // W-101 fix 1: the 1Y reading the fund is ahead on is printed too
    assert.equal(x.text!.parts.evidence, 'Papa Fund 1Y: 10.00% against Sample Benchmark TRI 9.00%, 1.00 pp ahead; Papa Fund 3Y: 10.00% against Sample Benchmark TRI 12.00%, 2.00 pp behind.');
    const card = observationsVM(c, {}, [PERF_06]).groups[0]!.items[0]!;
    assert.equal(card.severity, 'watch');
    assert.deepEqual(card.parts.map((p) => p.label), ['Evidence', 'Implication'], 'W-93: the monitoring sentence as the implication, no mark');
    assert.equal(card.parts[1]!.text, 'Papa Fund lags on the 3Y reading only, so it warrants continued monitoring.');
    assert.ok(card.parts[0]!.text.includes('Papa Fund 3Y: 10.00% against Sample Benchmark TRI 12.00%, 2.00 pp behind'));
    for (const p of card.parts) assert.doesNotMatch(p.text, PLACEHOLDER);
    const fq = reviewOnlySnapshotSlots(c).families.find((f) => f.family === 'fund-quality')!;
    assert.equal(fq.neutralFactNeeded, false, 'a shown watch is a fired fund-quality fact');
  });

  // Every rule (registered and built-but-unregistered), every severity, with every fill, with each fill missing and with
  // none: no composed part, full text, pointer, reason, card part or "Not shown" line carries a raw placeholder.
  test('no text, reason or "Not shown" line of any rule at any severity carries an unfilled placeholder', () => {
    const all: AnyRule[] = [...RULES, ...UNREGISTERED_RULES.map((u) => u.rule)];
    const severities: ObservationSeverity[] = ['action', 'attention', 'watch', 'positive'];
    let checked = 0;
    for (const r of all) {
      const tpls = [...Object.values(r.templates ?? {}).flatMap((p) => (p ? Object.values(p) : [])), ...Object.values(r.pointerTemplates ?? {})];
      const keys = [...new Set(tpls.flatMap((t) => [...String(t).matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]!)))];
      const full = Object.fromEntries(keys.map((k) => [k, 'x']));
      const variants = [full, {}, ...keys.map((k) => Object.fromEntries(keys.filter((j) => j !== k).map((j) => [j, 'x'])))];
      for (const mode of ['RO', 'RB'] as const) {
        const observations: Observation[] = [];
        let n = 0;
        for (const severity of severities) {
          for (const fills of variants) {
            n += 1;
            observations.push({
              id: `${r.id}@${r.version}:family:fp1_${n}`, ruleId: r.id, ruleVersion: r.version, family: r.family, mode, section: r.section, severity,
              driver: r.driver, swot: [...r.swot], affectedShare: 0.1, subject: `s${n}`, fingerprint: `fp1_${n}`, fills,
              evidence: [{ metric: 'm', value: 1, unit: 'pct', source: 's', asOf: '2026-10-31' }],
              thresholds: { version: 1, values: {} }, dataQuality: { status: 'OK', notes: [] },
            } as unknown as Observation);
          }
        }
        const run = { scopeKey: 'family', mode, asOf: '2026-10-31', thresholdsVersion: 1, results: [{ kind: 'fired', ruleId: r.id, ruleVersion: r.version, observations }] } as unknown as ObservationRun;
        const c = composeRun(run, [r]);
        const vm = observationsVM(c, {}, [r]);
        const texts = [
          ...[...c.shown, ...c.suppressed].flatMap((x) => [x.text?.full ?? '', ...Object.values(x.text?.parts ?? {}), ...Object.values(x.pointers), x.suppressedReason ?? '']),
          ...vm.groups.flatMap((g) => g.items).flatMap((k) => [k.text ?? '', ...k.parts.map((p) => p.text)]),
          ...vm.suppressed.map((s) => s.reason),
        ];
        for (const t of texts) { assert.doesNotMatch(String(t), PLACEHOLDER, `${r.id} ${mode}: ${t}`); checked += 1; }
      }
    }
    assert.ok(checked > 500, String(checked));
  });
});

describe('2. behind, and the difference, at the printed precision (default awaiting the owner)', () => {
  test('11.996 against 12.004 prints 12.00 against 12.00: not behind, never "0.00 pp behind"', () => {
    assert.deepEqual(behindTenors(row('A', { r3y: 11.996, bm3y: 12.004 })), []);
    assert.equal(run06([row('A', { r3y: 11.996, bm3y: 12.004 })]).shown.length, 0);
  });
  test('12.004 against 13.506 prints 12.00, 13.51 and 1.51: the difference reconciles with the printed figures', () => {
    assert.equal(behindLine(row('A', { r3y: 12.004, bm3y: 13.506 }), '3Y'), 'A Fund 3Y: 12.00% against Sample Benchmark TRI 13.51%, 1.51 pp behind');
  });
  test('8.99 against 9.00: 0.01 pp behind; 11.995 against 12.00 prints 12.00: not behind', () => {
    assert.match(behindLine(row('A', { r1y: 8.99, bm1y: 9 }), '1Y'), /8\.99% against Sample Benchmark TRI 9\.00%, 0\.01 pp behind$/);
    assert.deepEqual(behindTenors(row('A', { r1y: 11.995, bm1y: 12 })), []);
  });
});

type VNodeLike = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
function vnodes(node: unknown): VNodeLike[] {
  const out: VNodeLike[] = [];
  const walk = (n: unknown): void => {
    if (n === null || n === undefined || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    const v = n as VNodeLike;
    if (typeof v.type === 'function') { walk((v.type as (p: unknown) => unknown)(v.props)); return; }
    out.push(v);
    walk(v.props.children);
  };
  walk(node);
  return out;
}

// W-82: PERF-06 no longer withholds a part (the owner approved the bank's words), so the property is kept on a synthetic
// rule built as perf-fix.test.ts builds one: a part failing the guard ("switch").
const SYNTH = defineRule({
  id: 'PERF-05', version: 1, family: 'performance', modes: ['RO', 'RB'], section: 'performance', driver: 'return', swot: [],
  inputs: { x: { path: 'example.pairPct', is: isNumber } }, thresholds: [],
  templates: { RO: { diagnosis: '{name} lags.', evidence: 'It rests on one figure,', implication: 'so it warrants a switch review.' } },
  evaluate: (k) => [{ severity: 'attention', affectedShare: 0.4, subject: 's', evidence: [k.evidence('x')], fills: { name: 'Sample Fund' } }],
});

describe('3. "wording awaiting the owner" is on the card only', () => {
  const c = composeRun(evaluateRules([SYNTH], exampleInput({ 'example.pairPct': figure(42.5) })), [SYNTH]);
  const LIST = path.join(REPO, 'app', 'src', 'ui', 'components', 'observation-list.tsx');
  const fns = { onSave: () => undefined, onRevert: () => undefined, onRemove: () => undefined };
  const prefill = async (edits: Record<string, ObservationEdit>) => {
    const ObservationList = (await loadTsx(LIST))['ObservationList'] as (p: unknown) => unknown;
    const vm = observationsVM(c, edits, [SYNTH]);
    const tree = vnodes(h(ObservationList as never, { vm, lead: null, scopeLabel: 'Family', fns } as never));
    const area = tree.find((v) => v.type === 'textarea')!;
    const dds = tree.filter((v) => v.type === 'dd').map((v) => String(v.props.children));
    return { vm, prefill: String(area.props.defaultValue), dds };
  };

  test('the full text (compose.ts composeText, the exportable text) does not hold it; the card does', () => {
    assert.doesNotMatch(c.shown[0]!.text!.full, /wording awaiting the owner/);
    assert.deepEqual(c.shown[0]!.withheldParts, ['implication']);
    assert.ok(observationsVM(c, {}, [SYNTH]).groups[0]!.items[0]!.parts.some((p) => p.label === 'Implication' && p.text === WORDING_AWAITING_OWNER));
  });

  test('the editor\'s prefill does not hold it; after an edit and "back to the generated text" the card shows it again', async () => {
    const a = await prefill({});
    assert.doesNotMatch(a.prefill, /wording awaiting the owner/);
    assert.equal(a.prefill, c.shown[0]!.text!.full);
    assert.ok(a.dds.includes(WORDING_AWAITING_OWNER));
    const card = a.vm.groups[0]!.items[0]!;
    const edit: ObservationEdit = { key: card.key, scopeKey: 'family', ruleId: card.ruleId, fingerprint: card.fingerprint, textGenerated: card.text!, text: 'An analyst wording.', editedAt: '2026-12-04' };
    assert.doesNotMatch(edit.textGenerated, /wording awaiting the owner/, 'the stored edit never holds it');
    const b = await prefill({ [card.key]: edit });
    assert.equal(b.prefill, 'An analyst wording.');
    assert.ok(b.dds.includes(WORDING_AWAITING_OWNER), 'the generated parts stay on the card');
    const back = await prefill({});
    assert.ok(back.dds.includes(WORDING_AWAITING_OWNER));
    assert.doesNotMatch(back.prefill, /wording awaiting the owner/);
  });
});

describe('6. the advice guard catches every inflected advising form (no closing word boundary)', () => {
  const FORMS = ['should', 'consider', 'considers', 'considered', 'considering', 'consideration', 'recommend', 'recommends', 'recommended',
    'recommending', 'recommendation', 'buy', 'buys', 'buying', 'buyer', 'sell', 'sells', 'selling', 'seller', 'switch', 'switches', 'switching', 'switched'];
  test('each form is withheld', () => { for (const w of FORMS) assert.match(`they ${w} it`, ADVICE_WORDS, w); });
  test('a closing \\b would let inflected forms through, so it is not added', () => {
    const closed = new RegExp(`${ADVICE_WORDS.source}\\b`, 'i');
    assert.deepEqual(FORMS.filter((w) => !closed.test(`they ${w} it`)), ['considers', 'considered', 'considering', 'consideration', 'recommends', 'recommended',
      'recommending', 'recommendation', 'buys', 'buying', 'buyer', 'sells', 'selling', 'seller', 'switches', 'switching', 'switched']);
  });
});
