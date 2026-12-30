// covers: U-35 BR-3.6 BR-16.3
// W-276 (CR-0053): where the money of an exit goes. Section 6's place "Reinvest in" under an Exit or a Partial Rebalance row (its
// words, its states, the click that allocates what is left), the picker that offers the funds the client holds before the fund
// list, and the offer to link a separate Top-Up or New Addition to an exit. Then the proof that the portfolio after the plan is
// the same however the plan is entered: on the screen's view-models, on the slide Portfolio Actions and on the workbook's sheet,
// through the real store and wiring. Each rule has a seeded fault its check must catch. Every figure of the hand example is
// worked out by hand (1 Crore = 1,000,000,000 paise). The words and choices are the Moderator's to confirm under the owner's
// delegation of 10 Dec 2026. Synthetic names and figures only.
//
// Hand example (Crore): client A holds Alpha 4.00, Bravo 3.00 and Delta House Note 0.50 (a holding the fund list does not have);
// client B holds Alpha 1.00 and Charlie 2.00. Portfolio 10.50.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { Destination, FundChoice, Quantity, ScenarioPlan, ScenarioRow, ScenarioRowId } from '../../../app/src/model/scenario.ts';
import { applyScenario, REASON } from '../../../app/src/engine/scenario.ts';
import { present } from '../../../app/src/engine/value.ts';
import { createStore, scenarioStatusOf, type AppState, type ScenarioRowInput, type Store } from '../../../app/src/ui/store.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { entry, familyA } from '../../helpers/rebalancing-plan.ts';
import { worksheetFundList, type FundListEntry } from '../../../app/src/views/worksheet-fund-list.ts';
import { afterPlanScreenVM } from '../../../app/src/views/rebalancing-after-screen.ts';
import { c27Rows } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { rebalancingRows } from '../../../app/src/exports/xlsx/sheets/rebalancing.ts';
import {
  addRowInput, fundEntries, heldPicks, linkMovedText, newAdditionInput, linkMoved, pickerVM, rowAmount, rowBase, withDestinationAdded, withDestinationRest, withLinkedRow,
  worksheetVM, WS, type WorksheetVM,
} from '../../../app/src/views/worksheet-vm.ts';

const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const A = 'cl_a' as ClientId;
const B = 'cl_b' as ClientId;
const CLIENTS = [{ id: A, label: 'Sample Client A', displayLabel: null }, { id: B, label: 'Sample Client B', displayLabel: null }];
const CR = 1_000_000_000;
function mk(id: string, name: string, client: ClientId, cr: number, asset: Holding['assetClass'] = 'Equity', matched = true): Holding {
  return {
    id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name,
    instrument: matched ? { productClass: 'MF', vendorKey: name, nameKey: name.toLowerCase(), resolution: { method: 'vendor-key', confidence: 'exact' } } : null,
    clientLabel: `Sample Client ${client.slice(3).toUpperCase()}`, clientId: client, distributorLabel: 'North',
    distributorId: 'di_north' as Holding['distributorId'], accountId: `ac_${client}` as Holding['accountId'],
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: 'Sample Category',
    assetLabel: asset, assetClass: asset, amcLabel: 'Sample AMC', liquidity: 'T+3', folios: ['F-1'], folioIds: [],
    purchaseDate: present(20000, 'date', P), units: present(100_000, 'units', P), invested: present(cr * 0.8, 'cr', P),
    cmv: present(cr, 'cr', P), fileGain: present(cr * 0.2, 'cr', P), xirr: present(10, 'pct', P), bmXirr: present(9, 'pct', P),
    holdingDays: present(400, 'days', P), mergeGaps: [], inclusion: { status: 'included' },
  };
}
const FAMILY = [
  mk('h1', 'Alpha Flexi Cap Fund', A, 4), mk('h2', 'Alpha Flexi Cap Fund', B, 1), mk('h3', 'Bravo Corporate Bond Fund', A, 3, 'Debt'),
  mk('h4', 'Charlie Large Cap Fund', B, 2), mk('h5', 'Delta House Note', A, 0.5, 'Debt', false),
];
const PERF = { MF: { 'Alpha Flexi Cap Fund': { type: 'Equity', sheet: 'Flexi Cap Fund' }, 'Bravo Corporate Bond Fund': { type: 'Debt', sheet: 'Corporate Bond' }, 'Echo Midcap Fund-Reg(G)': { type: 'Equity', sheet: 'Mid Cap Fund' } } };
const LIST: FundListEntry[] = worksheetFundList(PERF as never, {} as never, FAMILY);
const ENTRIES = fundEntries(FAMILY, CLIENTS);
const byId = new Map(FAMILY.map((x) => [x.id, x] as const));
const BLANK: AppState = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] }).get();
const rid = (n: number) => `row:${n}` as ScenarioRowId;
const pct = (bp: number): Quantity => ({ basis: 'pct', bp });
const amt = (paise: number): Quantity => ({ basis: 'amount', paise });
const held = (...ids: string[]): FundChoice => ({ kind: 'held', holdingIds: ids as HoldingId[] });
const ECHO = LIST.find((e) => e.choice.name === 'Echo Midcap Fund-Reg(G)')!.choice;
const exit = (ids: string[], client: string, ...destinations: Destination[]) => ({ action: 'Exit', holdingIds: ids, client, destinations, rationale: '' }) as never as ScenarioRowInput;
const topUp = (ids: string[], client: string, paise: number, rationale = '') => ({ action: 'Top-Up', holdingIds: ids, client, add: amt(paise), rationale }) as never as ScenarioRowInput;
const addition = (fund: FundChoice, client: string, paise: number) => ({ ...newAdditionInput(fund, client), add: amt(paise) }) as ScenarioRowInput;
const planOf = (rows: ScenarioRowInput[], cash = false): ScenarioPlan => ({ rows: rows.map((r, i) => ({ ...r, id: rid(i + 1) }) as ScenarioRow), keepUnallocatedAsCash: cash });
function stateOf(rows: ScenarioRowInput[], cash = false): AppState {
  return { ...BLANK, review: { holdings: FAMILY, clients: CLIENTS, displayUnit: 'crore' } as never, scenario: { plan: planOf(rows, cash), nextRow: rows.length + 1, audit: [] } };
}
type Review = Extract<WorksheetVM, { kind: 'review' }>;
const vmOf = (rows: ScenarioRowInput[], cash = false): Review => {
  const s = stateOf(rows, cash);
  const vm = worksheetVM(s, { status: scenarioStatusOf(s, LIST), list: LIST });
  assert.equal(vm.kind, 'review');
  return vm as Review;
};
const outcomeOf = (rows: ScenarioRowInput[]) => {
  const o = applyScenario(planOf(rows), FAMILY, CLIENTS);
  assert.equal(o.kind, 'applied', JSON.stringify(o));
  return o as Extract<typeof o, { kind: 'applied' }>;
};
/** A check that must fail on a seeded fault. */
const catches = (what: string, f: () => void) => assert.throws(f, assert.AssertionError, `the check catches: ${what}`);

