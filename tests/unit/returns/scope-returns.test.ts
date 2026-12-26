// covers: E-142 OD-4 KI-100 KI-048 KI-006 (returns per scope, NB-M3a; contracts I-31 ScopeReturns, I-45 Scope)
// A hand-built review, every figure worked by hand (rates in closed form):
//   holdings (Crore): hA1 A Bluechip D1 3.0 (base XIRR 12); hA2 A Gilt D2 1.0 (base 7, no flows); hA3 A Same Day D1 0.5
//   (base 9; its flows fall on one day); hB1 B Balanced D1 2.0 (base 40).
//   fund flows: A Bluechip D1 -1,000 d0, +1,100 d365 (10%); A Bond D2 -2,000 d0, +2,420 d730 (10%, no holding: redeemed);
//   A Midcap D1 -1,000 d0, +1,300 d365 (benchmark all on day 0: invalid, OD-4, out of both sides); A Same Day D1 -500 and
//   +500 on d10 (no rate); B Balanced, no distributor, -1,000 d0, +1,500 d365 (50%, unassigned); C Liquid D1 -500 d0,
//   +550 d365 (client C has no holding: IRR-only, left out and listed, OD-4).
//   benchmark flows: A Bluechip -1,000 d0, +1,050 d365 (5%); A Midcap -1,000 and +1,000 on d0.
// Family fund flows (Bluechip, Bond, Same Day, Balanced): -1,000 - 2,000 - 500 - 1,000 at d0 and d10, +1,100 + 1,500 at
// d365, +2,420 at d730, +500 at d10. Family benchmark: Bluechip only, 5%.
// Unassigned (family and advisor scopes): Balanced, 1 instrument, 2 flows, paid in 1,000 of the family's
// 1,000 + 2,000 + 500 + 1,000 = 4,500: 22.22...%; its XIRR 50%.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScopeReturns as scopeReturns, scopeKeyOf, type ScopeReturnsOptions, holdingInScope, exactNameJoin } from '../../../app/src/engine/returns/scope.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { IrrFileImport, Transaction } from '../../../app/src/model/transactions.ts';
import type { ClientId, DistributorId, HoldingId, SourceFileId, AccountId } from '../../../app/src/model/ids.ts';
import type { XirrResult } from '../../../app/src/model/returns.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { solveXirr } from '../../../app/src/engine/returns/xirr.ts';

/** The pooling alone, worked by hand below: the 90% cover rule (CR-0036) is off here and has its own test at the end. */
const computeScopeReturns = (s: Parameters<typeof scopeReturns>[0], irr: IrrFileImport | null, hs: readonly Holding[], o: ScopeReturnsOptions = {}): ReturnType<typeof scopeReturns> => scopeReturns(s, irr, hs, { cover: false, ...o });
const SRC = 'd'.repeat(64) as SourceFileId;
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2023, 4, 1)!;
const cA = 'cl_A' as ClientId, cB = 'cl_B' as ClientId, cC = 'cl_C' as ClientId;
const d1 = 'ds_1' as DistributorId, d2 = 'ds_2' as DistributorId;

