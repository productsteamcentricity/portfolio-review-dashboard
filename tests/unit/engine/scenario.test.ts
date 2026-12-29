// covers: U-35 BR-16.3
// The manual rebalancing plan (model/scenario.ts) and the engine that applies it (engine/scenario.ts), against the
// ticket's hand-worked examples E1 to E8 as the ticket check TC-15 corrected them, every figure in paise worked out by
// hand (1 Crore = 1,000,000,000 paise), never from the code under test. Synthetic family and fund names only.
// Choices marked "Moderator" are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can
// overturn them), not the owner's rulings: D68 (paise, basis points, largest remainder, one refused row refuses the
// plan), M2, M3, M8, M11, D70, D71, D74, D75 as D467 revises it (CR-0070: the percent of a Top-Up or a New Addition is of
// the portfolio; the owner, 30 Dec 2026: "I can either enter percentage or amount").

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { Destination, FundChoice, Quantity, ScenarioOutcome, ScenarioPlan, ScenarioRow, ScenarioRowId } from '../../../app/src/model/scenario.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import {
  amountOf, applyScenario, croreOfPaise, destinationAmounts, NOT_CLASSIFIED, NOT_COMPUTED, NOT_COMPUTED_REDEEMED, paiseOfCrore, pctOf, portfolioPaise, REASON,
  splitByWeights,
} from '../../../app/src/engine/scenario.ts';
import { present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { computeTotals } from '../../../app/src/engine/aggregate/totals.ts';
import { computeAssetAllocation } from '../../../app/src/engine/aggregate/allocation.ts';
import { computeHoldingsSheets } from '../../../app/src/engine/aggregate/holdings-sheet.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';

// ---------- the synthetic family ----------
const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const A = 'cl_a' as ClientId;
const B = 'cl_b' as ClientId;
const C = 'cl_c' as ClientId;
const CLIENTS = [{ id: A }, { id: B }];
const hid = (s: string): HoldingId => s as HoldingId;
const rid = (s: string): ScenarioRowId => s as ScenarioRowId;
function mk(id: string, name: string, client: ClientId, cr: number, asset: Holding['assetClass'] = 'Equity', over: Partial<Holding> = {}): Holding {
  return {
    id: hid(id), sourceId: SRC, rows: [], instrumentName: name,
    instrument: { productClass: 'MF', vendorKey: name, nameKey: name.toLowerCase(), resolution: { method: 'vendor-key', confidence: 'exact' } },
    clientLabel: `Sample Client ${client.slice(3).toUpperCase()}`, clientId: client, distributorLabel: 'North',
    distributorId: 'di_north' as Holding['distributorId'], accountId: `ac_${client}` as Holding['accountId'],
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: 'Sample Category',
    assetLabel: asset, assetClass: asset, amcLabel: 'Sample AMC', liquidity: 'T+3', folios: ['F-1'], folioIds: [],
    purchaseDate: present(20000, 'date', P), units: present(100, 'units', P), invested: present(cr * 0.8, 'cr', P),
    cmv: present(cr, 'cr', P), fileGain: present(cr * 0.2, 'cr', P), xirr: present(10, 'pct', P), bmXirr: present(9, 'pct', P),
    holdingDays: present(400, 'days', P), mergeGaps: [], inclusion: { status: 'included' }, ...over,
  };
}
const h1 = mk('h1', 'Alpha Flexi Cap Fund', A, 4);
const h2 = mk('h2', 'Alpha Flexi Cap Fund', B, 1);
const h3 = mk('h3', 'Bravo Corporate Bond Fund', A, 3, 'Debt');
const h4 = mk('h4', 'Charlie Large Cap Fund', B, 2);
const FAMILY = [h1, h2, h3, h4];
const CR = 1_000_000_000;

const amt = (paise: number): Quantity => ({ basis: 'amount', paise });
const pct = (bp: number): Quantity => ({ basis: 'pct', bp });
const exit = (id: string, ids: string[], client: ClientId | 'combined', destinations: Destination[] = []): ScenarioRow =>
  ({ id: rid(id), action: 'Exit', holdingIds: ids.map(hid), client, destinations, rationale: '' });
const partial = (id: string, ids: string[], client: ClientId | 'combined', redeem: Quantity, destinations: Destination[] = []): ScenarioRow =>
  ({ id: rid(id), action: 'Partial Rebalance', holdingIds: ids.map(hid), client, redeem, destinations, rationale: '' });
const topUp = (id: string, ids: string[], client: ClientId | 'combined', add: Quantity): ScenarioRow =>
  ({ id: rid(id), action: 'Top-Up', holdingIds: ids.map(hid), client, add, rationale: '' });
const retain = (id: string, ids: string[], client: ClientId | 'combined'): ScenarioRow =>
  ({ id: rid(id), action: 'Retain', holdingIds: ids.map(hid), client, rationale: '' });
const newAdd = (id: string, fund: FundChoice, client: ClientId, add: number | Quantity): ScenarioRow =>
  ({ id: rid(id), action: 'New Addition', fund, client, add: typeof add === 'number' ? amt(add) : add, rationale: '' });
const typed = (name: string): FundChoice => ({ kind: 'typed', name });
const held = (...ids: string[]): FundChoice => ({ kind: 'held', holdingIds: ids.map(hid) });
const listed = (key: string, assetClass: Holding['assetClass'] = 'Hybrid', product: string | null = 'Mutual Funds'): FundChoice =>
  ({ kind: 'listed', list: 'MF_PERF', key, name: key, productClass: 'MF', assetClass, product, category: null });
const plan = (rows: ScenarioRow[], keepUnallocatedAsCash = false): ScenarioPlan => ({ rows, keepUnallocatedAsCash });

type Applied = Extract<ScenarioOutcome, { kind: 'applied' }>;
function applied(o: ScenarioOutcome): Applied {
  assert.equal(o.kind, 'applied', o.kind === 'refused' ? JSON.stringify(o.refusals) : '');
  return o as Applied;
}
const paiseOf = (h: Holding): number => {
  assert.equal(h.cmv.kind, 'value');
  return paiseOfCrore((h.cmv as { v: number }).v);
};
const byIdIn = (list: readonly Holding[], id: string): Holding | undefined => list.find((h) => h.id === id);
const net = (o: Applied, c: ClientId) => o.byClient.find((x) => x.clientId === c)!;

// ---------- money helpers ----------
describe('money helpers', () => {
  test('paiseOfCrore and croreOfPaise; 1 Cr = 1,000,000,000 paise; sub-paisa digits round', () => {
    assert.equal(paiseOfCrore(4), 4_000_000_000);
    assert.equal(paiseOfCrore(0.75), 750_000_000);
    assert.equal(paiseOfCrore(1.2345678904), 1_234_567_890);
    assert.equal(paiseOfCrore(1.2345678906), 1_234_567_891);
    assert.equal(croreOfPaise(2_250_000_000), 2.25);
  });
  test('amountOf: a percent of the base rounded half up in BigInt (E3)', () => {
    assert.equal(amountOf(pct(3333), 2_000_000_000), 666_600_000);
    assert.equal(amountOf(pct(3333), 10_000_100), 3_333_033); // 3,333,033.33
    assert.equal(amountOf(pct(5000), 10_000_100), 5_000_050);
    assert.equal(amountOf(pct(5000), 1), 1); // 0.5 rounds up
    assert.equal(amountOf(pct(10000), 1e13), 1e13); // 1e13 x 1e4 passes 2^53
    assert.equal(amountOf(pct(3333), 1e13 + 1), 3_333_000_000_000); // 3,333,000,000,000.3333
    assert.equal(amountOf(amt(750_000_000), 3_000_000_000), 750_000_000);
  });
  test('pctOf: display percent, two decimals; missing when the base is 0; amount and percent round-trip (U-35)', () => {
    const v = pctOf(750_000_000, 3_000_000_000);
    assert.equal(v.kind === 'value' ? v.v : null, 25);
    const z = pctOf(1, 0);
    assert.equal(z.kind, 'missing');
    assert.equal(z.kind === 'missing' ? z.status : null, STATUS.NOT_APPLICABLE);
    const r = pctOf(amountOf(pct(3333), 2_000_000_000), 2_000_000_000);
    assert.equal(r.kind === 'value' ? r.v : null, 33.33);
  });
  test('splitByWeights: largest remainder, ties to the earlier, exact sum', () => {
    assert.deepEqual(splitByWeights(1, [4 * CR, 1 * CR]), [1, 0]); // E4
    assert.deepEqual(splitByWeights(100, [3333, 3333, 3334]), [33, 33, 34]);
    assert.deepEqual(splitByWeights(2, [3333, 3333, 3333]), [1, 1, 0]);
    assert.deepEqual(splitByWeights(2_500_000_000, [4 * CR, 1 * CR]), [2_000_000_000, 500_000_000]);
    assert.deepEqual(splitByWeights(0, [0, 0]), [0, 0]);
    assert.throws(() => splitByWeights(1, [0, 0]), RangeError);
    assert.deepEqual(splitByWeights(1e13, [1e13, 2e13, 7e13]), [1e12, 2e12, 7e12]); // products about 1e26
    assert.deepEqual(splitByWeights(1e13 + 1, [1e13, 1e13, 1e13]), [3_333_333_333_334, 3_333_333_333_334, 3_333_333_333_333]);
  });
  test('destinationAmounts, amendment A1: the percent shares round as one total, then split (3 x 33.33 % of 2 paise; 33/33/34)', () => {
    const d = (bp: number): Destination => ({ fund: typed('X'), share: pct(bp) });
    assert.deepEqual(destinationAmounts([d(3333), d(3333), d(3333)], 2), [1, 1, 0]); // per-part rounding would give 1+1+1 = 3
    assert.deepEqual(destinationAmounts([d(3333), d(3333), d(3334)], 100), [33, 33, 34]);
    assert.deepEqual(destinationAmounts([{ fund: typed('X'), share: amt(40) }, d(5000)], 100), [40, 50]); // mixed: converted, then summed
  });
});

// ---------- the hand examples ----------
describe('hand examples E1 to E8 (h1 Alpha A 4.00, h2 Alpha B 1.00, h3 Bravo A 3.00, h4 Charlie B 2.00; 10.00)', () => {
  test('E1 full exit of h4: released 2.00, unallocated +2.00, h4 leaves, B 3.00 -> 1.00, untouched holdings are the same objects', () => {
    const o = applied(applyScenario(plan([exit('r1', ['h4'], B)]), FAMILY, CLIENTS));
    assert.deepEqual(o.totals, {
      portfolio: 10 * CR, portfolioAfter: 8 * CR, released: 2 * CR, deployed: 0, unallocated: 2 * CR, keptAsCash: 0, freshMoney: 0, rowsMovingMoney: 1,
    });
    assert.deepEqual(o.after.map((h) => h.id), ['h1', 'h2', 'h3']);
    assert.ok(o.after[0] === h1 && o.after[1] === h2 && o.after[2] === h3);
    assert.deepEqual(o.changes, [{ holdingId: 'h4', before: 2 * CR, after: 0, rowIds: ['r1'] }]);
    assert.deepEqual(net(o, B), { clientId: B, before: 3 * CR, after: 1 * CR, released: 2 * CR, received: 0 });
    assert.deepEqual(net(o, A), { clientId: A, before: 7 * CR, after: 7 * CR, released: 0, received: 0 });
  });
  test('E2 partial by amount 0.75 of h3: h3 2.25, 25.00 %, unallocated +0.75; invested not computed after a redemption (D71)', () => {
    const o = applied(applyScenario(plan([partial('r1', ['h3'], A, amt(750_000_000))]), FAMILY, CLIENTS));
    const a3 = byIdIn(o.after, 'h3')!;
    assert.equal(paiseOf(a3), 2_250_000_000);
    assert.equal(o.totals.released, 750_000_000);
    assert.equal(o.totals.unallocated, 750_000_000);
    const p = pctOf(o.totals.released, 3 * CR);
    assert.equal(p.kind === 'value' ? p.v : null, 25);
    assert.equal(a3.invested.kind, 'missing');
    assert.equal(a3.invested.kind === 'missing' ? a3.invested.reason : '', 'not computed: the cost of the units redeemed is not known');
    assert.equal(NOT_COMPUTED_REDEEMED, 'not computed: the cost of the units redeemed is not known');
    assert.equal(a3.units.kind === 'missing' ? a3.units.reason : '', NOT_COMPUTED); // the general words stay for the other figures
    assert.equal(a3.invested.kind === 'missing' ? a3.invested.status : '', STATUS.NOT_APPLICABLE);
    assert.equal(a3.units.kind, 'missing');
    assert.equal(a3.distributorId, h3.distributorId); // a changed holding keeps its own distributor
    assert.notEqual(a3, h3);
  });
  test('E3 partial by percent 33.33 % of h4: 666,600,000 paise released; h4 1,333,400,000', () => {
    const o = applied(applyScenario(plan([partial('r1', ['h4'], B, pct(3333))]), FAMILY, CLIENTS));
    assert.equal(o.totals.released, 666_600_000);
    assert.equal(paiseOf(byIdIn(o.after, 'h4')!), 1_333_400_000);
  });
  test('E4 one fund, two members: combined 50 % splits 4:1; one member exits; both rows refused; 1 paisa to h1', () => {
    const c = applied(applyScenario(plan([partial('r1', ['h1', 'h2'], 'combined', pct(5000))]), FAMILY, CLIENTS));
    assert.equal(c.totals.released, 2_500_000_000);
    assert.equal(paiseOf(byIdIn(c.after, 'h1')!), 2_000_000_000);
    assert.equal(paiseOf(byIdIn(c.after, 'h2')!), 500_000_000);
    assert.deepEqual(net(c, A).released, 2_000_000_000);
    assert.deepEqual(net(c, B).released, 500_000_000);
    const one = applied(applyScenario(plan([exit('r1', ['h2'], B)]), FAMILY, CLIENTS));
    assert.equal(one.totals.released, 1 * CR);
    assert.equal(byIdIn(one.after, 'h2'), undefined);
    assert.ok(byIdIn(one.after, 'h1') === h1);
    const both = applyScenario(plan([partial('r1', ['h1', 'h2'], 'combined', pct(5000)), exit('r2', ['h2'], B)]), FAMILY, CLIENTS);
    assert.deepEqual(both, { kind: 'refused', refusals: [{ rowId: 'r2', row: 2, reason: 'the holding is already in the plan in row 1' }] });
    const paisa = applied(applyScenario(plan([partial('r1', ['h1', 'h2'], 'combined', amt(1))]), FAMILY, CLIENTS));
    assert.deepEqual(paisa.changes, [{ holdingId: 'h1', before: 4 * CR, after: 4 * CR - 1, rowIds: ['r1'] }]);
  });
  test('E5 two destinations: exit h4 -> 60 % Delta (listed, Hybrid) and 40 % Bravo (held by A only): B gets 1.20 and 0.80 new holdings', () => {
    const p = plan([exit('r1', ['h4'], B, [
      { fund: listed('Delta Balanced Advantage Fund'), share: pct(6000) },
      { fund: held('h3'), share: pct(4000) },
    ])]);
    const o = applied(applyScenario(p, FAMILY, CLIENTS));
    assert.equal(o.totals.deployed, 2 * CR);
    assert.equal(o.totals.unallocated, 0);
    assert.equal(o.totals.portfolioAfter, 10 * CR);
    assert.deepEqual(net(o, A), { clientId: A, before: 7 * CR, after: 7 * CR, released: 0, received: 0 });
    assert.deepEqual(net(o, B), { clientId: B, before: 3 * CR, after: 3 * CR, released: 2 * CR, received: 2 * CR });
    assert.deepEqual(o.after.slice(0, 3), [h1, h2, h3]);
    assert.ok(o.after[2] === h3); // A's Bravo stays 3.00, the same object
    const [delta, bravo] = o.after.slice(3);
    assert.ok(delta && bravo);
    assert.match(delta.id, /^hp_[0-9a-f]{12}$/);
    assert.equal(paiseOf(delta), 1_200_000_000);
    assert.equal(paiseOf(bravo), 800_000_000);
    for (const n of [delta, bravo]) {
      assert.equal(n.clientId, B);
      assert.equal(n.clientLabel, 'Sample Client B');
      assert.equal(n.distributorId, null); // M8
      assert.equal(n.distributorLabel, null);
      assert.equal(n.accountId, h4.accountId); // the funding holding's account with that client
      assert.deepEqual([n.rows, n.folios, n.folioIds, n.mergeGaps], [[], [], [], []]);
      assert.deepEqual(n.inclusion, { status: 'included' });
      assert.equal(n.units.kind, 'missing');
      assert.equal(n.xirr.kind === 'missing' ? n.xirr.reason : '', NOT_COMPUTED);
    }
    assert.equal(delta.invested.kind === 'value' ? delta.invested.v : null, 1.2); // D71: the amount added
    assert.deepEqual(delta.instrument, { productClass: 'MF', vendorKey: 'Delta Balanced Advantage Fund', nameKey: 'delta balanced advantage fund', resolution: { method: 'vendor-key', confidence: 'exact' } });
    assert.equal(delta.assetClass, 'Hybrid');
    assert.equal(delta.product, 'Mutual Funds');
    // D75 / A2: a new holding of a fund another member holds takes that fund's classification, never its distributor or folios
    assert.equal(bravo.instrumentName, h3.instrumentName);
    assert.equal(bravo.instrument, h3.instrument);
    assert.deepEqual([bravo.assetClass, bravo.assetLabel, bravo.product, bravo.productLabel, bravo.categoryLabel, bravo.amcLabel, bravo.liquidity],
      [h3.assetClass, h3.assetLabel, h3.product, h3.productLabel, h3.categoryLabel, h3.amcLabel, h3.liquidity]);
    assert.notEqual(bravo.id, h3.id);
    assert.deepEqual(o.changes.map((c) => [c.holdingId === delta.id || c.holdingId === bravo.id ? 'new' : c.holdingId, c.before, c.after]),
      [['h4', 2 * CR, 0], ['new', 0, 1_200_000_000], ['new', 0, 800_000_000]]);
    // ids deterministic
    const again = applied(applyScenario(p, FAMILY, CLIENTS));
    assert.deepEqual(again.after.map((h) => h.id), o.after.map((h) => h.id));
    assert.deepEqual(again, o);
  });
  test('E5 three-way: a release of 100 paise at 3333/3333/3334 bp gives 33, 33, 34; A1: 3 x 3333 bp of 2 paise gives 1, 1, 0', () => {
    const tiny = mk('t1', 'Tiny Fund', A, 100 / CR);
    const three = applied(applyScenario(plan([exit('r1', ['t1'], A, [3333, 3333, 3334].map((bp, i) => ({ fund: typed(`Fund ${i}`), share: pct(bp) })))]), [tiny], [{ id: A }]));
    assert.deepEqual(three.after.map(paiseOf), [33, 33, 34]);
    assert.equal(three.totals.unallocated, 0);
    const two = mk('t2', 'Two Paise Fund', A, 2 / CR);
    const a1 = applied(applyScenario(plan([exit('r1', ['t2'], A, [0, 1, 2].map((i) => ({ fund: typed(`Fund ${i}`), share: pct(3333) })))]), [two], [{ id: A }]));
    assert.deepEqual(a1.after.map(paiseOf), [1, 1]); // the third part is 0: no holding is created for it
    assert.equal(a1.totals.deployed, 2);
    assert.equal(a1.totals.unallocated, 0);
  });
  test('E6 new addition: E2 plus "Echo Gilt Fund" (typed) 0.50 for A: deployed 0.50, unallocated +0.25; instrument and asset class null', () => {
    const o = applied(applyScenario(plan([partial('r1', ['h3'], A, amt(750_000_000)), newAdd('r2', typed('Echo Gilt Fund'), A, 500_000_000)]), FAMILY, CLIENTS));
    assert.equal(o.totals.deployed, 500_000_000);
    assert.equal(o.totals.unallocated, 250_000_000);
    const n = o.after[4]!;
    assert.equal(o.after.length, 5);
    assert.deepEqual([n.instrumentName, n.instrument, n.assetClass, n.clientId, paiseOf(n)], ['Echo Gilt Fund', null, null, A, 500_000_000]);
    assert.equal(n.product, NOT_CLASSIFIED); // D73: never "Mutual Funds" by guess
    assert.equal(n.productDefaulted, false);
    assert.equal(n.invested.kind === 'value' ? n.invested.v : null, 0.5);
    assert.equal(n.accountId.startsWith('ap_'), true);
    assert.deepEqual(net(o, A), { clientId: A, before: 7 * CR, after: 6_750_000_000, released: 750_000_000, received: 500_000_000 });
  });
  test('E7 money left unallocated: E1 +2.00 and E6 +0.25; the cash tick keeps it as cash, no cash holding (D70)', () => {
    const e1 = applied(applyScenario(plan([exit('r1', ['h4'], B)], true), FAMILY, CLIENTS));
    assert.equal(e1.totals.unallocated, 2 * CR);
    assert.equal(e1.totals.keptAsCash, 2 * CR);
    assert.equal(e1.after.length, 3);
    assert.equal(e1.totals.portfolioAfter, 8 * CR);
    const e6 = applied(applyScenario(plan([partial('r1', ['h3'], A, amt(750_000_000)), newAdd('r2', typed('Echo Gilt Fund'), A, 500_000_000)]), FAMILY, CLIENTS));
    assert.equal(e6.totals.unallocated, 250_000_000);
    assert.equal(e6.totals.keptAsCash, 0); // tick off
  });
  test('E8 more invested than released: E2 plus Top-Up h1 1.00: unallocated -0.25, h1 5.00, total 10.25, APPLIED; combined top-up 0.80 / 0.20', () => {
    const o = applied(applyScenario(plan([partial('r1', ['h3'], A, amt(750_000_000)), topUp('r2', ['h1'], A, amt(1 * CR))]), FAMILY, CLIENTS));
    assert.deepEqual([o.totals.released, o.totals.deployed, o.totals.unallocated, o.totals.freshMoney, o.totals.portfolioAfter],
      [750_000_000, 1 * CR, -250_000_000, 250_000_000, 10_250_000_000]);
    const a1 = byIdIn(o.after, 'h1')!;
    assert.equal(paiseOf(a1), 5 * CR);
    assert.equal(paiseOf(byIdIn(o.after, 'h3')!), 2_250_000_000);
    assert.equal(a1.invested.kind === 'value' ? Math.round(a1.invested.v * CR) : null, 4_200_000_000); // D71: 3.20 + 1.00
    assert.equal(a1.purchaseDate, h1.purchaseDate);
    assert.equal(o.after.reduce((s, h) => s + paiseOf(h), 0), 10_250_000_000);
    const c = applied(applyScenario(plan([topUp('r1', ['h1', 'h2'], 'combined', amt(1 * CR))]), FAMILY, CLIENTS));
    assert.equal(paiseOf(byIdIn(c.after, 'h1')!), 4_800_000_000);
    assert.equal(paiseOf(byIdIn(c.after, 'h2')!), 1_200_000_000);
    assert.equal(c.totals.released, 0); // M2: a top-up releases nothing
  });
  test('not refused: an empty plan; a zero amount moves no money; Partial at 100 % leaves the list (M11); Retain moves nothing', () => {
    const e = applied(applyScenario(plan([]), FAMILY, CLIENTS));
    assert.deepEqual(e.after, FAMILY);
    assert.ok(e.after.every((h, i) => h === FAMILY[i]));
    assert.equal(e.totals.rowsMovingMoney, 0);
    const z = applied(applyScenario(plan([partial('r1', ['h3'], A, amt(0)), retain('r4', ['h4'], B)]), FAMILY, CLIENTS));
    assert.equal(z.totals.rowsMovingMoney, 0);
    assert.deepEqual(z.changes, []);
    assert.ok(z.after.every((h, i) => h === FAMILY[i]));
    const full = applied(applyScenario(plan([partial('r1', ['h3'], A, pct(10000))]), FAMILY, CLIENTS));
    assert.equal(byIdIn(full.after, 'h3'), undefined);
    assert.deepEqual(full.changes, [{ holdingId: 'h3', before: 3 * CR, after: 0, rowIds: ['r1'] }]);
  });
  test('money moving between clients (M6): A exits h3 into a new fund for B is not possible by row, but a combined exit attributes to funders', () => {
    const o = applied(applyScenario(plan([exit('r1', ['h1', 'h2'], 'combined', [{ fund: typed('Foxtrot Fund'), share: pct(10000) }])]), FAMILY, CLIENTS));
    const added = o.after.slice(2);
    assert.deepEqual(added.map((h) => [h.clientId, paiseOf(h)]), [[A, 4 * CR], [B, 1 * CR]]); // funding clients, in the release's proportions
  });
  test('the after-list order: kept holdings in input order, then added ones in plan order', () => {
    const o = applied(applyScenario(plan([newAdd('r1', typed('Golf Fund'), B, 10), exit('r2', ['h1'], A, [{ fund: typed('Hotel Fund'), share: amt(5) }])]), FAMILY, CLIENTS));
    assert.deepEqual(o.after.map((h) => h.instrumentName), ['Alpha Flexi Cap Fund', 'Bravo Corporate Bond Fund', 'Charlie Large Cap Fund', 'Golf Fund', 'Hotel Fund']);
  });
  test('money into a held fund the funding client already holds goes into that holding (a receipt counts like a top-up for invested, D71)', () => {
    const o = applied(applyScenario(plan([exit('r1', ['h4'], B, [{ fund: held('h1', 'h2'), share: pct(10000) }])]), FAMILY, CLIENTS));
    assert.equal(paiseOf(byIdIn(o.after, 'h2')!), 3 * CR);
    assert.ok(byIdIn(o.after, 'h1') === h1); // A's holding of the fund receives nothing (funding clients only)
    assert.equal(o.after.length, 3);
  });
});

// ---------- the refusal table ----------
describe('refusals: every invalid row refused with its reason in words; ONE refused row refuses the whole plan (D68)', () => {
  const excluded = mk('hx', 'Kilo Fund', A, 0, 'Equity', { cmv: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'blank' }, inclusion: { status: 'excluded', reasons: ['no-market-value'] } });
  const FX = [...FAMILY, excluded, mk('t0', 'Tiny Zero Fund', A, 10 / CR)]; // t0: 10 paise, 0.01 % of it rounds to 0
  const cases: [string, ScenarioRow[], string][] = [
    ['holding gone', [exit('r1', ['nope'], A)], 'the holding is no longer in this review'],
    ['excluded, redeemed', [exit('r1', ['hx'], A)], 'the holding has no market value, so nothing can be redeemed from it'],
    ['excluded, topped up', [topUp('r1', ['hx'], A, amt(1))], REASON.noValueAdd],
    ['another client', [exit('r1', ['h2'], A)], "the holding is not this client's"],
    ['redemption above the holding', [partial('r1', ['h3'], A, amt(3 * CR + 1))], 'the redemption is larger than the holding'],
    ['redemption below zero', [partial('r1', ['h3'], A, amt(-1))], 'a redemption is zero or more and at most the whole holding'],
    ['percent above 10000 bp', [partial('r1', ['h3'], A, pct(10001))], 'a redemption is zero or more and at most the whole holding'],
    ['fractional paise', [partial('r1', ['h3'], A, amt(1.5))], 'amounts are in whole paise and percents to at most two decimals'],
    ['fractional basis points', [topUp('r1', ['h3'], A, pct(33.3))], 'amounts are in whole paise and percents to at most two decimals'],
    ['not finite', [newAdd('r1', typed('X'), A, Number.NaN)], 'amounts are in whole paise and percents to at most two decimals'],
    ['two Exit/Partial rows', [exit('r1', ['h3'], A), partial('r2', ['h3'], A, amt(1))], 'the holding is already in the plan in row 1'],
    ['topped up while redeemed', [topUp('r1', ['h3'], A, amt(1)), exit('r2', ['h3'], A)], 'the holding is already in the plan in row 1'],
    ['redeemed then topped up', [exit('r1', ['h3'], A), topUp('r2', ['h3'], A, amt(1))], 'the holding is already in the plan in row 1'],
    ['proposed funds above 10000 bp', [exit('r1', ['h4'], B, [{ fund: typed('X'), share: pct(6000) }, { fund: typed('Y'), share: pct(4001) }])], 'the proposed funds take more than this row releases'],
    ['proposed amounts above the release', [partial('r1', ['h4'], B, amt(100), [{ fund: typed('X'), share: amt(101) }])], 'the proposed funds take more than this row releases'],
    ['mixed shares above the release', [partial('r1', ['h4'], B, amt(100), [{ fund: typed('X'), share: amt(60) }, { fund: typed('Y'), share: pct(5000) }])], 'the proposed funds take more than this row releases'],
    ['into the fund it leaves (held)', [exit('r1', ['h1', 'h2'], 'combined', [{ fund: held('h1'), share: pct(100) }])], 'money cannot go into the fund it leaves'],
    ['into the fund it leaves (listed key)', [exit('r1', ['h4'], B, [{ fund: listed('Charlie Large Cap Fund'), share: pct(100) }])], 'money cannot go into the fund it leaves'],
    ['A3: money into a holding another row redeems', [exit('r1', ['h4'], B, [{ fund: held('h1', 'h2'), share: pct(100) }]), partial('r2', ['h2'], B, amt(1))], 'the holding is already in the plan in row 2'],
    ['new addition: client not in review', [newAdd('r1', typed('X'), C, 1)], 'the client is not in this review'],
    ['new addition: empty name', [newAdd('r1', typed('  '), A, 1)], 'name the fund'],
    ['new addition: held fund this client holds', [newAdd('r1', held('h1', 'h2'), B, 1)], 'this client already holds the fund: use Top-Up'],
    ['new addition: listed fund this client holds', [newAdd('r1', listed('Bravo Corporate Bond Fund'), A, 1)], 'this client already holds the fund: use Top-Up'],
    ['top-up below zero', [topUp('r1', ['h1'], A, amt(-1))], 'an addition must be above zero'],
    ['new addition below zero', [newAdd('r1', typed('X'), A, -1)], 'an addition must be above zero'],
    ['top-up of zero (amount)', [topUp('r1', ['h1'], A, amt(0))], 'an addition must be above zero'],
    ['top-up of zero (percent)', [topUp('r1', ['h1'], A, pct(0))], 'an addition must be above zero'],
    ['top-up below zero (percent)', [topUp('r1', ['h1'], A, pct(-1))], 'an addition must be above zero'],
    ['new addition of zero', [newAdd('r1', typed('X'), A, 0)], 'an addition must be above zero'],
    ['unknown action', [{ id: rid('r1'), action: 'Sell', holdingIds: [hid('h1')], client: A, rationale: '' } as unknown as ScenarioRow], "the row's action is not recognised"],
    ['two rows share one id', [retain('r1', ['h1'], A), retain('r1', ['h3'], A)], 'two rows share one id'],
    ['no holding named', [exit('r1', [], A)], REASON.noHolding],
    ['share below zero', [exit('r1', ['h4'], B, [{ fund: typed('X'), share: amt(-1) }])], REASON.shareBelowZero],
    ['destination name empty', [exit('r1', ['h4'], B, [{ fund: typed(''), share: amt(1) }])], 'name the fund'],
    ['destination held fund gone', [exit('r1', ['h4'], B, [{ fund: held('nope'), share: amt(1) }])], 'the holding is no longer in this review'],
  ];
  for (const [what, rows, reason] of cases) {
    test(`${what}: "${reason}"`, () => {
      const o = applyScenario(plan(rows), FX, CLIENTS);
      assert.equal(o.kind, 'refused');
      const r = o.kind === 'refused' ? o.refusals : [];
      assert.equal(r.length, 1);
      assert.equal(r[0]!.reason, reason);
      assert.equal(r[0]!.row, what.startsWith('A3') ? 1 : rows.length);
    });
  }
  test('the redemption above the holding carries both amounts', () => {
    const o = applyScenario(plan([partial('r1', ['h3'], A, amt(3 * CR + 1))]), FAMILY, CLIENTS);
    assert.deepEqual(o, { kind: 'refused', refusals: [{ rowId: 'r1', row: 1, reason: 'the redemption is larger than the holding', amounts: { requested: 3 * CR + 1, available: 3 * CR } }] });
  });
  test('every refused row is listed, in plan order, and there is no after-list; a valid row does not rescue the plan', () => {
    const o = applyScenario(plan([exit('r1', ['nope'], A), exit('r2', ['h4'], B), newAdd('r3', typed(''), A, 1), topUp('r4', ['h1'], A, amt(-5))]), FAMILY, CLIENTS);
    assert.deepEqual(o, { kind: 'refused', refusals: [
      { rowId: 'r1', row: 1, reason: 'the holding is no longer in this review' },
      { rowId: 'r3', row: 3, reason: 'name the fund' },
      { rowId: 'r4', row: 4, reason: 'an addition must be above zero' },
    ] });
    assert.equal('after' in o, false);
  });
});