describe('W-276 the place "Reinvest in" under a redeemed row (view-model)', () => {
  const says = (vm: Review, want: unknown[]) => assert.deepEqual([vm.rows[0]!.reinvest!.released, vm.rows[0]!.reinvest!.empty, vm.rows[0]!.unallocated, vm.rows[0]!.reinvest!.rest], want);

  test('an Exit with no fund: the money released and "Not allocated", "kept as cash" only with the tick on', () => {
    says(vmOf([exit(['h4'], 'cl_b')], true), ['2.00 Crore released', 'Not allocated: kept as cash', 'Unallocated 2.00 Crore', null]);
    says(vmOf([exit(['h4'], 'cl_b')]), ['2.00 Crore released', 'Not allocated yet', 'Unallocated 2.00 Crore', null]);
    assert.equal(vmOf([exit(['h4'], 'cl_b')], true).strip.at(-1)!.label, 'Unallocated Balance kept as cash', 'the strip says the same');
    catches('"kept as cash" without the tick', () => says(vmOf([exit(['h4'], 'cl_b')]), ['2.00 Crore released', WS.emptyCash, 'Unallocated 2.00 Crore', null]));
  });

  test('one fund by share, two funds by amount and share: the balance left, and nothing left', () => {
    // 2.00 x 60% = 1.20; left 0.80
    says(vmOf([exit(['h4'], 'cl_b', { fund: ECHO, share: pct(6000) })]), ['2.00 Crore released', null, 'Unallocated 0.80 Crore', 'Allocate the remaining 0.80 Crore']);
    // 0.50 + 75% of 2.00 (1.50) = 2.00; left 0
    const two = vmOf([exit(['h4'], 'cl_b', { fund: ECHO, share: amt(CR / 2) }, { fund: held('h1', 'h2'), share: pct(7500) })]);
    says(two, ['2.00 Crore released', null, null, null]);
    assert.deepEqual(two.rows[0]!.dests!.map((d) => [d.name, d.existing, d.cell.amount, d.cell.pct]), [['Echo Midcap Fund-Reg(G)', false, '0.50', '25.00'], ['Alpha Flexi Cap Fund', true, '1.50', '75.00']]);
  });

  test('a Partial Rebalance that releases nothing yet says so; a refused plan shows no figure; the other actions have no such place', () => {
    const none = vmOf([{ action: 'Partial Rebalance', holdingIds: ['h3'], client: 'cl_a', redeem: amt(0), destinations: [], rationale: '' } as never]);
    says(none, [null, 'No amount is released from this row yet.', null, null]);
    const refused = vmOf([exit(['h4'], 'cl_b', { fund: held('h4'), share: pct(1000) })]);
    says(refused, [null, null, null, null]);
    assert.equal(refused.rows[0]!.refusal, `Row 1: ${REASON.sameFund}.`);
    assert.deepEqual(vmOf([topUp(['h3'], 'cl_a', CR), addition(ECHO, 'cl_a', CR)]).rows.map((r) => r.reinvest), [null, null]);
  });

  test('the released amount stands while ANOTHER row of the plan is refused; the plan\'s own figures do not', () => {
    // a New Addition starts at 0.00, which the engine refuses; the exit of Charlie still releases 2.00
    const vm = vmOf([exit(['h4'], 'cl_b'), addition(ECHO, 'cl_b', 0)]);
    assert.deepEqual([vm.refused, vm.rows[0]!.refusal], [true, null]);
    says(vm, ['2.00 Crore released', 'Not allocated yet', null, null]);
    says(vmOf([exit(['h4'], 'cl_b', { fund: ECHO, share: pct(6000) }), addition(ECHO, 'cl_b', 0)]), ['2.00 Crore released', null, null, null]);
    catches('the amount hidden by the other row', () => says(vm, [null, 'Not allocated yet', null, null]));
  });

  test('"Allocate the remaining": the only fund takes 100%; beside others what is left, to the paisa; never more than the release', () => {
    const rest = (r: ScenarioRowInput, j: number) => {
      const row = planOf([r]).rows[0]!;
      const out = withDestinationRest(row, j, rowAmount(row, rowBase(row, byId)));
      return out === null ? null : (out as { destinations: Destination[] }).destinations.map((d) => d.share);
    };
    assert.deepEqual(rest(exit(['h4'], 'cl_b', { fund: ECHO, share: amt(0) }), 0), [pct(10000)]);
    // 33.33% of 2,000,000,000 = 666,600,000; left 1,333,400,000
    const shares = rest(exit(['h4'], 'cl_b', { fund: ECHO, share: pct(3333) }, { fund: held('h2'), share: amt(5) }), 1)!;
    assert.deepEqual(shares, [pct(3333), amt(1_333_400_000)]);
    const filled = outcomeOf([exit(['h4'], 'cl_b', { fund: ECHO, share: shares[0]! }, { fund: held('h2'), share: shares[1]! })]);
    assert.equal(filled.totals.unallocated, 0);
    assert.equal(rest(exit(['h4'], 'cl_b', { fund: ECHO, share: pct(10000) }, { fund: held('h2'), share: amt(0) }), 1), null, 'nothing left');
    catches('one paisa too few', () => assert.equal(outcomeOf([exit(['h4'], 'cl_b', { fund: ECHO, share: pct(3333) }, { fund: held('h2'), share: amt(1_333_399_999) })]).totals.unallocated, 0));
  });
});

