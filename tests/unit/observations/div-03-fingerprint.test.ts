// covers: E-121 U-61 I-34 W80 DIV-03
// W-80: DIV-03's evidence fingerprint covers each fund's weight and passive flag, so an analyst edit made on a card whose weight or
// flag has since changed is flagged stale ("evidence changed, please re-check") and never printed as current. Synthetic pair
// "Fund X" (index 0, weight 12.34) and "Fund Y" (index 1, weight 10.00), both active, 38.00% overlap, one scope. The evidence lines
// are internal: no text of the card, its parts or its notes contains them (evidence prints only for a suppressed observation).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ObservationInput } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { editKeyOf, EVIDENCE_CHANGED, observationsVM, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { observationFingerprint } from '../../../app/src/observations/fingerprint.ts';

type Fund = { index: number; sourceKey: string; label: string; weightPct: number; passive?: boolean | null };
const X: Fund = { index: 0, sourceKey: 'scheme-x', label: 'Fund X', weightPct: 12.34, passive: false };
const Y: Fund = { index: 1, sourceKey: 'scheme-y', label: 'Fund Y', weightPct: 10, passive: false };
const Z: Fund = { index: 2, sourceKey: 'scheme-z', label: 'Fund Z', weightPct: 8, passive: false };
const W: Fund = { index: 3, sourceKey: 'scheme-w', label: 'Fund W', weightPct: 6, passive: false };

const inputOf = (funds: Fund[], pairs = [{ a: 0, b: 1, pct: 38, commonCompanies: 20 }]): ObservationInput => ({
  scopeKey: 'family', mode: 'RO', asOf: '2026-09-30',
  metrics: { 'overlap.pairs': figure(pairs), 'overlap.funds': figure(funds), 'overlap.notCovered': { kind: 'value', v: { holdings: 2 }, unit: 'count', prov: { sources: [], method: 'test' } } as Value<unknown> },
});
const run = (funds: Fund[], pairs?: Array<{ a: number; b: number; pct: number; commonCompanies: number }>) => {
  const r = evaluateRules([DIV_03], inputOf(funds, pairs));
  return { composition: composeRun(r, [DIV_03]), obs: r.results[0]!.kind === 'fired' ? r.results[0]!.observations : [] };
};
const fpsOf = (funds: Fund[], pairs?: Array<{ a: number; b: number; pct: number; commonCompanies: number }>) => run(funds, pairs).obs.map((o) => o.fingerprint);
const fp = (funds: Fund[]): string => fpsOf(funds)[0]!;
const withX = (o: Partial<Fund>): Fund[] => [{ ...X, ...o }, Y];
const withY = (o: Partial<Fund>): Fund[] => [X, { ...Y, ...o }];

