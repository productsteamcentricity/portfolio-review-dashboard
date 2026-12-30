// covers: KI-001 KI-019 BR-5.4
// W-132: the analyst's rebalancing plan in the store, through the real store (createStore) with the sample wiring. The owner's
// ruling 29 orders a manual worksheet: the store builds no rule, no suggestion and no automatic choice of what to sell or buy;
// it holds what the analyst entered and hands it to the engine (W-130). Each rule tested here is the Moderator's decision
// under the owner's delegation of 10 Dec 2026 (he can overturn it), never the owner's ruling: D72 (the plan resets ONLY on a
// new base file, an unreadable or refused file, or Remove; a failed recalculation keeps it), D68 M7 (plan audit entries only
// in With Rebalancing files: kept apart from exportLog) and the design note's identity rule (the plan is out of the review
// fingerprint, in a file's identity only in the With Rebalancing mode). The ticket check 15's amendments C1 (a throwing
// recompute keeps the plan), C2 (an answer that makes the file refused resets it) and C3 (With Rebalancing to Review Only and
// back) are tested by name. Synthetic data only.
//
// The hand-worked plan (syn-standard, 30 Sep 2026; values in Crore from the sample book, as whole paise, 1 Cr = 1e9 paise):
//   holdings: Bluechip (client A) 0.625, Flexi Cap (A) 0.452, Corporate Bond (A) 0.896, Balanced Advantage (B) 0.339,
//   Gold FoF (B) 0.131, Value Strategy PMS (B) 0.910; portfolio 3.353 Cr = 3,353,000,000 paise.
//   row:1 Exit Bluechip (A), 60 % of the release to the held Flexi Cap (A): released 625,000,000; into Flexi Cap
//         round(625,000,000 x 6000 / 10000) = 375,000,000 -> Flexi Cap 452,000,000 + 375,000,000 = 827,000,000.
//   row:2 Partial Rebalance PMS (B) 25 %: released round(910,000,000 x 2500 / 10000) = 227,500,000 -> PMS 682,500,000;
//         100,000,000 to a typed fund (a new holding of client B, 100,000,000).
//   row:3 Top-Up Gold FoF (B) 50,000,000 -> 181,000,000.
//   released 625,000,000 + 227,500,000 = 852,500,000; deployed 375,000,000 + 100,000,000 + 50,000,000 = 525,000,000;
//   unallocated 852,500,000 - 525,000,000 = 327,500,000; after 3,353,000,000 - 852,500,000 + 525,000,000 = 3,025,500,000.
//   row:2 changed to 50 %: released 625,000,000 + 455,000,000 = 1,080,000,000; unallocated 1,080,000,000 - 525,000,000 =
//   555,000,000. row:3 removed: deployed 475,000,000, unallocated 605,000,000, after 3,353,000,000 - 1,080,000,000 +
//   475,000,000 = 2,748,000,000.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import type { ScenarioOutcome } from '../../../app/src/model/scenario.ts';
import {
  createStore, deckInputsOf, deckSourceCheck, deckSourceOf, NO_SCENARIO, planFingerprint, planRowOf, scenarioOutcomeOf,
  scenarioStatusOf, workbookSourceCheck, type AppState, type ScenarioRowInput, type Store,
} from '../../../app/src/ui/store.ts';
import { REASON } from '../../../app/src/engine/scenario.ts';
import { auditNameLeaks } from '../../../app/src/services/audit-log.ts';
import { fakeWiring, memoryPrefs, sampleBytes, AS_ON_30_SEP_2026 } from '../../helpers/sample-review.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';

const THROW_DAY = AS_ON_30_SEP_2026 + 1; // the fake engine throws on this as-on date (a failed recalculation)
const DROP_DAY = AS_ON_30_SEP_2026 + 2; // the fake engine leaves the Bluechip holding out on this date
const THROW_LABEL = 'Synthetic Throw Label';
const TYPED = 'Synthetic Typed Fund';

type Ctx = { store: Store; refuseOnFraction: { on: boolean } };