describe('W-276 the picker under a redeemed row: the funds held first, then the fund list', () => {
  const picks = (rows: ScenarioRowInput[], k = 0) => { const p = planOf(rows); return heldPicks(p.rows[k]!, p, ENTRIES, byId, 'crore'); };
  const names = (rows: ScenarioRowInput[], k = 0) => picks(rows, k).map((x) => x.name);

  test('only this client\'s funds, by name, also one the fund list does not have; never the fund the money leaves', () => {
    assert.deepEqual(picks([exit(['h3'], 'cl_a')]).map((x) => [x.name, x.meta, x.choice]), [
      ['Alpha Flexi Cap Fund', 'Equity · Mutual Funds · held: 4.00 Crore now', held('h1', 'h2')],
      ['Delta House Note', 'Debt · Mutual Funds · held: 0.50 Crore now', held('h5')],
    ]);
    assert.deepEqual(names([exit(['h4'], 'cl_b')]), ['Alpha Flexi Cap Fund'], 'B holds no other fund; A\'s are not "held by this client"');
    assert.deepEqual(picks([exit(['h1', 'h2'], 'combined')]).map((x) => x.meta), [
      'Debt · Mutual Funds · held by Sample Client A: 3.00 Crore now', 'Equity · Mutual Funds · held by Sample Client B: 2.00 Crore now', 'Debt · Mutual Funds · held by Sample Client A: 0.50 Crore now',
    ], 'a row of several clients names who holds the fund');
  });

  test('a fund another row redeems is not offered (the engine takes no money into it)', () => {
    const rows = [exit(['h3'], 'cl_a'), exit(['h1'], 'cl_a')];
    assert.deepEqual(names(rows), ['Delta House Note']);
    const bad = applyScenario(planOf([exit(['h3'], 'cl_a', { fund: held('h1'), share: pct(10000) }), exit(['h1'], 'cl_a')]), FAMILY, CLIENTS);
    assert.equal(bad.kind === 'refused' && bad.refusals[0]!.reason, REASON.inRow(2), 'the reason it is not offered');
  });

  test('every fund offered as held is accepted by the engine, and the money lands in that holding', () => {
    for (const r of [exit(['h3'], 'cl_a'), exit(['h4'], 'cl_b'), exit(['h1', 'h2'], 'combined')]) {
      for (const p of picks([r])) {
        const o = outcomeOf([{ ...r, destinations: [{ fund: p.choice, share: pct(10000) }] } as ScenarioRowInput]);
        assert.equal(o.totals.unallocated, 0, p.name);
        assert.ok(o.changes.some((c) => (p.holdingIds as readonly string[]).includes(c.holdingId) && c.after > c.before), p.name);
      }
    }
  });

  test('the two groups: a fund offered as held is not listed twice; the search reads both; the typed name is not offered for a held name', () => {
    const p = planOf([exit(['h3'], 'cl_a')]);
    const heldNow = heldPicks(p.rows[0]!, p, ENTRIES, byId, 'crore');
    const ctx = { holdings: FAMILY, clients: CLIENTS };
    const all = pickerVM(LIST, '', ctx, null, heldNow);
    assert.deepEqual([all.held.map((x) => x.name), all.results.map((x) => x.name), all.status], [['Alpha Flexi Cap Fund', 'Delta House Note'], ['Bravo Corporate Bond Fund', 'Echo Midcap Fund-Reg(G)'], '4 funds match.']);
    const q = pickerVM(LIST, 'delta house', ctx, null, heldNow);
    assert.deepEqual([q.held.map((x) => x.name), q.results.length, q.status], [['Delta House Note'], 0, '1 fund matches.']);
    assert.equal(pickerVM(LIST, 'delta house note', ctx, null, heldNow).typed, null);
    assert.deepEqual(pickerVM(LIST, 'delta house note', ctx).typed?.choice, { kind: 'typed', name: 'delta house note' }, 'without the held funds only the typed name was offered');
    assert.deepEqual(pickerVM(LIST, '', ctx).held, [], 'a New Addition has no held group');
    catches('a held fund listed twice', () => assert.equal(pickerVM(LIST, '', ctx).results.some((x) => x.name === 'Alpha Flexi Cap Fund'), false));
  });
});

