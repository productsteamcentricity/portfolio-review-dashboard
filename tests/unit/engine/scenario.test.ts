// covers: U-35 BR-16.3
// The manual rebalancing plan (model/scenario.ts) and the engine that applies it (engine/scenario.ts), against the
// ticket's hand-worked examples E1 to E8 as the ticket check TC-15 corrected them, every figure in paise worked out by
// hand (1 Crore = 1,000,000,000 paise), never from the code under test. Synthetic family and fund names only.
// Choices marked "Moderator" are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can
// overturn them), not the owner's rulings: D68 (paise, basis points, largest remainder, one refused row refuses the
// plan), M2, M3, M8, M11, D70, D71, D74, D75, and D467 (CR-0070: a New Addition by percent, of its client's portfolio; the
// owner, 30 Dec 2026: "I can either enter percentage or amount"; and a plan in units, the owner the same day: "Tax calculation
// and rebalancing should always be done on number of units"), D487 (what trades on an exchange in whole units), D507 (a sale or a purchase
// that comes to no unit is refused at its row), D510 (a purchase in whole units is worth its units) and D511 (nothing typed yet is no refusal).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { Destination, FundChoice, Quantity, ScenarioOutcome, ScenarioPlan, ScenarioRow, ScenarioRowId } from '../../../app/src/model/scenario.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { PLAN_CLIENTS, planByAmount, SHAPES } from '../../helpers/plans-by-amount.ts';
import {
  additionsTaken, amountOf, applyScenario, boughtOf, bringsOf, croreOfPaise, destinationAmounts, NOT_CLASSIFIED, NOT_COMPUTED, NOT_COMPUTED_REDEEMED, paiseOfCrore, pctOf,
  portfolioPaise, purchaseOf, REASON, saleOf, splitByWeights, UNITS_AT_PURCHASE,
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
    purchaseDate: present(20000, 'date', P), units: present(100_000, 'units', P), invested: present(cr * 0.8, 'cr', P),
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
    assert.deepEqual(o.changes, [{ holdingId: 'h4', before: 2 * CR, after: 0, rowIds: ['r1'], units: { before: 100_000, after: 0 } }]);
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
    assert.equal(a3.xirr.kind === 'missing' ? a3.xirr.reason : '', NOT_COMPUTED); // the general words stay for the other figures
    assert.equal(a3.invested.kind === 'missing' ? a3.invested.status : '', STATUS.NOT_APPLICABLE);
    assert.equal(a3.units.kind === 'value' ? a3.units.v : null, 75_000); // CR-0070: 1,00,000 units held, a quarter sold
    assert.equal(a3.distributorId, h3.distributorId); // a changed holding keeps its own distributor
    assert.notEqual(a3, h3);
  });
  test('E3 partial by percent 33.33 % of h4: 666,600,000 paise released; h4 1,333,400,000', () => {
    const o = applied(applyScenario(plan([partial('r1', ['h4'], B, pct(3333))]), FAMILY, CLIENTS));
    assert.equal(o.totals.released, 666_600_000);
    assert.equal(paiseOf(byIdIn(o.after, 'h4')!), 1_333_400_000);
  });
  test('E4 one fund, two members: combined 50 % splits 4:1; one member exits; both rows refused; 1 paisa is no unit', () => {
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
    // CR-0070, D507: below half of 0.001 unit nothing would be sold; 5.00 Cr over 200,000 units: 0.001 is worth 25 paise
    assert.deepEqual(applyScenario(plan([partial('r1', ['h1', 'h2'], 'combined', amt(1))]), FAMILY, CLIENTS), { kind: 'refused', refusals: [{ rowId: 'r1', row: 1, reason: 'nothing would be sold', unit: { step: 0.001, paise: 25 } }] });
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
      assert.equal(n.units.kind === 'missing' ? n.units.reason : '', UNITS_AT_PURCHASE);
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
    const tp = applied(applyScenario(plan([topUp('r1', ['h1'], A, pct(1000))]), FAMILY, CLIENTS)); // D75, D478: % of the holding's value, as on the live page
    assert.equal(paiseOf(byIdIn(tp.after, 'h1')!), 4_400_000_000);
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
    assert.deepEqual(full.changes, [{ holdingId: 'h3', before: 3 * CR, after: 0, rowIds: ['r1'], units: { before: 100_000, after: 0 } }]);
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
    // D507; an amount of nothing is a row not typed yet (D511), and moves nothing
    ['redemption percent that comes to no money', [partial('r1', ['t0'], A, pct(1))], 'nothing would be sold'],
    ['a fund of more than a sale of zero', [partial('r1', ['h3'], A, amt(0), [{ fund: typed('X'), share: amt(1) }])], 'the proposed funds take more than this row releases'],
    ['two Exit/Partial rows', [exit('r1', ['h3'], A), partial('r2', ['h3'], A, amt(1))], 'the holding is already in the plan in row 1'],
    ['topped up while redeemed', [topUp('r1', ['h3'], A, amt(CR)), exit('r2', ['h3'], A)], 'the holding is already in the plan in row 1'],
    ['redeemed then topped up', [exit('r1', ['h3'], A), topUp('r2', ['h3'], A, amt(1))], 'the holding is already in the plan in row 1'],
    ['proposed funds above 10000 bp', [exit('r1', ['h4'], B, [{ fund: typed('X'), share: pct(6000) }, { fund: typed('Y'), share: pct(4001) }])], 'the proposed funds take more than this row releases'],
    ['proposed amounts above the release', [partial('r1', ['h4'], B, amt(100), [{ fund: typed('X'), share: amt(101) }])], 'the proposed funds take more than this row releases'],
    ['mixed shares above the release', [partial('r1', ['h4'], B, amt(100), [{ fund: typed('X'), share: amt(60) }, { fund: typed('Y'), share: pct(5000) }])], 'the proposed funds take more than this row releases'],
    ['into the fund it leaves (held)', [exit('r1', ['h1', 'h2'], 'combined', [{ fund: held('h1'), share: pct(100) }])], 'money cannot go into the fund it leaves'],
    ['into the fund it leaves (listed key)', [exit('r1', ['h4'], B, [{ fund: listed('Charlie Large Cap Fund'), share: pct(100) }])], 'money cannot go into the fund it leaves'],
    ['A3: money into a holding another row redeems', [exit('r1', ['h4'], B, [{ fund: held('h1', 'h2'), share: pct(100) }]), partial('r2', ['h2'], B, amt(CR / 2))], 'the holding is already in the plan in row 2'],
    ['new addition: client not in review', [newAdd('r1', typed('X'), C, 1)], 'the client is not in this review'],
    ['new addition: empty name', [newAdd('r1', typed('  '), A, 1)], 'name the fund'],
    ['new addition: held fund this client holds', [newAdd('r1', held('h1', 'h2'), B, 1)], 'this client already holds the fund: use Top-Up'],
    ['new addition: listed fund this client holds', [newAdd('r1', listed('Bravo Corporate Bond Fund'), A, 1)], 'this client already holds the fund: use Top-Up'],
    ['top-up below zero', [topUp('r1', ['h1'], A, amt(-1))], 'an addition must be above zero'],
    ['new addition below zero', [newAdd('r1', typed('X'), A, -1)], 'an addition must be above zero'],
    ['top-up of zero (amount)', [topUp('r1', ['h1'], A, amt(0))], 'an addition must be above zero'],
    ['top-up of zero (percent)', [topUp('r1', ['h1'], A, pct(0))], 'an addition must be above zero'],
    ['top-up below zero (percent)', [topUp('r1', ['h1'], A, pct(-1))], 'an addition must be above zero'],
    ['top-up percent that comes to no money', [topUp('r1', ['t0'], A, pct(1))], 'an addition must be above zero'],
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
describe('CR-0070: a New Addition by percent, of the portfolio of the client it names (D467)', () => {
  // A holds h1 4.00 and h3 3.00 = 7.00; B holds h2 1.00 and h4 2.00 = 3.00
  const added = (client: ClientId, bp: number): number => paiseOf(applied(applyScenario(plan([newAdd('r1', typed('Echo Gilt Fund'), client, pct(bp))]), FAMILY, CLIENTS)).after[4]!);
  test('5 % = 0.35 for A (7.00) and 0.15 for B (3.00)', () => {
    assert.deepEqual([added(A, 500), added(B, 500)], [350_000_000, 150_000_000]);
  });
  test('the amount and the percent that comes to it give the same plan, for every action', () => {
    for (const [byPct, byAmount] of [
      [topUp('r1', ['h1'], A, pct(1000)), topUp('r1', ['h1'], A, amt(400_000_000))],
      [newAdd('r1', typed('Echo Gilt Fund'), A, pct(500)), newAdd('r1', typed('Echo Gilt Fund'), A, amt(350_000_000))],
      [partial('r1', ['h1', 'h2'], 'combined', pct(2500)), partial('r1', ['h1', 'h2'], 'combined', amt(1_250_000_000))],
    ] as const) assert.deepEqual(applyScenario(plan([byPct]), FAMILY, CLIENTS), applyScenario(plan([byAmount]), FAMILY, CLIENTS));
  });
  test('portfolioPaise: the holdings the review counts, a value below zero as it is; a holding without a value or outside the review adds nothing', () => {
    const noValue = mk('hx', 'Kilo Fund', A, 0, 'Equity', { cmv: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'blank' }, inclusion: { status: 'excluded', reasons: ['no-market-value'] } });
    const outside = mk('hy', 'Lotus Fund', A, 9, 'Equity', { inclusion: { status: 'excluded', reasons: ['no-market-value'] } });
    const below = mk('hn', 'Lima Fund', B, -0.5);
    const list = [...FAMILY, noValue, outside, below];
    assert.deepEqual([A, B, C].map((c) => portfolioPaise(list, c)), [7 * CR, 2_500_000_000, 0]);
    assert.equal(applied(applyScenario(plan([]), list, CLIENTS)).totals.portfolio, 9_500_000_000); // together the plan's own total
  });
  test('refused, never a throw: a percent that comes to no money, also of a portfolio worth nothing or below zero; a sum past the whole numbers', () => {
    const reasonOf = (row: ScenarioRow, holdings: Holding[]): string => {
      const o = applyScenario(plan([row]), holdings, CLIENTS);
      assert.equal(o.kind, 'refused');
      return o.kind === 'refused' ? o.refusals.map((r) => r.reason).join('; ') : '';
    };
    const tiny = [mk('t0', 'Tiny Zero Fund', A, 10 / CR), h2]; // A's portfolio is 10 paise: 0.01 % of it is 0.001 paise
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(1)), tiny), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(500)), [h2]), REASON.addBelowZero); // A holds nothing
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(500)), [mk('hn', 'Lima Fund', A, -1), h2]), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(0)), FAMILY), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(-1)), FAMILY), REASON.addBelowZero);
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(33.3)), FAMILY), REASON.whole);
    assert.equal(reasonOf(topUp('r1', ['h1'], A, pct(1e13)), FAMILY), REASON.whole); // 4,000,000,000 x 1,000,000,000 is past 2^53
    assert.equal(reasonOf(newAdd('r1', typed('X'), A, pct(1e13)), FAMILY), REASON.whole);
  });
});

