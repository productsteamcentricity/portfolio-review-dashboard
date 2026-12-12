// covers: KI-001 KI-013 BR-16.3
// W-136: the worksheet's store follow-ups, through the real store (createStore). The owner's ruling 29 orders a MANUAL
// worksheet: the store builds no rule, no suggestion and no tax figure. Each rule tested here is the Moderator's decision
// under the owner's delegation of 10 Dec 2026 (he can overturn it), never the owner's ruling: the store copies what it is
// given (V-134a F1, V-134b F5, TC-18 A6); whole numbers only (V-134a F2); the row's own id in the audit detail (D94 (4));
// the fund list memoised in the store and the plan read against it by one pure function (D101; TC-18 A5, A9, C1); the
// Review Only files never carry a plan (the design note's identity rule). Synthetic data only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import type { FundChoice, ScenarioOutcome, ScenarioPlan } from '../../../app/src/model/scenario.ts';
import type { ClientId } from '../../../app/src/model/ids.ts';
import { createStore, planFingerprint, type ScenarioRowInput, type Store } from '../../../app/src/ui/store.ts';
import { REASON, NOT_CLASSIFIED } from '../../../app/src/engine/scenario.ts';
import { planAgainstList, worksheetFundList, type FundListEntry } from '../../../app/src/views/worksheet-fund-list.ts';
import { packCodesByName, performanceSourcesFrom } from '../../../app/src/data/performance-sources.ts';
import { lookthroughSourcesFrom } from '../../../app/src/data/lookthrough-sources.ts';
import { fakeWiring, memoryPrefs, sampleBytes, AS_ON_30_SEP_2026 } from '../../helpers/sample-review.ts';
import { FILE_BLOCK_TEXT, nodeWiring } from '../../helpers/node-wiring.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';

type Ctx = { store: Store; listCalls: { n: number } };

/** The sample review through the fake wiring, with the real fund list over the committed blocks (as ui/wiring.ts). */
function ready(o: { fundList?: boolean } = {}): Ctx {
  const { wiring } = fakeWiring();
  const listCalls = { n: 0 };
  const w: Wiring = {
    ...wiring,
    loadMonitor: (kind, _bytes, fileName) => ({ kind, fileName, bytes: 3, sha256: 'm', date: '31-10-2026', schemes: 1, benchmarks: 0, blocks: { MF_PERF: { 'Synthetic Uploaded Fund-Reg(G)': { type: 'equity', sheet: 'Mid Cap Fund' } } } }),
  };
  if (o.fundList !== false) {
    w.fundList = (holdings, uploads, overrides) => {
      listCalls.n++;
      return worksheetFundList(performanceSourcesFrom(uploads, FILE_BLOCK_TEXT), lookthroughSourcesFrom(overrides, FILE_BLOCK_TEXT), holdings, packCodesByName(FILE_BLOCK_TEXT).codesByName);
    };
  }
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
  assert.equal(store.get().upload.stage, 'review');
  return { store, listCalls };
}
const holding = (s: Store, name: string) => s.get().review!.holdings.find((h) => h.instrumentName.startsWith(name))!;
const add = (c: Ctx, row: unknown): void => c.store.dispatch({ type: 'plan-row-add', row: row as ScenarioRowInput });
const LISTED_KEY = 'Synthetic Uploaded Fund-Reg(G)';