describe('W-276 the picker: what a held fund is called, and what is not held', () => {
  // the base file writes the fund out; the matcher resolved it to the list's own name
  const FILE = 'Golf Focused Fund - Regular Plan - Growth';
  const LISTED = 'Golf Focused Fund-Reg(G)';
  const golf = mk('h6', FILE, A, 1);
  const book = [...FAMILY, { ...golf, instrument: { ...golf.instrument!, vendorKey: LISTED, nameKey: LISTED.toLowerCase() } } as Holding];
  const list = worksheetFundList({ MF: { ...PERF.MF, [LISTED]: { type: 'Equity', sheet: 'Focused Fund' } } } as never, {} as never, book);
  const p = planOf([exit(['h3'], 'cl_a')]);
  const heldOf = (holdings: Holding[]) => heldPicks(p.rows[0]!, p, fundEntries(holdings, CLIENTS), new Map(holdings.map((x) => [x.id, x] as const)), 'crore');
  const find = (text: string) => pickerVM(list, text, { holdings: book, clients: CLIENTS }, null, heldOf(book));

  test('a holding named otherwise than its list entry is found by both names, once, and says its list name', () => {
    assert.deepEqual(list.find((e) => e.choice.name === LISTED)!.heldHoldingIds, ['h6'], 'the example is one: the list marks it as held');
    for (const text of [FILE, LISTED, LISTED.toLowerCase(), 'golf focused fund-reg', 'golf regular plan', 'golf']) {
      const vm = find(text);
      assert.deepEqual([vm.held.map((x) => [x.name, x.choice]), vm.results, vm.status], [[[FILE, held('h6')]], [], '1 fund matches.'], text);
    }
    assert.equal(find('golf').held[0]!.meta, `Equity · Mutual Funds · held: 1.00 Crore now · in the fund list as ${LISTED}`);
    assert.deepEqual([find(FILE).typed, find(LISTED).typed], [null, null], 'neither name is offered as a typed one');
    assert.deepEqual([find('').held.length, find('').results.some((x) => x.name === LISTED)], [3, false], 'listed once');
    assert.equal(find('golf midcap').held.length, 0, 'the words must all stand in one name');
    assert.ok(!find('alpha').held[0]!.meta.includes('fund list'), 'the same name is not said twice');
  });

  test('a holding of zero, with no value or below zero is not offered as held', () => {
    const none = (cmv: Holding['cmv']) => heldOf([...FAMILY, { ...golf, cmv }]).map((x) => x.name);
    assert.ok(none(present(1, 'cr', P)).includes(FILE));
    for (const cmv of [present(0, 'cr', P), present(-1, 'cr', P), { kind: 'missing', reason: 'blank' } as never]) assert.deepEqual(none(cmv), ['Alpha Flexi Cap Fund', 'Delta House Note'], JSON.stringify(cmv));
  });
});

