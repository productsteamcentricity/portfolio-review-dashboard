// covers: KI-013 BR-16.3
// W-136: the worksheet engine's follow-ups, through the real engine (engine/scenario.ts applyScenario). The owner's ruling 29
// orders a MANUAL worksheet: no rule, no suggestion, no tax figure. Each rule tested here is the Moderator's decision under
// the owner's delegation of 10 Dec 2026 (he can overturn it), never the owner's ruling:
// - D94 (1) with the ticket check TC-18 A3: a fund is "already held" only through an INCLUDED holding of the same instrument
//   and the same plan (holdsListedFund); an excluded holding never blocks a New Addition.
// - D98 (revises D94 (2)): a New Addition is refused with the "below zero" sentence only when EVERY included holding the
//   client has in the fund is below zero; with one at zero or above, "use Top-Up" stays.
// - D94 (3): a row outside the types is refused with an EXISTING sentence, never a throw.
// Synthetic names only. Values in Crore as whole paise (1 Cr = 1,000,000,000 paise).
//
// Hand-worked figures:
//   Plan 1 (P1): C holds the Direct plan of Echo Midcap (hD, 2.00 Cr, on the Regular key); E holds Foxtrot (1.00 Cr).
//     New Addition of the listed Regular entry, 1.00 Cr for C: one new holding of 1,000,000,000 paise named as the list;
//     portfolio 3,000,000,000; after 3,000,000,000 + 1,000,000,000 = 4,000,000,000; deployed 1,000,000,000; released 0;
//     unallocated -1,000,000,000; fresh money 1,000,000,000; hD unchanged (the same object).
//   Plan 2 (P3): Exit hD (2,000,000,000) with 60 % to the listed Regular entry: round(2,000,000,000 x 6000 / 10000) =
//     1,200,000,000 into a new holding of C; unallocated 2,000,000,000 - 1,200,000,000 = 800,000,000, kept as cash (tick on);
//     after 3,000,000,000 - 2,000,000,000 + 1,200,000,000 = 2,200,000,000.
//   Plan 3 (D98): C holds Hotel in two included folios, +0.30 Cr (300,000,000) and -0.001 Cr (-1,000,000). A New Addition
//     of Hotel for C: "use Top-Up" (one folio is above zero). Top-Up of the positive folio by 10 % of C's portfolio of
//     299,000,000 (CR-0070, D467): round(299,000,000 x 1000 / 10000) = 29,900,000 -> 329,900,000; the negative folio
//     unchanged; after 299,000,000 + 1,000,000,000 (Foxtrot) + 29,900,000 = 1,328,900,000.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { FundChoice, ScenarioOutcome, ScenarioPlan, ScenarioRow, ScenarioRowId } from '../../../app/src/model/scenario.ts';
import { applyScenario, holdsListedFund, REASON, universeOfList } from '../../../app/src/engine/scenario.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { heldByClient, heldChoice, worksheetFundList } from '../../../app/src/views/worksheet-fund-list.ts';
import { performanceSourcesFrom } from '../../../app/src/data/performance-sources.ts';
import type { BlockText } from '../../../app/src/data/refdata.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';