function ready(o: { review?: boolean } = {}): Ctx {
  const { wiring } = fakeWiring();
  const refuseOnFraction = { on: false };
  const w: Wiring = {
    ...wiring,
    loadBaseFile: (bytes, fileName, answers) => (refuseOnFraction.on && answers.xirr === 'fraction'
      ? { kind: 'unreadable', message: 'synthetic refusal' } : wiring.loadBaseFile(bytes, fileName, answers)),
    computeReview: (req) => {
      if (req.asOn === THROW_DAY || req.labels.family === THROW_LABEL) throw new Error('synthetic engine failure');
      const r = wiring.computeReview(req);
      return req.asOn === DROP_DAY ? { ...r, holdings: r.holdings.filter((h) => !h.instrumentName.startsWith('Sample Bluechip')) } : r;
    },
    loadMonitor: (kind, _bytes, fileName) => ({ kind, fileName, bytes: 3, sha256: 'm', date: '31-10-2026', schemes: 0, benchmarks: 0, blocks: { MF_PERF: {} } }),
  };
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  if (o.review !== false) {
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    assert.equal(store.get().upload.stage, 'review');
  }
  return { store, refuseOnFraction };
}

const idOf = (s: AppState, name: string): string => s.review!.holdings.find((h) => h.instrumentName.startsWith(name))!.id;
const clientOf = (s: AppState, name: string): string => s.review!.holdings.find((h) => h.instrumentName.startsWith(name))!.clientId!;

/** The three rows of the hand-worked plan. */
function handRows(s: AppState): ScenarioRowInput[] {
  return [
    { action: 'Exit', holdingIds: [idOf(s, 'Sample Bluechip')], client: clientOf(s, 'Sample Bluechip'), destinations: [{ fund: { kind: 'held', holdingIds: [idOf(s, 'Sample Flexi')] }, share: { basis: 'pct', bp: 6000 } }], rationale: '' },
    { action: 'Partial Rebalance', holdingIds: [idOf(s, 'Sample Value')], client: clientOf(s, 'Sample Value'), redeem: { basis: 'pct', bp: 2500 }, destinations: [{ fund: { kind: 'typed', name: TYPED }, share: { basis: 'amount', paise: 100_000_000 } }], rationale: 'Synthetic note.' },
    { action: 'Top-Up', holdingIds: [idOf(s, 'Sample Gold')], client: clientOf(s, 'Sample Gold'), add: { basis: 'amount', paise: 50_000_000 }, rationale: '' },
  ] as ScenarioRowInput[];
}

function withPlan(c: Ctx): void {
  for (const row of handRows(c.store.get())) c.store.dispatch({ type: 'plan-row-add', row });
}

function applied(o: ScenarioOutcome | null): Extract<ScenarioOutcome, { kind: 'applied' }> {
  assert.ok(o && o.kind === 'applied', `applied, got ${JSON.stringify(o)}`);
  return o;
}