// ---------- CR-0070: an amount or a percent, for every action (D467) ----------
describe('CR-0070: the percent of a Top-Up or a New Addition is of the portfolio of the client the row names (D467, which revises D75)', () => {
  // A holds h1 4.00 and h3 3.00 = 7.00; B holds h2 1.00 and h4 2.00 = 3.00; both 10.00
  const paiseAfter = (row: ScenarioRow, id?: string): number => {
    const o = applied(applyScenario(plan([row]), FAMILY, CLIENTS));
    return paiseOf(id === undefined ? o.after[4]! : byIdIn(o.after, id)!);
  };
  test('Top-Up of h1 by 10 % = 0.70 of A\'s 7.00: 4.70 (never 10 % of the 4.00 held)', () => {
    assert.equal(paiseAfter(topUp('r1', ['h1'], A, pct(1000)), 'h1'), 4_700_000_000);
  });
  test('a New Addition of 5 % = 0.35 for A (7.00) and 0.15 for B (3.00)', () => {
    assert.equal(paiseAfter(newAdd('r1', typed('Echo Gilt Fund'), A, pct(500))), 350_000_000);
    assert.equal(paiseAfter(newAdd('r1', typed('Echo Gilt Fund'), B, pct(500))), 150_000_000);
  });
  test('"All clients": Top-Up of Alpha by 10 % = 1.00 of the family\'s 10.00, 0.80 to h1 and 0.20 to h2', () => {
    const o = applied(applyScenario(plan([topUp('r1', ['h1', 'h2'], 'combined', pct(1000))]), FAMILY, CLIENTS));
    assert.deepEqual(o.changes.map((c) => [c.holdingId, c.before, c.after]), [['h1', 4 * CR, 4_800_000_000], ['h2', 1 * CR, 1_200_000_000]]);
  });
  test('the amount and the percent that comes to it give the same plan', () => {
    for (const [byPct, byAmount] of [
      [topUp('r1', ['h1'], A, pct(1000)), topUp('r1', ['h1'], A, amt(700_000_000))],
      [newAdd('r1', typed('Echo Gilt Fund'), A, pct(500)), newAdd('r1', typed('Echo Gilt Fund'), A, amt(350_000_000))],
      [partial('r1', ['h1', 'h2'], 'combined', pct(2500)), partial('r1', ['h1', 'h2'], 'combined', amt(1_250_000_000))],
    ] as const) assert.deepEqual(applyScenario(plan([byPct]), FAMILY, CLIENTS), applyScenario(plan([byAmount]), FAMILY, CLIENTS));
  });
  test('portfolioPaise: the holdings the review counts, a value below zero as it is; a holding without a value or outside the review adds nothing', () => {
    const noValue = mk('hx', 'Kilo Fund', A, 0, 'Equity', { cmv: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'blank' }, inclusion: { status: 'excluded', reasons: ['no-market-value'] } });
    const outside = mk('hy', 'Lotus Fund', A, 9, 'Equity', { inclusion: { status: 'excluded', reasons: ['no-market-value'] } });
    const below = mk('hn', 'Lima Fund', B, -0.5);
    const list = [...FAMILY, noValue, outside, below];
    assert.deepEqual([A, B, C, 'combined' as const].map((c) => portfolioPaise(list, c)), [7 * CR, 2_500_000_000, 0, 9_500_000_000]);
    assert.equal(applied(applyScenario(plan([]), list, CLIENTS)).totals.portfolio, 9_500_000_000); // the same total as the plan's own
  });
  test('refused, never a throw: a percent that comes to no money, also of a portfolio worth nothing or below zero; a sum past the whole numbers', () => {
    const reasonOf = (row: ScenarioRow, holdings: Holding[]): string => {
      const o = applyScenario(plan([row]), holdings, CLIENTS);
      assert.equal(o.kind, 'refused');
      return o.kind === 'refused' ? o.refusals.map((r) => r.reason).join('; ') : '';
    };
    const tiny = [mk('t0', 'Tiny Zero Fund', A, 10 / CR), h2]; // A's portfolio is 10 paise: 0.01 % of it is 0.001 paise
    assert.equal(reasonOf(topUp('r1', ['t0'], A, pct(1)), tiny), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(1)), tiny), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(500)), [h2]), REASON.addBelowZero); // A holds nothing
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(500)), [mk('hn', 'Lima Fund', A, -1), h2]), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(0)), FAMILY), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(-1)), FAMILY), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(33.3)), FAMILY), REASON.whole);
    assert.equal(reasonOf(topUp('r1', ['h1'], A, pct(1e13)), FAMILY), REASON.whole); // 7,000,000,000 x 1,000,000,000 is past 2^53
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(1e13)), FAMILY), REASON.whole);
  });
});