const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const C = 'cl_c' as ClientId;
const E = 'cl_e' as ClientId;
const CLIENTS = [{ id: C }, { id: E }];
const CR = 1_000_000_000;
const EXCLUDED = { status: 'excluded', reason: 'zero-value' } as unknown as Holding['inclusion'];
function mk(id: string, name: string, key: string | null, client: ClientId, cr: number | null, over: Partial<Holding> = {}): Holding {
  return {
    id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name,
    instrument: key === null ? null : { productClass: 'MF', vendorKey: key, nameKey: key.toLowerCase(), resolution: { method: 'vendor-key', confidence: 'exact' } },
    clientLabel: 'Sample ' + client, clientId: client, distributorLabel: 'North', distributorId: 'di_n' as Holding['distributorId'],
    accountId: ('ac_' + client) as Holding['accountId'], productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false,
    categoryLabel: 'Base File Category', assetLabel: 'Equity', assetClass: 'Equity', amcLabel: 'Sample AMC', liquidity: 'T+3', folios: [], folioIds: [],
    purchaseDate: present(20000, 'date', P), units: present(1, 'units', P), invested: present((cr ?? 0) * 0.8, 'cr', P),
    cmv: cr === null ? missing(STATUS.NOT_APPLICABLE, 'no value') : present(cr, 'cr', P),
    fileGain: present(0, 'cr', P), xirr: present(1, 'pct', P), bmXirr: present(1, 'pct', P), holdingDays: present(1, 'days', P),
    mergeGaps: [], inclusion: { status: 'included' }, ...over,
  };
}
const REG = 'Echo Midcap Fund-Reg(G)';
const DIR = 'Echo Midcap Fund-Direct Plan(G)';
const GOLF = 'Golf Small Cap Fund-Reg(G)';
const HOTEL = 'Hotel Value Fund-Reg(G)';
const PMSKEY = 'India Value PMS';
const listed = (key: string, list: 'MF_PERF' | 'MF_PERF_DIRECT' | 'PMS_PERF' = 'MF_PERF'): Extract<FundChoice, { kind: 'listed' }> => ({
  kind: 'listed', list, key, name: key, productClass: list === 'PMS_PERF' ? 'PMS' : 'MF', assetClass: 'Hybrid', product: 'Listed Product', category: 'Listed Category',
});
const rid = (s: string): ScenarioRowId => s as ScenarioRowId;
const na = (fund: FundChoice, client: ClientId, paise: number): ScenarioRow => ({ id: rid('r1'), action: 'New Addition', fund, client, add: { basis: 'amount', paise }, rationale: '' });
const plan = (rows: unknown[], cash = false): ScenarioPlan => ({ rows: rows as ScenarioRow[], keepUnallocatedAsCash: cash });
const refused = (...reasons: string[]): ScenarioOutcome => ({ kind: 'refused', refusals: reasons.map((reason, i) => ({ rowId: rid(`r${i + 1}`), row: i + 1, reason })) });
const applied = (o: ScenarioOutcome): Extract<ScenarioOutcome, { kind: 'applied' }> => {
  assert.equal(o.kind, 'applied', JSON.stringify(o));
  return o as Extract<ScenarioOutcome, { kind: 'applied' }>;
};
const lastAdded = (o: ScenarioOutcome): Holding => applied(o).after.filter((h) => h.id.startsWith('hp'))[0]!;

const hD = mk('hD', 'Echo Midcap Fund - Direct Plan - Growth', REG, C, 2);
const hO = mk('hO', 'Foxtrot Liquid Fund-Reg(G)', 'Foxtrot Liquid Fund-Reg(G)', E, 1);
const F = [hD, hO];
const hX = mk('hX', GOLF, GOLF, C, null, { inclusion: EXCLUDED, assetClass: 'Debt' });
const hN = mk('hN', HOTEL, HOTEL, C, -0.001);
const hNpos = mk('hNp', HOTEL, HOTEL, C, 0.3);
const hP = mk('hP', PMSKEY, PMSKEY, C, 3, { instrument: { productClass: 'PMS', vendorKey: PMSKEY, nameKey: 'india value pms', resolution: { method: 'vendor-key', confidence: 'exact' } } });
const hU = mk('hU', 'Unmatched Name Fund', null, C, 1);