describe('W-132: set, change and remove plan rows through the real store; the engine\'s outcome from the store', () => {
  test('no review: every plan action is ignored (the state does not change)', () => {
    const c = ready({ review: false });
    const before = c.store.get();
    c.store.dispatch({ type: 'plan-row-add', row: { action: 'Retain', holdingIds: ['h_x'], client: 'combined', rationale: '' } as ScenarioRowInput });
    c.store.dispatch({ type: 'plan-cash', on: true });
    assert.equal(c.store.get(), before);
    assert.equal(c.store.get().scenario, NO_SCENARIO);
    assert.equal(scenarioOutcomeOf(c.store.get()), null);
  });

  test('the hand-worked plan: ids row:1 to row:3 and the engine\'s totals', () => {
    const c = ready();
    withPlan(c);
    const s = c.store.get();
    assert.deepEqual(s.scenario.plan.rows.map((r) => [r.id, r.action]), [['row:1', 'Exit'], ['row:2', 'Partial Rebalance'], ['row:3', 'Top-Up']]);
    assert.equal(s.scenario.nextRow, 4);
    const o = applied(scenarioOutcomeOf(s));
    assert.deepEqual(o.totals, { portfolio: 3_353_000_000, portfolioAfter: 3_025_500_000, released: 852_500_000, deployed: 525_000_000, unallocated: 327_500_000, keptAsCash: 0, freshMoney: 0, rowsMovingMoney: 3 });
    const after = (name: string) => o.changes.find((x) => x.holdingId === idOf(s, name))!.after;
    assert.equal(after('Sample Flexi'), 827_000_000);
    assert.equal(after('Sample Value'), 682_500_000);
    assert.equal(after('Sample Gold'), 181_000_000);
    assert.equal(after('Sample Bluechip'), 0, 'exited');
    assert.equal(o.after.find((h) => h.instrumentName === TYPED)!.clientId, clientOf(s, 'Sample Value'), 'the typed fund is the funding client\'s');
    assert.equal(scenarioOutcomeOf(s), o, 'memoised on the plan and the review');
    assert.deepEqual(scenarioStatusOf(s), { kind: 'outcome', outcome: o });
  });

  test('change, the same change twice (one entry), remove, then add: row:4 (ids are never reused); an unknown id is ignored', () => {
    const c = ready();
    withPlan(c);
    const rows = handRows(c.store.get());
    const half = { ...rows[1]!, redeem: { basis: 'pct', bp: 5000 } } as ScenarioRowInput;
    c.store.dispatch({ type: 'plan-row-change', id: 'row:2', row: half });
    const once = c.store.get();
    c.store.dispatch({ type: 'plan-row-change', id: 'row:2', row: half });
    assert.equal(c.store.get(), once, 'the same change twice: no state change, no entry');
    assert.deepEqual(applied(scenarioOutcomeOf(once)).totals.released, 1_080_000_000);
    assert.equal(applied(scenarioOutcomeOf(once)).totals.unallocated, 555_000_000);
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:3' });
    const t = applied(scenarioOutcomeOf(c.store.get())).totals;
    assert.deepEqual([t.deployed, t.unallocated, t.portfolioAfter], [475_000_000, 605_000_000, 2_748_000_000]);
    const before = c.store.get();
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:3' });
    c.store.dispatch({ type: 'plan-row-change', id: 'row:9', row: half });
    assert.equal(c.store.get(), before, 'an unknown id: ignored');
    c.store.dispatch({ type: 'plan-row-add', row: rows[2]! });
    assert.deepEqual(c.store.get().scenario.plan.rows.map((r) => r.id), ['row:1', 'row:2', 'row:4']);
    assert.equal(c.store.get().scenario.plan.rows[1]!.id, 'row:2', 'a change keeps the id');
  });

  test('CR-0070: "When to sell" stays on an Exit and a Partial Rebalance; any other word, or any other action, is the row without it', () => {
    const base = { holdingIds: ['h1'], client: 'cl_a', rationale: '' };
    const sales = [{ ...base, action: 'Exit', destinations: [] }, { ...base, action: 'Partial Rebalance', redeem: { basis: 'pct', bp: 2500 }, destinations: [] }];
    const id = 'row:1' as never;
    for (const sale of sales) {
      for (const when of ['now', 'march', 'later']) assert.deepEqual(planRowOf({ ...sale, when }, id), { id, ...sale, when });
      for (const when of ['', 'Now', 'soon', null, undefined, 1, {}]) assert.deepEqual(planRowOf({ ...sale, when }, id), { id, ...sale });
    }
    const others = [
      { ...base, action: 'Retain' }, { ...base, action: 'Top-Up', add: { basis: 'amount', paise: 5 } },
      { action: 'New Addition', fund: { kind: 'typed', name: TYPED }, client: 'cl_a', add: { basis: 'amount', paise: 5 }, rationale: '' },
    ];
    for (const row of others) assert.deepEqual(planRowOf({ ...row, when: 'now' }, id), { id, ...row }, row.action);
  });

  test('CR-0070: "When to sell" moves no figure of the plan; the plan is another plan (its fingerprint), with one audit entry', () => {
    const { store } = ready();
    for (const row of handRows(store.get())) store.dispatch({ type: 'plan-row-add', row });
    const before = store.get(), was = scenarioOutcomeOf(before), [r1] = before.scenario.plan.rows;
    const { id, ...row } = r1!;
    store.dispatch({ type: 'plan-row-change', id, row: { ...row, when: 'march' } as ScenarioRowInput });
    const after = store.get();
    assert.equal((after.scenario.plan.rows[0] as { when?: string }).when, 'march');
    assert.deepEqual(scenarioOutcomeOf(after), was);
    assert.notEqual(planFingerprint(after.scenario.plan), planFingerprint(before.scenario.plan));
    assert.equal(after.scenario.audit.length, before.scenario.audit.length + 1);
  });

  test('the cash tick: on gives keptAsCash = unallocated; the same tick twice is one entry; off again', () => {
    const c = ready();
    withPlan(c);
    c.store.dispatch({ type: 'plan-cash', on: true });
    const on = c.store.get();
    c.store.dispatch({ type: 'plan-cash', on: true });
    assert.equal(c.store.get(), on);
    assert.equal(applied(scenarioOutcomeOf(on)).totals.keptAsCash, 327_500_000);
    c.store.dispatch({ type: 'plan-cash', on: false });
    assert.equal(applied(scenarioOutcomeOf(c.store.get())).totals.keptAsCash, 0);
  });

  test('the follow-ups of W-130\'s reviews: a null row, a Partial with no redeem amount, a destination with no fund never reach the plan or the engine', () => {
    const c = ready();
    withPlan(c);
    const before = c.store.get();
    const s = before;
    const bad: unknown[] = [
      null,
      { action: 'Partial Rebalance', holdingIds: [idOf(s, 'Sample Corporate')], client: clientOf(s, 'Sample Corporate'), destinations: [], rationale: '' },
      { action: 'Exit', holdingIds: [idOf(s, 'Sample Corporate')], client: clientOf(s, 'Sample Corporate'), destinations: [{ share: { basis: 'pct', bp: 1000 } }], rationale: '' },
      { action: 'Exit', holdingIds: [idOf(s, 'Sample Corporate')], client: clientOf(s, 'Sample Corporate'), destinations: [null], rationale: '' },
      { action: 'Sell everything', holdingIds: [idOf(s, 'Sample Corporate')], client: 'combined', rationale: '' },
      { action: 'Top-Up', holdingIds: [idOf(s, 'Sample Corporate')], client: 'combined', rationale: '' },
      { action: 'New Addition', fund: { kind: 'typed', name: TYPED }, client: 'combined', add: { basis: 'amount', paise: 1 }, rationale: '' },
      { action: 'Retain', client: 'combined', rationale: '' },
    ];
    for (const row of bad) {
      c.store.dispatch({ type: 'plan-row-add', row: row as ScenarioRowInput });
      c.store.dispatch({ type: 'plan-row-change', id: 'row:1', row: row as ScenarioRowInput });
    }
    assert.equal(c.store.get(), before, 'ignored: no state change, no entry');
    assert.equal(applied(scenarioOutcomeOf(c.store.get())).totals.released, 852_500_000);
    // completed, not refused: a missing rationale is '', missing destinations on an Exit are []
    const done = planRowOf({ action: 'Exit', holdingIds: ['h_1'], client: 'combined' }, 'row:7' as never);
    assert.deepEqual(done, { id: 'row:7', action: 'Exit', holdingIds: ['h_1'], client: 'combined', rationale: '', destinations: [] });
    // CR-0070: a New Addition by percent is a row like one by amount (it was dropped while the plan took amounts only)
    const byPercent = { action: 'New Addition', fund: { kind: 'typed', name: TYPED }, client: 'cl_1', add: { basis: 'pct', bp: 500 }, rationale: 'x' };
    assert.deepEqual(planRowOf(byPercent, 'row:8' as never), { id: 'row:8', ...byPercent });
    assert.equal(planRowOf({ ...byPercent, add: { basis: 'pct' } }, 'row:8' as never), null);
    // money is not the store's to check: a redemption above the holding enters the plan and the engine refuses it in words
    c.store.dispatch({ type: 'plan-row-add', row: { action: 'Partial Rebalance', holdingIds: [idOf(s, 'Sample Corporate')], client: 'combined', redeem: { basis: 'amount', paise: 999_000_000_000 }, destinations: [], rationale: '' } as ScenarioRowInput });
    const o = scenarioOutcomeOf(c.store.get());
    assert.ok(o && o.kind === 'refused');
    assert.deepEqual(o.refusals.map((r) => [r.row, r.reason]), [[4, REASON.tooLarge]]);
  });
});