// ---------- CR-0070: a plan worked in units (D467) ----------
describe('CR-0070: a sale is a number of units, to 0.001; the money is those units at the holding\'s value per unit (hand figures in paise)', () => {
  const inUnits = (id: string, client: ClientId, paise: number, units: number | null, over: Partial<Holding> = {}): Holding =>
    mk(id, 'Juliet Balanced Fund', client, paise / CR, 'Hybrid', { units: units === null ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'blank' } : present(units, 'units', P), ...over });
  // one fund in two accounts at 25,000 paise a unit: 125,012,500 paise and 5,000.5 units together
  const a1 = inUnits('u1', A, 100_003_125, 4000.125), b1 = inUnits('u2', B, 25_009_375, 1000.375);
  // 8.1 paise for 0.001 unit, four decimals on file
  const odd = inUnits('u3', A, 10_000_000, 1234.5678);
  const run = (rows: ScenarioRow[], holdings: Holding[]): Applied => applied(applyScenario(plan(rows), holdings, CLIENTS));
  const moved = (o: Applied): unknown[] => o.changes.map((c) => [c.holdingId, c.before - c.after, c.units && [c.units.before, c.units.after]]);

  test('one fund in two accounts: 50,005,000 paise typed, or 40.00 %: 2,000.2 units, 1,600.05 and 400.15 by what each account holds', () => {
    const byAmount = run([partial('r1', ['u1', 'u2'], 'combined', amt(50_005_000))], [a1, b1]);
    assert.deepEqual(moved(byAmount), [['u1', 40_001_250, [4000.125, 2400.075]], ['u2', 10_003_750, [1000.375, 600.225]]]);
    assert.deepEqual(byAmount.rows, [{ rowId: 'r1', paise: 50_005_000, units: 2000.2, destinations: [] }]);
    assert.deepEqual(run([partial('r1', ['u1', 'u2'], 'combined', pct(4000))], [a1, b1]), byAmount);
  });
  test('3,333,333 paise of 1,234.5678 units is 411.523 units, worth 3,333,337; the after-list carries 823.0448 units and 6,666,663 paise', () => {
    const o = run([partial('r1', ['u3'], A, amt(3_333_333))], [odd]);
    assert.deepEqual(moved(o), [['u3', 3_333_337, [1234.5678, 823.0448]]]);
    assert.deepEqual([o.totals.released, o.totals.unallocated, o.totals.portfolioAfter], [3_333_337, 3_333_337, 6_666_663]);
    const h = o.after[0]!;
    assert.deepEqual([paiseOf(h), h.units.kind === 'value' ? h.units.v : null, h.units.kind === 'value' ? h.units.unit : null], [6_666_663, 823.0448, 'units']);
    // and less than typed: 3,333,330 is 411.522 units, worth 3,333,328
    assert.deepEqual(moved(run([partial('r1', ['u3'], A, amt(3_333_330))], [odd])), [['u3', 3_333_328, [1234.5678, 823.0458]]]);
  });
  test('the whole is every unit on file: an Exit, 100.00 %, the whole value typed, and a paisa less than the whole (nearest 0.001 unit)', () => {
    for (const row of [exit('r1', ['u3'], A), partial('r1', ['u3'], A, pct(10000)), partial('r1', ['u3'], A, amt(10_000_000)), partial('r1', ['u3'], A, amt(9_999_999))]) {
      const o = run([row], [odd, b1]);
      assert.deepEqual([moved(o), o.after.map((h) => h.id), o.rows[0]!.units], [[['u3', 10_000_000, [1234.5678, 0]]], ['u2'], 1234.5678], row.action);
    }
    assert.equal(applyScenario(plan([partial('r1', ['u3'], A, amt(10_000_001))]), [odd], CLIENTS).kind, 'refused'); // a paisa more is refused as before
  });
  test('units on file that are far too many, or far too few, never stop the engine', () => {
    for (const units of [5e12, 9e15, 1e300, 0.0004, 1e-9]) {
      const two = [inUnits('x1', A, 10_000_000, units), inUnits('x2', B, 10_000_000, units)];
      for (const paise of [0, 1, 7_000_001, 19_999_999, 20_000_000]) {
        const o = run([partial('r1', ['x1', 'x2'], 'combined', amt(paise), [{ fund: typed('X'), share: amt(paise) }])], two);
        assert.ok(o.totals.released >= 0 && o.totals.released <= 20_000_000, `${units}: ${o.totals.released}`);
        assert.deepEqual([o.totals.unallocated, o.totals.freshMoney], [0, 0], `${units}: ${paise}`);
      }
    }
  });
  test('three accounts of 100 units: 100.001 units sold are 33.334, 33.334 and 33.333 (largest remainder, the earlier first)', () => {
    const three = ['a', 'b', 'c'].map((x) => inUnits(`t${x}`, A, 12_345_678, 100));
    assert.deepEqual(saleOf(three, 12_345_801), [{ paise: 4_115_308, units: 33.334 }, { paise: 4_115_308, units: 33.334 }, { paise: 4_115_185, units: 33.333 }]);
  });
  test('money typed to take the whole of a sale takes the whole of what the units come to: a proposed fund, two New Additions, a Top-Up; nobody is refused', () => {
    const X = typed('Echo Gilt Fund'), Y = typed('Kilo Bond Fund');
    const net = (o: Applied): number[] => [o.totals.released, o.totals.deployed, o.totals.unallocated, o.totals.freshMoney];
    for (const [asked, worked] of [[3_333_333, 3_333_337], [3_333_330, 3_333_328]] as const) {
      const sale = (d: Destination[] = []): ScenarioRow => partial('r1', ['u3'], A, amt(asked), d);
      for (const rows of [
        [sale([{ fund: X, share: amt(asked) }])], [sale([{ fund: X, share: pct(10000) }])], [sale([{ fund: X, share: amt(1_000_000) }, { fund: Y, share: amt(asked - 1_000_000) }])],
        [sale(), newAdd('r2', X, A, asked)], [sale(), newAdd('r2', X, A, 2_000_000), newAdd('r3', Y, B, asked - 2_000_000)], [sale(), topUp('r2', ['u2'], B, amt(asked))],
      ]) assert.deepEqual(net(run(rows, [odd, b1])), [worked, worked, 0, 0], JSON.stringify(rows.map((r) => r.action)));
    }
    const two = run([partial('r1', ['u3'], A, amt(3_333_333)), newAdd('r2', X, A, 2_000_000), newAdd('r3', Y, B, 1_333_333)], [odd, b1]);
    assert.deepEqual(two.rows.map((r) => r.paise), [3_333_337, 2_000_002, 1_333_335]);
    // a part of it is as typed, and what is left is what the units leave; more than is released stays more
    assert.deepEqual(net(run([partial('r1', ['u3'], A, amt(3_333_333), [{ fund: X, share: amt(3_000_000) }])], [odd])), [3_333_337, 3_000_000, 333_337, 0]);
    assert.deepEqual(net(run([partial('r1', ['u3'], A, amt(3_333_333)), newAdd('r2', X, A, 4_000_000)], [odd])), [3_333_337, 4_000_000, -666_663, 666_663]);
    // between what was typed and what the units come to: the whole; past both, by one paisa: refused (D487)
    assert.deepEqual(net(run([partial('r1', ['u3'], A, amt(3_333_333), [{ fund: X, share: amt(3_333_334) }])], [odd])), [3_333_337, 3_333_337, 0, 0]);
    for (const [asked, funds] of [[3_333_333, 3_333_338], [3_333_330, 3_333_331]] as const) {
      assert.deepEqual(applyScenario(plan([partial('r1', ['u3'], A, amt(asked), [{ fund: X, share: amt(funds) }])]), [odd], CLIENTS),
        { kind: 'refused', refusals: [{ rowId: 'r1', row: 1, reason: REASON.destTooMuch }] });
    }
  });
  test('destinationAmounts and additionsTaken at the edge: money typed just below the whole never takes more than there is', () => {
    const d = (paise: number): Destination => ({ fund: typed('X'), share: amt(paise) });
    assert.deepEqual(destinationAmounts([d(60), d(39)], 98, 100), [59, 39]); // 99 of 100 typed, 98 there
    assert.deepEqual(destinationAmounts([d(60), { fund: typed('Y'), share: pct(4000) }], 103, 100), [62, 41]); // the percent of what is there, the amount the rest
    assert.deepEqual(destinationAmounts([d(60), d(45)], 98, 100), [60, 45]); // more than the sale: as typed (the engine refuses it)
    assert.deepEqual(destinationAmounts([d(60), d(41)], 102, 100), [61, 41]); // 101, between the two: the whole, by largest remainder
    assert.deepEqual(additionsTaken([99], { typed: 100, worked: 98 }), [98]);
    assert.deepEqual(additionsTaken([101], { typed: 100, worked: 102 }), [102]);
    assert.deepEqual(additionsTaken([90], { typed: 100, worked: 98 }), [90]);
    assert.deepEqual(additionsTaken([0, 0], { typed: 0, worked: 0 }), [0, 0]);
    // what the units leave is nothing, or nothing for one of them: as typed, never a purchase of 0
    assert.deepEqual([additionsTaken([5], { typed: 5, worked: 0 }), additionsTaken([5, 5], { typed: 10, worked: 1 }), additionsTaken([5, 0], { typed: 5, worked: 1 })], [[5], [5, 5], [1, 0]]);
  });
  test('what is bought keeps its amount, and its units are that amount at the review\'s value per unit; a fund not held has no units yet', () => {
    const top = run([topUp('r1', ['u3'], A, amt(2_000_000))], [odd]);
    assert.deepEqual(moved(top), [['u3', -2_000_000, [1234.5678, 1481.4818]]]); // 246.914 bought
    assert.deepEqual(top.rows, [{ rowId: 'r1', paise: 2_000_000, units: 246.914, destinations: [] }]);
    // the sale of u3 into the fund its client holds in u1 (25,000 paise a unit), and into a new one
    const other = mk('u4', 'Kilo Bond Fund', A, 0.1, 'Debt', { units: present(4000, 'units', P) });
    const into = run([partial('r1', ['u3'], A, amt(3_333_333), [{ fund: held('u4'), share: pct(6000) }, { fund: typed('Echo Gilt Fund'), share: pct(4000) }])], [odd, other]);
    assert.deepEqual(into.rows, [{ rowId: 'r1', paise: 3_333_337, units: 411.523, destinations: [{ paise: 2_000_002, units: 80 }, { paise: 1_333_335, units: null }] }]);
    assert.deepEqual(moved(into).slice(1), [['u4', -2_000_002, [4000, 4080]], [into.after[2]!.id, -1_333_335, null]]);
    assert.equal(into.after[2]!.units.kind === 'missing' ? into.after[2]!.units.reason : '', 'units at the NAV of the day of purchase');
    assert.deepEqual(purchaseOf([a1, b1], 0), [{ paise: 0, units: 0 }, { paise: 0, units: 0 }]);
  });
  test('no units on file, or a gap in them: the rupees typed, to the paisa, and no units; beside an account that has them each takes its share by value', () => {
    for (const h of [inUnits('u5', A, 4_000_000, null), inUnits('u5', A, 4_000_000, 500, { mergeGaps: ['units'] })]) {
      const o = run([partial('r1', ['u5'], A, amt(1_234_567), [{ fund: typed('X'), share: amt(1_234_567) }])], [h]);
      assert.deepEqual([o.changes[0]!.after, o.changes[0]!.units, o.rows[0]!.units, o.totals.unallocated], [4_000_000 - 1_234_567, null, null, 0]);
      assert.equal(o.after[0]!.units.kind === 'missing' ? o.after[0]!.units.reason : '', 'no units in the portfolio file: worked in rupees');
      // 2,500,001 of 10,000,000: 1,500,001 and 1,000,000 by value; the first is 203.086 units, worth 1,499,998
      const both = run([partial('r1', ['u6', 'u5'], A, amt(2_500_001))], [inUnits('u6', A, 6_000_000, 812.345), h]);
      assert.deepEqual(moved(both), [['u6', 1_499_998, [812.345, 609.259]], ['u5', 1_000_000, null]]);
      assert.equal(both.rows[0]!.units, null);
    }
  });
});