// ---------- fix after V-133a and V-133b (the Moderator's decision D82) ----------
describe('fix after V-133a and V-133b (D82)', () => {
  const NEG = "the holding's market value is below zero, so it cannot be redeemed or added to";
  const hn = mk('hn', 'Lima Negative Fund', B, -0.0001); // -100,000 paise (-Rs 10,000)
  const hn2 = mk('hn2', 'Alpha Flexi Cap Fund', A, -0.0002); // A's negative line of the fund B also holds as h2
  const NX = [...FAMILY, hn, hn2];
  const refusedWith = (rows: ScenarioRow[]): string[] => {
    const o = applyScenario(plan(rows), NX, CLIENTS);
    assert.equal(o.kind, 'refused');
    return o.kind === 'refused' ? o.refusals.map((r) => r.reason) : [];
  };
  test('(1) N1 Exit of a holding below zero without destinations: refused with the D82 words (not "the proposed funds take more")', () => {
    assert.deepEqual(refusedWith([exit('r1', ['hn'], B)]), [NEG]);
  });
  test('(1) N2 Exit with a destination: refused, no throw', () => {
    assert.deepEqual(refusedWith([exit('r1', ['hn'], B, [{ fund: typed('X'), share: pct(10000) }])]), [NEG]);
  });
  test('(1) N3 Partial 50 %: refused (not "the redemption is larger than the holding")', () => {
    assert.deepEqual(refusedWith([partial('r1', ['hn'], B, pct(5000))]), [NEG]);
  });
  test('(1) N4 combined Exit of a positive and a negative holding: refused (no netting)', () => {
    assert.deepEqual(refusedWith([exit('r1', ['h1', 'hn2'], 'combined')]), [NEG]);
  });
  test('(1) N5 Top-Up by amount and N6 by percent: refused, no throw', () => {
    assert.deepEqual(refusedWith([topUp('r1', ['hn'], B, amt(1_000_000))]), [NEG]);
    assert.deepEqual(refusedWith([topUp('r1', ['hn'], B, pct(1000))]), [NEG]);
  });
  test('(1) a held-fund destination mixing a negative and a positive holding of the funding client: refused', () => {
    const mixed = mk('hp2', 'Alpha Flexi Cap Fund', B, -0.0003);
    const o = applyScenario(plan([exit('r1', ['h4'], B, [{ fund: held('h1', 'h2', 'hp2'), share: pct(10000) }])]), [...FAMILY, mixed], CLIENTS);
    assert.deepEqual(o, { kind: 'refused', refusals: [{ rowId: 'r1', row: 1, reason: NEG }] });
    // money into the fund for a client whose own holdings of it are positive only is fine (A's negative line is not a target)
    const ok = applied(applyScenario(plan([exit('r1', ['h4'], B, [{ fund: held('h1', 'h2', 'hn2'), share: pct(10000) }])]), NX, CLIENTS));
    assert.equal(paiseOf(byIdIn(ok.after, 'h2')!), 3 * CR);
  });
  test('(1) a Retain row on a holding below zero is allowed and changes nothing', () => {
    const o = applied(applyScenario(plan([retain('r1', ['hn'], B)]), NX, CLIENTS));
    assert.ok(o.after.every((h, i) => h === NX[i]));
  });
  test('(2) pctOf rounds half away from zero on both signs', () => {
    const v = (x: ReturnType<typeof pctOf>): number | null => (x.kind === 'value' ? x.v : null);
    assert.equal(v(pctOf(-25_000_000, 100_000_000)), -25);
    assert.equal(v(pctOf(25_000_000, 100_000_000)), 25);
    assert.equal(v(pctOf(5, 100_000)), 0.01); // 0.005 % -> 0.01
    assert.equal(v(pctOf(-5, 100_000)), -0.01); // -0.005 % -> -0.01
    assert.equal(v(pctOf(4, 100_000)), 0); // 0.004 % -> 0.00
    assert.equal(v(pctOf(-4, 100_000)), 0); // -0.004 % -> 0.00 (a -0 compares equal)
    // W-160 (D186 (1)): a base below zero gives no percent, as a base of 0 (it was -50 before)
    assert.equal(pctOf(1, -2).kind, 'missing');
  });
  test('(3) a listed fund another member holds takes the existing holding\'s classification, never the list\'s', () => {
    const C3 = [...CLIENTS, { id: C }];
    const hc = mk('hc', 'Mike Fund', C, 1);
    // list says Hybrid / "Some Product" / no category for "Alpha Flexi Cap Fund"; A and B hold it as Equity
    const fund: FundChoice = { kind: 'listed', list: 'MF_PERF', key: 'Alpha Flexi Cap Fund', name: 'Alpha Flexi Cap Fund', productClass: 'MF', assetClass: 'Hybrid', product: 'Some Product', category: null };
    const o = applied(applyScenario(plan([newAdd('r1', fund, C, 500_000_000)]), [...FAMILY, hc], C3));
    const n = o.after[o.after.length - 1]!;
    assert.deepEqual([n.clientId, n.assetClass, n.product, n.categoryLabel, n.instrument], [C, 'Equity', 'Mutual Funds', 'Sample Category', h1.instrument]);
    assert.equal(n.distributorId, null);
  });
  test('(4) the invested value after a top-up is added in whole paise', () => {
    const lotus = mk('hl', 'Lotus Fund', A, 0.01, 'Hybrid', { invested: present(0.009, 'cr', P) });
    const o = applied(applyScenario(plan([topUp('r1', ['hl'], A, amt(1_000_000))]), [lotus], [{ id: A }]));
    const inv = o.after[0]!.invested;
    assert.equal(inv.kind === 'value' ? inv.v : null, 0.01); // not 0.009999999999999998
  });
  test('(8) input outside the types never throws: missing destinations read as none; unknown action refused', () => {
    const noDest = { id: rid('r1'), action: 'Exit', holdingIds: [hid('h4')], client: B, rationale: '' } as unknown as ScenarioRow;
    const o = applied(applyScenario(plan([noDest]), FAMILY, CLIENTS));
    assert.equal(o.totals.unallocated, 2 * CR);
    const bad = { id: rid('r2'), action: 'Swap', client: A, rationale: '' } as unknown as ScenarioRow;
    assert.deepEqual(applyScenario(plan([bad]), FAMILY, CLIENTS), { kind: 'refused', refusals: [{ rowId: 'r2', row: 1, reason: "the row's action is not recognised" }] });
    const noAdd = { id: rid('r3'), action: 'Top-Up', holdingIds: [hid('h1')], client: A, rationale: '' } as unknown as ScenarioRow;
    assert.equal(applyScenario(plan([noAdd]), FAMILY, CLIENTS).kind, 'refused');
  });
});