describe('W-136 item 1 (D94 (1)): already held only through an INCLUDED holding of the same fund and plan', () => {
  test('P1: the Regular entry for the client holding the Direct plan: APPLIED (was "use Top-Up"); hand-worked plan 1', () => {
    const o = applied(applyScenario(plan([na(listed(REG), C, CR)]), F, CLIENTS));
    const added = lastAdded(o);
    assert.deepEqual([added.instrumentName, added.instrument?.vendorKey, added.clientId, added.assetClass, added.product, added.cmv], [REG, REG, C, 'Hybrid', 'Listed Product', present(1, 'cr', { sources: [SRC], method: "engine: value after the analyst's plan (W-130)" })]);
    assert.deepEqual(o.changes.filter((c) => c.holdingId.startsWith('hp')).map((c) => [c.before, c.after]), [[0, 1_000_000_000]]);
    assert.equal(o.after.find((h) => h.id === hD.id), hD, 'the Direct holding unchanged (the same object)');
    assert.deepEqual(o.totals, { portfolio: 3_000_000_000, portfolioAfter: 4_000_000_000, released: 0, deployed: 1_000_000_000, unallocated: -1_000_000_000, keptAsCash: 0, freshMoney: 1_000_000_000, rowsMovingMoney: 1 });
  });
  test('P2: for another client the new holding is named as the list (was the Direct holding\'s name on the Regular key)', () => {
    assert.equal(lastAdded(applyScenario(plan([na(listed(REG), E, CR)]), F, CLIENTS)).instrumentName, REG);
  });
  test('P3: Exit of the Direct holding into the listed Regular entry: APPLIED (was "money cannot go into the fund it leaves"); hand-worked plan 2', () => {
    const o = applied(applyScenario(plan([{ id: rid('r1'), action: 'Exit', holdingIds: ['hD'], client: C, destinations: [{ fund: listed(REG), share: { basis: 'pct', bp: 6000 } }], rationale: '' }], true), F, CLIENTS));
    assert.deepEqual([lastAdded(o).instrumentName, lastAdded(o).clientId], [REG, C]);
    assert.deepEqual(o.changes.map((c) => [c.holdingId, c.before, c.after]), [['hD', 2_000_000_000, 0], [lastAdded(o).id, 0, 1_200_000_000]]);
    assert.deepEqual(o.totals, { portfolio: 3_000_000_000, portfolioAfter: 2_200_000_000, released: 2_000_000_000, deployed: 1_200_000_000, unallocated: 800_000_000, keptAsCash: 800_000_000, freshMoney: 0, rowsMovingMoney: 1 });
  });
  test('P3b: Exit of a Regular holding into its own listed key is still "money cannot go into the fund it leaves"', () => {
    const hR = mk('hR', REG, REG, C, 2);
    assert.deepEqual(applyScenario(plan([{ id: rid('r1'), action: 'Exit', holdingIds: ['hR'], client: C, destinations: [{ fund: listed(REG), share: { basis: 'pct', bp: 10000 } }], rationale: '' }]), [hR, hO], CLIENTS), refused(REASON.sameFund));
  });
  test('P4, P5, P6: the client\'s only holding is EXCLUDED: a new holding beside it, with the list\'s classification; Top-Up still refused', () => {
    const o = applied(applyScenario(plan([na(listed(GOLF), C, CR)]), [hX, hO], CLIENTS));
    assert.equal(o.after.find((h) => h.id === hX.id), hX, 'the excluded holding stays as it is');
    assert.deepEqual([lastAdded(o).clientId, lastAdded(o).assetClass, lastAdded(o).cmv.kind === 'value' && lastAdded(o).cmv.v], [C, 'Hybrid', 1]);
    assert.equal(o.totals.portfolio, 1_000_000_000, 'the excluded holding is outside every figure');
    assert.deepEqual(applyScenario(plan([{ id: rid('r1'), action: 'Top-Up', holdingIds: ['hX'], client: C, add: { basis: 'amount', paise: CR }, rationale: '' }]), [hX, hO], CLIENTS), refused(REASON.noValueAdd));
    assert.equal(lastAdded(applyScenario(plan([na(listed(GOLF), E, CR)]), [hX, hO], CLIENTS)).assetClass, 'Hybrid', 'P6: the list\'s class, not the excluded holding\'s Debt');
  });
  test('the held path: the client\'s own EXCLUDED holding is not "held" (a new holding, the template from the listed holding)', () => {
    const o = applied(applyScenario(plan([na({ kind: 'held', holdingIds: ['hX' as HoldingId] }, C, CR)]), [hX, hO], CLIENTS));
    assert.deepEqual([lastAdded(o).instrumentName, lastAdded(o).assetClass], [GOLF, 'Debt']);
  });
  test('P9: a listed MF key equal to a held PMS key is not held: APPLIED; the PMS entry itself is held', () => {
    assert.equal(lastAdded(applyScenario(plan([na(listed(PMSKEY), C, CR)]), [hP, hO], CLIENTS)).instrument?.productClass, 'MF');
    assert.deepEqual(applyScenario(plan([na(listed(PMSKEY, 'PMS_PERF'), C, CR)]), [hP, hO], CLIENTS), refused(REASON.alreadyHolds));
  });
  test('A3: a listed choice with no key is never held through an unmatched holding ("name the fund" if its name is empty)', () => {
    const noKey = { ...listed('x'), key: undefined, name: 'Some Fund' } as unknown as FundChoice;
    assert.equal(applied(applyScenario(plan([na(noKey, C, CR)]), [hU, hO], CLIENTS)).after.length, 3);
    assert.equal(holdsListedFund(hU, { list: 'MF_PERF', key: undefined }), false);
  });
  test('holdsListedFund and universeOfList: the list\'s universe, the plan, inclusion', () => {
    assert.equal(holdsListedFund(hD, { list: 'MF_PERF', key: REG }), false, 'a Direct plan on the Regular key');
    assert.equal(holdsListedFund(mk('r', REG, REG, C, 1), { list: 'MF_PERF', key: REG }), true);
    assert.equal(holdsListedFund(mk('r', REG, REG, C, 1), { list: 'EQUITY_ANALYTICS', key: REG }), true, 'an analytics key is in the MF universe');
    assert.equal(holdsListedFund(mk('r', REG, REG, C, 1), { list: 'NOT_A_LIST', key: REG }), false);
    assert.equal(holdsListedFund(hX, { list: 'MF_PERF', key: GOLF }), false, 'excluded');
    assert.equal(holdsListedFund(hN, { list: 'MF_PERF', key: HOTEL }), true, 'a negative included holding is held (as fact)');
    assert.deepEqual(['MF_PERF', 'MF_PERF_DIRECT', 'SIF_PERF', 'PMS_PERF', 'AIF_PERF', 'EQUITY_ANALYTICS', 'HYBRID_ANALYTICS', 'DEBT_ANALYTICS', 'toString', 7].map(universeOfList),
      ['MF', 'MF', 'SIF', 'PMS', 'AIF', 'MF', 'MF', 'MF', undefined, undefined]);
  });
  test('known limit (TC-18 A8): a listed DIRECT key is not seen as the Direct holding on the Regular key; the screen hands heldChoice', () => {
    assert.equal(applyScenario(plan([na(listed(DIR, 'MF_PERF_DIRECT'), C, CR)]), F, CLIENTS).kind, 'applied', 'EXPECTED GAP: the engine has no Direct index');
    assert.deepEqual(applyScenario(plan([na({ kind: 'held', holdingIds: ['hD' as HoldingId] }, C, CR)]), F, CLIENTS), refused(REASON.alreadyHolds));
  });
});