describe('W-136 item 5: fundOf copies what it is given (V-134a F1, V-134b F5, TC-18 A6)', () => {
  test('a change of the caller\'s own objects after the add never reaches the stored plan', () => {
    const c = ready();
    const g = holding(c.store, 'Sample Gold');
    const flexi = holding(c.store, 'Sample Flexi');
    const heldFund = { kind: 'held', holdingIds: [flexi.id] };
    const listed = { kind: 'listed', list: 'MF_PERF', key: 'K', name: 'K', productClass: 'MF', assetClass: 'Equity', product: 'Mutual Funds', category: 'Mid Cap Fund' };
    add(c, { action: 'Exit', holdingIds: [g.id], client: g.clientId, destinations: [{ fund: heldFund, share: { basis: 'pct', bp: 5000 } }, { fund: listed, share: { basis: 'pct', bp: 1000 } }], rationale: '' });
    const plan = c.store.get().scenario.plan;
    const f0 = planFingerprint(plan);
    heldFund.holdingIds.push('h_other');
    listed.key = 'Changed';
    listed.assetClass = 'Debt';
    assert.equal(planFingerprint(plan), f0, 'the fingerprint did not move with no action');
    const row = plan.rows[0] as Extract<ScenarioPlan['rows'][number], { action: 'Exit' }>;
    assert.notEqual(row.destinations[0]!.fund, heldFund);
    assert.deepEqual(row.destinations.map((d) => d.fund), [{ kind: 'held', holdingIds: [flexi.id] }, { kind: 'listed', list: 'MF_PERF', key: 'K', name: 'K', productClass: 'MF', assetClass: 'Equity', product: 'Mutual Funds', category: 'Mid Cap Fund' }]);
  });
  test('a listed fund: absent asset class, product and category are null; no product class or an unknown list: the row is ignored', () => {
    const c = ready();
    const client = holding(c.store, 'Sample Gold').clientId;
    add(c, { action: 'New Addition', fund: { kind: 'listed', list: 'PMS_PERF', key: 'K', name: 'K', productClass: 'PMS' }, client, add: { basis: 'amount', paise: 5 }, rationale: '' });
    const na = c.store.get().scenario.plan.rows[0] as { fund: FundChoice };
    assert.deepEqual(na.fund, { kind: 'listed', list: 'PMS_PERF', key: 'K', name: 'K', productClass: 'PMS', assetClass: null, product: null, category: null });
    const before = c.store.get().scenario;
    add(c, { action: 'New Addition', fund: { kind: 'listed', list: 'MF_PERF', key: 'K', name: 'K' }, client, add: { basis: 'amount', paise: 5 }, rationale: '' });
    add(c, { action: 'New Addition', fund: { kind: 'listed', list: 'NOT_A_LIST', key: 'K', name: 'K', productClass: 'MF' }, client, add: { basis: 'amount', paise: 5 }, rationale: '' });
    add(c, { action: 'New Addition', fund: { kind: 'listed', list: 'toString', key: 'K', name: 'K', productClass: 'MF' }, client, add: { basis: 'amount', paise: 5 }, rationale: '' });
    assert.equal(c.store.get().scenario, before, 'ignored: the same scenario object, no audit entry');
  });
});

describe('W-136 item 6: quantityOf takes safe whole numbers only (V-134a F2)', () => {
  for (const v of [Number.NaN, Number.POSITIVE_INFINITY, 1.5, 1e300, 2 ** 53]) {
    test(`a Top-Up of ${v} paise or basis points is ignored (no state change, no audit entry)`, () => {
      const c = ready();
      const g = holding(c.store, 'Sample Gold');
      const before = c.store.get().scenario;
      add(c, { action: 'Top-Up', holdingIds: [g.id], client: g.clientId, add: { basis: 'amount', paise: v }, rationale: '' });
      add(c, { action: 'Top-Up', holdingIds: [g.id], client: g.clientId, add: { basis: 'pct', bp: v }, rationale: '' });
      assert.equal(c.store.get().scenario, before);
    });
  }
  test('-1 reaches the engine, which refuses it in words', () => {
    const c = ready();
    const g = holding(c.store, 'Sample Gold');
    add(c, { action: 'Top-Up', holdingIds: [g.id], client: g.clientId, add: { basis: 'amount', paise: -1 }, rationale: '' });
    assert.deepEqual(c.store.scenarioOutcome(), { kind: 'refused', refusals: [{ rowId: 'row:1', row: 1, reason: REASON.addBelowZero }] });
  });
});