// ---------- property checks ----------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generate(seed: number): { holdings: Holding[]; clients: { id: ClientId }[]; plan: ScenarioPlan } {
  const rnd = mulberry32(seed);
  const int = (lo: number, hi: number): number => lo + Math.floor(rnd() * (hi - lo + 1));
  const nc = int(1, 3);
  const clients = Array.from({ length: nc }, (_, i) => ({ id: `cl_${i}` as ClientId }));
  const funds = ['Lima Fund', 'Mike Fund', 'November Fund', 'Oscar Fund', 'Papa Fund'];
  const holdings: Holding[] = [];
  const nh = int(1, 12);
  for (let i = 0; i < nh; i++) {
    const client = clients[int(0, nc - 1)]!.id;
    const fund = funds[int(0, funds.length - 1)]!;
    if (holdings.some((h) => h.clientId === client && h.instrumentName === fund)) continue;
    const kind = rnd();
    const paise = kind < 0.06 ? -int(1, 1_000_000_000) : kind < 0.08 ? 0 : int(1_000_000, 1_000_000_000_000); // negatives and zeros (D82)
    const cr = paise / CR + (rnd() < 0.3 ? rnd() * 4e-10 : 0); // sub-paisa digits sometimes (A4)
    holdings.push(mk(`g${i}`, fund, client, cr, (['Equity', 'Debt', 'Hybrid', null] as const)[int(0, 3)]));
  }
  const rows: ScenarioRow[] = [];
  const used = new Set<string>();
  const redeemed = new Set<string>();
  let n = 0;
  const fundsRedeemed = new Set<string>();
  const shuffled = [...holdings].sort(() => rnd() - 0.5);
  for (const h of shuffled) {
    if (used.has(h.id)) continue;
    const r = rnd();
    const id = `r${n++}`;
    if (r < 0.45) {
      const combined = rnd() < 0.3;
      const members = combined ? holdings.filter((x) => x.instrumentName === h.instrumentName && !used.has(x.id)) : [h];
      members.forEach((x) => { used.add(x.id); redeemed.add(x.id); });
      fundsRedeemed.add(h.instrumentName);
      const client = combined ? 'combined' : (h.clientId as ClientId);
      const dests: Destination[] = [];
      const nd = int(0, 3);
      let bpLeft = 10000;
      for (let j = 0; j < nd; j++) {
        const pick = rnd();
        const fund: FundChoice = pick < 0.4 ? typed(`Typed ${seed}-${j}`) : pick < 0.7 ? listed(`Listed ${seed}-${n}-${j}`, 'Debt') : held(...holdings.filter((x) => x.instrumentName === funds[int(0, 4)]).map((x) => x.id));
        const bp = int(0, bpLeft);
        bpLeft -= bp;
        dests.push({ fund, share: pct(bp) });
      }
      const ids = members.map((x) => x.id);
      rows.push(r < 0.2 ? exit(id, ids, client, dests) : partial(id, ids, client, rnd() < 0.5 ? pct(int(0, 10000)) : amt(Math.floor(members.reduce((s, x) => s + paiseOf(x), 0) * rnd())), dests));
    } else if (r < 0.65) {
      used.add(h.id);
      rows.push(topUp(id, [h.id], h.clientId as ClientId, rnd() < 0.5 ? pct(int(0, 20000)) : amt(int(0, 1e11))));
    } else if (r < 0.8) {
      rows.push(newAdd(id, rnd() < 0.5 ? typed(`New ${seed}-${n}`) : listed(`New listed ${seed}-${n}`, null, null), clients[int(0, nc - 1)]!.id, rnd() < 0.5 ? pct(int(0, 10000)) : int(0, 1e11)));
    } else {
      used.add(h.id);
      rows.push(retain(id, [h.id], h.clientId as ClientId));
    }
  }
  return { holdings, clients, plan: plan(rows, rnd() < 0.5) };
}