describe('W-276 the engine: a proposed fund that is held already (unchanged; proved here)', () => {
  test('Exit Bravo (A, 3.00) into Alpha: A\'s own Alpha 4.00 becomes 7.00, one holding fewer, nothing added; B\'s Alpha untouched', () => {
    const o = outcomeOf([exit(['h3'], 'cl_a', { fund: held('h1', 'h2'), share: pct(10000) })]);
    assert.deepEqual(o.changes.map((c) => [c.holdingId, c.before, c.after]), [['h1', 4 * CR, 7 * CR], ['h3', 3 * CR, 0]]);
    assert.deepEqual(o.after.map((x) => x.id), ['h1', 'h2', 'h4', 'h5'], 'merged with the holding: counted once');
    assert.equal(o.after[1], FAMILY[1]);
  });

  test('a fund only another client holds: a new holding of the exiting client, with the held fund\'s classification; the other client\'s is untouched', () => {
    const o = outcomeOf([exit(['h4'], 'cl_b', { fund: held('h3'), share: pct(10000) })]);
    const added = o.after.at(-1)!;
    assert.deepEqual([added.instrumentName, added.clientId, added.assetClass, added.cmv.kind === 'value' && added.cmv.v], ['Bravo Corporate Bond Fund', B, 'Debt', 2]);
    assert.ok(o.after.includes(FAMILY[2]!));
  });

  // what the portfolio is, without the ids that say which row made a new holding
  const portfolio = (rows: ScenarioRowInput[]) => {
    const o = outcomeOf(rows);
    return { totals: { ...o.totals, rowsMovingMoney: 0 }, byClient: o.byClient, after: o.after.map(({ id: _i, accountId: _a, ...x }) => x) };
  };
  const pairs: [string, ScenarioRowInput[], ScenarioRowInput[]][] = [
    ['Top-Up of a held fund', [exit(['h3'], 'cl_a', { fund: held('h1'), share: pct(10000) })], [exit(['h3'], 'cl_a'), topUp(['h1'], 'cl_a', 3 * CR)]],
    ['New Addition of a listed fund', [exit(['h4'], 'cl_b', { fund: ECHO, share: amt(CR) })], [exit(['h4'], 'cl_b'), addition(ECHO, 'cl_b', CR)]],
    ['New Addition of a fund another client holds', [exit(['h4'], 'cl_b', { fund: held('h3'), share: pct(10000) })], [exit(['h4'], 'cl_b'), addition(held('h3'), 'cl_b', 2 * CR)]],
  ];
  for (const [name, together, apart] of pairs) {
    test(`the same portfolio entered as "Exit + proposed fund" or as two rows: ${name}`, () => {
      assert.deepEqual(portfolio(together), portfolio(apart));
      const short = apart.map((r) => ('add' in r ? { ...r, add: amt((r.add as { paise: number }).paise - 1) } : r)) as ScenarioRowInput[];
      catches('one paisa of difference', () => assert.deepEqual(portfolio(together), portfolio(short)));
    });
  }
});