describe('W-136 item 2 (D98): a holding below zero', () => {
  test('P7, P7h: the client\'s only included holding is below zero: the "below zero" sentence (was "use Top-Up"); P8 Top-Up refused', () => {
    assert.deepEqual(applyScenario(plan([na(listed(HOTEL), C, CR)]), [hN, hO], CLIENTS), refused(REASON.negative));
    assert.deepEqual(applyScenario(plan([na({ kind: 'held', holdingIds: ['hN' as HoldingId] }, C, CR)]), [hN, hO], CLIENTS), refused(REASON.negative));
    assert.deepEqual(applyScenario(plan([{ id: rid('r1'), action: 'Top-Up', holdingIds: ['hN'], client: C, add: { basis: 'amount', paise: CR }, rationale: '' }]), [hN, hO], CLIENTS), refused(REASON.negative));
  });
  test('beside a folio above zero: "use Top-Up" stays, and the Top-Up of that folio is open (hand-worked plan 3)', () => {
    const fam = [hNpos, hN, hO];
    assert.deepEqual(applyScenario(plan([na(listed(HOTEL), C, CR)]), fam, CLIENTS), refused(REASON.alreadyHolds));
    assert.deepEqual(applyScenario(plan([na({ kind: 'held', holdingIds: ['hNp', 'hN'] as HoldingId[] }, C, CR)]), fam, CLIENTS), refused(REASON.alreadyHolds));
    const o = applied(applyScenario(plan([{ id: rid('r1'), action: 'Top-Up', holdingIds: ['hNp'], client: C, add: { basis: 'pct', bp: 1000 }, rationale: '' }]), fam, CLIENTS));
    assert.deepEqual(o.changes.map((c) => [c.holdingId, c.before, c.after]), [['hNp', 300_000_000, 329_900_000]]);
    assert.equal(o.after.find((h) => h.id === hN.id), hN);
    assert.deepEqual([o.totals.portfolio, o.totals.portfolioAfter, o.totals.deployed], [1_299_000_000, 1_328_900_000, 29_900_000]);
  });
});