describe('W-132: the reset table (D72; the ticket check\'s C1 and C2), each case through the real store', () => {
  const RESETS: [string, (c: Ctx) => void][] = [
    ['a new base file', (c) => c.store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') })],
    ['an unreadable file', (c) => c.store.dispatch({ type: 'file-unreadable', fileName: 'gone.xlsx', size: 10 })],
    ['a refused file', (c) => c.store.dispatch({ type: 'file-picked', fileName: 'syn-standard.bad', bytes: sampleBytes('standard') })],
    ['Remove', (c) => c.store.dispatch({ type: 'remove' })],
    ['C2: an answer that makes the file refused', (c) => { c.refuseOnFraction.on = true; c.store.dispatch({ type: 'answer', field: 'xirr', choice: 'fraction' }); }],
  ];
  for (const [name, act] of RESETS) {
    test(`RESET: ${name}: the plan is empty, its audit empty, row 1 next`, () => {
      const c = ready();
      withPlan(c);
      c.store.dispatch({ type: 'plan-cash', on: true });
      assert.equal(c.store.get().scenario.audit.length, 4);
      act(c);
      assert.equal(c.store.get().scenario, NO_SCENARIO);
      assert.deepEqual(scenarioStatusOf(c.store.get()), { kind: 'empty' });
    });
  }

  const KEEPS: [string, (c: Ctx) => void][] = [
    ['an as-on change', (c) => c.store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 - 1 })],
    ['a cleared as-on date', (c) => c.store.dispatch({ type: 'as-on', day: null })],
    ['a family label edit', (c) => c.store.dispatch({ type: 'family-label', label: 'Synthetic Family Label' })],
    ['a client label edit', (c) => c.store.dispatch({ type: 'client-label', clientId: c.store.get().review!.clients[0]!.id, label: 'Synthetic Client Label' })],
    ['an acknowledgement', (c) => c.store.dispatch({ type: 'acknowledge', resultId: 'synthetic:1' })],
    ['a monitor upload', (c) => c.store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) })],
    ['a monitor removal', (c) => { c.store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) }); c.store.dispatch({ type: 'monitor-remove', kind: 'mf-regular' }); }],
    ['a failed client upload', (c) => c.store.dispatch({ type: 'client-upload-failed', kind: 'soa', fileName: 's.xlsx', size: 3, why: 'unreadable' })],
    ['a scope pick', (c) => c.store.dispatch({ type: 'scope-picked', key: `client:${c.store.get().review!.clients[0]!.id}` })],
    ['a mode switch asked (With Rebalancing is still refused by the store until B12)', (c) => c.store.dispatch({ type: 'review-mode', mode: 'RB' })],
    ['an observation edit', (c) => c.store.dispatch({ type: 'observation-edit', key: 'CON-01@1:family:', scopeKey: 'family', ruleId: 'CON-01', fingerprint: 'f1', textGenerated: 'Generated text.', text: 'The analyst\'s text.' })],
    ['an answer that reads the same file again (C2: not refused)', (c) => c.store.dispatch({ type: 'answer', field: 'xirr', choice: 'percent' })],
    ['C1: a FAILED recalculation after an as-on change', (c) => c.store.dispatch({ type: 'as-on', day: THROW_DAY })],
    ['C1: a FAILED recalculation after a label edit', (c) => c.store.dispatch({ type: 'family-label', label: THROW_LABEL })],
  ];
  for (const [name, act] of KEEPS) {
    test(`KEPT: ${name}: the plan object is the same (===), with its audit and next row`, () => {
      const c = ready();
      withPlan(c);
      const sc = c.store.get().scenario;
      act(c);
      assert.equal(c.store.get().scenario, sc);
      assert.equal(c.store.get().scenario.plan, sc.plan);
    });
  }

  test('C1 / D72: after a failed recalculation the plan is kept and the state says the review could not be recalculated; plan actions wait; the next good recalculation applies it again', () => {
    const c = ready();
    withPlan(c);
    const plan = c.store.get().scenario.plan;
    c.store.dispatch({ type: 'as-on', day: THROW_DAY });
    const s = c.store.get();
    assert.equal(s.review, null, 'the store\'s compute catch sets the review to null');
    assert.equal(s.upload.error?.kind, 'review-failed');
    assert.equal(s.scenario.plan, plan);
    assert.equal(scenarioOutcomeOf(s), null);
    assert.deepEqual(scenarioStatusOf(s), { kind: 'kept-without-review', failed: 'synthetic engine failure' });
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:1' });
    assert.equal(c.store.get().scenario.plan, plan, 'no review: the plan cannot be edited meanwhile');
    // the store's own way back after a failed review: the date set again, the same file read again (an answer), Accept
    c.store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    c.store.dispatch({ type: 'answer', field: 'xirr', choice: 'percent' });
    assert.equal(c.store.get().scenario.plan, plan, 'the same file read again: kept');
    c.store.dispatch({ type: 'accept' });
    assert.equal(c.store.get().upload.stage, 'review');
    assert.equal(c.store.get().scenario.plan, plan);
    assert.equal(applied(scenarioOutcomeOf(c.store.get())).totals.unallocated, 327_500_000);
  });

  test('a kept row whose holding is gone after an as-on change: never dropped; the outcome refuses it in words', () => {
    const c = ready();
    withPlan(c);
    const plan = c.store.get().scenario.plan;
    c.store.dispatch({ type: 'as-on', day: DROP_DAY });
    const s = c.store.get();
    assert.ok(s.review);
    assert.equal(s.scenario.plan, plan, 'the row is kept');
    const o = scenarioOutcomeOf(s);
    assert.ok(o && o.kind === 'refused');
    assert.deepEqual(o.refusals.map((r) => [r.rowId, r.row, r.reason]), [['row:1', 1, 'the holding is no longer in this review']]);
    assert.equal(REASON.gone, 'the holding is no longer in this review');
  });

  test('the plan is not in the review fingerprint: a plan edit leaves the review, its serial and exportLog as they were', () => {
    const c = ready();
    const s0 = c.store.get();
    withPlan(c);
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:2' });
    const s1 = c.store.get();
    assert.equal(s1.review, s0.review);
    assert.equal(s1.reviewSerial, s0.reviewSerial);
    assert.equal(s1.exportLog, s0.exportLog);
    assert.equal(s1.observations, s0.observations);
  });
});

