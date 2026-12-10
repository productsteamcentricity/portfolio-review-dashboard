// covers: E-40 I-34 M5b W71 DIV-03 D-030
// W-71 items 2 to 4: DIV-03 "High-overlap pair" is fed. The adapter copies the overlap engine's funds (index, sourceKey, label,
// weightPct) into overlap.funds, nothing computed, with each fund's passive flag copied from the category-index rows of the same
// record (null: not known); DIV-03 fires as the rule bank says (line 277: "any pair at or above `overlap_pair_high_pct`;
// attention at `overlap_pair_very_high_pct`"; table: 35 / 50, D-030); its diagnosis where a fund of the pair is (or may be) passive
// is withheld ("wording awaiting the owner"), never in the text an analyst edits or exports. W-103 (the owner's ruling of
// 10 Dec 2026, "Keep 2 and 3, drop 1 and 4"): the RO set has no action part, so nothing is withheld or awaited for it.
// Known answers by hand (Crore): scope 200.00; fund A 30.00, fund B 20.00: weightPct 15.00 and 10.00; affected share 0.25; pair
// 41.20 one card (watch), 34.99 silent, 35.00 fires (watch), 49.99 watch, 50.00 attention. Fund B's weight missing: overlap.funds
// missing, DIV-03 not evaluated, the reason names fund B; no card, no 0. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { ObservationInput, ObservationMode, RuleResult } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { indexResultsOf, isPassiveName, PASSIVE_NOTE } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { ENGINE_REQUESTS, observationInputOf, SCOPES_DIFFER } from '../../../app/src/observations/adapter.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun, WITHHELD_FILL, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { compositionFor, observationsVM } from '../../../app/src/views/observations-vm.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: cr * CR, folio: `D${++folio}`, ...over });
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const DELTA = 'Delta Corporate Bond Fund-Reg(G)';
const AS_OF = '2026-09-30';
const settings = { ratingMap: committedRatingMap(), amcCapPct: 20 };
const PLACEHOLDER = /\{[A-Za-z_][A-Za-z0-9_]*\}/;
const BANK_ACTION = 'Consolidating the pair would keep the exposure with one fee.';
const BANK_DIAGNOSIS = 'Two active fees are being paid for substantially the same portfolio.';

function world(book: readonly BookRow[]) {
  const review = reviewOf(book);
  const lt = lookthroughForReview(review, WORLD, settings);
  const byId = new Map(lt.holdings.map((x) => [x.holdingId, x] as const));
  const scope = (pick: (s: ScopeLookthrough) => boolean) => lt.scopes.find(pick)!;
  const indexOf = (s: ScopeLookthrough) => {
    const ids = new Set(s.basis.holdingIds);
    return indexResultsOf(s.basis.key, s.equity, itemsOf(review.holdings.filter((h) => ids.has(h.id)), byId), []);
  };
  return { review, lt, scope, indexOf };
}
const fundsOf = (input: ObservationInput) => input.metrics['overlap.funds']!;
const div03 = (input: ObservationInput): RuleResult => evaluateRules([DIV_03], input).results[0]!;

// ---------------------------------------------------------------------------------------------------------------
// Item 2: the adapter