describe('W-276 the offer to link a separate Top-Up or New Addition to an exit', () => {
  const offers = (rows: ScenarioRowInput[], k = 1) => vmOf(rows).rows[k]!.links;
  const Q = [{ exitRowId: 'row:1', question: 'Fund this from the exit of Bravo Corporate Bond Fund?' }];

  test('offered: an Exit with no fund and a Top-Up or New Addition of the same client, no larger than the release', () => {
    assert.deepEqual(offers([exit(['h3'], 'cl_a'), topUp(['h1'], 'cl_a', 3 * CR)]), Q);
    assert.deepEqual(offers([exit(['h3'], 'cl_a'), addition(ECHO, 'cl_a', CR)]), Q);
    assert.deepEqual(vmOf([exit(['h3'], 'cl_a'), topUp(['h1'], 'cl_a', CR)]).rows[0]!.links, [], 'beside the separate row only');
  });

  test('not offered: another client, an exit that has a fund, more than is released, a Partial Rebalance, a combined row, a refused row', () => {
    const not: [string, ScenarioRowInput[]][] = [
      ['another client', [exit(['h4'], 'cl_b'), topUp(['h1'], 'cl_a', CR)]],
      ['the exit has a fund', [exit(['h3'], 'cl_a', { fund: ECHO, share: pct(100) }), topUp(['h1'], 'cl_a', CR)]],
      ['more than is released', [exit(['h3'], 'cl_a'), topUp(['h1'], 'cl_a', 3 * CR + 10_000_000)]],
      ['a Partial Rebalance', [{ action: 'Partial Rebalance', holdingIds: ['h3'], client: 'cl_a', redeem: pct(5000), destinations: [], rationale: '' } as never, topUp(['h1'], 'cl_a', CR)]],
      ['a combined row', [exit(['h3'], 'cl_a'), topUp(['h1', 'h2'], 'combined', CR)]],
      ['no amount typed yet (refused)', [exit(['h3'], 'cl_a'), addition(ECHO, 'cl_a', 0)]],
      ['no exit', [topUp(['h3'], 'cl_a', CR), topUp(['h1'], 'cl_a', CR)]],
    ];
    for (const [why, rows] of not) assert.deepEqual(offers(rows), [], why);
    catches('an offer to another client', () => assert.deepEqual(offers([exit(['h4'], 'cl_b'), topUp(['h1'], 'cl_a', CR)]), Q));
  });

  test('several exits: the one of the same amount first', () => {
    const rows = [exit(['h3'], 'cl_a'), exit(['h5'], 'cl_a'), topUp(['h1'], 'cl_a', CR / 2)];
    assert.deepEqual(offers(rows, 2).map((o) => o.exitRowId), ['row:2', 'row:1']);
  });

  const link = (rows: ScenarioRowInput[]) => { const p = planOf(rows); return withLinkedRow(p.rows[0]!, p.rows[1]!, byId, 'crore')!; };
  test('one click gives the plan entered by hand; both rationales are kept, the second under its own fund\'s name', () => {
    const linked = link([{ ...exit(['h3'], 'cl_a'), rationale: 'Sell.' } as ScenarioRowInput, topUp(['h1'], 'cl_a', CR, 'Buy.')]);
    assert.deepEqual(linked, { ...exit(['h3'], 'cl_a', { fund: held('h1'), share: amt(CR) }), rationale: 'Sell. Alpha Flexi Cap Fund: Buy.' });
    assert.deepEqual(link([exit(['h3'], 'cl_a'), addition(ECHO, 'cl_a', 3 * CR)]), exit(['h3'], 'cl_a', { fund: ECHO, share: pct(10000) }));
    const before = outcomeOf([exit(['h3'], 'cl_a'), topUp(['h1'], 'cl_a', CR)]);
    const after = outcomeOf([linked]);
    assert.deepEqual(after.after, before.after, 'the same holdings after the plan');
  });

  test('an amount typed as the screen shows the release is the whole release: no false "more is being invested"', () => {
    // the exit releases 3.00 as shown; 3.004 typed elsewhere reads 3.00 too, 0.004 Crore more than is released
    const rows = [exit(['h3'], 'cl_a'), topUp(['h1'], 'cl_a', 3 * CR + 4_000_000)];
    assert.deepEqual(offers(rows), Q);
    const o = outcomeOf([link(rows)]);
    assert.deepEqual([o.totals.unallocated, o.totals.released, o.totals.deployed], [0, 3 * CR, 3 * CR]);
  });

  test('a link that moves the amount says so, with the exact rupees; one that keeps it says nothing', () => {
    const moved = (paise: number, from = 'h3') => { const p = planOf([exit([from], 'cl_a'), topUp(['h1'], 'cl_a', paise)]); return linkMoved(p.rows[0]!, p.rows[1]!, byId, 'crore'); };
    // 3.00 Crore = 3,00,00,000 rupees
    assert.equal(moved(3 * CR + 4_000_000), 'Amount set to the full release, \u20b93,00,00,000.');
    assert.equal(moved(3 * CR - 4_000_000), 'Amount set to the full release, \u20b93,00,00,000.');
    assert.equal(linkMovedText(123_456_705), 'Amount set to the full release, \u20b912,34,567.05.', 'paise only where there are some');
    assert.equal(moved(3 * CR), null, 'the same amount');
    assert.equal(moved(CR), null, 'a smaller amount is kept to the paisa');
    catches('a silent move', () => assert.equal(moved(3 * CR + 4_000_000), null));
  });
});