describe('W-132: the plan\'s audit entries (D68 M7): positions and counts only, kept apart from exportLog', () => {
  test('the entries pasted; no client or fund name; none in exportLog', () => {
    const c = ready();
    const log = c.store.get().exportLog;
    withPlan(c);
    c.store.dispatch({ type: 'plan-row-change', id: 'row:2', row: { ...handRows(c.store.get())[1]!, redeem: { basis: 'pct', bp: 5000 } } as ScenarioRowInput });
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:1' });
    c.store.dispatch({ type: 'plan-cash', on: true });
    c.store.dispatch({ type: 'plan-cash', on: false });
    const audit = c.store.get().scenario.audit;
    // W-136 (D94 (4)): each row entry carries the row's own id (row:<n>, never reused); the summaries stay (D90).
    assert.deepEqual(audit.map((e) => [e.id, e.kind, e.summary, e.detail]), [
      ['plan:1', 'edit', 'Rebalancing plan: row 1 added (Exit).', { field: 'rebalancing-plan', action: 'row-added', row: 1, rows: 1, actionWord: 'Exit', rowId: 'row:1' }],
      ['plan:2', 'edit', 'Rebalancing plan: row 2 added (Partial Rebalance).', { field: 'rebalancing-plan', action: 'row-added', row: 2, rows: 2, actionWord: 'Partial Rebalance', rowId: 'row:2' }],
      ['plan:3', 'edit', 'Rebalancing plan: row 3 added (Top-Up).', { field: 'rebalancing-plan', action: 'row-added', row: 3, rows: 3, actionWord: 'Top-Up', rowId: 'row:3' }],
      ['plan:4', 'edit', 'Rebalancing plan: row 2 changed.', { field: 'rebalancing-plan', action: 'row-changed', row: 2, rows: 3, actionWord: 'Partial Rebalance', rowId: 'row:2' }],
      ['plan:5', 'edit', 'Rebalancing plan: row 1 removed.', { field: 'rebalancing-plan', action: 'row-removed', row: 1, rows: 2, actionWord: 'Exit', rowId: 'row:1' }],
      ['plan:6', 'edit', 'Rebalancing plan: the unallocated balance is kept as cash.', { field: 'rebalancing-plan', action: 'cash-on', row: null, rows: 2, actionWord: null }],
      ['plan:7', 'edit', 'Rebalancing plan: the unallocated balance is no longer kept as cash.', { field: 'rebalancing-plan', action: 'cash-off', row: null, rows: 2, actionWord: null }],
    ]);
    const s = c.store.get();
    const names = [...s.review!.clients.map((x) => x.label), ...s.review!.holdings.map((h) => h.instrumentName), TYPED, 'Synthetic note.', '100000000', '0.625'];
    assert.deepEqual(auditNameLeaks(audit, names), []);
    assert.equal(s.exportLog, log, 'no plan entry in exportLog (an RO workbook\'s audit sheet is unchanged by a plan edit)');
    assert.ok(audit.every((e) => !Object.values(e.detail).some((v) => typeof v === 'number' && v > 1000)), 'no amount');
  });
});