// ---------- D487: whole units, and a holding of a few large units ----------
describe('D487: what trades on an exchange is sold and bought in whole units and the money follows them; few, large units: rupees (hand figures in paise)', () => {
  const X = typed('Echo Gilt Fund'), Y = typed('Kilo Bond Fund');
  /** `units` of one instrument at `rupees` each. */
  const traded = (id: string, client: ClientId, units: number, rupees: number, cls: 'EQUITY' | 'ETF' | 'PMS' = 'EQUITY'): Holding => {
    const h = mk(id, `Kilo ${cls} Example`, client, Math.round(units * rupees * 100) / CR, 'Equity', { units: present(units, 'units', P), product: cls === 'ETF' ? 'ETF' : 'Direct Equity' });
    return { ...h, instrument: { ...h.instrument!, productClass: cls } };
  };
  // 50 shares at 1,30,000 rupees: 13,000,000 paise each, 650,000,000 together
  const kilo = traded('k1', A, 50, 130_000);
  // 100.5 units of an ETF at 250 rupees: 2,512,500 paise
  const etf = traded('e1', A, 100.5, 250, 'ETF');
  const run = (rows: ScenarioRow[], holdings: Holding[] = [kilo]): Applied => applied(applyScenario(plan(rows), holdings, CLIENTS));
  const sell = (paise: number, d: Destination[] = [], id = 'k1'): ScenarioRow => partial('r1', [id], A, amt(paise), d);
  const to = (fund: FundChoice, q: Quantity): Destination => ({ fund, share: q });
  const moved = (o: Applied): unknown[] => o.changes.map((c) => [c.holdingId, c.before - c.after, c.units && [c.units.before, c.units.after]]);
  /** Released, deployed, unallocated, fresh money, and what the whole units of the sales add to the balance. */
  const net = (o: Applied): number[] => [o.totals.released, o.totals.deployed, o.totals.unallocated, o.totals.freshMoney, o.wholeUnits];

  test('10,00,000 rupees of a 1,30,000 rupee share are 7.69 of them: 8 are sold, 10,40,000; 9,70,000 are 7.46: 7, 9,10,000', () => {
    const up = run([sell(100_000_000)]);
    assert.deepEqual([moved(up), up.rows], [[['k1', 104_000_000, [50, 42]]], [{ rowId: 'r1', paise: 104_000_000, units: 8, destinations: [] }]]);
    assert.deepEqual([paiseOf(up.after[0]!), up.after[0]!.units], [546_000_000, { ...up.after[0]!.units, kind: 'value', v: 42 }]);
    assert.deepEqual(net(up), [104_000_000, 0, 104_000_000, 0, 4_000_000]);
    assert.deepEqual(net(run([sell(97_000_000)])), [91_000_000, 0, 91_000_000, 0, -6_000_000]);
    // by percent the same: 15.38 % of 6.50 is 99,970,000, 7.69 of them
    assert.deepEqual(moved(run([partial('r1', ['k1'], A, pct(1538))])), moved(up));
  });
  test('money typed for the whole of the sale takes the whole of what the units come to, above and below, in funds or as additions (D493)', () => {
    for (const [asked, worked] of [[100_000_000, 104_000_000], [97_000_000, 91_000_000]] as const) {
      for (const rows of [
        [sell(asked, [to(X, amt(asked))])], [sell(asked, [to(X, pct(10000))])], [sell(asked, [to(X, amt(60_000_000)), to(Y, amt(asked - 60_000_000))])], [sell(asked, [to(X, pct(5000)), to(Y, amt(asked / 2))])],
        [sell(asked), newAdd('r2', X, A, asked)], [sell(asked), newAdd('r2', X, A, 60_000_000), newAdd('r3', Y, B, asked - 60_000_000)], [sell(asked), newAdd('r2', X, A, worked)], [sell(asked, [to(X, amt(worked))])],
      ]) assert.deepEqual(net(run(rows)), [worked, worked, 0, 0, 0], JSON.stringify(rows));
    }
    // 60,000,000 and 37,000,000 of 97,000,000, of what 7 shares bring: 56,288,659.8 and 34,711,340.2
    assert.deepEqual(run([sell(97_000_000), newAdd('r2', X, A, 60_000_000), newAdd('r3', Y, B, 37_000_000)]).rows.map((r) => r.paise), [91_000_000, 56_288_660, 34_711_340]);
  });
  test('money typed for another sum stays as typed: the plan puts in more than the sale brings, or less, and says how much of it the whole units make', () => {
    // funds of 9,50,000: 20,000 of 9,70,000 were to stay; 7 shares bring 40,000 less than the funds take
    assert.deepEqual(net(run([sell(97_000_000, [to(X, amt(95_000_000))])])), [91_000_000, 95_000_000, -4_000_000, 4_000_000, -6_000_000]);
    const two = run([sell(97_000_000, [to(X, amt(60_000_000)), to(Y, amt(35_000_000))])]);
    assert.deepEqual([net(two), two.rows[0]!.destinations.map((d) => d.paise)], [[91_000_000, 95_000_000, -4_000_000, 4_000_000, -6_000_000], [60_000_000, 35_000_000]]);
    assert.deepEqual(two.byClient.map((c) => [c.released, c.received]), [[91_000_000, 95_000_000], [0, 0]]);
    // the same funds of 10,00,000: 50,000 were to stay, 8 shares leave 90,000
    assert.deepEqual(net(run([sell(100_000_000, [to(X, amt(95_000_000))])])), [104_000_000, 95_000_000, 9_000_000, 0, 4_000_000]);
    // half by percent, 4,00,000 beside it: 85,000 were to stay, 55,000 do
    assert.deepEqual(net(run([sell(97_000_000, [to(X, pct(5000)), to(Y, amt(40_000_000))])])), [91_000_000, 85_500_000, 5_500_000, 0, -3_000_000]);
    // an addition beside the sale
    assert.deepEqual(net(run([sell(97_000_000), newAdd('r2', X, A, 95_000_000)])), [91_000_000, 95_000_000, -4_000_000, 4_000_000, -6_000_000]);
    assert.deepEqual(net(run([sell(100_000_000), newAdd('r2', X, A, 95_000_000)])), [104_000_000, 95_000_000, 9_000_000, 0, 4_000_000]);
  });
  test('refused only past both, what was typed and what the units come to', () => {
    for (const [asked, funds, ok] of [[97_000_000, 97_000_001, false], [100_000_000, 104_000_000, true], [100_000_000, 104_000_001, false]] as const) {
      const o = applyScenario(plan([sell(asked, [to(X, amt(funds))])]), [kilo], CLIENTS);
      assert.deepEqual(o.kind === 'refused' ? o.refusals.map((r) => r.reason) : [], ok ? [] : [REASON.destTooMuch], `${asked}: ${funds}`);
    }
    assert.deepEqual([bringsOf(100, 10_100), bringsOf(100, 10_101), bringsOf(20_000, 9_999)], [100, 10_101, 9_999]); // Rs 100 apart, and a paisa more
  });
  test('a sale is never above the whole units held; a whole sale takes the fraction on file with it', () => {
    // 25,100 rupees are 100.4 units; 25,124.99 a hair under 100.5: 100 are sold, half a unit stays
    for (const paise of [2_510_000, 2_512_499]) assert.deepEqual(moved(run([sell(paise, [], 'e1')], [etf])), [['e1', 2_500_000, [100.5, 0.5]]]);
    for (const row of [exit('r1', ['e1'], A), partial('r1', ['e1'], A, pct(10000)), sell(2_512_500, [], 'e1')]) assert.deepEqual(moved(run([row], [etf])), [['e1', 2_512_500, [100.5, 0]]], row.action);
    // half a unit is the next one up: 4.5 of 5 shares are all 5
    const five = traded('k5', A, 5, 130_000);
    assert.deepEqual([moved(run([sell(58_500_000, [], 'k5')], [five])), run([sell(58_500_000, [], 'k5')], [five]).after], [[['k5', 65_000_000, [5, 0]]], []]);
  });
  test('half a unit is one, whatever its proposed funds take', () => {
    assert.deepEqual(net(run([sell(6_500_000)])), [13_000_000, 0, 13_000_000, 0, 6_500_000]);
    assert.deepEqual(net(run([sell(6_500_000, [to(X, amt(5_000_000))])])), [13_000_000, 5_000_000, 8_000_000, 0, 6_500_000]);
  });
  test('one instrument in several accounts: whole units in each, by what each holds, never more than it has whole', () => {
    // 10.5, 3 and 4.5 units at 1,000 rupees: 16 are 9.33, 2.67 and 4; 17.6 would be 18, but only 17 are whole
    const three = [traded('m1', A, 10.5, 1000), traded('m2', B, 3, 1000), traded('m3', A, 4.5, 1000)];
    const units = (paise: number, of: Holding[]): (number | null)[] => saleOf(of, paise).map((m) => m.units);
    assert.deepEqual([units(1_600_000, three), units(1_760_000, three), units(1_800_000, three)], [[9, 3, 4], [10, 3, 4], [10.5, 3, 4.5]]);
    assert.deepEqual(run([partial('r1', ['m1', 'm2', 'm3'], 'combined', amt(1_600_000))], three).rows[0], { rowId: 'r1', paise: 1_600_000, units: 16, destinations: [] });
    // 1.9, 1.9 and 96.2: 98 are 1.86, 1.86 and 94.28; the two have one whole unit each, the third gives the rest
    assert.deepEqual(units(9_800_000, [traded('n1', A, 1.9, 1000), traded('n2', B, 1.9, 1000), traded('n3', A, 96.2, 1000)]), [1, 1, 96]);
  });
  test('D510: a purchase is the whole units its amount pays for, at their value; the rest goes into no holding', () => {
    const top = run([topUp('r1', ['k1'], A, amt(100_000_000))]); // 7.69: 7, 9,10,000, and 90,000 over
    assert.deepEqual([moved(top), top.rows, net(top), top.unspent], [[['k1', -91_000_000, [50, 57]]], [{ rowId: 'r1', paise: 91_000_000, units: 7, destinations: [] }], [0, 91_000_000, -91_000_000, 91_000_000, 0], 9_000_000]);
    const whole = run([topUp('r1', ['k1'], A, amt(91_000_000))]); // exactly 7
    assert.deepEqual([whole.rows[0]!.units, whole.unspent], [7, 0]);
    // 9,10,000 rupees of the sale into the ETF its client holds, at 250: 3,640 units
    const into = run([sell(97_000_000, [to(held('e1'), pct(10000))])], [kilo, etf]);
    assert.deepEqual([moved(into), into.rows[0]!.destinations, into.unspent], [[['k1', 91_000_000, [50, 43]], ['e1', -91_000_000, [100.5, 3740.5]]], [{ paise: 91_000_000, units: 3640 }], 0]);
  });
  test('beside a fund worked to 0.001 unit, the plan still nets to zero', () => {
    const odd = mk('u3', 'Juliet Balanced Fund', A, 0.01, 'Hybrid', { units: present(1234.5678, 'units', P) }); // 3,333,333 typed are 3,333,337
    const both = (add: number): number[] => net(run([sell(97_000_000), partial('r2', ['u3'], A, amt(3_333_333)), newAdd('r3', X, A, add)], [kilo, odd]));
    for (const add of [100_333_333, 94_333_333, 94_333_337]) assert.deepEqual(both(add), [94_333_337, 94_333_337, 0, 0, 0], `${add}`);
  });
  test('a holding given as one or a few large units, 0.001 of one worth more than 100 rupees, is worked in rupees and says so', () => {
    const pms = traded('p1', A, 1, 20_000_000, 'PMS'); // 0.001 unit: 20,000 rupees
    const o = run([sell(123_456_789, [to(X, amt(123_456_789))], 'p1')], [pms]);
    assert.deepEqual([moved(o)[0], o.rows[0]!.units, net(o)], [['p1', 123_456_789, null], null, [123_456_789, 123_456_789, 0, 0, 0]]);
    assert.equal(o.after[0]!.units.kind === 'missing' ? o.after[0]!.units.reason : '', '0.001 unit is worth more than \u20b9100: worked in rupees');
  });
});