function holding(id: string, client: ClientId, dist: DistributorId, name: string, cmv: number, x: number): Holding {
  return {
    id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: String(client), clientId: client,
    distributorLabel: String(dist), distributorId: dist, accountId: `ac_${id}` as AccountId, productLabel: 'Mutual Funds', product: 'Mutual Funds',
    productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity', amcLabel: null, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P), bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
let row = 1;
function tx(side: 'fund' | 'bench', client: ClientId, name: string, dist: DistributorId | null, days: number, amount: number, bench: string | null = null): Transaction {
  row++;
  return {
    side, at: { sourceId: SRC, sheet: side, row }, clientLabel: `Sample Client ${String(client).slice(3)}`, clientId: client, accountLabel: null,
    instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds', categoryLabel: null,
    benchmarkLabel: bench, distributorLabel: dist === null ? null : String(dist), distributorId: dist, day: D0 + days, dayForm: 'excel-serial',
    amountRupees: amount, price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null, rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}
const HOLDINGS = [
  holding('hA1', cA, d1, 'Sample Bluechip Fund', 3, 12), holding('hA2', cA, d2, 'Sample Gilt Fund', 1, 7),
  holding('hA3', cA, d1, 'Sample Same Day Fund', 0.5, 9), holding('hB1', cB, d1, 'Sample Balanced Fund', 2, 40),
];
const FUND = [
  tx('fund', cA, 'Sample Bluechip Fund', d1, 0, -1000), tx('fund', cA, 'Sample Bluechip Fund', d1, 365, 1100),
  tx('fund', cA, 'Sample Bond Fund', d2, 0, -2000), tx('fund', cA, 'Sample Bond Fund', d2, 730, 2420),
  tx('fund', cA, 'Sample Midcap Fund', d1, 0, -1000), tx('fund', cA, 'Sample Midcap Fund', d1, 365, 1300),
  tx('fund', cA, 'Sample Same Day Fund', d1, 10, -500), tx('fund', cA, 'Sample Same Day Fund', d1, 10, 500),
  tx('fund', cB, 'Sample Balanced Fund', null, 0, -1000), tx('fund', cB, 'Sample Balanced Fund', null, 365, 1500),
  tx('fund', cC, 'Sample Liquid Fund', d1, 0, -500), tx('fund', cC, 'Sample Liquid Fund', d1, 365, 550),
];
const BENCH = [
  tx('bench', cA, 'Sample Bluechip Fund', null, 0, -1000, 'Sample Index 1'), tx('bench', cA, 'Sample Bluechip Fund', null, 365, 1050, 'Sample Index 1'),
  tx('bench', cA, 'Sample Midcap Fund', null, 0, -1000, 'Sample Index 3'), tx('bench', cA, 'Sample Midcap Fund', null, 0, 1000, 'Sample Index 3'),
];
const IRR = { sourceId: SRC, fund: FUND, bench: BENCH, hasDistributor: true } as unknown as IrrFileImport;

const v = (r: XirrResult): number | null => (r.xirr.kind === 'value' ? r.xirr.v : null);
const near = (a: number | null, b: number, tol = 1e-9): void => assert.ok(a !== null && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);
/** An independent root of the family's flows by the closed-form polynomial is not available (four dates); the family
 * figure is checked as a root: the NPV of the hand-listed family flows at the returned rate is nil. */
function npvAt(ratePct: number, flows: Array<[number, number]>): number {
  const r = ratePct / 100;
  return flows.reduce((s, [d, a]) => s + a / Math.pow(1 + r, d / 365), 0);
}

describe('scope keys and membership (I-45)', () => {
  test('family; client and advisor ids sorted by code unit', () => {
    assert.equal(scopeKeyOf({ kind: 'family' }), 'family');
    assert.equal(scopeKeyOf({ kind: 'client', clientIds: [cB, cA] }), 'client:cl_A,cl_B');
    assert.equal(scopeKeyOf({ kind: 'advisor', distributorIds: [d2, d1] }), 'advisor:ds_1,ds_2');
  });
  test('only included holdings belong to a scope', () => {
    const excluded = { ...HOLDINGS[0]!, inclusion: { status: 'excluded' as const, reasons: ['no-market-value' as const] } };
    assert.equal(holdingInScope(excluded, { kind: 'family' }), false);
    assert.equal(holdingInScope(HOLDINGS[1]!, { kind: 'advisor', distributorIds: [d2] }), true);
  });
  test('the interim join: client id plus the exact normalised name (D9)', () => {
    const j = exactNameJoin(HOLDINGS);
    assert.deepEqual(j(cA, '  sample BLUECHIP   fund '), ['hA1']);
    assert.deepEqual(j(cB, 'Sample Bluechip Fund'), []);
  });
});

describe('family scope (OD-4, E-142)', () => {
  const r = computeScopeReturns({ kind: 'family' }, IRR, HOLDINGS);
  test('IRR-only client C left out and listed; Midcap\'s invalid benchmark out of both sides and listed', () => {
    assert.deepEqual(r.reconciliation.irrOnlyClients, [{ clientLabel: 'Sample Client C', flows: 2 }]);
    assert.deepEqual(r.reconciliation.invalidBenchmark.map((x) => [x.clientId, x.instrumentName]), [[cA, 'Sample Midcap Fund']]);
    assert.ok(!r.tree.some((n) => n.label === 'Sample Midcap Fund' || n.label === 'Sample Liquid Fund'));
  });
  test('the family XIRR is a root of the hand-listed family flows; the benchmark 5%', () => {
    assert.equal(r.fund.flows, 8);
    const flows: Array<[number, number]> = [[0, -1000], [365, 1100], [0, -2000], [730, 2420], [10, -500], [10, 500], [0, -1000], [365, 1500]];
    assert.ok(Math.abs(npvAt(v(r.fund)!, flows)) < 1e-6 * 10020);
    near(v(r.bench), 5);
  });
  test('redeemed Bond kept in totals; Gilt has no flows', () => {
    assert.deepEqual(r.reconciliation.redeemed.map((x) => [x.instrumentName, x.flows]), [['Sample Bond Fund', 2]]);
    assert.deepEqual(r.reconciliation.holdingsWithoutFlows, ['hA2']);
    assert.equal(r.reconciliation.reconciled, true);
  });
  test('the unassigned line: Balanced, 1,000 of 4,500 paid in, 50%; no benchmark', () => {
    const u = r.unassigned!;
    assert.deepEqual([u.flows, u.instruments], [2, 1]);
    near(u.sharePct.kind === 'value' ? u.sharePct.v : null, (1000 / 4500) * 100);
    near(v(u.fund), 50);
    assert.equal(u.bench.gap, 'no-benchmark');
  });
});

describe('advisor and client scopes', () => {
  test('advisor D1: Bluechip and Same Day flows; 10% with Bluechip\'s 5% benchmark; the unassigned line shown', () => {
    const r = computeScopeReturns({ kind: 'advisor', distributorIds: [d1] }, IRR, HOLDINGS);
    assert.equal(r.scope, 'advisor:ds_1');
    // Bluechip 10% and Same Day (-500, +500 on one day, a zero-gain pair): -1,000 - 500 at d0/d10, +500 at d10, +1,100 at d365.
    assert.ok(Math.abs(npvAt(v(r.fund)!, [[0, -1000], [365, 1100], [10, -500], [10, 500]])) < 1e-6 * 3100);
    near(v(r.bench), 5);
    assert.ok(r.unassigned !== null);
    assert.ok(!r.tree.some((n) => n.label === 'Sample Bond Fund'), 'the Bond is D2\'s');
  });
  test('advisor D2: the Bond (10%), redeemed in this scope; no benchmark', () => {
    const r = computeScopeReturns({ kind: 'advisor', distributorIds: [d2] }, IRR, HOLDINGS);
    near(v(r.fund), 10);
    assert.equal(r.bench.gap, 'no-benchmark');
    assert.deepEqual(r.reconciliation.redeemed.map((x) => x.instrumentName), ['Sample Bond Fund']);
    assert.deepEqual(r.reconciliation.holdingsWithoutFlows, ['hA2']);
  });
  test('client A: no unassigned line; contributions use the transaction XIRR where joined (KI-100)', () => {
    const r = computeScopeReturns({ kind: 'client', clientIds: [cA] }, IRR, HOLDINGS);
    assert.equal(r.unassigned, null);
    // hA1 joins Bluechip: 10%, not its base 12%. hA2 has no flows: base 7%. hA3 joins Same Day, which has no rate:
    // left out (KI-100: never its base 9% in place). Total CMV 4.5: hA1 66.67% x 10 = 6.667 pp; hA2 22.22% x 7 = 1.556 pp.
    const rows = new Map(r.contributions.rows.map((x) => [x.label, x]));
    near(rows.get('Sample Bluechip Fund')!.xirr.kind === 'value' ? rows.get('Sample Bluechip Fund')!.xirr.v : null, 10);
    near(rows.get('Sample Gilt Fund')!.xirr.kind === 'value' ? rows.get('Sample Gilt Fund')!.xirr.v : null, 7);
    assert.equal(rows.has('Sample Same Day Fund'), false);
    const c = rows.get('Sample Bluechip Fund')!.contributionPp;
    near(c.kind === 'value' ? c.v : null, (3 / 4.5) * 100 * 10 / 100);
    assert.deepEqual([r.contributions.coverage.included, r.contributions.coverage.excluded], [2, 1]);
  });
});

describe('not reconciled, and no IRR file', () => {
  test('a scope the rule rejects: every XIRR missing as not-reconciled (INSUFFICIENT EVIDENCE), reasons kept', () => {
    const r = computeScopeReturns({ kind: 'family' }, IRR, HOLDINGS, { reconcile: () => ['the closing values differ from the holdings'] });
    assert.equal(r.reconciliation.reconciled, false);
    assert.deepEqual(r.reconciliation.reasons, ['the closing values differ from the holdings']);
    for (const x of [r.fund, r.bench, r.unassigned!.fund, ...r.tree.map((n) => n.fund)]) {
      assert.equal(x.gap, 'not-reconciled');
      assert.ok(x.xirr.kind === 'missing' && x.xirr.status === STATUS.INSUFFICIENT_EVIDENCE);
    }
    // D220 (review V-187 finding 6): the scope's own totals are blank; a holding keeps its one figure, as on every other screen
    const free = computeScopeReturns({ kind: 'family' }, IRR, HOLDINGS);
    assert.ok(r.contributions.rows.some((x) => x.label === 'Sample Bluechip Fund'));
    assert.deepEqual(r.contributions.rows, free.contributions.rows);
  });
  test('no IRR file: no-irr-file gaps; contributions on the base-file XIRR', () => {
    const r = computeScopeReturns({ kind: 'family' }, null, HOLDINGS);
    assert.deepEqual([r.fund.gap, r.bench.gap, r.tree.length, r.unassigned], ['no-irr-file', 'no-irr-file', 0, null]);
    assert.deepEqual(r.contributions.rows.map((x) => x.label), ['Sample Balanced Fund', 'Sample Bluechip Fund', 'Sample Gilt Fund', 'Sample Same Day Fund']);
  });
  test('the solver agrees the Midcap benchmark has no rate (so OD-4 applies)', () => {
    assert.ok('gap' in solveXirr([{ day: D0, amount: -1000 }, { day: D0, amount: 1000 }]));
  });
});

describe('financial review of 058a94c: a holding\'s own flows are family-wide (finding 1) and one benchmark key (finding 2)', () => {
  test('a holding of an instrument excluded for its benchmark keeps its transaction XIRR (30%, not its base 33%) and has flows', () => {
    const holdings = [...HOLDINGS, holding('hA4', cA, d1, 'Sample Midcap Fund', 1, 33)];
    const r = computeScopeReturns({ kind: 'family' }, IRR, holdings);
    assert.deepEqual(r.reconciliation.invalidBenchmark.map((x) => x.instrumentName), ['Sample Midcap Fund']);
    assert.ok(!r.tree.some((n) => n.label === 'Sample Midcap Fund'), 'still out of the aggregates');
    assert.ok(!r.reconciliation.holdingsWithoutFlows.includes('hA4' as HoldingId));
    const mid = r.contributions.rows.find((x) => x.label === 'Sample Midcap Fund')!;
    near(mid.xirr.kind === 'value' ? mid.xirr.v : null, 30);
  });
  test('advisor D1: B\'s Balanced (held under D1, flows with no distributor) takes its transaction 50%, not its base 40%', () => {
    const r = computeScopeReturns({ kind: 'advisor', distributorIds: [d1] }, IRR, HOLDINGS);
    assert.ok(!r.reconciliation.holdingsWithoutFlows.includes('hB1' as HoldingId));
    const bal = r.contributions.rows.find((x) => x.label === 'Sample Balanced Fund')!;
    near(bal.xirr.kind === 'value' ? bal.xirr.v : null, 50);
    assert.ok(!r.tree.some((n) => n.label === 'Sample Balanced Fund'), 'its flows are not D1\'s, so not in the advisor tree');
  });
  test('a benchmark row spelt in capitals joins the instrument at every level', () => {
    const bench = BENCH.map((t) => (t.instrumentName === 'Sample Bluechip Fund' ? { ...t, instrumentName: 'SAMPLE  BLUECHIP FUND' } : t));
    const r = computeScopeReturns({ kind: 'client', clientIds: [cA] }, { ...IRR, bench } as IrrFileImport, HOLDINGS);
    const node = r.tree.find((n) => n.level === 'instrument' && n.label === 'Sample Bluechip Fund')!;
    near(v(node.bench), 5);
    near(v(r.tree.find((n) => n.level === 'asset')!.bench), 5);
  });
});

describe('D9: the holdings join through engine/match (as the legacy irrKey), clients by id', () => {
  const H = [
    holding('m1', cA, d1, 'Sample Flexi Cap Fund - Regular Plan - Growth', 2, 11),
    holding('m2', cB, d1, 'Sample Flexi Cap Fund - Regular Plan - Growth', 1, 11),
    holding('m3', cA, d1, 'Sample Gilt Fund', 1, 7),
  ];
  const F = [tx('fund', cA, 'SAMPLE FLEXI CAP FUND REGULAR PLAN GROWTH', d1, 0, -1000), tx('fund', cA, 'SAMPLE FLEXI CAP FUND REGULAR PLAN GROWTH', d1, 365, 1100)];
  test('a differently written name joins (exact-name join does not); another client\'s holding never does', async () => {
    const { matcherJoin } = await import('../../../app/src/engine/returns/scope.ts');
    const j = matcherJoin(H, F);
    assert.deepEqual(j(cA, 'SAMPLE FLEXI CAP FUND REGULAR PLAN GROWTH'), ['m1']);
    assert.deepEqual(exactNameJoin(H)(cA, 'SAMPLE FLEXI CAP FUND REGULAR PLAN GROWTH'), []);
  });
  test('the scope uses it: m1 takes the transaction 10%, m3 has no flows; the instrument is not redeemed', () => {
    const r = computeScopeReturns({ kind: 'client', clientIds: [cA] }, { sourceId: SRC, fund: F, bench: [], hasDistributor: true } as unknown as IrrFileImport, H);
    const row = r.contributions.rows.find((x) => x.holdingIds.includes('m1' as HoldingId))!;
    near(row.xirr.kind === 'value' ? row.xirr.v : null, 10);
    assert.deepEqual(r.reconciliation.holdingsWithoutFlows, ['m3']);
    assert.deepEqual(r.reconciliation.redeemed, []);
  });
});

describe('Gate B of 1bbca77, B1: a figure and its benchmark cover the same money', () => {
  // ARC-03's probe: client A holds Sample Flexi Fund through D1 (-1,000 d0, +1,100 d365: 10%; benchmark mirror -1,000 d0,
  // +1,050 d365: 5%) and D2 (-1,000 d180, +1,200 d365; mirror -1,000 d180, +1,010 d365); plus Sample Bluechip Fund wholly
  // under D1 (10%, benchmark 5%).
  const FX = 'Sample Flexi Fund';
  const H = [holding('h1', cA, d1, FX, 1, 10), holding('h2', cA, d2, FX, 1, 20), holding('h3', cA, d1, 'Sample Bluechip Fund', 1, 12)];
  const fundRows = [tx('fund', cA, FX, d1, 0, -1000), tx('fund', cA, FX, d1, 365, 1100), tx('fund', cA, FX, d2, 180, -1000), tx('fund', cA, FX, d2, 365, 1200)];
  const blue = [tx('fund', cA, 'Sample Bluechip Fund', d1, 0, -1000), tx('fund', cA, 'Sample Bluechip Fund', d1, 365, 1100)];
  const blueBench = [tx('bench', cA, 'Sample Bluechip Fund', null, 0, -1000, 'Sample Index 1'), tx('bench', cA, 'Sample Bluechip Fund', null, 365, 1050, 'Sample Index 1')];
  const mirror = (dist: boolean): Transaction[] => [
    tx('bench', cA, FX, dist ? d1 : null, 0, -1000, 'Sample Index 2'), tx('bench', cA, FX, dist ? d1 : null, 365, 1050, 'Sample Index 2'),
    tx('bench', cA, FX, dist ? d2 : null, 180, -1000, 'Sample Index 2'), tx('bench', cA, FX, dist ? d2 : null, 365, 1010, 'Sample Index 2')];
  const irrOf = (fund: Transaction[], bench: Transaction[]): IrrFileImport => ({ sourceId: SRC, fund, bench, hasDistributor: true } as unknown as IrrFileImport);

  for (const dist of [true, false]) {
    test(`(a) advisor D1 with a split instrument, benchmark ${dist ? 'with' : 'without'} distributors: missing with the reason, never the whole position's benchmark`, () => {
      const r = computeScopeReturns({ kind: 'advisor', distributorIds: [d1] }, irrOf([...fundRows, ...blue], [...mirror(dist), ...blueBench]), H);
      assert.equal(r.reconciliation.reconciled, false);
      assert.equal(r.reconciliation.reasons.length, 1);
      assert.match(r.reconciliation.reasons[0]!, /^Sample Flexi Fund \(Sample Client A\): its flows are under more than one distributor/);
      for (const x of [r.fund, r.bench, ...r.tree.flatMap((n) => [n.fund, n.bench])]) {
        assert.equal(x.gap, 'not-reconciled');
        assert.ok(x.xirr.kind === 'missing' && x.xirr.status === STATUS.INSUFFICIENT_EVIDENCE);
      }
      assert.ok(!r.tree.some((n) => n.label === FX), 'the split instrument is not in the advisor\'s flows');
    });
  }
  test('(a) an instrument wholly under one distributor: its whole benchmark (5% over 2 flows) beside its fund (10% over 2)', () => {
    const r = computeScopeReturns({ kind: 'advisor', distributorIds: [d1] }, irrOf(blue, blueBench), H);
    assert.equal(r.reconciliation.reconciled, true);
    assert.deepEqual([r.fund.flows, r.bench.flows], [2, 2]);
    near(v(r.fund), 10);
    near(v(r.bench), 5);
  });
  test('(a) the family and client scopes take the split instrument whole: 4 fund flows against its 4 benchmark flows', () => {
    for (const s of [{ kind: 'family' as const }, { kind: 'client' as const, clientIds: [cA] }]) {
      const r = computeScopeReturns(s, irrOf(fundRows, mirror(false)), H);
      assert.equal(r.reconciliation.reconciled, true);
      const node = r.tree.find((n) => n.level === 'instrument')!;
      assert.deepEqual([r.fund.flows, r.bench.flows, node.fund.flows, node.bench.flows], [4, 4, 4, 4]);
      assert.ok(Math.abs(npvAt(v(r.bench)!, [[0, -1000], [365, 1050], [180, -1000], [365, 1010]])) < 1e-6 * 4060);
    }
  });
  test('(b) the closing value under D2 only: each advisor alone missing (no 131% against 6.68%); both together and the family 10%', () => {
    // D1 -1,000 d0; D2 -1,000 d0 and +2,200 d365: the position doubles 2,000 into 2,200, 10%.
    const f = [tx('fund', cA, FX, d1, 0, -1000), tx('fund', cA, FX, d2, 0, -1000), tx('fund', cA, FX, d2, 365, 2200)];
    for (const d of [d1, d2]) {
      const r = computeScopeReturns({ kind: 'advisor', distributorIds: [d] }, irrOf(f, mirror(false)), H);
      assert.deepEqual([r.reconciliation.reconciled, r.fund.gap, r.bench.gap], [false, 'not-reconciled', 'not-reconciled']);
    }
    near(v(computeScopeReturns({ kind: 'family' }, irrOf(f, mirror(false)), H).fund), 10);
    const both = computeScopeReturns({ kind: 'advisor', distributorIds: [d1, d2] }, irrOf(f, mirror(false)), H);
    assert.equal(both.reconciliation.reconciled, true, 'a scope holding every distributor of the instrument takes it whole');
    near(v(both.fund), 10);
    assert.equal(both.bench.flows, 4);
  });
  test('(c) the unassigned line is the same in every view; the invalid-benchmark instrument is out of it everywhere', () => {
    // Midcap (benchmark with no rate) moved to no distributor: out of the unassigned line in the family view and in both
    // advisor views alike (at 1bbca77 an advisor view, not knowing it invalid, counted it).
    const fund = FUND.map((t) => (t.instrumentName === 'Sample Midcap Fund' ? { ...t, distributorLabel: null, distributorId: null } : t));
    const irr = { ...IRR, fund } as IrrFileImport;
    const lines = [{ kind: 'family' as const }, { kind: 'advisor' as const, distributorIds: [d1] }, { kind: 'advisor' as const, distributorIds: [d2] }]
      .map((s) => computeScopeReturns(s, irr, HOLDINGS).unassigned!);
    assert.deepEqual(lines[1], lines[0]);
    assert.deepEqual(lines[2], lines[0]);
    assert.deepEqual([lines[0]!.flows, lines[0]!.instruments], [2, 1]);
    near(v(lines[0]!.fund), 50);
  });
  test('(c) a split instrument with rows under no distributor: the unassigned XIRRs missing with the reason; counts kept', () => {
    const f = [tx('fund', cA, FX, d1, 0, -1000), tx('fund', cA, FX, d1, 365, 1100), tx('fund', cA, FX, null, 180, -1000), tx('fund', cA, FX, null, 365, 1200)];
    const u = computeScopeReturns({ kind: 'family' }, irrOf(f, mirror(false)), H).unassigned!;
    assert.deepEqual([u.flows, u.instruments, u.fund.gap, u.bench.gap], [2, 1, 'not-reconciled', 'not-reconciled']);
    assert.ok(u.fund.xirr.kind === 'missing' && /with and without a distributor/.test(u.fund.xirr.reason));
    near(u.sharePct.kind === 'value' ? u.sharePct.v : null, 50);
  });
  test('(d) an instrument spelt two ways in the fund sheet is one node with one benchmark and its holding once', () => {
    // "SAMPLE FLEXI FUND" -1,000 d0, +1,200 d365 and "Sample Flexi Fund" -1,000 d0, +1,100 d365: one node, 4 flows,
    // 2,000 into 2,300, 15%; the benchmark's 4 flows once, 2,000 into 2,060, 3%.
    const f = [tx('fund', cA, 'SAMPLE FLEXI FUND', d1, 0, -1000), tx('fund', cA, 'SAMPLE FLEXI FUND', d1, 365, 1200),
      tx('fund', cA, FX, d1, 0, -1000), tx('fund', cA, FX, d1, 365, 1100)];
    const b = [tx('bench', cA, FX, null, 0, -1000), tx('bench', cA, FX, null, 365, 1050), tx('bench', cA, FX, null, 0, -1000), tx('bench', cA, FX, null, 365, 1010)];
    const r = computeScopeReturns({ kind: 'client', clientIds: [cA] }, irrOf(f, b), [H[0]!]);
    const nodes = r.tree.filter((n) => n.level === 'instrument');
    assert.equal(nodes.length, 1);
    assert.equal(nodes[0]!.label, 'SAMPLE FLEXI FUND', 'shown as first spelt');
    assert.deepEqual([nodes[0]!.fund.flows, nodes[0]!.bench.flows, nodes[0]!.holdingIds], [4, 4, ['h1']]);
    near(v(nodes[0]!.fund), 15);
    near(v(nodes[0]!.bench), 3);
  });
});

describe('the 90% cover rule on a scope (CR-0036)', () => {
  // family: 5.0 of 6.5 Crore have flows with a rate (76.9%; Same Day's flows give none), 3 of 6.5 benchmark flows; client B: all
  test('under 90% the total has no XIRR, with its reason; at or above, the pooled figure', () => {
    const fam = scopeReturns({ kind: 'family' }, IRR, HOLDINGS);
    assert.deepEqual([v(fam.fund), fam.fund.gap, v(fam.bench), fam.bench.gap], [null, 'under-coverage', null, 'under-coverage']);
    assert.ok(fam.fund.xirr.kind === 'missing' && /76%/.test(fam.fund.xirr.reason) && /under 90%/.test(fam.fund.xirr.reason), JSON.stringify(fam.fund.xirr));
    near(v(fam.tree.find((n) => n.level === 'instrument' && n.label === 'Sample Bluechip Fund')!.fund), 10);
    near(v(scopeReturns({ kind: 'client', clientIds: [cB] }, IRR, HOLDINGS).fund), 50);
    const small = HOLDINGS.map((h) => (h.id === 'hA2' || h.id === 'hA3' ? { ...h, cmv: present(0.2, 'cr', P) } : h)); // 5.0 of 5.4: 92.6%
    const pooled = computeScopeReturns({ kind: 'family' }, IRR, small);
    near(v(scopeReturns({ kind: 'family' }, IRR, small).fund), v(pooled.fund)!);
  });
});