describe('W-71 item 2: overlap.funds is copied from the overlap engine', () => {
  const w = world([row(PAPA, 30), row(QUEBEC, 20, { cat: 'Index Funds' }), row(DELTA, 150, { asset: 'Debt' })]);
  const family = w.scope((s) => s.basis.scope.kind === 'family');

  test('the engine\'s funds, copied: index, sourceKey, label, weightPct 15.00 and 10.00; passive not known without index results', () => {
    const m = fundsOf(observationInputOf(family, 'RO', AS_OF));
    assert.equal(m.kind, 'value', JSON.stringify(m));
    assert.deepEqual(m.kind === 'value' && m.v, family.overlap.funds.map((f) => ({ index: f.index, sourceKey: f.sourceKey, label: f.label, weightPct: (f.weightPct as { v: number }).v, passive: null })));
    assert.deepEqual(m.kind === 'value' && (m.v as Array<{ weightPct: number }>).map((f) => f.weightPct), [15, 10]);
  });

  test('passive copied from the category-index rows of the same scope (the engine\'s word test): Quebec, category "Index Funds", is passive', () => {
    const m = fundsOf(observationInputOf(family, 'RO', AS_OF, undefined, undefined, w.indexOf(family)));
    assert.deepEqual(m.kind === 'value' && (m.v as Array<{ label: string; passive: boolean | null }>).map((f) => [f.label, f.passive]), [[PAPA, false], [QUEBEC, true]]);
  });

  test('the "no engine produces" entry and its reason are gone', () => {
    assert.deepEqual(Object.keys(ENGINE_REQUESTS), []);
    const input = observationInputOf(family, 'RO', AS_OF);
    for (const v of Object.values(input.metrics)) assert.doesNotMatch(v.kind === 'missing' ? v.reason : '', /not produced by any engine/);
  });

  test('known answer: fund B\'s weight missing makes overlap.funds missing with the engine\'s reason naming fund B; DIV-03 not evaluated; no card, no 0', () => {
    const gap = { kind: 'missing' as const, status: STATUS.NOT_AVAILABLE, reason: `the weight of ${QUEBEC} in the scope is not available: the market value of its holding h2 is missing: no market value` };
    const broken: ScopeLookthrough = { ...family, overlap: { ...family.overlap, funds: family.overlap.funds.map((f, i) => (i === 1 ? { ...f, weightPct: gap } : f)) } };
    const input = observationInputOf(broken, 'RO', AS_OF);
    const m = fundsOf(input);
    assert.equal(m.kind, 'missing');
    assert.ok(m.kind === 'missing' && m.reason.includes(QUEBEC) && m.reason.includes('no market value'), JSON.stringify(m));
    const r = div03(input);
    assert.equal(r.kind, 'not-evaluated');
    assert.ok(r.kind === 'not-evaluated' && r.missing.some((x) => x.path === 'overlap.funds' && x.reason.includes(QUEBEC)), JSON.stringify(r));
    const vm = observationsVM(composeRun(evaluateRules(RULES, input), RULES), {});
    assert.equal(vm.groups.flatMap((g) => g.items).some((c) => c.ruleId === 'DIV-03'), false);
    const line = vm.notFired.find((n) => n.ruleId === 'DIV-03')!;
    assert.equal(line.outcome, 'not evaluated');
    assert.ok(line.missing.some((x) => x.includes(QUEBEC)), line.missing.join(' | '));
  });

  test('scope refusal stays: a family\'s index results on a client\'s view are refused (SCOPES_DIFFER), so no passive flag is read; the weights are the client\'s own', () => {
    const v = world([row(PAPA, 10, { client: 'Sample Client A' }), row(QUEBEC, 30, { client: 'Sample Client A' }), row(PAPA, 60, { client: 'Sample Client B' })]);
    const fam = v.scope((s) => s.basis.scope.kind === 'family');
    const a = v.scope((s) => s.basis.label === 'Sample Client A');
    const input = observationInputOf(a, 'RO', AS_OF, undefined, undefined, v.indexOf(fam));
    const m = fundsOf(input);
    assert.deepEqual(m.kind === 'value' && (m.v as Array<{ weightPct: number; passive: boolean | null }>).map((f) => [f.weightPct, f.passive]), [[25, null], [75, null]]);
    const ix = input.metrics['index.fundsByCategoryIndex']!;
    assert.ok(ix.kind === 'missing' && ix.reason.includes(SCOPES_DIFFER), JSON.stringify(ix));
  });

  test('a scope without a pair: overlap.funds carries the engine\'s own reason, as overlap.pairs does', () => {
    const v = world([row(PAPA, 1), row(DELTA, 1, { asset: 'Debt' })]);
    const fam = v.scope((s) => s.basis.scope.kind === 'family');
    const input = observationInputOf(fam, 'RO', AS_OF);
    assert.deepEqual(fundsOf(input), fam.overlap.unavailable);
    assert.deepEqual(input.metrics['overlap.pairs'], fam.overlap.unavailable);
  });

  test('overlap.notCovered: the engine\'s list of holdings of funds without a company list, copied as its count', () => {
    const v = world([row(PAPA, 1), row(QUEBEC, 1), row('Tango Overseas Fund of Fund', 1, { cat: 'FoF', amc: 'Axis' })]);
    const fam = v.scope((s) => s.basis.scope.kind === 'family');
    const m = observationInputOf(fam, 'RO', AS_OF).metrics['overlap.notCovered']!;
    assert.deepEqual(m.kind === 'value' && m.v, { holdings: fam.overlap.notCovered.length });
    assert.ok(fam.overlap.notCovered.length >= 1);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Items 3 and 4: the rule and its wording, on the known answers

type Fund = { index: number; sourceKey: string; label: string; weightPct: number; passive?: boolean | null };
const A: Fund = { index: 0, sourceKey: 'scheme-a', label: 'Fund A', weightPct: 15, passive: false };
const B: Fund = { index: 1, sourceKey: 'scheme-b', label: 'Fund B', weightPct: 10, passive: false };
const metrics = (pct: number, funds: Fund[] = [A, B], notCovered: number | null = 2): Record<string, Value<unknown>> => ({
  'overlap.pairs': figure([{ a: 0, b: 1, pct, commonCompanies: 20 }]),
  'overlap.funds': figure(funds),
  ...(notCovered === null ? {} : { 'overlap.notCovered': { kind: 'value', v: { holdings: notCovered }, unit: 'count', prov: { sources: [], method: 'test' } } as Value<unknown> }),
});
const inputOf = (m: Record<string, Value<unknown>>, mode: ObservationMode = 'RO'): ObservationInput => ({ scopeKey: 'family', mode, asOf: AS_OF, metrics: m });
const composed = (m: Record<string, Value<unknown>>, mode: ObservationMode = 'RO') => composeRun(evaluateRules([DIV_03], inputOf(m, mode)), [DIV_03]);
const cardOf = (m: Record<string, Value<unknown>>, mode: ObservationMode = 'RO') => observationsVM(composed(m, mode), {}, [DIV_03]).groups.flatMap((g) => g.items);

describe('W-71 item 3: DIV-03 fires as the rule bank says ("at or above"; attention "at" the very-high bar)', () => {
  test('41.20: one card, watch; affected share 0.25 (15.00 + 10.00, the two funds\' weights together, a default)', () => {
    const r = div03(inputOf(metrics(41.2)));
    assert.equal(r.kind, 'fired');
    const os = r.kind === 'fired' ? r.observations : [];
    assert.equal(os.length, 1);
    assert.deepEqual([os[0]!.severity, os[0]!.affectedShare, os[0]!.subject], ['watch', 0.25, 'scheme-a|scheme-b']);
    assert.deepEqual(os[0]!.evidence.map((e) => [e.metric, e.value]), [
      ['overlap.pairs[0,1].pct', 41.2], ['overlap.funds[0].label', 'Fund A'], ['overlap.funds[1].label', 'Fund B'],
      // W-80: each fund's weight and passive flag, so a stale analyst edit is flagged (internal lines, never printed)
      ['overlap.funds[0].weightPct', 15], ['overlap.funds[1].weightPct', 10], ['overlap.funds[0].passive', 'active'], ['overlap.funds[1].passive', 'active'],
    ]);
    assert.equal(composed(metrics(41.2)).shown[0]!.text!.parts.evidence, 'Fund A and Fund B share 41.20% of their holdings.');
  });

  test('each bar on both sides: 34.99 silent; 35.00 watch ("at or above"); 49.99 watch; 50.00 attention', () => {
    assert.equal(div03(inputOf(metrics(34.99))).kind, 'silent');
    for (const [pct, sev] of [[35, 'watch'], [49.99, 'watch'], [50, 'attention']] as const) {
      const r = div03(inputOf(metrics(pct)));
      assert.deepEqual(r.kind === 'fired' && r.observations.map((o) => o.severity), [sev], String(pct));
    }
  });

  test('the affected share never above 1 (never printed above 100): weights 80.00 and 70.00 give 1', () => {
    const r = div03(inputOf(metrics(60, [{ ...A, weightPct: 80 }, { ...B, weightPct: 70 }])));
    assert.equal(r.kind === 'fired' && r.observations[0]!.affectedShare, 1);
  });

  test('a weight not a number, or below 0, is no input (not evaluated, never a guessed figure)', () => {
    assert.equal(div03(inputOf(metrics(41.2, [A, { ...B, weightPct: Number.NaN }]))).kind, 'not-evaluated');
    assert.equal(div03(inputOf(metrics(41.2, [A, { ...B, weightPct: -1 }]))).kind, 'not-evaluated');
  });
});

describe('W-71 item 4: every sentence true for what is printed', () => {
  test('a. W-103: RO has no action part: no Action line, no "wording awaiting the owner", nothing withheld', () => {
    const c = composed(metrics(41.2));
    const x = c.shown[0]!;
    assert.deepEqual(x.withheldParts ?? [], []);
    assert.equal(x.text!.parts.action, undefined);
    assert.ok(!x.text!.full.includes(BANK_ACTION), x.text!.full);
    assert.equal(x.text!.full, `${BANK_DIAGNOSIS} Fund A and Fund B share 41.20% of their holdings. The second fund adds little diversification.`);
    const card = observationsVM(c, {}, [DIV_03]).groups[0]!.items[0]!;
    assert.deepEqual(card.parts.map((p) => [p.label, p.text]), [
      ['Evidence', 'Fund A and Fund B share 41.20% of their holdings.'], ['Diagnosis', BANK_DIAGNOSIS],
      ['Implication', 'The second fund adds little diversification.'],
    ]);
    assert.equal(card.text, x.text!.full, 'the editor\'s prefill and the exportable text are the composer\'s full text, without the action');
    // W-103: the RO set has no action; RB keeps its own action word for word (unfilled, dropped)
    assert.equal(DIV_03.templates!.RO.action, undefined);
    assert.equal(DIV_03.templates!.RB!.action, 'Consolidating into {stronger_fund} keeps the exposure with one fee.');
  });

  test('a. RB: the action needs {stronger_fund} (no engine gives the composite quality): dropped, as before; nothing printed raw', () => {
    const x = composed(metrics(41.2), 'RB').shown[0]!;
    assert.equal(x.text!.parts.action, undefined);
    assert.deepEqual(x.withheldParts ?? [], []);
    assert.doesNotMatch(x.text!.full, PLACEHOLDER);
  });

  test('b. a passive fund in the pair: the pair still fires; the diagnosis ("Two active fees") is withheld with the reason on the card', () => {
    const c = composed(metrics(41.2, [A, { ...B, passive: true }]));
    const x = c.shown[0]!;
    assert.deepEqual([...(x.withheldParts ?? [])].sort(), ['diagnosis']);
    assert.ok(!x.text!.full.includes('active fees'), x.text!.full);
    const card = observationsVM(c, {}, [DIV_03]).groups[0]!.items[0]!;
    assert.deepEqual(card.parts.find((p) => p.label === 'Diagnosis')!.text, WORDING_AWAITING_OWNER);
    assert.ok(card.statusNotes.some((n) => n.includes('Fund B is passive')), card.statusNotes.join(' | '));
  });

  test('b. the app cannot tell whether a fund is passive (no flag): the diagnosis is withheld too, and the card says why', () => {
    for (const passive of [null, undefined]) {
      const f = { ...B, passive };
      if (passive === undefined) delete (f as Partial<Fund>).passive;
      const card = cardOf(metrics(41.2, [A, f]))[0]!;
      assert.equal(card.parts.find((p) => p.label === 'Diagnosis')!.text, WORDING_AWAITING_OWNER);
      assert.ok(card.statusNotes.some((n) => n.includes('cannot tell whether Fund B is passive')), card.statusNotes.join(' | '));
    }
  });

  test('c. the card says which funds were compared and how many holdings were outside the comparison (the engine\'s count)', () => {
    const card = cardOf(metrics(41.2))[0]!;
    assert.ok(card.statusNotes.includes('Compared: the 2 funds with a company list. 2 holdings of funds expected to hold equity have no company list and are outside the comparison.'), card.statusNotes.join(' | '));
    assert.ok(card.statusNotes.some((n) => n.startsWith('Fund weights: Fund A 15.00%, Fund B 10.00% of the scope\'s market value')), card.statusNotes.join(' | '));
    const none = cardOf(metrics(41.2, [A, B], 0))[0]!;
    assert.ok(none.statusNotes.includes('Compared: the 2 funds with a company list. No holding of a fund expected to hold equity is without one.'), none.statusNotes.join(' | '));
    const unknown = cardOf(metrics(41.2, [A, B], null))[0]!;
    assert.ok(unknown.statusNotes.includes('Compared: the 2 funds with a company list. The number of holdings of funds without a company list is not available.'), unknown.statusNotes.join(' | '));
  });

  test('c. silent: section 3\'s line says no pair of the funds compared is at or above 35.00%, with the holdings outside', () => {
    // the real engines: Papa and Quebec overlap 30.00 (tests/unit/engine/overlap.test.ts), below 35; the fund of funds has no company list
    const v = world([row(PAPA, 30), row(QUEBEC, 20), row('Tango Overseas Fund of Fund', 5, { cat: 'FoF', amc: 'Axis' }), row(DELTA, 145, { asset: 'Debt' })]);
    const fam = v.scope((s) => s.basis.scope.kind === 'family');
    assert.equal(fam.overlap.notCovered.length, 1);
    const { composition } = compositionFor({ result: v.lt, error: null }, fam.basis.key, 'RO', AS_OF);
    const line = observationsVM(composition, {}).notFired.find((n) => n.ruleId === 'DIV-03')!;
    assert.equal(line.line, 'DIV-03, silent: trigger not met; no pair of the 2 funds with a company list is at or above 35.00%; 1 holding of a fund expected to hold equity has no company list and is outside the comparison');
  });

  test('d. no raw placeholder at any severity or mode, on the rule\'s real fills (passive true, false, unknown; count present or not)', () => {
    let checked = 0;
    for (const mode of ['RO', 'RB'] as const) {
      for (const pct of [35, 41.2, 50, 100]) {
        for (const passive of [true, false, null]) {
          for (const nc of [0, 1, 3, null]) {
            const c = composed(metrics(pct, [A, { ...B, passive }], nc), mode);
            const vm = observationsVM(c, {}, [DIV_03]);
            const texts = [
              ...[...c.shown, ...c.suppressed].flatMap((x) => [x.text?.full ?? '', ...Object.values(x.text?.parts ?? {}), ...Object.values(x.pointers), x.suppressedReason ?? '']),
              ...vm.groups.flatMap((g) => g.items).flatMap((k) => [k.text ?? '', ...k.parts.map((p) => p.text), ...k.statusNotes]),
              ...vm.suppressed.map((s) => s.reason), ...vm.notFired.map((n) => n.line),
            ];
            assert.equal(c.shown.length, 1, `${mode} ${pct}`);
            for (const t of texts) { assert.doesNotMatch(String(t), PLACEHOLDER, `${mode} ${pct}: ${t}`); assert.ok(!String(t).includes(WITHHELD_FILL), t); checked += 1; }
          }
        }
      }
    }
    assert.ok(checked > 300, String(checked));
  });
});

// ---------------------------------------------------------------------------------------------------------------
// W-71b: the fix round of the Gate B reviews (financial F1, F2, F5; code F4, F6)

describe('W-71b FIX 1: the passive word test and funds of funds', () => {
  test('a. whole words, case ignored, in the name or the category: Index, ETF, ETFs, Exchange Traded; letters inside a word are not', () => {
    for (const s of ['Sample Nifty 50 Exchange Traded Fund', 'Other ETFs', 'Sample Nifty 50 ETF', 'Index Funds', 'sample exchange-traded fund', 'SAMPLE INDEX FUND']) assert.equal(isPassiveName(s), true, s);
    for (const s of ['Indexa Growth Fund', 'Retfold Fund', 'Sample Flexi Cap Fund', 'Exchange Fund', 'Traded Value Fund', null]) assert.equal(isPassiveName(s), false, String(s));
    assert.match(PASSIVE_NOTE, /default awaiting the owner/);
    assert.match(PASSIVE_NOTE, /Exchange Traded/);
  });

  // The pair's funds named by hand in the index results of the SAME scope (the rows the adapter copies the flag from)
  const w = world([row(PAPA, 30), row(QUEBEC, 20), row(DELTA, 150, { asset: 'Debt' })]);
  const fam = w.scope((s) => s.basis.scope.kind === 'family');
  const withPair = (pct: number): ScopeLookthrough => ({ ...fam, overlap: { ...fam.overlap, pairs: fam.overlap.pairs.map((p) => ({ ...p, pct: { ...p.pct, v: pct } as typeof p.pct })) } });
  const held = (names: [string, string | null][]) => ({
    scope: fam.basis.key, byIndex: [],
    held: fam.overlap.funds.map((f, i) => ({ key: `${f.provider}|${f.sourceKey}`, label: names[i]![0], category: names[i]![1], equityScheme: true, hasCompanies: true, why: null })),
  });
  const diagnosisOf = (names: [string, string | null][]) => {
    const input = observationInputOf(withPair(41.2), 'RO', AS_OF, undefined, undefined, held(names));
    const card = observationsVM(composeRun(evaluateRules([DIV_03], input), [DIV_03]), {}, [DIV_03]).groups.flatMap((g) => g.items)[0]!;
    return { text: card.parts.find((p) => p.label === 'Diagnosis')!.text, notes: card.statusNotes, passive: (input.metrics['overlap.funds'] as { v: Array<{ passive: boolean | null }> }).v.map((f) => f.passive) };
  };

  test('d. an Exchange Traded Fund, a fund in "Other ETFs", a fund of funds: the diagnosis is withheld; two plain funds print it', () => {
    const plain: [string, string | null] = ['Sample Flexi Cap Fund', 'Flexi Cap Fund'];
    for (const [other, passive] of [
      [['Sample Nifty 50 Exchange Traded Fund', 'Large Cap Fund'], true],
      [['Sample Gold Tracker', 'Other ETFs'], true],
      [['Sample Nasdaq 100 Fund of Fund', 'FoF Overseas'], null],
      [['Sample Global FoF', 'Flexi Cap Fund'], null],
      [['Sample Indexa Growth Fund', 'Flexi Cap Fund'], false],
    ] as const) {
      const d = diagnosisOf([plain, [other[0], other[1]]]);
      assert.deepEqual(d.passive, [false, passive], other[0]);
      assert.equal(d.text, passive === false ? BANK_DIAGNOSIS : WORDING_AWAITING_OWNER, other[0]);
    }
    assert.equal(diagnosisOf([plain, ['Sample Value Fund', 'Value Fund']]).text, BANK_DIAGNOSIS);
  });

  test('b. a fund of funds is neither active nor passive for DIV-03 (null), named "cannot tell" on the card; DIV-08\'s rows keep the word test', () => {
    const d = diagnosisOf([['Sample Flexi Cap Fund', 'Flexi Cap Fund'], ['Sample Nasdaq 100 Fund of Fund', 'FoF Overseas']]);
    assert.ok(d.notes.some((n) => n.includes('cannot tell whether')), d.notes.join(' | '));
  });
});

describe('W-71b FIX 2: the count says exactly what it counts (holdings of funds expected to hold equity, without a company list)', () => {
  test('a scope with a debt fund and a direct share: the debt fund is not counted and nothing reads wider', () => {
    const v = world([row(PAPA, 30), row(QUEBEC, 20), row(DELTA, 100, { asset: 'Debt' }), row('HDFC Bank', 10, { product: 'Direct Equity' })]);
    const f = v.scope((s) => s.basis.scope.kind === 'family');
    assert.equal(f.overlap.notCovered.length, 0, 'the debt fund and the share are not in the engine\'s list');
    const input = observationInputOf({ ...f, overlap: { ...f.overlap, pairs: f.overlap.pairs.map((p) => ({ ...p, pct: { ...p.pct, v: 41.2 } as typeof p.pct })) } }, 'RO', AS_OF);
    const card = observationsVM(composeRun(evaluateRules([DIV_03], input), [DIV_03]), {}, [DIV_03]).groups[0]!.items[0]!;
    assert.ok(card.statusNotes.includes('Compared: the 2 funds with a company list. No holding of a fund expected to hold equity is without one.'), card.statusNotes.join(' | '));
    assert.ok(!card.statusNotes.join(' ').includes('outside the comparison'), 'at 0 nothing claims the scope\'s other holdings were compared or excluded');
  });

  test('1 and many, singular and plural', () => {
    assert.ok(cardOf(metrics(41.2, [A, B], 1))[0]!.statusNotes.includes('Compared: the 2 funds with a company list. 1 holding of a fund expected to hold equity has no company list and is outside the comparison.'));
    assert.ok(cardOf(metrics(41.2, [A, B], 3))[0]!.statusNotes.includes('Compared: the 2 funds with a company list. 3 holdings of funds expected to hold equity have no company list and are outside the comparison.'));
  });
});

describe('W-71b FIX 3: fewer than two funds in the matrix reads "not applicable" with the engine\'s reason', () => {
  test('one fund with equity: section 3 says "DIV-03, not applicable: the scope holds fewer than two funds with equity"', () => {
    const v = world([row(PAPA, 1), row(DELTA, 1, { asset: 'Debt' })]);
    const f = v.scope((s) => s.basis.scope.kind === 'family');
    const { composition } = compositionFor({ result: v.lt, error: null }, f.basis.key, 'RO', AS_OF);
    const line = observationsVM(composition, {}).notFired.find((n) => n.ruleId === 'DIV-03')!;
    assert.deepEqual([line.outcome, line.line], ['not applicable', 'DIV-03, not applicable: the scope holds fewer than two funds with equity']);
  });

  test('two funds, one without a company list: an input is missing, so it stays "not evaluated" with the engine\'s reason', () => {
    const v = world([row(PAPA, 1), row('Tango Overseas Fund of Fund', 1, { cat: 'FoF', amc: 'Axis' })]);
    const f = v.scope((s) => s.basis.scope.kind === 'family');
    const { composition } = compositionFor({ result: v.lt, error: null }, f.basis.key, 'RO', AS_OF);
    const line = observationsVM(composition, {}).notFired.find((n) => n.ruleId === 'DIV-03')!;
    assert.equal(line.outcome, 'not evaluated');
    assert.ok(line.missing.some((m) => m.includes('fewer than two funds of the scope have a company list')), line.missing.join(' | '));
  });
});

describe('W-71b FIX 4: a fund name with a line break or a control character cannot split the card notes', () => {
  test('the notes stay three lines; the name is printed with a space', () => {
    const nl = String.fromCharCode(10);
    const bel = String.fromCharCode(7);
    const card = cardOf(metrics(41.2, [{ ...A, label: `Fund${nl}A` }, { ...B, label: `Fund${bel}B`, passive: true }]))[0]!;
    assert.equal(card.statusNotes.length, 3, card.statusNotes.join(' | '));
    assert.ok(card.statusNotes[1]!.startsWith('Fund weights: Fund A 15.00%, Fund B 10.00%'), card.statusNotes[1]);
    assert.ok(card.statusNotes.every((n) => !/[\x00-\x1f\x7f]/.test(n)));
  });
});