describe('W-276 the same portfolio on the screen, the slide and the workbook (the real store, family-a)', () => {
  const EXIT = '360 ONE Multi Asset Allocation Fund-Reg(G)';
  const INTO = '360 ONE Flexicap Fund-Reg(G)';
  const add = (s: Store, row: ScenarioRowInput) => s.dispatch({ type: 'plan-row-add', row });
  const clientOf = (s: Store, fund: string) => entry(s, fund).clients.find((c) => c.label === 'Sample Client A')!;
  const base = (): Store => { const s = familyA(); add(s, addRowInput(entry(s, EXIT), clientOf(s, EXIT).client as string, 'Exit', null)!); return s; };
  const together = (fund: (s: Store) => FundChoice): Store => {
    const s = base();
    const row = s.get().scenario.plan.rows[0]!;
    const one = { ...withDestinationAdded(row, fund(s))!, id: row.id } as ScenarioRow;
    s.dispatch({ type: 'plan-row-change', id: row.id, row: withDestinationRest(one, 0, clientOf(s, EXIT).paise)! });
    return s;
  };
  const screen = (s: Store) => {
    const g = s.get();
    assert.ok(g.afterPlan, 'the plan is applied');
    const vm = afterPlanScreenVM(g.afterPlan!, g.review!, { thresholdPct: 0, selected: null });
    assert.equal(vm.kind, 'after');
    // the one part that shows the link: the table of proposed funds
    const { proposed: _p, miss: _m, ...rest } = vm as Extract<typeof vm, { kind: 'after' }>;
    // a new holding's internal id is made from the row that adds it; it is shown nowhere
    return JSON.parse(JSON.stringify(rest).replace(/"hp_[0-9a-f]+"/g, '"new holding"')) as unknown;
  };
  const worksheet = (s: Store): Review => worksheetVM(s.get(), { status: s.scenarioStatus(), list: s.fundList() }) as Review;
  const heldFund = (s: Store): FundChoice => ({ kind: 'held', holdingIds: entry(s, INTO).holdingIds });
  const newFund = (s: Store): FundChoice => s.fundList()!.find((e) => !e.held && e.choice.list === 'MF_PERF' && e.choice.assetClass === 'Equity')!.choice;

  for (const [name, fund, second] of [
    ['a fund already held (Top-Up)', heldFund, (s: Store): ScenarioRowInput => addRowInput(entry(s, INTO), clientOf(s, INTO).client as string, 'Top-Up', amt(clientOf(s, EXIT).paise))!],
    ['a new fund (New Addition)', newFund, (s: Store): ScenarioRowInput => ({ ...newAdditionInput(newFund(s), clientOf(s, EXIT).client as string), add: amt(clientOf(s, EXIT).paise) }) as ScenarioRowInput],
  ] as const) {
    test(`${name}: one row or two give the same holdings, mixes, overlap and totals; linking in one click gives the first`, () => {
      const one = together(fund);
      const two = base();
      add(two, second(two));
      assert.deepEqual(screen(one), screen(two));
      assert.deepEqual(worksheet(one).strip, worksheet(two).strip);
      assert.equal(worksheet(one).line, 'Reconciled: the proposed amounts net to zero.');
      // the link: on the slide and in the workbook the fund stands beside the exit, or in a row of its own
      const a = c27Rows(worksheet(one));
      const b = c27Rows(worksheet(two));
      const bought = worksheet(two).rows[1]!.name;
      assert.deepEqual([a.length, a[0]!.funds.map((f) => f[0])], [2, [bought]], 'the exit with its proposed fund, and the total');
      // CR-0052: a fund bought in a row of its own stands in the proposed funds, with its amount and no share of an exit
      assert.deepEqual([b.length, b[0]!.funds, b[1]!.funds], [3, [], [[bought, a[0]!.funds[0]![1].replace(/ \/ .*$/, ' / -')]]]);
      assert.deepEqual(a.at(-1)!.cells, b.at(-1)!.cells, 'the same totals');
      const sheet = (s: Store) => rebalancingRows({ kind: 'plan', vm: worksheet(s), asOnText: null });
      assert.ok(JSON.stringify(sheet(one)[0]).includes(JSON.stringify(bought)));
      assert.deepEqual(sheet(one).slice(1), sheet(two).slice(2), 'the workbook\'s totals and notes');
      // the click (remove, then change), as the section dispatches it
      const offer = worksheet(two).rows[1]!.links;
      assert.deepEqual(offer.map((o) => o.question), [`Fund this from the exit of ${EXIT}?`]);
      const [x, y] = two.get().scenario.plan.rows;
      const linked = withLinkedRow(x!, { ...y!, rationale: '' } as ScenarioRow, new Map(two.get().review!.holdings.map((q) => [q.id, q] as const)), two.get().review!.displayUnit)!;
      two.dispatch({ type: 'plan-row-remove', id: y!.id });
      catches('the exit alone', () => assert.deepEqual(screen(one), screen(two)));
      two.dispatch({ type: 'plan-row-change', id: x!.id, row: linked });
      assert.deepEqual(two.get().scenario.plan.rows, one.get().scenario.plan.rows, 'the plan entered by hand');
      assert.deepEqual(screen(one), screen(two));
    });
  }
});