describe('W-136 item 7: the fund list in the store (Store.fundList), memoised on the review and the monitors (TC-18 A5)', () => {
  test('the same array (===) while nothing changed, the second call does no rebuild; a new list after an upload and after a removal', () => {
    const c = ready();
    const first = c.store.fundList();
    assert.ok(first && first.length > 4000, `the real list: ${first?.length}`);
    const t0 = performance.now();
    const second = c.store.fundList();
    const ms = performance.now() - t0;
    assert.ok(second === first, 'same array');
    // the identity above is the proof of memoisation; the wall-clock bound only guards against a rebuild (tens of ms for the
    // real list) and is wide enough for a loaded machine: a 1 ms bound failed once at 1.24 ms in a full run
    assert.ok(ms < 50, `second call ${ms} ms`);
    const g = holding(c.store, 'Sample Gold');
    add(c, { action: 'Retain', holdingIds: [g.id], client: g.clientId, rationale: '' });
    c.store.dispatch({ type: 'plan-cash', on: true });
    assert.ok(c.store.fundList() === first, 'a plan edit (not the review or the monitors) keeps the array');
    assert.equal(c.listCalls.n, 1);
    assert.equal(first.some((e) => e.choice.key === LISTED_KEY), false);
    c.store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) });
    const afterUpload = c.store.fundList();
    assert.ok(afterUpload !== first, 'a new list after an upload');
    assert.equal(afterUpload!.some((e) => e.choice.key === LISTED_KEY), true, 'the uploaded name is on the list (never stale: KI-013)');
    assert.ok(c.store.fundList() === afterUpload);
    c.store.dispatch({ type: 'monitor-remove', kind: 'mf-regular' });
    const afterRemove = c.store.fundList();
    assert.ok(afterRemove !== afterUpload, 'a new list after a removal');
    assert.equal(afterRemove!.some((e) => e.choice.key === LISTED_KEY), false);
    c.store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 - 1 });
    assert.ok(c.store.fundList() !== afterRemove, 'a new review (as-on change): a new list');
  });
  test('null without a review or without the wiring\'s fundList', () => {
    const c = ready({ fundList: false });
    assert.equal(c.store.fundList(), null);
    const d = ready();
    d.store.dispatch({ type: 'remove' });
    assert.equal(d.store.fundList(), null);
  });
});

describe('W-136 item 9: the plan read against the fund list (planAgainstList; D96 K, D101, TC-18 A9, C1)', () => {
  test('a listed key on the list takes its current classification; one no longer listed is read as typed; the same plan when nothing changes', () => {
    const c = ready();
    const client = holding(c.store, 'Sample Gold').clientId as ClientId;
    c.store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) });
    const list = c.store.fundList()!;
    const entry = list.find((e) => e.choice.key === LISTED_KEY)!;
    assert.deepEqual([entry.choice.assetClass, entry.choice.category], ['Equity', 'Mid Cap Fund']);
    // the row as entered carries an older classification
    add(c, { action: 'New Addition', fund: { ...entry.choice, assetClass: 'Debt', category: 'Old Category' }, client, add: { basis: 'amount', paise: 100_000_000 }, rationale: '' });
    const out = c.store.scenarioOutcome() as Extract<ScenarioOutcome, { kind: 'applied' }>;
    const added = out.after[out.after.length - 1]!;
    assert.deepEqual([added.instrumentName, added.assetClass, added.categoryLabel, added.cmv.kind === 'value' && added.cmv.v], [LISTED_KEY, 'Equity', 'Mid Cap Fund', 0.1]);
    assert.equal(c.store.scenarioOutcome(), out, 'memoised on the plan, the review and the list');
    assert.deepEqual(c.store.scenarioStatus(), { kind: 'outcome', outcome: out });
    const stored = c.store.get().scenario.plan;
    assert.equal(planAgainstList(stored, null), stored);
    // the monitor removed: the key leaves the list; the plan is kept and read as a typed name (no data)
    c.store.dispatch({ type: 'monitor-remove', kind: 'mf-regular' });
    assert.equal(c.store.get().scenario.plan, stored, 'the stored plan is never changed');
    const out2 = c.store.scenarioOutcome() as Extract<ScenarioOutcome, { kind: 'applied' }>;
    const typed = out2.after[out2.after.length - 1]!;
    assert.deepEqual([typed.instrumentName, typed.instrument, typed.assetClass, typed.product], [LISTED_KEY, null, null, NOT_CLASSIFIED]);
  });
  test('pure: the same object when every listed choice equals its entry; destinations too', () => {
    const list: FundListEntry[] = [{ choice: { kind: 'listed', list: 'MF_PERF', key: 'A', name: 'A', productClass: 'MF', assetClass: 'Equity', product: 'Mutual Funds', category: 'X' }, held: false, heldHoldingIds: [], heldBy: [], notClassified: null }];
    const same: ScenarioPlan = { rows: [{ id: 'row:1' as never, action: 'New Addition', fund: { ...list[0]!.choice }, client: 'cl_a' as never, add: { basis: 'amount', paise: 1 }, rationale: '' }], keepUnallocatedAsCash: false };
    assert.equal(planAgainstList(same, list), same);
    const gone: ScenarioPlan = { rows: [{ id: 'row:1' as never, action: 'Exit', holdingIds: ['h' as never], client: 'cl_a' as never, destinations: [{ fund: { ...list[0]!.choice, key: 'B', name: 'B' }, share: { basis: 'pct', bp: 1 } }], rationale: '' }], keepUnallocatedAsCash: false };
    const read = planAgainstList(gone, list);
    assert.notEqual(read, gone);
    assert.deepEqual((read.rows[0] as { destinations: { fund: FundChoice }[] }).destinations[0]!.fund, { kind: 'typed', name: 'B' });
    assert.equal((gone.rows[0] as { destinations: { fund: FundChoice }[] }).destinations[0]!.fund.kind, 'listed', 'the input is not changed');
  });
});