describe('property checks over generated plans (seeded; no new dependency)', () => {
  test('at least 2,000 applied plans: money conservation to the paisa, nothing below zero, percent and amount agree, deterministic', () => {
    let appliedCount = 0;
    let refusedCount = 0;
    let seed = 1;
    let negativeRefusals = 0;
    let withNegative = 0;
    let additionsByPercent = 0;
    for (; appliedCount < 2000 && seed < 10000; seed++) {
      const g = generate(seed);
      if (g.holdings.some((h) => paiseOf(h) < 0)) withNegative++;
      let o: ScenarioOutcome;
      try {
        o = applyScenario(g.plan, g.holdings, g.clients);
      } catch (e) {
        assert.fail(`seed ${seed}: the engine threw ${String(e)}`);
      }
      if (o.kind === 'refused' && o.refusals.some((r) => r.reason === REASON.negative)) negativeRefusals++;
      const o2 = applyScenario(g.plan, g.holdings, g.clients);
      assert.deepEqual(o2, o, `seed ${seed}: deterministic`);
      if (o.kind === 'refused') {
        refusedCount++;
        assert.ok(o.refusals.length > 0 && o.refusals.every((r) => typeof r.reason === 'string' && r.reason.length > 0));
        continue;
      }
      appliedCount++;
      const t = o.totals;
      const msg = `seed ${seed}`;
      const before = g.holdings.reduce((s, h) => s + paiseOf(h), 0);
      const afterSum = o.after.reduce((s, h) => s + paiseOf(h), 0);
      assert.equal(t.released - t.deployed, t.unallocated, msg);
      assert.equal(t.portfolio, before, msg);
      assert.equal(afterSum - before, t.deployed - t.released, msg);
      assert.equal(afterSum, before - (t.unallocated > 0 ? t.unallocated : 0) + t.freshMoney, msg);
      if (g.plan.keepUnallocatedAsCash) assert.equal(afterSum, before - t.keptAsCash + t.freshMoney, msg);
      assert.equal(afterSum, t.portfolioAfter, msg);
      // no holding the plan touches or adds is below zero (a holding already below zero is only ever left as it was)
      for (const h of o.after) if (!g.holdings.includes(h)) assert.ok(paiseOf(h) >= 0, `${msg}: ${h.id} below zero`);
      // every changed holding's after = before - redemptions + receipts, and the after-list agrees
      for (const c of o.changes) {
        const a = o.after.find((h) => h.id === c.holdingId);
        if (a) assert.equal(paiseOf(a), c.after, msg);
        else assert.equal(c.after, 0, msg);
      }
      const changed = new Set(o.changes.map((c) => c.holdingId));
      for (const h of g.holdings) if (!changed.has(h.id)) assert.ok(o.after.includes(h), `${msg}: unchanged holding is the same object`);
      // per client: after - before = received - released; the clients add up to the totals
      for (const cn of o.byClient) {
        assert.equal(cn.after - cn.before, cn.received - cn.released, msg);
        const own = o.after.filter((h) => h.clientId === cn.clientId).reduce((s, h) => s + paiseOf(h), 0);
        assert.equal(own, cn.after, `${msg}: client ${cn.clientId}`);
      }
      assert.equal(o.byClient.reduce((s, c) => s + c.released, 0), t.released, msg);
      assert.equal(o.byClient.reduce((s, c) => s + c.received, 0), t.deployed, msg);
      // percent and amount agree: a percent row's amount round-trips to its percent
      for (const row of g.plan.rows) {
        if (row.action !== 'Partial Rebalance' || row.redeem.basis !== 'pct') continue;
        const base = row.holdingIds.reduce((s, id) => s + paiseOf(g.holdings.find((h) => h.id === id)!), 0);
        if (base === 0) continue; // a holding of value 0: no percent (pctOf missing, tested above)
        const p = pctOf(amountOf(row.redeem, base), base);
        assert.equal(p.kind === 'value' ? Math.round(p.v * 100) : null, row.redeem.bp, msg);
      }
      // CR-0070: every percent of the portfolio replaced by the amount it comes to, worked here, gives the same plan
      const asAmounts = g.plan.rows.map((row): ScenarioRow => {
        if ((row.action !== 'Top-Up' && row.action !== 'New Addition') || row.add.basis !== 'pct') return row;
        const own = g.holdings.reduce((s, h) => s + (row.client === 'combined' || h.clientId === row.client ? BigInt(paiseOf(h)) : 0n), 0n);
        return { ...row, add: amt(Number((own * BigInt(row.add.bp) * 2n + 10000n) / 20000n)) };
      });
      if (asAmounts.some((row, i) => row !== g.plan.rows[i])) {
        additionsByPercent++;
        assert.deepEqual(applyScenario({ ...g.plan, rows: asAmounts }, g.holdings, g.clients), o, `${msg}: amounts instead of percents`);
      }
    }
    assert.ok(appliedCount >= 2000, `applied ${appliedCount} (refused ${refusedCount}, seeds ${seed - 1})`);
    console.log(`# scenario property checks: ${appliedCount} applied plans, ${refusedCount} refused (${negativeRefusals} for a value below zero), ${seed - 1} seeds, ${withNegative} with a holding below zero, 0 throws`);
    assert.ok(negativeRefusals > 0 && withNegative > 0 && additionsByPercent > 200, `${additionsByPercent} plans with an addition by percent`);
  });
});