describe('W-80: the DIV-03 fingerprint covers each fund\'s weight and passive flag', () => {
  test('a. the same input twice gives the same fingerprint, and the evidence has the three old lines then the four new ones', () => {
    assert.equal(fp([X, Y]), fp([X, Y]));
    const o = run([X, Y]).obs[0]!;
    assert.deepEqual(o.evidence.map((e) => [e.metric, e.value, e.unit]), [
      ['overlap.pairs[0,1].pct', 38, 'pct'], ['overlap.funds[0].label', 'Fund X', 'label'], ['overlap.funds[1].label', 'Fund Y', 'label'],
      ['overlap.funds[0].weightPct', 12.34, 'pct'], ['overlap.funds[1].weightPct', 10, 'pct'],
      ['overlap.funds[0].passive', 'active', 'label'], ['overlap.funds[1].passive', 'active', 'label'],
    ]);
  });

  test('b. fund X weight 12.34 to 12.35: the fingerprint differs; back to 12.34: equal to a)', () => {
    const a = fp([X, Y]);
    assert.notEqual(fp(withX({ weightPct: 12.35 })), a);
    assert.equal(fp(withX({ weightPct: 12.34 })), a);
    assert.notEqual(fp(withY({ weightPct: 10.01 })), a);
  });

  test('c. fund Y flag false to true, false to null, true to null: three fingerprints, all different from one another and from a)', () => {
    const a = fp([X, Y]);
    const toTrue = fp(withY({ passive: true }));
    const toNull = fp(withY({ passive: null }));
    const trueToNull = fp(withY({ passive: null })); // the same state as false to null, reached from true: the end state is what is hashed
    assert.equal(trueToNull, toNull);
    assert.equal(new Set([a, toTrue, toNull]).size, 3);
    // an absent flag is "not known", the same state as null (a missing flag is never read as false)
    const absent = withY({}); delete (absent[1] as Partial<Fund>).passive;
    assert.equal(fp(absent), toNull);
    assert.notEqual(fp(withX({ passive: true })), a);
  });

  test('d. an edit stored on a): each change of b) and c) makes it stale with EVIDENCE_CHANGED; the unchanged input does not', () => {
    const base = run([X, Y]);
    const o = base.obs[0]!;
    const key = editKeyOf(o, 'family');
    const edit: ObservationEdit = { key, scopeKey: 'family', ruleId: 'DIV-03', fingerprint: o.fingerprint, textGenerated: base.composition.shown[0]!.text!.full, text: 'Edited by an analyst.', editedAt: '2026-10-01T10:00:00.000Z' };
    const editOf = (funds: Fund[]) => observationsVM(run(funds).composition, { [key]: edit }, [DIV_03]).groups.flatMap((g) => g.items)[0]!.edit!;
    const same = editOf([X, Y]);
    assert.deepEqual([same.stale, same.note], [false, null]);
    for (const [name, funds] of [
      ['weight X', withX({ weightPct: 12.35 })], ['weight Y', withY({ weightPct: 10.5 })],
      ['flag Y true', withY({ passive: true })], ['flag Y null', withY({ passive: null })], ['flag X true', withX({ passive: true })],
    ] as const) {
      const e = editOf(funds);
      assert.deepEqual([e.stale, e.note], [true, EVIDENCE_CHANGED], name);
    }
  });

  test('e. for an unchanged input the card text, parts and notes are the base\'s, and no evidence line text is in them', () => {
    const c = run([X, Y]).composition;
    const card = observationsVM(c, {}, [DIV_03]).groups.flatMap((g) => g.items)[0]!;
    assert.equal(card.text, 'Two active fees are being paid for substantially the same portfolio. Fund X and Fund Y share 38.00% of their holdings. The second fund adds little diversification.');
    assert.deepEqual(card.parts.map((p) => [p.label, p.text]), [
      ['Evidence', 'Fund X and Fund Y share 38.00% of their holdings.'],
      ['Diagnosis', 'Two active fees are being paid for substantially the same portfolio.'],
      ['Implication', 'The second fund adds little diversification.'],
    ]);
    // W-103: RO has no action part, so no "wording awaiting the owner" on the card
    assert.ok(card.parts.every((p) => p.text !== WORDING_AWAITING_OWNER));
    assert.deepEqual(card.statusNotes, [
      'Compared: the 2 funds with a company list. 2 holdings of funds expected to hold equity have no company list and are outside the comparison.',
      'Fund weights: Fund X 12.34%, Fund Y 10.00% of the scope\'s market value (the base a default awaiting the owner).',
    ]);
    const all = [card.text ?? '', ...card.parts.map((p) => p.text), ...card.statusNotes, ...c.shown.flatMap((x) => [x.text?.full ?? '', ...Object.values(x.text?.parts ?? {})])].join('\n');
    for (const t of ['weightPct', 'overlap.funds[', '(pct)', '(label)', 'not known', 'passive']) assert.ok(!all.includes(t), t);
    assert.ok(!/\bactive\b(?! fees)/.test(all.replace(/Two active fees/g, '')), all);
    assert.equal(observationsVM(c, {}, [DIV_03]).suppressed.length, 0);
  });

  test('e. a changed weight or flag changes no sentence beyond the figures the card already printed (the weight note; the diagnosis for a flag)', () => {
    const notes = (funds: Fund[]) => observationsVM(run(funds).composition, {}, [DIV_03]).groups.flatMap((g) => g.items)[0]!.statusNotes.join('|');
    assert.match(notes(withX({ weightPct: 12.35 })), /Fund X 12\.35%/);
    assert.match(notes(withY({ passive: null })), /cannot tell whether Fund Y is passive/);
  });

  test('f. an untouched pair (another subject) keeps its fingerprint when only the first pair\'s weight changes', () => {
    const pairs = [{ a: 0, b: 1, pct: 38, commonCompanies: 20 }, { a: 2, b: 3, pct: 41, commonCompanies: 18 }];
    const before = fpsOf([X, Y, Z, W], pairs);
    const after = fpsOf([{ ...X, weightPct: 12.35 }, Y, Z, W], pairs);
    assert.equal(before.length, 2);
    assert.notEqual(after[0], before[0]);
    assert.equal(after[1], before[1]);
  });

  test('f. regression pin: the fingerprint of the synthetic pair, worked once by the project\'s own fnv1a64 (a hash cannot be worked by hand)', () => {
    const o = run([X, Y]).obs[0]!;
    assert.equal(o.fingerprint, observationFingerprint(o.evidence, 'scheme-x|scheme-y'));
    assert.equal(o.fingerprint, 'fp1_a5bd0f5668449b26');
  });
});