// ---------- D507, D510 and D511: no unit, whole units bought, nothing typed yet ----------
/** `units` of one instrument worth `paise` together. */
const worth = (id: string, client: ClientId, units: number, paise: number, productClass: 'EQUITY' | 'OTHER' = 'EQUITY'): Holding => {
  const product = productClass === 'OTHER' ? 'REIT' : 'Direct Equity', h = mk(id, `Kilo ${product} Example`, client, paise / CR, 'Equity', { units: present(units, 'units', P), product });
  return { ...h, instrument: { ...h.instrument!, productClass } };
};
// 40 shares worth 52,13,480 rupees: 1,30,337 each; 100 units of a REIT at 384.72; a mutual fund of 100,000 units at 300 rupees (30 paise the 0.001)
const kilo = worth('k1', A, 40, 521_348_000), reit = worth('t1', A, 100, 3_847_200, 'OTHER'), lima = mk('f1', 'Lima Fund', A, 3, 'Debt');
const ONE = { step: 1, paise: 13_033_700 };
const X1 = typed('Echo Gilt Fund'), Y1 = typed('Kilo Bond Fund');
const sellOf = (id: string, q: Quantity, d: [FundChoice, Quantity][] = [], row = 'p1'): ScenarioRow => partial(row, [id], A, q, d.map(([f, share]) => ({ fund: f, share })));