describe('W-276 on screen (Node render)', () => {
  type W = (p: unknown) => unknown;
  type El = { tag: string; props: Record<string, unknown> };
  const elementsOf = (node: unknown): El[] => {
    const out: El[] = [];
    const walk = (n: unknown): void => {
      if (n === null || n === undefined || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      const v = n as { type: unknown; props: Record<string, unknown> };
      if (typeof v.type === 'function') return walk((v.type as (p: unknown) => unknown)(v.props));
      if (typeof v.type === 'string') out.push({ tag: v.type, props: v.props });
      walk(v.props.children);
    };
    walk(node);
    return out;
  };
  const calls: string[] = [];
  const FNS = new Proxy({}, { get: (_t, k) => (...a: unknown[]) => { calls.push(`${String(k)}:${a.join(',')}`); } });
  const NO_UI = { open: null, fundKey: null, errors: {}, picker: null };
  const draw = async (rows: ScenarioRowInput[], ui: object = NO_UI, cash = false) => {
    const Worksheet = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's6-rebalancing.tsx')))['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: vmOf(rows, cash), ui, fns: FNS });
    const els = elementsOf(tree);
    const at = (id: string) => els.find((e) => e.props.id === id);
    const ids = new Set(els.map((e) => e.props.id));
    for (const e of els) {
      for (const d of `${e.props['aria-describedby'] ?? ''} ${e.props['aria-labelledby'] ?? ''}`.split(' ').filter(Boolean)) assert.ok(ids.has(d), `${String(e.props.id)}: ${d} exists`);
      if (e.tag === 'button') assert.ok(e.props.type === 'button' || e.props.type === 'submit', 'a native button: Tab reaches it, Enter and Space press it');
    }
    return { r: render(tree), els, at };
  };

  test('an Exit row says where its money goes without anything opened: "Reinvest in", the amount, "Not allocated", "Choose fund" as the main button', async () => {
    const { r, at } = await draw([exit(['h4'], 'cl_b')], NO_UI, true);
    assert.equal(r.byId.get('ws-row-1-reinvest'), 'Reinvest in 2.00 Crore released Not allocated: kept as cash Choose fund');
    assert.deepEqual([at('ws-row-1-reinvest')!.props.role, at('ws-row-1-reinvest')!.props['aria-labelledby']], ['group', 'ws-row-1-reinvest-head']);
    assert.equal(at('ws-row-1-add-dest')!.props.class, 'btn btn-primary');
    assert.equal(at('ws-row-1-add-dest')!.props['aria-describedby'], 'ws-row-1-reinvest-head ws-row-1-empty ws-row-1-n ws-row-1-name');
    assert.ok(r.text.indexOf('Unallocated Balance kept as cash') < r.text.indexOf('Instrument Name'), 'the totals stand above the table');
  });

  test('with a fund: "+ Add another fund", "Unallocated", and the click that allocates the rest', async () => {
    const { r, at } = await draw([exit(['h4'], 'cl_b', { fund: held('h1', 'h2'), share: pct(6000) })]);
    assert.equal(r.byId.get('ws-row-1-add-dest'), '+ Add another fund');
    assert.equal(r.byId.get('ws-row-1-unallocated'), 'Unallocated 0.80 Crore');
    assert.equal(r.byId.get('ws-row-1-d0-rest'), 'Allocate the remaining 0.80 Crore');
    assert.equal(at('ws-row-1-empty'), undefined);
    calls.length = 0;
    (at('ws-row-1-d0-rest')!.props.onClick as () => void)();
    assert.deepEqual(calls, ['onDestRest:row:1,0']);
  });

  test('after a link that moved the amount: one line under that exit, read out with the amount', async () => {
    const text = linkMovedText(2 * CR);
    const rows = [exit(['h4'], 'cl_b', { fund: held('h2'), share: pct(10000) }), exit(['h3'], 'cl_a', { fund: held('h1'), share: pct(10000) })];
    const { r, at } = await draw(rows, { ...NO_UI, linked: { serial: 1, rowId: 'row:1', text } });
    assert.equal(r.byId.get('ws-row-1-linked'), text);
    assert.ok(String(at('ws-row-1-d0-amount')!.props['aria-describedby']).split(' ').includes('ws-row-1-linked'));
    assert.equal(at('ws-row-2-linked'), undefined);
    assert.equal((await draw(rows)).at('ws-row-1-linked'), undefined);
  });

  test('the picker: the held funds under their heading, then the fund list under its own', async () => {
    const { r, els, at } = await draw([exit(['h3'], 'cl_a')], { ...NO_UI, picker: { target: 'row:1', query: '', client: '' } });
    assert.deepEqual([r.byId.get('ws-pick-held-head'), r.byId.get('ws-pick-results-head')], ['Already held by this client', 'Fund list']);
    assert.ok(els.some((e) => e.tag === 'label' && e.props.for === 'ws-pick-search' && render(h('p', null, e.props.children as never)).text === WS.searchDest));
    const buttons = els.filter((e) => /^ws-pick-[hr]\d+$/.test(String(e.props.id))).map((e) => e.props.id);
    assert.deepEqual(buttons, ['ws-pick-h0', 'ws-pick-h1', 'ws-pick-r1', 'ws-pick-r2']);
    assert.equal(at('ws-pick-held')!.props['aria-labelledby'], 'ws-pick-held-head');
    const both = await draw([exit(['h1', 'h2'], 'combined')], { ...NO_UI, picker: { target: 'row:1', query: '', client: '' } });
    assert.equal(both.r.byId.get('ws-pick-held-head'), 'Already held by these clients');
  });

  test('the offer beside a separate Top-Up: the question and one button, tied to it and to the row; nothing without an exit', async () => {
    const { r, at } = await draw([exit(['h3'], 'cl_a'), topUp(['h1'], 'cl_a', CR)]);
    assert.equal(r.byId.get('ws-row-2-link0-q'), 'Fund this from the exit of Bravo Corporate Bond Fund?');
    assert.equal(r.byId.get('ws-row-2-link0'), 'Yes, link them');
    assert.equal(at('ws-row-2-link0')!.props['aria-describedby'], 'ws-row-2-link0-q ws-row-2-n ws-row-2-name');
    calls.length = 0;
    (at('ws-row-2-link0')!.props.onClick as () => void)();
    assert.deepEqual(calls, ['onLink:row:2,row:1']);
    assert.equal((await draw([topUp(['h1'], 'cl_a', CR)])).at('ws-row-1-link0'), undefined);
  });
});