describe('W-136 item 8: the row\'s own id in the audit detail (D94 (4)); summaries as D90', () => {
  test('after a removal, "row 1 changed" carries rowId row:2 (the row added second)', () => {
    const c = ready();
    const g = holding(c.store, 'Sample Gold');
    const v = holding(c.store, 'Sample Value');
    add(c, { action: 'Retain', holdingIds: [g.id], client: g.clientId, rationale: '' });
    add(c, { action: 'Retain', holdingIds: [v.id], client: v.clientId, rationale: '' });
    c.store.dispatch({ type: 'plan-row-remove', id: 'row:1' });
    c.store.dispatch({ type: 'plan-row-change', id: 'row:2', row: { action: 'Retain', holdingIds: [v.id], client: v.clientId, rationale: 'Synthetic note.' } as ScenarioRowInput });
    add(c, { action: 'Retain', holdingIds: [g.id], client: g.clientId, rationale: '' });
    assert.deepEqual(c.store.get().scenario.audit.map((e) => [e.summary, e.detail.rowId]), [
      ['Rebalancing plan: row 1 added (Retain).', 'row:1'],
      ['Rebalancing plan: row 2 added (Retain).', 'row:2'],
      ['Rebalancing plan: row 1 removed.', 'row:1'],
      ['Rebalancing plan: row 1 changed.', 'row:2'],
      ['Rebalancing plan: row 2 added (Retain).', 'row:3'],
    ]);
  });
});