describe('W-136 items 3 and 4 (D94 (3)): input outside the types: an existing sentence, never a throw', () => {
  const good = { id: rid('r1'), action: 'Retain', holdingIds: ['hD'], client: C, rationale: '' };
  const exit = (destinations: unknown[]): unknown => ({ id: rid('r1'), action: 'Exit', holdingIds: ['hD'], client: C, destinations, rationale: '' });
  test('a null row, alone and after a good row: "the row\'s action is not recognised" (was a throw)', () => {
    assert.deepEqual(applyScenario(plan([null]), F, CLIENTS), { kind: 'refused', refusals: [{ rowId: undefined, row: 1, reason: REASON.unknownAction }] });
    assert.deepEqual(applyScenario(plan([good, null]), F, CLIENTS), { kind: 'refused', refusals: [{ rowId: undefined, row: 2, reason: REASON.unknownAction }] });
    assert.deepEqual(applyScenario(plan([7, 'x']), F, CLIENTS).kind, 'refused');
  });
  test('a \'held\' fund with no holdingIds: "name the fund" (was a throw), as a destination and as a New Addition', () => {
    assert.deepEqual(applyScenario(plan([exit([{ fund: { kind: 'held' }, share: { basis: 'pct', bp: 10000 } }])]), F, CLIENTS), refused(REASON.nameFund));
    assert.deepEqual(applyScenario(plan([na({ kind: 'held', holdingIds: 'hD' } as unknown as FundChoice, E, CR)]), F, CLIENTS), refused(REASON.nameFund));
  });
  test('item 4: a Partial Rebalance with no redemption, a Top-Up or New Addition with no amount, a null destination', () => {
    assert.deepEqual(applyScenario(plan([{ id: rid('r1'), action: 'Partial Rebalance', holdingIds: ['hD'], client: C, destinations: [], rationale: '' }]), F, CLIENTS), refused(REASON.redeemRange));
    assert.deepEqual(applyScenario(plan([{ id: rid('r1'), action: 'Top-Up', holdingIds: ['hD'], client: C, rationale: '' }]), F, CLIENTS), refused(REASON.addBelowZero));
    assert.deepEqual(applyScenario(plan([{ id: rid('r1'), action: 'New Addition', fund: listed(GOLF), client: C, rationale: '' }]), F, CLIENTS), refused(REASON.addBelowZero));
    assert.deepEqual(applyScenario(plan([exit([null])]), F, CLIENTS), refused(REASON.nameFund));
    // pinned (R2b, already true at the base): a destination with no fund
    assert.deepEqual(applyScenario(plan([exit([{ share: { basis: 'pct', bp: 10000 } }])]), F, CLIENTS), refused(REASON.nameFund));
    // REASON.whole stays for a fraction
    assert.deepEqual(applyScenario(plan([{ id: rid('r1'), action: 'Top-Up', holdingIds: ['hD'], client: C, add: { basis: 'amount', paise: 1.5 }, rationale: '' }]), F, CLIENTS), refused(REASON.whole));
  });
});

describe('W-136 agreement (TC-18 A4): the fund list\'s "held by this client" equals the engine\'s refusal of a New Addition of heldChoice(entry)', () => {
  const blocks: Record<string, unknown> = {
    PRODUCT_CLASS_RULES: JSON.parse(FILE_BLOCK_TEXT('refdata-PRODUCT_CLASS_RULES')!),
    MF_PERF: { [REG]: { type: 'equity', sheet: 'Mid Cap Fund' }, [GOLF]: { type: 'equity', sheet: 'Small cap Fund' }, [HOTEL]: { type: 'equity', sheet: 'Value Fund' }, 'Foxtrot Liquid Fund-Reg(G)': { type: 'debt', sheet: 'Liquid' } },
    MF_PERF_DIRECT: { [DIR]: { type: 'equity', sheet: 'Mid Cap Fund' } },
    PMS_PERF: { [PMSKEY]: { category: 'Multi Cap' } },
  };
  const text: BlockText = (id) => {
    const n = id.replace(/^refdata-/, '');
    return Object.hasOwn(blocks, n) ? JSON.stringify(blocks[n]) : null;
  };
  // C: the Direct plan (hD) and a negative Hotel; E: Regular Echo, an excluded Golf, Foxtrot, the PMS.
  const D = 'cl_d' as ClientId;
  const fam = [hD, mk('hR', REG, REG, E, 1), mk('hX2', GOLF, GOLF, E, null, { inclusion: EXCLUDED }), hN, hO,
    mk('hP2', PMSKEY, PMSKEY, E, 2, { instrument: { productClass: 'PMS', vendorKey: PMSKEY, nameKey: 'india value pms', resolution: { method: 'vendor-key', confidence: 'exact' } } }), mk('hDd', 'Delta Holding Fund', null, D, 1)];
  const clients = [{ id: C }, { id: E }, { id: D }];
  const list = worksheetFundList(performanceSourcesFrom({ blocks: {}, dates: {} }, text), null, fam);
  test('every entry and every client: equal (refused = "use Top-Up" or the "below zero" sentence)', () => {
    assert.equal(list.length, 6);
    let held = 0;
    for (const entry of list) {
      for (const c of clients) {
        const o = applyScenario(plan([na(heldChoice(entry), c.id, CR)]), fam, clients);
        const refusedAsHeld = o.kind === 'refused' && (o.refusals[0]!.reason === REASON.alreadyHolds || o.refusals[0]!.reason === REASON.negative);
        assert.equal(entry.held && heldByClient(entry, c.id), refusedAsHeld, `${entry.choice.key} for ${c.id}: ${JSON.stringify(o.kind === 'refused' ? o.refusals : 'applied')}`);
        if (refusedAsHeld) held++;
      }
    }
    assert.equal(held, 5, 'C: Direct Echo, Hotel (below zero); E: Regular Echo, Foxtrot, the PMS; Golf (excluded) none');
  });
});