describe('D507: a sale or a purchase that comes to no unit is refused at its row, with what one unit is worth (hand figures in paise)', () => {
  const refusals = (rows: ScenarioRow[], holdings: Holding[] = [kilo, reit, lima]): unknown => { const o = applyScenario(plan(rows), holdings, CLIENTS); return o.kind === 'refused' ? o.refusals : o; };
  const sold = (unit: object) => [{ rowId: 'p1', row: 1, reason: 'nothing would be sold', unit }];

  test('0.46 of a share sold, whatever its proposed funds are: an amount, the whole, none, a fund held, an amount beside a percent; and by percent', () => {
    for (const d of [[[X1, amt(5_000_000)]], [[X1, amt(6_000_000)]], [], [[held('f1'), amt(5_000_000)]], [[X1, amt(5_000_000)], [Y1, pct(1000)]], [[X1, amt(3_000_000)], [Y1, amt(3_000_000)]], [[X1, pct(10000)]]] as [FundChoice, Quantity][][]) {
      assert.deepEqual(refusals([sellOf('k1', amt(6_000_000), d)]), sold(ONE), JSON.stringify(d));
    }
    assert.deepEqual(refusals([sellOf('k1', pct(100), [[X1, amt(5_000_000)]])]), sold(ONE)); // 1 %: 52,134.80 rupees, 0.4 of one
    assert.deepEqual(refusals([sellOf('t1', amt(15_000), [[X1, amt(12_000)]])]), sold({ step: 1, paise: 38_472 }));
    // a paisa above half of one, 65,168.50 rupees, is one; a paisa below it is none
    assert.deepEqual([6_516_851, 6_516_849].map((p) => { const o = applyScenario(plan([sellOf('k1', amt(p), [[X1, amt(5_000_000)]])]), [kilo], CLIENTS); return o.kind === 'applied' ? [o.rows[0]!.units, o.totals.unallocated] : null; }), [[1, 8_033_700], null]);
  });
  test('the same of a mutual fund, below half of 0.001 unit; a fund in rupees has no unit to miss', () => {
    assert.deepEqual(refusals([sellOf('f1', amt(14), [[X1, amt(10)]])]), sold({ step: 0.001, paise: 30 }));
    assert.equal(applied(applyScenario(plan([sellOf('f1', amt(15))]), [lima], CLIENTS)).rows[0]!.units, 0.001);
    const rupees = mk('n1', 'Mike Fund', A, 3, 'Debt', { units: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'blank' } });
    assert.deepEqual(applied(applyScenario(plan([sellOf('n1', amt(1), [[X1, amt(1)]])]), [rupees], CLIENTS)).totals.unallocated, 0);
  });
  test('a purchase of less than one: a Top-Up by amount and by percent, a proposed fund by its name, a New Addition of what another member holds', () => {
    const bought = (unit: object) => [{ rowId: 'p1', row: 1, reason: 'nothing would be bought', unit }];
    assert.deepEqual(refusals([topUp('p1', ['k1'], A, amt(13_033_699))]), bought(ONE));
    assert.deepEqual(refusals([topUp('p1', ['k1'], A, pct(249))]), bought(ONE)); // 2.49 % of 40 shares
    assert.deepEqual(refusals([topUp('p1', ['f1'], A, amt(14))]), bought({ step: 0.001, paise: 30 }));
    assert.equal(applied(applyScenario(plan([topUp('p1', ['k1'], A, amt(13_033_700))]), [kilo], CLIENTS)).rows[0]!.units, 1);
    // 1,00,000 rupees of the fund, 60,000 of them for the share: none; 30,000 beside them for the REIT are 77
    assert.deepEqual(refusals([sellOf('f1', amt(10_000_000), [[held('t1'), amt(3_000_000)], [held('k1'), pct(6000)]])]), bought({ ...ONE, fund: { name: 'Kilo Direct Equity Example', at: 1 } }));
    // B holds no share: A's tells what one is worth; of a fund nobody holds no one can tell
    assert.deepEqual(refusals([newAdd('p1', held('k1'), B, 13_000_000)]), bought(ONE));
    assert.equal(applyScenario(plan([newAdd('p1', X1, B, 1)]), [kilo], CLIENTS).kind, 'applied');
  });
  test('it is a refusal as the others are: every refused row is listed, in the plan\'s order, and the plan is not applied', () => {
    const rows = [topUp('p1', ['k1'], A, amt(13_000_000)), newAdd('p2', X1, A, 0), sellOf('t1', amt(100), [], 'p3'), sellOf('f1', amt(CR), [[X1, pct(10000)]], 'p4')];
    assert.deepEqual(refusals(rows), [
      { rowId: 'p1', row: 1, reason: 'nothing would be bought', unit: ONE }, { rowId: 'p2', row: 2, reason: REASON.addBelowZero },
      { rowId: 'p3', row: 3, reason: 'nothing would be sold', unit: { step: 1, paise: 38_472 } },
    ]);
  });
  test('D511: a Partial Rebalance with nothing typed yet, by amount or by percent, is not refused and moves nothing', () => {
    for (const q of [amt(0), pct(0)]) for (const d of [[], [[X1, amt(0)]], [[X1, pct(10000)]]] as [FundChoice, Quantity][][]) {
      const o = applied(applyScenario(plan([sellOf('k1', q, d)]), [kilo], CLIENTS));
      assert.deepEqual([o.rows, o.changes, o.totals.rowsMovingMoney], [[{ rowId: 'p1', paise: 0, units: 0, destinations: d.map(() => ({ paise: 0, units: 0 })) }], [], 0]);
    }
  });
});