describe('W-132: the export identity (design note section 4; AC-03): the plan is in a file\'s identity only in With Rebalancing', () => {
  const rb = (s: AppState): AppState => ({ ...s, observations: { ...s.observations, mode: 'RB' } });
  const deckAt = (s: AppState) => { const k = deckSourceCheck(deckSourceOf(s, { kind: 'full' })!); return (now: AppState) => k(deckSourceOf(now, { kind: 'full' })); };

  test('Review Only: adding, editing and removing a row leaves the deck and the workbook current; the inputs hold no plan', () => {
    const c = ready();
    const s0 = c.store.get();
    const deck = deckAt(s0), book = workbookSourceCheck(s0);
    withPlan(c);
    assert.equal(deckInputsOf(c.store.get())!.scenario, null);
    assert.deepEqual([deck(c.store.get()), book(c.store.get())], [true, true], 'added');
    c.store.dispatch({ type: 'plan-row-change', id: 'row:1', row: { ...handRows(c.store.get())[0]!, rationale: 'Changed.' } as ScenarioRowInput });
    assert.deepEqual([deck(c.store.get()), book(c.store.get())], [true, true], 'edited');
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:1' });
    c.store.dispatch({ type: 'plan-cash', on: true });
    assert.deepEqual([deck(c.store.get()), book(c.store.get())], [true, true], 'removed, cash tick');
  });

  test('With Rebalancing (a hand-built state; the store refuses RB until B12): a plan edit makes a built file stale', () => {
    const c = ready();
    withPlan(c);
    const s1 = rb(c.store.get());
    const sc = deckInputsOf(s1)!.scenario!;
    assert.deepEqual([sc.plan, sc.fingerprint], [s1.scenario.plan, planFingerprint(s1.scenario.plan)]);
    const deck = deckAt(s1), book = workbookSourceCheck(s1);
    assert.deepEqual([deck(rb(c.store.get())), book(rb(c.store.get()))], [true, true], 'nothing changed');
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:3' });
    assert.deepEqual([deck(rb(c.store.get())), book(rb(c.store.get()))], [false, false]);
  });

  test('C3: With Rebalancing to Review Only and back keeps the plan and gives the right staleness each time', () => {
    const c = ready();
    withPlan(c);
    const plan = c.store.get().scenario.plan;
    const rb1 = rb(c.store.get());
    const ro = c.store.get();
    const rbDeck = deckAt(rb1), rbBook = workbookSourceCheck(rb1);
    assert.equal(ro.scenario.plan, plan);
    assert.deepEqual([rbDeck(ro), rbBook(ro)], [false, false], 'an RB file is not current in RO (the mode differs)');
    const roDeck = deckAt(ro), roBook = workbookSourceCheck(ro);
    c.store.dispatch({ type: 'plan-row-change', id: 'row:3', row: { ...handRows(c.store.get())[2]!, add: { basis: 'amount', paise: 60_000_000 } } as ScenarioRowInput });
    assert.deepEqual([roDeck(c.store.get()), roBook(c.store.get())], [true, true], 'RO: a plan edit leaves the RO file current');
    assert.deepEqual([rbDeck(rb(c.store.get())), rbBook(rb(c.store.get()))], [false, false], 'back in RB: the edit made in RO makes the earlier RB file stale');
    c.store.dispatch({ type: 'plan-row-change', id: 'row:3', row: handRows(c.store.get())[2]! });
    assert.notEqual(c.store.get().scenario.plan, plan, 'a new plan object');
    // W-177 (D68 M7): a With Rebalancing workbook carries the plan's audit entries, so the two edits (two new entries) make the
    // earlier RB workbook stale even with the same plan content; the deck carries no audit entry and stays current by content
    assert.deepEqual([rbDeck(rb(c.store.get())), rbBook(rb(c.store.get()))], [true, false], 'back in RB with the same plan content');
    assert.equal(planFingerprint(c.store.get().scenario.plan), planFingerprint(plan));
  });

  test('Review Only bytes: the full deck and the workbook are byte-identical with and without a plan (the real wiring, the same clock)', async () => {
    const make = async (plan: boolean): Promise<{ pptx: Uint8Array; xlsx: Uint8Array }> => {
      const w = nodeWiring();
      const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
      store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
      store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
      store.dispatch({ type: 'accept' });
      acknowledgeAllCatalogue(store);
      if (plan) {
        const rows = handRows(store.get());
        for (const row of rows) store.dispatch({ type: 'plan-row-add', row });
        store.dispatch({ type: 'plan-row-change', id: 'row:2', row: { ...rows[1]!, redeem: { basis: 'pct', bp: 5000 } } as ScenarioRowInput });
        store.dispatch({ type: 'plan-row-remove', id: 'row:3' });
        store.dispatch({ type: 'plan-cash', on: true });
        assert.equal(store.get().scenario.plan.rows.length, 2);
      }
      const deck = await store.exportFrameDeck({ kind: 'full' });
      assert.equal(deck.kind, 'deck');
      const pptx = w.last.pptx!.bytes;
      await store.exportWorkbook();
      return { pptx, xlsx: w.last.xlsx!.bytes };
    };
    const without = await make(false);
    const withPlanFiles = await make(true);
    assert.ok(without.pptx.length > 10_000 && without.xlsx.length > 10_000);
    assert.deepEqual(Buffer.from(withPlanFiles.pptx).equals(Buffer.from(without.pptx)), true, 'the deck bytes');
    assert.deepEqual(Buffer.from(withPlanFiles.xlsx).equals(Buffer.from(without.xlsx)), true, 'the workbook bytes');
  });
});