// ---------- the existing engine on the after-list ----------
describe('the after-list feeds the existing engine unchanged (E5 on the synthetic look-through world)', () => {
  const RUPEES_PER_CR = 1e7;
  let folio = 0;
  const row = (name: string, cr: number, client: string, asset: string): BookRow =>
    bookRow({ name, asset, client, dist: 'North', amc: 'Sample AMC', folio: `S${++folio}`, mv: cr * RUPEES_PER_CR });
  const SA = 'Sample Client A', SB = 'Sample Client B';
  const review = reviewOf([
    row('Papa Flexi Cap Fund-Reg(G)', 4, SA, 'Equity'), row('Papa Flexi Cap Fund-Reg(G)', 1, SB, 'Equity'),
    row('Delta Corporate Bond Fund-Reg(G)', 3, SA, 'Debt'), row('Quebec Large Cap Fund-Reg(G)', 2, SB, 'Equity'),
  ]);
  const H = review.holdings;
  const [w1, w2, w3, w4] = H;
  const p = plan([exit('r1', [w4!.id], w4!.clientId!, [
    { fund: { kind: 'listed', list: 'HYBRID_ANALYTICS', key: 'Hotel Aggressive Hybrid Fund-Reg(G)', name: 'Hotel Aggressive Hybrid Fund-Reg(G)', productClass: 'MF', assetClass: 'Hybrid', product: 'Mutual Funds', category: null }, share: pct(6000) },
    { fund: held(w3!.id), share: pct(4000) },
  ])]);
  const o = applied(applyScenario(p, H, review.clients));
  const cr = (v: { kind: string; v?: number }): number => Math.round((v.v ?? NaN) * 100) / 100;
  const settings = { ratingMap: committedRatingMap(), amcCapPct: 20 };

  test('computeTotals and computeAssetAllocation: 10.00 before and after; Equity 7.00 / Debt 3.00 -> Equity 5.00 / Debt 3.80 / Hybrid 1.20', () => {
    const tb = computeTotals(H);
    const ta = computeTotals(o.after);
    assert.equal(cr(tb.cmv as never), 10);
    assert.equal(cr(ta.cmv as never), 10);
    const lines = (list: readonly Holding[], t: ReturnType<typeof computeTotals>) =>
      Object.fromEntries(computeAssetAllocation(list, t).assets.map((b) => [b.line.label, cr(b.line.cmv as never)]));
    assert.deepEqual(lines(H, tb), { Equity: 7, Debt: 3 });
    assert.deepEqual(lines(o.after, ta), { Equity: 5, Debt: 3.8, Hybrid: 1.2 });
    assert.equal(o.after.length, 5);
    assert.ok(o.after[0] === w1 && o.after[1] === w2 && o.after[2] === w3);
  });
  test('computeHoldingsSheets: per client, A 7.00 (2 holdings) and B 3.00 (3 holdings after: Papa, Hotel, Delta)', () => {
    const sheets = computeHoldingsSheets(o.after);
    const byLabel = Object.fromEntries(sheets.map((s) => [s.clientLabel, s]));
    assert.deepEqual(Object.keys(byLabel).sort(), [SA, SB]);
    const leaves = (s: (typeof sheets)[number]) => s.rows.filter((r) => r.level === 'item').length;
    assert.equal(leaves(byLabel[SA]!), 2);
    assert.equal(leaves(byLabel[SB]!), 3);
  });
  test('lookthroughForReview: scopes family 10.00, A 7.00, B 3.00 kept; family equity 7.00 -> 5.72 and debt 3.00 -> 4.28 (Hotel 60/40)', () => {
    const before = lookthroughForReview(review, WORLD, settings);
    const after = lookthroughForReview({ ...review, holdings: o.after }, WORLD, settings);
    const scopes = (lt: typeof before) => lt.scopes.map((s) => cr(s.basis.cmv as never));
    assert.deepEqual(scopes(before), [10, 7, 3, 10]); // family, A, B, distributor North
    assert.deepEqual(scopes(after), [10, 7, 3, 8]); // M8: the 2.00 added has no distributor
    assert.equal(cr(after.unassigned.advisor.cmv as never), 2);
    assert.equal(after.unassigned.client.holdingIds.length, 0);
    const fam = (lt: typeof before) => lt.scopes[0]!;
    assert.equal(cr(fam(before).equity.exposure as never), 7);
    assert.equal(cr(fam(before).debt.exposure as never), 3);
    assert.equal(cr(fam(after).equity.exposure as never), 5.72);
    assert.equal(cr(fam(after).debt.exposure as never), 4.28);
  });
});

// ---------- isolation ----------
describe('isolation (amendment A5)', () => {
  // W-136 (TC-18 A1): the one moved pin: the held test (holdsListedFund) tells a Direct plan by its name through
  // engine/match/rekey.ts isDirectKey, the matcher's own test (rekey.ts imports only engine/match files).
  test('engine/scenario.ts imports nothing from observations/ or returns/ and only model/, engine/ids, engine/value and engine/match/rekey', () => {
    const src = fs.readFileSync(new URL('../../../app/src/engine/scenario.ts', import.meta.url), 'utf8');
    const imports = [...src.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    assert.ok(imports.every((i) => !/observations|returns/.test(i!)), imports.join(', '));
    assert.deepEqual([...new Set(imports)].sort(), ['../model/holding.ts', '../model/ids.ts', '../model/scenario.ts', '../model/status.ts', '../model/value.ts', './ids.ts', './match/rekey.ts', './value.ts']);
  });
});