describe('W-136: 2,000 random plans through the store: no throw; every refusal is one of the engine\'s sentences', () => {
  test('seeded', () => {
    let seed = 136;
    const rnd = (): number => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const c = ready();
    c.store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) });
    const s = c.store.get();
    const hs = s.review!.holdings;
    const list = c.store.fundList()!;
    const ids = [...hs.map((h) => h.id), 'h_gone'];
    const clients = [...s.review!.clients.map((x) => x.id), 'combined', 'cl_gone'];
    const sentences = new Set(Object.values(REASON).filter((r): r is string => typeof r === 'string'));
    const q = (): unknown => pick([{ basis: 'amount', paise: pick([0, 1, -1, 50_000_000, 10 ** 12, 2.5]) }, { basis: 'pct', bp: pick([0, 1, 2500, 10000, 10001, -5]) }, null, { basis: 'x' }]);
    const fund = (): unknown => pick([
      { kind: 'held', holdingIds: [pick(ids)] }, { kind: 'held', holdingIds: [] }, { kind: 'typed', name: pick(['Synthetic Typed', ' ']) },
      { ...pick(list).choice }, { ...pick(list).choice, key: 'Not On The List' }, { ...list.find((e) => e.choice.key === LISTED_KEY)!.choice }, null,
    ]);
    const row = (): unknown => {
      const h = pick(hs);
      const client = pick([h.clientId, ...clients]);
      const holdingIds = pick([[h.id], [h.id, pick(ids)], [], [pick(ids)]]);
      return pick([
        { action: 'Exit', holdingIds, client, destinations: Array.from({ length: Math.floor(rnd() * 3) }, () => ({ fund: fund(), share: q() })), rationale: '' },
        { action: 'Partial Rebalance', holdingIds, client, redeem: q(), destinations: Array.from({ length: Math.floor(rnd() * 3) }, () => ({ fund: fund(), share: q() })), rationale: '' },
        { action: 'Retain', holdingIds, client, rationale: '' },
        { action: 'Top-Up', holdingIds, client, add: q(), rationale: '' },
        { action: 'New Addition', fund: fund(), client: pick(clients), add: q(), rationale: '' },
        null, { action: 'Sell' },
      ]);
    };
    let appliedN = 0;
    let refusedN = 0;
    let empty = 0;
    const seen = new Set<string>();
    for (let k = 0; k < 2000; k++) {
      for (const r of [...c.store.get().scenario.plan.rows]) c.store.dispatch({ type: 'plan-row-remove', id: r.id });
      const n = 1 + Math.floor(rnd() * 4);
      for (let j = 0; j < n; j++) add(c, row());
      c.store.dispatch({ type: 'plan-cash', on: rnd() < 0.5 });
      if (rnd() < 0.1) c.store.dispatch({ type: pick(['monitor-remove', 'monitor-picked']) as never, kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) } as never);
      const out = c.store.scenarioOutcome();
      if (c.store.get().scenario.plan.rows.length === 0) { empty++; continue; }
      assert.ok(out);
      if (out.kind === 'applied') {
        appliedN++;
        assert.ok(Number.isSafeInteger(out.totals.portfolioAfter) && Number.isSafeInteger(out.totals.unallocated));
      } else {
        refusedN++;
        for (const r of out.refusals) {
          assert.ok(sentences.has(r.reason) || /^the holding is already in the plan in row \d+$/.test(r.reason), r.reason);
          seen.add(r.reason.replace(/\d+$/, 'n'));
        }
      }
    }
    assert.equal(appliedN + refusedN + empty, 2000);
    assert.ok(appliedN > 100 && refusedN > 100, `applied ${appliedN}, refused ${refusedN}, empty ${empty}`);
    console.log(`W-136 random plans: applied ${appliedN}, refused ${refusedN}, no row kept ${empty}, distinct refusal sentences ${seen.size}`);
  });
});

describe('W-136: the Review Only deck and workbook are byte-identical with and without a plan (listed funds included)', () => {
  test('real readers and builders (nodeWiring), one clock', async () => {
    const build = async (withPlan: boolean): Promise<[string, string]> => {
      const nw = nodeWiring();
      const store = createStore({ wiring: nw, prefs: memoryPrefs().prefs, logos: [] });
      store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
      store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
      store.dispatch({ type: 'accept' });
      acknowledgeAllCatalogue(store);
      if (withPlan) {
        const list = store.fundList()!;
        const hs = store.get().review!.holdings;
        const h = hs[0]!;
        store.dispatch({ type: 'plan-row-add', row: { action: 'Exit', holdingIds: [h.id], client: h.clientId, destinations: [{ fund: list[10]!.choice, share: { basis: 'pct', bp: 5000 } }], rationale: 'Synthetic note.' } as ScenarioRowInput });
        store.dispatch({ type: 'plan-row-add', row: { action: 'New Addition', fund: list[20]!.choice, client: hs[1]!.clientId, add: { basis: 'amount', paise: 100_000_000 }, rationale: '' } as ScenarioRowInput });
        store.dispatch({ type: 'plan-cash', on: true });
        assert.equal(store.get().scenario.plan.rows.length, 2);
      }
      await store.exportDeck();
      await store.exportWorkbook();
      return [nw.last.pptx!.bytes, nw.last.xlsx!.bytes].map((b) => Buffer.from(b).toString('base64')) as [string, string];
    };
    const [d0, w0] = await build(false);
    const [d1, w1] = await build(true);
    assert.ok(d0.length > 1000 && w0.length > 1000);
    assert.equal(d1, d0, 'deck');
    assert.equal(w1, w0, 'workbook');
  });
});