describe('D510: a purchase in whole units is worth its units; the rest is in no holding, and the plan says how much it is (hand figures in paise)', () => {
  const run = (rows: ScenarioRow[], holdings: Holding[], keep = false): Applied => applied(applyScenario(plan(rows, keep), holdings, CLIENTS));
  /** Released, deployed, unallocated, portfolio after, and what the purchases leave. */
  const sums = (o: Applied): number[] => [o.totals.released, o.totals.deployed, o.totals.unallocated, o.totals.portfolioAfter, o.unspent];

  test('a Top-Up: 2,00,000 rupees of a 1,30,337 rupee share are 1, and 69,663 over; 1,00,000 of 1,412.352 are 70, 98,864.64, and 1,135.36 over', () => {
    const one = run([topUp('p1', ['k1'], A, amt(20_000_000))], [kilo]);
    assert.deepEqual(sums(one), [0, 13_033_700, -13_033_700, 534_381_700, 6_966_300]);
    assert.deepEqual(one.changes, [{ holdingId: 'k1', before: 521_348_000, after: 534_381_700, rowIds: ['p1'], units: { before: 40, after: 41 } }]);
    assert.deepEqual([one.after[0]!.cmv, one.after[0]!.units].map((v) => (v.kind === 'value' ? v.v : null)), [0.5343817, 41]);
    const many = run([topUp('p1', ['m1'], A, amt(10_000_000))], [worth('m1', A, 125, 17_654_400)]);
    assert.deepEqual([many.rows, sums(many)], [[{ rowId: 'p1', paise: 9_886_464, units: 70, destinations: [] }], [0, 9_886_464, -9_886_464, 27_540_864, 113_536]]);
    // by percent the same: 3.84 % of 52,13,480 is 2,00,197.63, 1 of them
    assert.deepEqual(run([topUp('p1', ['k1'], A, pct(384))], [kilo]).rows, one.rows);
  });
  test('a sale of 5,00,000 rupees into a REIT of 384.72 its client holds: 1,299 units, 4,99,751.28, and 248.72 over, which the cash takes', () => {
    for (const keep of [false, true]) for (const q of [pct(10000), amt(50_000_000)]) {
      const o = run([sellOf('f1', amt(50_000_000), [[held('t1'), q]])], [lima, reit], keep); // 1,666.667 units at 300: 5,00,000.10
      const release = 50_000_010, into = 49_975_128;
      assert.deepEqual([o.rows, sums(o)], [[{ rowId: 'p1', paise: release, units: 1666.667, destinations: [{ paise: into, units: 1299 }] }], [release, into, 24_882, 3 * CR + 3_847_200 - 24_882, 24_882]]);
      assert.deepEqual([o.totals.keptAsCash, o.wholeUnits], [keep ? 24_882 : 0, 0]);
    }
    // of 2,000 units at 250 it is to the paisa
    const even = run([sellOf('g1', amt(50_000_000), [[held('t1'), pct(10000)]])], [mk('g1', 'Mike Fund', A, 2.5, 'Debt'), reit]);
    assert.deepEqual(sums(even).slice(0, 3), [50_000_000, 49_975_128, 24_872]);
  });
  test('a New Addition of what another member holds: its units at the value of one there; a fund\'s stay those of the day of purchase, its amount as typed', () => {
    const o = run([newAdd('p1', held('k1'), B, 30_000_000), newAdd('p2', held('f1'), B, 7_000_001)], [kilo, lima]), [share, fund] = o.after.slice(2);
    assert.deepEqual(o.rows, [{ rowId: 'p1', paise: 26_067_400, units: 2, destinations: [] }, { rowId: 'p2', paise: 7_000_001, units: null, destinations: [] }]);
    assert.deepEqual(o.changes.map((c) => [c.before, c.after, c.units]), [[0, 26_067_400, { before: 0, after: 2 }], [0, 7_000_001, null]]);
    assert.deepEqual([share!.clientId, paiseOf(share!), share!.units.kind === 'value' ? share!.units.v : null, share!.invested.kind === 'value' ? share!.invested.v : null], [B, 26_067_400, 2, 0.0260674]);
    assert.equal(fund!.units.kind === 'missing' ? fund!.units.reason : '', UNITS_AT_PURCHASE);
    assert.deepEqual(sums(o), [0, 33_067_401, -33_067_401, 521_348_000 + 3 * CR + 33_067_401, 3_932_600]);
    // a share no one holds, or whose holder has no units on file: as typed
    const bare = { ...kilo, units: { kind: 'missing' as const, status: STATUS.NOT_AVAILABLE, reason: 'blank' } } as Holding;
    assert.deepEqual(run([newAdd('p1', held('k1'), B, 30_000_000)], [bare]).rows, [{ rowId: 'p1', paise: 30_000_000, units: null, destinations: [] }]);
  });
  test('several purchases of one plan: each in the whole units its own money pays for, and one sum of what they leave', () => {
    // the sale of 10 shares into the REIT and the share of B; and a Top-Up of A's REIT
    const b = worth('k2', B, 10, 130_337_000);
    const o = run([partial('p1', ['k2'], B, pct(5000), [{ fund: held('t1'), share: amt(20_000_000) }, { fund: typed('Echo Gilt Fund'), share: amt(40_000_000) }]), topUp('p2', ['t1'], A, amt(1_000_000))], [kilo, b, reit]);
    // 5 shares bring 6,51,685; 2,00,000 of a REIT B does not hold yet: 519 at 384.72 are 1,99,669.68; 10,000 of A's: 25, 9,618
    assert.deepEqual(o.rows, [{ rowId: 'p1', paise: 65_168_500, units: 5, destinations: [{ paise: 19_966_968, units: 519 }, { paise: 40_000_000, units: null }] }, { rowId: 'p2', paise: 961_800, units: 25, destinations: [] }]);
    assert.deepEqual([o.unspent, o.totals.unallocated], [33_032 + 38_200, 65_168_500 - 19_966_968 - 40_000_000 - 961_800]);
    assert.deepEqual(o.byClient.map((c) => [c.released, c.received]), [[0, 961_800], [65_168_500, 59_966_968]]);
  });
  test('the accounts of one client buy whole units together, what one has over with the other\'s; two clients buy each his own', () => {
    const two = [worth('m1', A, 10, 10_000_000), worth('m2', A, 30, 30_000_000)]; // 10,000 rupees each
    // 14,000 rupees: 3,500 and 10,500; 34,000: 8,500 and 25,500, three together
    assert.deepEqual([1_400_000, 3_400_000].map((p) => purchaseOf(two, p)), [[{ paise: 0, units: 0 }, { paise: 1_000_000, units: 1 }], [{ paise: 1_000_000, units: 1 }, { paise: 2_000_000, units: 2 }]]);
    const top = run([topUp('p1', ['m1', 'm2'], A, amt(1_100_000))], two);
    assert.deepEqual([top.rows[0], top.unspent], [{ rowId: 'p1', paise: 1_000_000, units: 1, destinations: [] }, 100_000]);
    const each = [two[0]!, { ...two[1]!, clientId: B }];
    assert.deepEqual(purchaseOf(each, 3_400_000), [{ paise: 0, units: 0 }, { paise: 2_000_000, units: 2 }]);
    assert.deepEqual(applyScenario(plan([topUp('p1', ['m1', 'm2'], 'combined', amt(1_300_000))]), each, CLIENTS), { kind: 'refused', refusals: [{ rowId: 'p1', row: 1, reason: 'nothing would be bought', unit: { step: 1, paise: 1_000_000 } }] }); // 3,250 and 9,750
    // an account worth nothing, put beside: no money goes into it, and the units are the other's
    const bare = { ...two[1]!, id: hid('m3'), cmv: present(0, 'cr', P) };
    assert.deepEqual([boughtOf([two[0]!, bare], 2_000_000), purchaseOf([two[0]!, bare], 2_000_000)[1]], [{ paise: 2_000_000, units: 2 }, { paise: 0, units: null }]);
    // two values per unit in one client's accounts, 90 and 110 rupees: never more than the money; each worth its own
    const uneven = [worth('u1', A, 1, 9_000), worth('u2', A, 3, 33_000)]; // 105 rupees: 22.50 and 82.50
    assert.deepEqual([10_500, 21_000].map((p) => purchaseOf(uneven, p)), [[{ paise: 9_000, units: 1 }, { paise: 0, units: 0 }], [{ paise: 9_000, units: 1 }, { paise: 11_000, units: 1 }]]);
  });

  test('6,000 generated plans with proposed funds typed as amounts: none throws; every sale and purchase moves a unit, or its row is refused for that; value is units times value per unit, and no money is lost', () => {
    const N = 6000, threw: string[] = [], seen = new Map<string, number>(), count = (k: string): void => { seen.set(k, (seen.get(k) ?? 0) + 1); };
    const unitsOn = (h: Holding): number => (h.units as { v: number }).v;
    /** Whether `asked` of the accounts `hs` is less than half of the least they can sell, or none has it whole; worked here. */
    const sellsNone = (hs: Holding[], asked: number, whole: boolean): boolean => {
      const units = hs.map(unitsOn), all = units.reduce((s, u) => s + u, 0), value = hs.reduce((s, h) => s + paiseOf(h), 0), per = value / all;
      if (asked >= value) return false;
      return whole ? Math.min(Math.floor(all + 1e-6), Math.round(asked / per)) === 0 || units.every((u) => u + 1e-6 < 1) : Math.round((asked / per) * 1000) === 0;
    };
    for (let seed = 1; seed <= N; seed++) {
      const g = planByAmount(seed), msg = `plan ${seed} (${g.shape}; ${g.units.toFixed(2)} units)`;
      let o: ScenarioOutcome;
      try {
        o = applyScenario(plan(g.rows), g.holdings, PLAN_CLIENTS);
      } catch (e) {
        threw.push(`${msg}: ${String(e)}`);
        continue;
      }
      const sale = g.holdings.filter((h) => String(h.id).startsWith('s')), none = g.asked === 0 || sellsNone(sale, g.asked, g.whole);
      const first = o.kind === 'refused' ? o.refusals.find((r) => r.row === 1) : undefined;
      assert.equal(first?.reason === REASON.nothingSold, none, `${msg}: ${first?.reason}`);
      if (o.kind === 'refused') {
        assert.ok(o.refusals.length > 0 && o.refusals.every((r, i) => r.reason.length > 0 && r.rowId === g.rows[r.row - 1]!.id && (i === 0 || r.row > o.refusals[i - 1]!.row)), msg);
        for (const r of o.refusals) {
          count(r.reason);
          assert.equal(r.unit !== undefined, r.reason === REASON.nothingSold || r.reason === REASON.nothingBought, msg);
        }
        continue;
      }
      count(g.shape);
      if (g.rows[1]) count(g.rows[1].action);
      if (o.unspent > 0) count('unspent');
      // nothing of 0.00: each sale and each purchase moves money and, where its units are known, units
      o.rows.forEach((r) => { for (const m of [r, ...r.destinations.filter((d) => d.paise > 0)]) assert.ok(m.paise > 0 && m.units !== 0, `${msg}: ${JSON.stringify(r)}`); });
      assert.ok(o.rows[0]!.units! > 0 && (!g.whole || Number.isInteger(o.rows[0]!.units!) || o.changes.some((c) => c.after === 0)), msg);
      // 1. value = units x value per unit, of every holding with units: a fund to what 0.001 unit holds, what goes in whole units to a paisa or two
      for (const h of o.after) {
        if (h.units.kind !== 'value') continue;
        const on = g.holdings.find((x) => x.instrumentName === h.instrumentName)!, fund = h.instrumentName === 'Sample Held Fund' || (!g.whole && h.instrumentName === 'Sample Sold Limited');
        const own = g.holdings.find((x) => x.id === h.id) ?? on, per = paiseOf(own) / unitsOn(own), off = paiseOf(h) - h.units.v * per;
        assert.ok(Math.abs(off) <= (fund ? per * 0.001 : 0) + 3, `${msg}: ${h.id}, ${h.units.v} units, off by ${off} paise`);
      }
      // 2. the money before is the money after and what the plan leaves over
      const before = g.holdings.reduce((s, h) => s + paiseOf(h), 0), after = o.after.reduce((s, h) => s + paiseOf(h), 0), t = o.totals;
      assert.deepEqual([after + t.unallocated, t.portfolio, t.portfolioAfter, t.released - t.deployed], [before, before, after, t.unallocated], msg);
      assert.equal(o.rows[0]!.destinations.reduce((s, d) => s + d.paise, 0) + (o.rows[1]?.paise ?? 0), t.deployed, msg);
    }
    assert.equal(threw.length, 0, `${threw.length} of ${N} plans threw, the first: ${threw[0]}`);
    console.log(`# plans with funds typed as amounts: ${[...seen].map(([k, n]) => `${k} ${n}`).join(', ')}`);
    for (const k of [...SHAPES.filter((x) => x !== 'more'), 'Top-Up', 'New Addition', 'unspent', REASON.nothingSold, REASON.nothingBought, REASON.destTooMuch]) assert.ok((seen.get(k) ?? 0) > 100, `${k}: ${seen.get(k)}`);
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

/** The two funds of a generated plan that are shares. */
const LISTED: ReadonlySet<string> = new Set(['Oscar Fund', 'Papa Fund']);

function generate(seed: number): { holdings: Holding[]; clients: { id: ClientId }[]; plan: ScenarioPlan } {
  const rnd = mulberry32(seed);
  const unitsRnd = mulberry32(seed + 1_000_003);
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
    // CR-0070: units of three to six decimals, some so few that 0.001 of one is worth more than Rs 100, or none on file, or a gap in them (a
    // generator of its own: the plans stay as they were); two of the five are shares (D487)
    const u = unitsRnd();
    const own: Partial<Holding> = u < 0.1 ? { units: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'blank' } }
      : { units: present(Number((0.001 + unitsRnd() * 2_000_000).toFixed(3 + Math.floor(u * 4))), 'units', P), ...(u > 0.95 ? { mergeGaps: ['units' as const] } : {}) };
    const h = mk(`g${i}`, fund, client, cr, (['Equity', 'Debt', 'Hybrid', null] as const)[int(0, 3)], own);
    holdings.push(LISTED.has(fund) ? { ...h, instrument: { ...h.instrument!, productClass: 'EQUITY' } } : h);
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

/** The units a holding is worked in, as a reader tells it from the file: none without them, with a gap in them, or, but for a share, where
 * 0.001 unit is worth more than Rs 100 (D487). */
const workedIn = (h: Holding): number | null =>
  h.units.kind !== 'value' || h.mergeGaps.includes('units') || (!LISTED.has(h.instrumentName) && h.cmv.kind === 'value' && h.cmv.v * CR * 0.001 > 10_000 * h.units.v * (1 + 1e-9)) ? null : h.units.v;

describe('property checks over generated plans (seeded; no new dependency)', () => {
  test('at least 2,000 applied plans: money conservation to the paisa, nothing below zero, percent and amount agree, deterministic', () => {
    let appliedCount = 0;
    let refusedCount = 0;
    let seed = 1;
    let negativeRefusals = 0;
    let withNegative = 0;
    let additionsByPercent = 0, newShares = 0;
    let salesInUnits = 0, wholeSales = 0, leftByWhole = 0, unspentPlans = 0;
    const isSale = (row: ScenarioRow): boolean => row.action === 'Exit' || row.action === 'Partial Rebalance';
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
      // D510: what the purchases leave is counted once, and only plans that buy a share leave any
      assert.ok(o.unspent >= 0 && (o.unspent === 0 || o.changes.some((c) => c.after > c.before && c.units && LISTED.has(o.after.find((h) => h.id === c.holdingId)!.instrumentName))), msg);
      unspentPlans += o.unspent > 0 ? 1 : 0;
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
      // CR-0070: every sale is units to 0.001, of a share whole ones (or every unit on file), at the holding's value per unit; so is a purchase of
      // a share (D510), and that of a fund its amount's units
      for (const c of o.changes) {
        const h = g.holdings.find((x) => x.id === c.holdingId);
        const onFile = h ? workedIn(h) : null;
        if (h && (onFile === null || c.before > 0)) assert.equal(c.units === null, onFile === null, msg); // a holding worth nothing has no value per unit
        if (!h || !c.units || onFile === null || c.before === 0) continue;
        const listed = LISTED.has(h.instrumentName), steps = listed ? 1 : 1000;
        salesInUnits += c.after < c.before ? 1 : 0;
        wholeSales += listed && c.after > 0 && c.after < c.before ? 1 : 0;
        const moved = c.units.before - c.units.after, perUnit = (h.cmv as { v: number }).v * CR / onFile;
        assert.ok(c.units.before === onFile && c.units.after >= 0 && (c.units.after === 0) === (c.after === 0), msg);
        assert.ok(c.after === 0 || Math.abs(moved * steps - Math.round(moved * steps)) < 1e-3, `${msg}: ${moved} units`);
        assert.ok(Math.abs(moved * perUnit - (c.before - c.after)) <= (c.after < c.before ? 1 : (listed ? 0 : perUnit * 0.005) + 3 * c.rowIds.length), `${msg}: ${moved} units for ${c.before - c.after} paise`);
        const kept = o.after.find((x) => x.id === c.holdingId);
        if (kept) assert.equal(kept.units.kind === 'value' ? kept.units.v : null, c.units.after, msg);
      }
      // a sale is the amount typed to within half of 0.001 unit, of one holding (of several, the value of 0.002 unit each: these have a value
      // per unit of their own), of a share less than one unit (of several, two more than there are of them), exact in rupees; what the rows move
      // adds up to the totals
      o.rows.forEach((r, i) => {
        const row = g.plan.rows[i]!;
        assert.equal(r.rowId, row.id, msg);
        if (row.action !== 'Exit' && row.action !== 'Partial Rebalance') return;
        const hs = row.holdingIds.map((id) => g.holdings.find((h) => h.id === id)!);
        const base = hs.reduce((s, h) => s + paiseOf(h), 0);
        const off = Math.abs(r.paise - (row.action === 'Exit' ? base : amountOf(row.redeem, base)));
        const units = LISTED.has(hs[0]!.instrumentName) ? (hs.length === 1 ? 1 : hs.length + 2) : hs.length === 1 ? 0.0005 : 0.002;
        const room = hs.reduce((s, h) => s + (workedIn(h) === null ? 0 : (h.cmv as { v: number }).v * CR / workedIn(h)! * units + 1), 0);
        assert.ok(off <= room, `${msg}: row ${i + 1} is ${off} paise from what was typed, room ${room}`);
        assert.ok(r.destinations.reduce((s, x) => s + x.paise, 0) <= r.paise, msg);
      });
      // D510: a share new to its client is bought in the whole units its amount pays for, where another member's holding gives their value
      for (const c of o.changes.filter((x) => x.before === 0 && !g.holdings.some((h) => h.id === x.holdingId))) {
        const h = o.after.find((x) => x.id === c.holdingId)!, other = g.holdings.find((x) => x.instrumentName === h.instrumentName);
        if (!c.units) continue;
        assert.ok(other && LISTED.has(h.instrumentName) && c.units.before === 0 && Number.isInteger(c.units.after), msg);
        assert.ok(g.holdings.some((x) => x.instrumentName === h.instrumentName && workedIn(x) !== null && Math.abs(c.units!.after * (x.cmv as { v: number }).v * CR / workedIn(x)! - c.after) <= 1), `${msg}: ${c.units.after} units for ${c.after}`);
        newShares++;
      }
      // D487: every fund of these plans is by percent, so what the whole units add to the balance is what they add to the sales' free shares
      if (!g.plan.rows.some((row) => isSale(row) && (row as { holdingIds: readonly HoldingId[] }).holdingIds.some((id) => LISTED.has(g.holdings.find((h) => h.id === id)!.instrumentName)))) assert.equal(o.wholeUnits, 0, msg);
      leftByWhole += o.wholeUnits !== 0 ? 1 : 0;
      assert.equal(o.rows.reduce((s, r, i) => s + (isSale(g.plan.rows[i]!) ? r.paise : 0), 0), t.released, msg);
      assert.equal(o.rows.reduce((s, r, i) => s + (isSale(g.plan.rows[i]!) ? r.destinations.reduce((x, y) => x + y.paise, 0) : r.paise), 0), t.deployed, msg);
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
      // CR-0070: every addition by percent replaced by the amount it comes to, worked here, gives the same plan
      const asAmounts = g.plan.rows.map((row): ScenarioRow => {
        if ((row.action !== 'Top-Up' && row.action !== 'New Addition') || row.add.basis !== 'pct') return row;
        const own = g.holdings.reduce((s, h) => s + ((row.action === 'Top-Up' ? row.holdingIds.includes(h.id) : h.clientId === row.client) ? BigInt(paiseOf(h)) : 0n), 0n);
        return { ...row, add: amt(Number((own * BigInt(row.add.bp) * 2n + 10000n) / 20000n)) };
      });
      if (asAmounts.some((row, i) => row !== g.plan.rows[i])) {
        additionsByPercent++;
        assert.deepEqual(applyScenario({ ...g.plan, rows: asAmounts }, g.holdings, g.clients), o, `${msg}: amounts instead of percents`);
      }
    }
    assert.ok(appliedCount >= 2000, `applied ${appliedCount} (refused ${refusedCount}, seeds ${seed - 1})`);
    console.log(`# scenario property checks: ${appliedCount} applied plans, ${refusedCount} refused (${negativeRefusals} for a value below zero), ${seed - 1} seeds, ${withNegative} with a holding below zero, 0 throws`);
    assert.ok(negativeRefusals > 0 && withNegative > 0 && additionsByPercent > 200 && salesInUnits > 2000 && wholeSales > 300 && leftByWhole > 300 && unspentPlans > 100 && newShares > 20,
      `${additionsByPercent} plans with an addition by percent, ${salesInUnits} sales in units, ${wholeSales} in whole ones, ${leftByWhole} plans whose balance they move, ${unspentPlans} whose purchases leave some, ${newShares} shares new to a client`);
  });
  test('1,000 sales typed as an amount, at awkward units, every other one of a share: the same money typed again, in funds or as additions, nets to zero to the paisa', () => {
    const rnd = mulberry32(70);
    let nothingSold = 0; // of a share, D507: refused, however the money is typed again
    for (let i = 0; i < 1000; i++) {
      const n = 1 + Math.floor(rnd() * 3), int = (hi: number): number => 1 + Math.floor(rnd() * hi);
      const holdings = Array.from({ length: n }, (_, k) => mk(`w${k}`, 'Juliet Balanced Fund', k === 1 ? B : A, int(5e9) / CR, 'Hybrid', { units: present(int(i % 2 ? 2e5 : 1e8) / 1e4, 'units', P) }))
        .map((h) => (i % 2 ? { ...h, instrument: { ...h.instrument!, productClass: 'EQUITY' as const } } : h));
      const value = holdings.reduce((s, h) => s + paiseOf(h), 0), asked = int(value), part = Math.floor(asked * rnd());
      const ids = holdings.map((h) => h.id as string), shares = [amt(part), amt(asked - part)];
      const net = (rows: ScenarioRow[]): number[] | string[] => { const o = applyScenario(plan(rows), holdings, CLIENTS); return o.kind === 'refused' ? o.refusals.map((r) => r.reason) : [o.totals.unallocated, o.totals.freshMoney]; };
      const msg = `${i}: ${asked} of ${value}`, none = i % 2 === 1 && saleOf(holdings, asked).every((m) => m.paise === 0), want = none ? [REASON.nothingSold] : [0, 0];
      nothingSold += none ? 1 : 0;
      assert.deepEqual(net([partial('r1', ids, 'combined', amt(asked), shares.map((share, j) => ({ fund: typed(`Fund ${j}`), share })))]), want, msg);
      assert.deepEqual(net([partial('r1', ids, 'combined', amt(asked)), ...shares.flatMap((q, j) => (q.basis === 'amount' && q.paise > 0 ? [newAdd(`n${j}`, typed(`Fund ${j}`), A, q)] : []))]), want, msg);
    }
    assert.ok(nothingSold > 0 && nothingSold < 50, `${nothingSold} sold nothing`);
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
  // CR-0064 (D463): the second: the fund house of a bought fund (engine/match/fund-house.ts, which reads names alone).
  // CR-0070: and the plan's units (engine/plan-units.ts, which reads the matcher's product class: match/exchange-traded.ts).
  test('engine/scenario.ts imports nothing from observations/ or returns/ and only model/, engine/ids, engine/value, engine/match and engine/plan-units', () => {
    const src = fs.readFileSync(new URL('../../../app/src/engine/scenario.ts', import.meta.url), 'utf8');
    const imports = [...src.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    assert.ok(imports.every((i) => !/observations|returns/.test(i!)), imports.join(', '));
    assert.deepEqual([...new Set(imports)].sort(), ['../model/holding.ts', '../model/ids.ts', '../model/scenario.ts', '../model/status.ts', '../model/value.ts', './ids.ts', './match/fund-house.ts', './match/rekey.ts', './plan-units.ts', './value.ts']);
  });
});
