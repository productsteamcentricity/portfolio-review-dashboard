// covers: U-35 BR-3.6
// W-138: the view-model of section 6's manual worksheet, part 1 (app/src/views/worksheet-vm.ts), against the ticket's hand
// example and the ticket check TC-18's hand-worked two-folio case and parser table, every figure worked out by hand (1 Crore
// = 1,000,000,000 paise), never from the code under test. The owner's rulings 29 to 32: a manual worksheet, facts only. The
// rules tested here are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them), never
// the owner's rulings: SET 33 (D98 entries, D99 the action rule and the parser, D100 wordings, D101 Total Portfolio CMV),
// TC-18 B1 to B11 (binding), SET 32 (D95). Synthetic family and fund names only.
//
// Hand example (the ticket; Crore): h1 Alpha Flexi Cap Fund (client A) 4.00, h2 Alpha (B) 1.00, h3 Bravo Corporate Bond Fund
// (A) 3.00, h4 Charlie Large Cap Fund (B) 2.00; portfolio 10.00.
//   row 1 Exit h4 (B): 2.00 released.  row 2 Partial Alpha "All clients (combined)" 50 %: 50 % of 5.00 = 2.50, "of 5.00".
//   row 3 Top-Up h3 by amount 1.00: 1.00 of 3.00 = 33.33 % (3333 bp).
//   Boxes: Exit 1 instrument 2.00 20.00 %; Partial Rebalance 1 instrument 2.50 25.00 %; Top-Up 1 instrument 1.00 10.00 %;
//   Retain and New Addition 0 instruments 0.00 0.00 %. Strip: 10.00 | 2.00 + 2.50 = 4.50 | 45.00 % | 1.00 | 4.50 - 1.00 = 3.50.
//   E8: Partial h3 0.75 and Top-Up h1 1.00: 0.75 - 1.00 = -0.25.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { ScenarioOutcome, ScenarioRow, ScenarioRowId } from '../../../app/src/model/scenario.ts';
import { createStore, scenarioStatusOf, type AppState } from '../../../app/src/ui/store.ts';
import { applyScenario, REASON } from '../../../app/src/engine/scenario.ts';
import { present, missing } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { OBSERVATIONS_EMPTY, RB_NOT_APPLIED, rebalancingRefusal } from '../../../app/src/views/observations-vm.ts';
import { holdSheetVM } from '../../../app/src/views/rebalancing-after.ts';
import { rebalancingRows, REBALANCING_NOTE_UNITS, REBALANCING_NOTE_WHOLE } from '../../../app/src/exports/xlsx/sheets/rebalancing.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { planByAmount } from '../../helpers/plans-by-amount.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import {
  withoutRowErrors, addFormBase, addRowInput, bpText, changeAction, clientChoices, commitField, entryOptionText, fullText, fundEntries, HELD_ACTIONS, moneyText,
  balanceLine, formQuantity, moneySaid, noAmountLine, noFundAmountLine, otherBox, parseAmount, parsePercent, portfolioShare, rowAmount, rowBase, rupeesText, unitsLine, wholeUnitsLine, withDestinationRest, withoutAmount, withWhen,
  worksheetVM as worksheetVMOf, WS, x1, type WorksheetVM,
} from '../../../app/src/views/worksheet-vm.ts';

const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const A = 'cl_a' as ClientId;
const B = 'cl_b' as ClientId;
const CLIENTS = [{ id: A, label: 'Sample Client A', displayLabel: null }, { id: B, label: 'Sample Client B', displayLabel: null }];
const CR = 1_000_000_000;
function mk(id: string, name: string, client: ClientId, cr: number, asset: Holding['assetClass'] = 'Equity', over: Partial<Holding> = {}): Holding {
  return {
    id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name,
    instrument: { productClass: 'MF', vendorKey: name, nameKey: name.toLowerCase(), resolution: { method: 'vendor-key', confidence: 'exact' } },
    clientLabel: `Sample Client ${client.slice(3).toUpperCase()}`, clientId: client, distributorLabel: 'North',
    distributorId: 'di_north' as Holding['distributorId'], accountId: `ac_${client}` as Holding['accountId'],
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: 'Sample Category',
    assetLabel: asset, assetClass: asset, amcLabel: 'Sample AMC', liquidity: 'T+3', folios: ['F-1'], folioIds: [],
    purchaseDate: present(20000, 'date', P), units: present(10_000, 'units', P), invested: present(cr * 0.8, 'cr', P),
    cmv: present(cr, 'cr', P), fileGain: present(cr * 0.2, 'cr', P), xirr: present(10, 'pct', P), bmXirr: present(9, 'pct', P),
    holdingDays: present(400, 'days', P), mergeGaps: [], inclusion: { status: 'included' }, ...over,
  };
}
const h1 = mk('h1', 'Alpha Flexi Cap Fund', A, 4);
const h2 = mk('h2', 'Alpha Flexi Cap Fund', B, 1);
const h3 = mk('h3', 'Bravo Corporate Bond Fund', A, 3, 'Debt');
const h4 = mk('h4', 'Charlie Large Cap Fund', B, 2);
const FAMILY = [h1, h2, h3, h4];

/** W-139 (D120 (a)): the view-model takes the store's reading; these held-fund plans hold no listed fund, so the list is
 * null here (the same figures as with the real list: proved in worksheet-screen-2.test.ts). */
const worksheetVM = (s: AppState): WorksheetVM => worksheetVMOf(s, { status: scenarioStatusOf(s, null), list: null });
const BLANK: AppState = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] }).get();
const rid = (n: number) => `row:${n}` as ScenarioRowId;
/** A state with a synthetic review (the fields the worksheet reads) and a plan whose rows get ids row:1, row:2, ... */
function stateOf(holdings: Holding[], rows: Omit<ScenarioRow, 'id'>[], o: { cash?: boolean; unit?: 'crore' | 'lakh' } = {}): AppState {
  const plan = { rows: rows.map((r, i) => ({ ...r, id: rid(i + 1) }) as ScenarioRow), keepUnallocatedAsCash: o.cash ?? false };
  return { ...BLANK, review: { holdings, clients: CLIENTS, displayUnit: o.unit ?? 'crore' } as never, scenario: { plan, nextRow: rows.length + 1, audit: [] } };
}
type Review = Extract<WorksheetVM, { kind: 'review' }>;
type Applied = Extract<ScenarioOutcome, { kind: 'applied' }>;
const reviewVM = (s: AppState): Review => {
  const vm = worksheetVM(s);
  assert.equal(vm.kind, 'review');
  return vm as Review;
};
const boxLine = (vm: Review) => vm.boxes.map((b) => `${b.action}|${b.countText}|${b.amountText}|${b.pctText}`);
const strip = (vm: Review) => vm.strip.map((x) => `${x.label}=${x.text}`);
const entryOf = (vm: Review, name: string) => vm.entries.find((e) => e.name === name && !e.own)!;

const HAND = (): Omit<ScenarioRow, 'id'>[] => {
  const e = fundEntries(FAMILY, CLIENTS);
  const by = (n: string) => e.find((x) => x.name === n)!;
  return [
    addRowInput(by('Charlie Large Cap Fund'), 'combined', 'Exit', null)!,
    addRowInput(by('Alpha Flexi Cap Fund'), 'combined', 'Partial Rebalance', { basis: 'pct', bp: 5000 })!,
    addRowInput(by('Bravo Corporate Bond Fund'), 'combined', 'Top-Up', { basis: 'amount', paise: 1 * CR })!,
  ] as never;
};

describe('W-138 worksheet view-model: the hand example, figure by figure', () => {
  test('entries: one per fund; Alpha held by A and B with the client choice "<client> (<amount> <unit>)" (D100)', () => {
    const e = fundEntries(FAMILY, CLIENTS);
    assert.deepEqual(e.map((x) => [x.key, x.holdingIds.join(','), x.group]), [
      ['k|MF|Alpha Flexi Cap Fund|R', 'h1,h2', 'Equity · Mutual Funds'],
      ['k|MF|Bravo Corporate Bond Fund|R', 'h3', 'Debt · Mutual Funds'],
      ['k|MF|Charlie Large Cap Fund|R', 'h4', 'Equity · Mutual Funds'],
    ]);
    assert.deepEqual(clientChoices(e[0]!, 'crore'), [
      { value: 'combined', label: 'All clients (combined)' },
      { value: 'cl_a', label: 'Sample Client A (4.00 Crore)' }, { value: 'cl_b', label: 'Sample Client B (1.00 Crore)' },
    ]);
    assert.equal(clientChoices(e[1]!, 'crore'), null, 'one client: no choice');
    // one client named, not combined; the Exit of h4 names client B
    assert.deepEqual(HAND()[0], { action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [], rationale: '' });
    assert.deepEqual((HAND()[1] as { holdingIds: string[]; client: string }).holdingIds, ['h1', 'h2']);
    assert.equal((HAND()[1] as { client: string }).client, 'combined');
  });

  test('rows, boxes and the strip of the hand example', () => {
    const vm = reviewVM(stateOf(FAMILY, HAND()));
    assert.equal(vm.refused, false);
    const [r1, r2, r3] = vm.rows;
    assert.deepEqual([r1!.n, r1!.name, r1!.clientText, r1!.amount], [1, 'Charlie Large Cap Fund', 'Sample Client B', { kind: 'exit', text: '2.00', pct: '100.00' }]);
    assert.deepEqual([r2!.amount, r2!.ofText, r2!.clientSelect?.value], [{ kind: 'qty', basis: 'pct', amount: '2.50', pct: '50.00' }, 'of 5.00', 'combined']);
    assert.equal(r2!.clientText, 'All clients (combined)');
    // CR-0073: a narrow list: "All clients" and how many; the client chosen stands whole under it where the list is too narrow for the name
    assert.deepEqual([r2!.clientSelect!.options.map((x) => x.label), r2!.clientSelect!.whole], [['All clients (2)', 'Sample Client A (4.00 Crore)', 'Sample Client B (1.00 Crore)'], null]);
    const one = (label: string): unknown => {
      const s = stateOf(FAMILY, [{ ...HAND()[1]!, holdingIds: ['h1'], client: A } as never]);
      return reviewVM({ ...s, review: { ...s.review!, clients: [{ ...CLIENTS[0]!, label }, CLIENTS[1]!] } } as AppState).rows[0]!.clientSelect!.whole;
    };
    assert.deepEqual([one('Sample Client A'), one('Sample Fern')], ['Sample Client A', null]);
    assert.deepEqual([r3!.amount, r3!.ofText], [{ kind: 'qty', basis: 'amount', amount: '1.00', pct: '33.33' }, 'of 3.00']);
    assert.deepEqual(boxLine(vm), [
      'Exit|1 instrument|2.00|20.00% of portfolio', 'Retain|0 instruments|0.00|0.00% of portfolio',
      'Partial Rebalance|1 instrument|2.50|25.00% of portfolio', 'New Addition|0 instruments|0.00|0.00% of portfolio',
      'Top-Up|1 instrument|1.00|10.00% of portfolio',
    ]);
    assert.deepEqual(strip(vm), ['Total Portfolio CMV=10.00', 'Amount Being Rebalanced=4.50', '% of Portfolio Rebalanced=45.00%', 'Proposed for Redeployment=1.00', 'Unallocated Balance=3.50']);
    assert.equal(vm.line, '3.50 Crore of released proceeds are not yet allocated to a proposed fund.');
    const on = reviewVM(stateOf(FAMILY, HAND(), { cash: true }));
    assert.equal(on.strip[4]!.label, 'Unallocated Balance kept as cash');
    assert.equal(on.cash, true);
    assert.equal(on.line, null, 'D116 (F3): tick on and above zero: no "not yet allocated" sentence');
  });

  test('Exit + Partial box amounts equal totals.released; the Top-Up box equals totals.deployed (in this piece)', () => {
    const s = stateOf(FAMILY, HAND());
    const out = applyScenario(s.scenario.plan, FAMILY, CLIENTS) as Extract<ScenarioOutcome, { kind: 'applied' }>;
    assert.equal(out.totals.released, 4.5 * CR);
    assert.equal(out.totals.deployed, 1 * CR);
    const vm = reviewVM(s);
    const amt = (a: string) => vm.boxes.find((b) => b.action === a)!.amountText;
    assert.equal(moneyText(out.totals.released, 'crore'), '4.50');
    assert.deepEqual([amt('Exit'), amt('Partial Rebalance'), amt('Top-Up')], ['2.00', '2.50', moneyText(out.totals.deployed, 'crore')]);
  });

  test('E8: below zero, "More is being invested (0.25 Crore) than is being released. The plan needs a funding source."', () => {
    const e = fundEntries(FAMILY, CLIENTS);
    const bravo = e.find((x) => x.name.startsWith('Bravo'))!;
    const alpha = e.find((x) => x.name.startsWith('Alpha'))!;
    const vm = reviewVM(stateOf(FAMILY, [
      addRowInput(bravo, 'combined', 'Partial Rebalance', { basis: 'amount', paise: 750_000_000 })!,
      addRowInput(alpha, 'cl_a', 'Top-Up', { basis: 'amount', paise: CR })!,
    ] as never, { cash: true }));
    assert.equal(vm.strip[4]!.text, '-0.25');
    assert.equal(vm.strip[4]!.negative, true);
    assert.equal(vm.strip[4]!.label, 'Unallocated Balance', 'below zero nothing is kept as cash');
    assert.equal(vm.line, 'More is being invested (0.25 Crore) than is being released. The plan needs a funding source.');
    assert.equal(vm.rows[1]!.clientText, 'Sample Client A');
    assert.equal(vm.rows[1]!.clientSelect?.value, 'cl_a');
  });

  test('an empty plan: the strip is the review\'s total and zeros, Reconciled; the Lakh unit names itself (B1)', () => {
    const vm = reviewVM(stateOf(FAMILY, []));
    assert.deepEqual(strip(vm), ['Total Portfolio CMV=10.00', 'Amount Being Rebalanced=0.00', '% of Portfolio Rebalanced=0.00%', 'Proposed for Redeployment=0.00', 'Unallocated Balance=0.00']);
    assert.equal(vm.line, WS.reconciled);
    const lakh = reviewVM(stateOf(FAMILY, HAND(), { unit: 'lakh' }));
    assert.equal(lakh.strip[0]!.text, '1,000.00');
    assert.equal(lakh.line, '350.00 Lakh of released proceeds are not yet allocated to a proposed fund.');
    assert.equal(x1('lakh'), 'Type an amount in Lakh, for example 1.25.');
  });
});

describe('W-138: a fund held in two folios by one client (TC-18 hand-worked case, to the paisa)', () => {
  const f1 = mk('f1', 'Alpha Flexi Cap Fund', A, 3);
  const f2 = mk('f2', 'Alpha Flexi Cap Fund', A, 1.5);
  const HS = [f1, f2];
  const entry = fundEntries(HS, CLIENTS)[0]!;
  const run = (action: 'Exit' | 'Partial Rebalance' | 'Top-Up', q: { basis: 'amount'; paise: number } | { basis: 'pct'; bp: number } | null) => {
    const s = stateOf(HS, [addRowInput(entry, 'combined', action, q)!] as never);
    const out = applyScenario(s.scenario.plan, HS, CLIENTS) as Extract<ScenarioOutcome, { kind: 'applied' }>;
    assert.equal(out.kind, 'applied');
    return { vm: reviewVM(s), d: out.changes.map((c) => c.after - c.before) };
  };
  test('one entry, one client, both folios: no client choice', () => {
    assert.deepEqual([entry.holdingIds, entry.clients.length, clientChoices(entry, 'crore')], [['f1', 'f2'], 1, null]);
  });
  // CR-0070, by hand: 20,000 units worth 4.50 Crore, 225,000 paise each; 1.00 Crore is 4,444.444 units, 2,222.222 of each folio's 10,000, at
  // 300,000 and 150,000 paise: Rs 66,66,666.00 and Rs 33,33,333.00 (it was split by value alone: 66,66,666.67 and 33,33,333.33)
  test('Exit 3,000,000,000 + 1,500,000,000; Partial 1.00 Cr is 4,444.444 units: -666,666,600 / -333,333,300', () => {
    const ex = run('Exit', null);
    assert.deepEqual(ex.d, [-3_000_000_000, -1_500_000_000]);
    assert.deepEqual([ex.vm.rows[0]!.amount, ex.vm.boxes[0]!.amountText], [{ kind: 'exit', text: '4.50', pct: '100.00' }, '4.50']);
    const p = run('Partial Rebalance', { basis: 'amount', paise: CR });
    assert.deepEqual(p.d, [-666_666_600, -333_333_300]);
    assert.deepEqual([p.vm.rows[0]!.amount, p.vm.rows[0]!.ofText], [{ kind: 'qty', basis: 'amount', amount: '1.00', pct: '22.22' }, 'of 4.50']);
  });
  test('Partial 50 %: -1,500,000,000 / -750,000,000; 33.33 %: 1,499,850,000 = -999,900,000 / -499,950,000', () => {
    assert.deepEqual(run('Partial Rebalance', { basis: 'pct', bp: 5000 }).d, [-1_500_000_000, -750_000_000]);
    const p = run('Partial Rebalance', { basis: 'pct', bp: 3333 });
    assert.deepEqual(p.d, [-999_900_000, -499_950_000]);
    assert.equal(p.vm.rows[0]!.amount.kind === 'qty' && p.vm.rows[0]!.amount.amount, '1.50', '1,499,850,000 paise shown to two decimals');
  });
  test('Top-Up 1.00 Cr: +666,666,667 / +333,333,333; 10 %: +300,000,000 / +150,000,000', () => {
    assert.deepEqual(run('Top-Up', { basis: 'amount', paise: CR }).d, [666_666_667, 333_333_333]);
    assert.deepEqual(run('Top-Up', { basis: 'pct', bp: 1000 }).d, [300_000_000, 150_000_000]);
  });
  test('D116 (revises D98): an excluded folio is not offered; a below-zero folio is its own entry, "(<client>, value below zero)"', () => {
    const f3 = mk('f3', 'Alpha Flexi Cap Fund', A, 0.5, 'Equity', { inclusion: { status: 'excluded', reasons: [] as never } });
    const f4 = mk('f4', 'Alpha Flexi Cap Fund', A, -0.2);
    const all = [f1, f2, f3, f4];
    const e = fundEntries(all, CLIENTS);
    assert.deepEqual(e.map((x) => [x.key, x.holdingIds.join(','), x.own, x.belowZero]), [
      ['k|MF|Alpha Flexi Cap Fund|R', 'f1,f2', false, false], ['h|f4', 'f4', true, true],
    ]);
    assert.ok(!e.some((x) => x.holdingIds.includes('f3' as HoldingId)), 'the excluded folio is in no entry');
    const plan = { rows: [{ ...addRowInput(e[0]!, 'combined', 'Exit', null)!, id: rid(1) } as ScenarioRow], keepUnallocatedAsCash: false };
    assert.equal(applyScenario(plan, all, CLIENTS).kind, 'applied');
    assert.equal(entryOptionText(e[1]!, { rows: [], keepUnallocatedAsCash: false }), 'Alpha Flexi Cap Fund (Sample Client A, value below zero)');
    const neg = stateOf(all, [addRowInput(e[1]!, 'combined', 'Exit', null)!] as never);
    assert.equal(reviewVM(neg).rows[0]!.refusal, `Row 1: ${REASON.negative}.`);
  });
  test('D116: a client whose ONLY folio of a fund is excluded: that fund is not in the list; the other client\'s holding stays', () => {
    const x = mk('x1', 'Golf Value Fund', A, 0.7, 'Equity', { inclusion: { status: 'excluded', reasons: [] as never } });
    const y = mk('y1', 'Hotel Gilt Fund', A, 0.3, 'Debt', { inclusion: { status: 'excluded', reasons: [] as never } });
    const yb = mk('y2', 'Hotel Gilt Fund', B, 0.4, 'Debt');
    const e = fundEntries([f1, x, y, yb], CLIENTS);
    assert.deepEqual(e.map((z) => [z.name, z.holdingIds.join(','), z.clients.map((c) => c.client).join(',')]), [
      ['Alpha Flexi Cap Fund', 'f1', 'cl_a'], ['Hotel Gilt Fund', 'y2', 'cl_b'],
    ]);
    // no row can be made for an excluded holding through the screen: every entry and every client choice holds included ones only
    for (const z of e) for (const ch of ['combined', 'cl_a', 'cl_b']) {
      for (const act of HELD_ACTIONS) {
        const row = addRowInput(z, ch, act, { basis: 'amount', paise: 1 }) as { holdingIds: string[] } | null;
        assert.ok(row && !row.holdingIds.includes('x1') && !row.holdingIds.includes('y1'));
      }
    }
  });
  test('B3: a Direct plan and its Regular twin are two entries; an unresolved holding is keyed by its name, tagged', () => {
    const d = mk('d1', 'Alpha Flexi Cap Fund - Direct Plan', A, 1, 'Equity', { instrument: { ...f1.instrument!, vendorKey: 'Alpha Flexi Cap Fund' } });
    const u = mk('u1', 'Some Unlisted Fund', A, 1, 'Equity', { instrument: null });
    const e = fundEntries([f1, d, u], CLIENTS);
    assert.deepEqual(e.map((x) => x.key), ['k|MF|Alpha Flexi Cap Fund|R', 'k|MF|Alpha Flexi Cap Fund|D', 'n|some unlisted fund']);
  });
});

describe('CR-0070: a sale is worked in units behind the amount (D467)', () => {
  // by hand, in Lakh (D487: a share is sold whole): 400.00 in 123 shares is 32,520,325.2 paise each; 100.00 typed, or 25 %, is 30.75, so 31
  // shares, worth 1,008,130,081 paise = 100.81
  const dear = mk('q1', 'Quebec Traders Ltd.', A, 4, 'Equity', {
    units: present(123, 'units', P), product: 'Direct Equity', productLabel: 'Direct Equity',
    instrument: { productClass: 'EQUITY', nameKey: 'quebec traders', resolution: { method: 'none', confidence: 'unmatched' } },
  });
  const GILT = { kind: 'typed', name: 'Echo Gilt Fund' } as const;
  const HUNDRED = { basis: 'amount', paise: CR } as const;
  const sale = (redeem: object, destinations: object[] = []) => ({ action: 'Partial Rebalance', holdingIds: ['q1'], client: 'cl_a', redeem, destinations, rationale: '' });
  const vmOf = (...rows: object[]): Review => reviewVM(stateOf([dear, h4], rows as never, { unit: 'lakh' }));
  const figures = (vm: Review) => vm.strip.slice(1).map((x) => x.text);
  test('the box keeps what was typed; what is released, left and counted is the money of the units', () => {
    const typed = vmOf(sale(HUNDRED));
    assert.deepEqual(typed.rows[0]!.amount, { kind: 'qty', basis: 'amount', amount: '100.00', pct: '25.00' });
    assert.deepEqual([typed.rows[0]!.unallocated, typed.rows[0]!.reinvest?.released], ['Unallocated 100.81 Lakh', '100.81 Lakh released']);
    assert.deepEqual(figures(typed), ['100.81', '16.80%', '0.00', '100.81']);
    assert.equal(boxLine(typed)[2], 'Partial Rebalance|1 instrument|100.81|16.80% of portfolio');
    const byPct = vmOf(sale({ basis: 'pct', bp: 2500 }));
    assert.deepEqual(byPct.rows[0]!.amount, { kind: 'qty', basis: 'pct', amount: '100.81', pct: '25.00' });
    assert.deepEqual(figures(byPct), figures(typed), 'the amount and the percent it comes to: the same units');
  });
  test('money typed to take the whole of the sale takes the whole: a proposed fund by amount or by percent, a New Addition, "Allocate the remaining"', () => {
    const byAmount = vmOf(sale(HUNDRED, [{ fund: GILT, share: HUNDRED }]));
    // the share boxes are of what the 31 shares bring; the fund says the money it takes for the 100.00 typed
    assert.deepEqual(byAmount.rows[0]!.dests!.map((d) => [d.cell, d.release, d.units]), [[{ kind: 'qty', basis: 'amount', amount: '100.00', pct: '100.00' }, 1_008_130_081, '\u20b91,00,81,301']]);
    const byPct = vmOf(sale(HUNDRED, [{ fund: GILT, share: { basis: 'pct', bp: 10000 } }]));
    assert.deepEqual(byPct.rows[0]!.dests!.map((d) => d.cell), [{ kind: 'qty', basis: 'pct', amount: '100.81', pct: '100.00' }]);
    const beside = vmOf(sale(HUNDRED), { action: 'New Addition', fund: GILT, client: 'cl_a', add: HUNDRED, rationale: '' });
    assert.deepEqual([beside.rows[1]!.amount, boxLine(beside)[3]], [{ kind: 'add', basis: 'amount', amount: '100.00', pct: '25.00' }, 'New Addition|1 instrument|100.81|16.80% of portfolio']);
    const part = { ...sale(HUNDRED, [{ fund: GILT, share: { basis: 'pct', bp: 6000 } }, { fund: { kind: 'typed', name: 'Kilo Bond Fund' }, share: { basis: 'amount', paise: 0 } }]), id: rid(1) } as unknown as ScenarioRow;
    const rest = withDestinationRest(part, 1, vmOf(part).rows[0]!.dests![1]!.release)!;
    for (const vm of [byAmount, byPct, beside, vmOf(rest)]) {
      assert.equal(vm.refused, false);
      assert.deepEqual([figures(vm), vm.line, vm.rows[0]!.reinvest?.rest ?? null], [['100.81', '16.80%', '100.81', '0.00'], WS.reconciled, null]);
    }
    assert.deepEqual(vmOf(rest).rows[0]!.unallocated, null);
  });
});

describe('CR-0070: the units behind the amounts, read only (D467; the owner: "should show the units accordingly")', () => {
  // by hand: 10,000 units of each; h1 4,000 rupees a unit, h2 1,000, h3 3,000, h4 2,000
  const none = mk('p1', 'Sigma Strategy', B, 2, 'Equity', { units: missing(STATUS.NOT_AVAILABLE, 'blank') });
  const tango = mk('t1', 'Tango Value Fund', A, 1);
  const GILT = { kind: 'typed', name: 'Echo Gilt Fund' } as const;
  const pct = (bp: number) => ({ basis: 'pct', bp });
  const row = (action: string, id: string, over: object = {}) => ({ action, holdingIds: [id], client: 'cl_a', rationale: '', ...(action === 'Exit' || action === 'Partial Rebalance' ? { destinations: [] } : {}), ...over });

  test('the text: Indian grouping, three decimals', () => {
    assert.deepEqual([32400.123, 1234567.8, 0.5].map(unitsLine), ['32,400.123 units', '12,34,567.800 units', '0.500 units']);
  });
  test('each row: sold; bought at the review\'s value per unit; no units on file says so (CR-0073); nothing for a Retain, a New Addition or no money', () => {
    // Exit h4: all 10,000. Alpha 50 % of both: 10,000 of 20,000. Top-Up h3 1.00 Crore: 3,333.333. Sigma 25 % in rupees.
    const vm = reviewVM(stateOf([...FAMILY, none, tango], [
      ...HAND(), row('Retain', 't1'), { action: 'New Addition', fund: GILT, client: 'cl_a', add: { basis: 'amount', paise: CR }, rationale: '' }, row('Partial Rebalance', 'p1', { client: 'cl_b', redeem: pct(2500) }),
    ] as never));
    assert.deepEqual(vm.rows.map((r) => r.units), ['10,000.000 units', '10,000.000 units', '3,333.333 units', null, null, WS.noUnits]);
    assert.equal(vm.unitsNote, `${WS.units} ${WS.unitsNone} ${WS.unitsNew}`);
    assert.equal(reviewVM(stateOf(FAMILY, [row('Partial Rebalance', 'h3', { redeem: { basis: 'amount', paise: 0 } })] as never)).rows[0]!.units, null);
  });
  test('CR-0073: worked in rupees, under the amount: a sale, a top-up, money into a fund its client holds; in part; not before an amount, nor for a fund new to the client', () => {
    const part = mk('t2', 'Tango Value Fund', B, 1, 'Equity', { units: missing(STATUS.NOT_AVAILABLE, 'blank') }), into = (id: string) => [{ fund: { kind: 'held', holdingIds: [id] }, share: pct(4000) }];
    const said = (r: object): unknown[] => reviewVM(stateOf([...FAMILY, none, tango, part], [r] as never)).rows.flatMap((x) => [x.units, ...(x.dests ?? []).map((d) => d.units)]);
    assert.equal(WS.noUnits, 'no units on file: worked in rupees');
    assert.deepEqual([
      row('Exit', 'p1', { client: 'cl_b' }), row('Top-Up', 't2', { client: 'cl_b', add: pct(1000) }), row('Partial Rebalance', 'h4', { client: 'cl_b', redeem: pct(2500), destinations: into('p1') }),
      row('Partial Rebalance', 'h3', { redeem: pct(2500), destinations: into('p1') }), { action: 'New Addition', fund: { kind: 'held', holdingIds: ['p1'] }, client: 'cl_a', add: pct(100), rationale: '' },
    ].map(said), [[WS.noUnits], [WS.noUnits], ['2,500.000 units', WS.noUnits], ['2,500.000 units', null], [null]]);
    assert.deepEqual(said(row('Exit', 't1', { holdingIds: ['t1', 't2'], client: 'combined' })), [`in part, ${WS.noUnits}`]);
    assert.deepEqual(said(row('Partial Rebalance', 'p1', { client: 'cl_b', redeem: pct(0) })), [null]);
  });
  test('a proposed fund held already shows what it buys, a new one none; the holdings before and after, in units', () => {
    // 25 % of h3 is 2,500 units, 0.75 Crore: 40 % (0.30) into Alpha of the same client is 750 units, 60 % (0.45) into a new fund
    const plan = [row('Partial Rebalance', 'h3', { redeem: pct(2500), destinations: [{ fund: { kind: 'held', holdingIds: ['h1'] }, share: pct(4000) }, { fund: GILT, share: pct(6000) }] })];
    const vm = reviewVM(stateOf(FAMILY, plan as never));
    assert.deepEqual([vm.rows[0]!.units, vm.rows[0]!.dests!.map((d) => d.units)], ['2,500.000 units', ['750.000 units', null]]);
    const empty = { held: null, perUnit: null, sold: null, bought: null, left: null };
    assert.deepEqual(vm.moves, [
      { client: 'Sample Client A', name: 'Alpha Flexi Cap Fund', folio: 'F-1', held: 10_000, perUnit: 4_000, sold: null, bought: 750, left: 10_750, note: null },
      { client: 'Sample Client A', name: 'Bravo Corporate Bond Fund', folio: 'F-1', held: 10_000, perUnit: 3_000, sold: 2_500, bought: null, left: 7_500, note: null },
      { client: 'Sample Client A', name: 'Echo Gilt Fund', folio: '', ...empty, note: 'units at the NAV of the day of purchase' },
    ]);
    assert.equal(vm.unitsNote, `${WS.units} ${WS.unitsNew}`);
    // the workbook's plan sheet: the same, under the plan; its amounts are the money of the units
    const sheet = rebalancingRows({ kind: 'plan', vm, asOnText: null }).map((r) => r.map((c) => (c === null ? null : (c as { v: unknown }).v)));
    const at = sheet.findIndex((r) => r[2] === 'Units held');
    assert.deepEqual(sheet.slice(at - 1), [
      [], ['Client', 'Instruments Name', 'Units held', 'Value per unit (\u20b9)', 'Folio', 'Units sold', 'Units bought', 'Units left', 'Note'],
      ['Sample Client A', 'Alpha Flexi Cap Fund', 10_000, 4_000, 'F-1', null, 750, 10_750, null],
      ['Sample Client A', 'Bravo Corporate Bond Fund', 10_000, 3_000, 'F-1', 2_500, null, 7_500, null],
      ['Sample Client A', 'Echo Gilt Fund', null, null, '', null, null, null, 'units at the NAV of the day of purchase'],
      [REBALANCING_NOTE_UNITS],
    ]);
  });
  test('the workbook\'s plan, by hand: what each "% Allocation" is of, a New Addition\'s too, and the sentence that says so', () => {
    // 25 % of Bravo's 3.00; a New Addition of 0.24 to client B, who holds 3.00 (Alpha 1.00, Charlie 2.00): 8 %; one of 5 % of A's 7.00: 0.35
    const vm = reviewVM(stateOf(FAMILY, [
      row('Partial Rebalance', 'h3', { redeem: pct(2500) }), { action: 'New Addition', fund: GILT, client: 'cl_b', add: { basis: 'amount', paise: 240_000_000 }, rationale: '' },
      { action: 'New Addition', fund: GILT, client: 'cl_a', add: pct(500), rationale: '' },
    ] as never));
    const sheet = rebalancingRows({ kind: 'plan', vm, asOnText: null }).map((r) => r.map((c) => (c === null ? null : (c as { v: unknown }).v)));
    assert.deepEqual(sheet.slice(0, 3).map((r) => r.slice(0, 5)), [
      ['Sample Client A', 'Bravo Corporate Bond Fund', 0.75, 25, 'Partial Rebalance'], ['Sample Client B', 'Echo Gilt Fund', 0.24, 8, 'New Addition'], ['Sample Client A', 'Echo Gilt Fund', 0.35, 5, 'New Addition'],
    ]);
    assert.equal(sheet.filter((r) => r[0] === '% Allocation is a share of the holding; for a New Addition, of the portfolio of the client it names.').length, 1);
  });
  test('a sale\'s units stand while another row is refused; its proposed funds and the holdings wait for the plan', () => {
    const vm = reviewVM(stateOf(FAMILY, [
      row('Partial Rebalance', 'h3', { redeem: pct(2500), destinations: [{ fund: { kind: 'held', holdingIds: ['h1'] }, share: pct(4000) }] }), { action: 'New Addition', fund: GILT, client: 'cl_a', add: { basis: 'amount', paise: 0 }, rationale: '' },
    ] as never));
    assert.deepEqual([vm.refused, vm.rows[0]!.units, vm.rows[0]!.dests![0]!.units, vm.moves, vm.unitsNote], [true, '2,500.000 units', null, [], null]);
  });
  test('a plan that moves nothing has no units and no words on them', () => {
    const vm = reviewVM(stateOf(FAMILY, [row('Retain', 'h3')] as never));
    assert.deepEqual([vm.moves, vm.unitsNote, reviewVM(stateOf(FAMILY, [])).unitsNote], [[], null, null]);
    assert.ok(!rebalancingRows({ kind: 'plan', vm, asOnText: null }).some((r) => r.some((c) => c !== null && (c as { v: unknown }).v === 'Units held')));
  });
});

describe('D487: whole units said at the row and at the fund, a difference never silent (hand figures)', () => {
  // 50 shares at 1,30,000 rupees, 0.65 Crore; 1,000.5 units of an ETF at 250; one unit of a PMS, 2.00 Crore
  const cls = (h: Holding, productClass: 'EQUITY' | 'ETF' | 'PMS'): Holding => ({ ...h, instrument: { ...h.instrument!, productClass } });
  const kilo = cls(mk('k1', 'Kilo Industries Limited', A, 0.65, 'Equity', { units: present(50, 'units', P), product: 'Direct Equity' }), 'EQUITY');
  const etf = cls(mk('e1', 'Sierra Index ETF', A, 0.0250125, 'Equity', { units: present(1000.5, 'units', P), product: 'ETF' }), 'ETF');
  const pms = cls(mk('p1', 'Sigma Strategy', A, 2, 'Equity', { units: present(1, 'units', P), product: 'PMS' }), 'PMS');
  const GILT = { kind: 'typed', name: 'Echo Gilt Fund' } as const, BOND = { kind: 'typed', name: 'Kilo Bond Fund' } as const;
  const amt = (paise: number) => ({ basis: 'amount', paise }), pct = (bp: number) => ({ basis: 'pct', bp });
  const sale = (paise: number, destinations: object[] = [], id = 'k1') => ({ action: 'Partial Rebalance', holdingIds: [id], client: 'cl_a', redeem: amt(paise), destinations, rationale: '' });
  const vmOf = (rows: object[], o: { cash?: boolean; unit?: 'crore' | 'lakh' } = {}): Review => reviewVM(stateOf([kilo, etf, pms], rows as never, o));

  test('the words: whole units, rupees where the display unit reads 0.00, and the plan\'s one line', () => {
    assert.deepEqual([1, 7, 0, 123456].map(wholeUnitsLine), ['1 whole unit', '7 whole units', '0 whole units', '1,23,456 whole units']);
    assert.deepEqual([4_000_000, 12_345_678, 4, 99, 100].map(rupeesText), ['\u20b940,000', '\u20b91,23,457', '\u20b90.04', '\u20b90.99', '\u20b91']);
    // in the display unit while its two decimals are within a twentieth of the amount: 0.104 reads 0.10; 0.009 would read 0.01
    assert.deepEqual([4_000_000, 9_000_000, 10_000_000, 104_000_000, CR, 0].map((x) => moneySaid(x, 'crore')), ['\u20b940,000', '\u20b990,000', '0.01 Crore', '0.10 Crore', '1.00 Crore', '0.00 Crore']);
    assert.equal(moneySaid(4_000_000, 'lakh'), '0.40 Lakh');
    const none = { paise: 0, destinations: [] as object[] };
    const line = (unallocated: number, wholeUnits: number, left: string | null, row = none, unspent = 0, keptAsCash = 0): string | null =>
      balanceLine({ totals: { unallocated, keptAsCash }, wholeUnits, unspent, rows: [row] } as never, left === null ? null : (paise) => (left === 'left.' ? left : `${left} ${paise}.`), 'crore');
    const why = 'Listed holdings trade in whole units, which leaves \u20b91 more to invest than planned.';
    assert.deepEqual([line(0, 0, null), line(5, 100, 'left.'), line(5, 101, 'left.'), line(5, 101, null)], [WS.reconciled, 'left.', `left. ${why}`, why]);
    // the reason only where it is one: more than a twentieth of the balance, or a sale that brings less than its proposed funds take
    assert.deepEqual([line(2_020, 101, 'left.'), line(2_019, 101, 'left.'), line(2_020, 101, 'left.', { paise: 10, destinations: [{ paise: 6 }, { paise: 5 }] })], ['left.', `left. ${why}`, `left. ${why}`]);
    // D510: what the purchases leave, past 100 rupees, in a sentence of its own; the money without a fund is what the analyst left, the funding what is really put in
    const over = '\u20b969,663 of the purchases buys no whole unit', rest = `${over} and stays as cash.`, more = 'Listed holdings trade in whole units, which leaves \u20b940,000 more to invest than planned.';
    assert.deepEqual([line(6_966_300, 0, 'left', none, 6_966_300), line(9_000_000 + 6_966_300, 4_000_000, 'left', none, 6_966_300)], [rest, `left 9000000. ${more} ${rest}`]);
    assert.deepEqual([line(10_000, 0, 'left', none, 10_000), line(10_001, 0, 'left', none, 10_001)], [WS.reconciled, '\u20b9100 of the purchases buys no whole unit and stays as cash.']);
    // D516: no more of it is cash than the plan leaves; where it leaves none, the money is not invested. With the tick on, all that is kept is said once
    assert.deepEqual([line(1_966_325, 0, 'left', none, 6_966_300), line(93, 0, 'left', none, 6_966_300), line(10_000, 0, 'left', none, 6_966_300)], ['\u20b919,663 of the purchases buys no whole unit and stays as cash.', WS.reconciled, WS.reconciled]);
    assert.deepEqual([line(0, 0, 'left', none, 6_966_300), line(-13_033_700, 0, 'left', none, 6_966_300)],
      [`${WS.reconciled} ${over} and is not invested.`, `More is being invested (\u20b91,30,337) than is being released. The plan needs a funding source. ${over} and is not invested.`]);
    assert.deepEqual([line(9_000_000 + 6_966_300, 0, 'left', none, 6_966_300, 15_966_300), line(9_000_000 + 6_966_300, 0, null, none, 6_966_300, 15_966_300), line(1_966_325, 0, 'left', none, 6_966_300, 1_966_325)],
      [`left 15966300. ${over}.`, `${over}.`, '\u20b919,663 of the purchases buys no whole unit and stays as cash.']);
  });
  test('more than typed: 10,00,000 rupees are 8 shares, 10,40,000; the money is in rupees beside the units, the difference in the plan\'s line', () => {
    const vm = vmOf([sale(100_000_000)]);
    assert.deepEqual([vm.rows[0]!.units, vm.rows[0]!.worked, vm.rows[0]!.amount], ['8 whole units, \u20b910,40,000', '0.104', { kind: 'qty', basis: 'amount', amount: '0.10', pct: '15.38' }]);
    // no fund is typed against it, so the whole units are not why it has none
    assert.deepEqual([vm.line, vmOf([sale(100_000_000)], { cash: true }).line], ['0.10 Crore of released proceeds are not yet allocated to a proposed fund.', null]);
    // a fund of 9,50,000: 50,000 were to stay, 90,000 do, and one click gives them to it
    const partly = [sale(100_000_000, [{ fund: GILT, share: amt(95_000_000) }])], part = vmOf(partly);
    const d = part.rows[0]!.dests![0]!;
    assert.deepEqual([part.rows[0]!.units, part.rows[0]!.unallocated, part.rows[0]!.reinvest!.rest, d.rest, d.units, d.cell.pct], ['8 whole units, \u20b910,40,000', 'Unallocated \u20b990,000', 'Allocate the remaining \u20b990,000', true, null, '91.35']);
    assert.equal(part.line, '\u20b990,000 of released proceeds are not yet allocated to a proposed fund. Listed holdings trade in whole units, which leaves \u20b940,000 more to invest than planned.');
    // with the cash tick on, the strip says what is kept; the line, why it is another sum
    assert.equal(vmOf(partly, { cash: true }).line, 'Listed holdings trade in whole units, which leaves \u20b940,000 more to invest than planned.');
  });
  test('less than the funds take: said at the row, in the plan\'s line, and mended with one click', () => {
    const row = sale(97_000_000, [{ fund: GILT, share: amt(95_000_000) }]);
    const vm = vmOf([row]), r = vm.rows[0]!;
    assert.deepEqual([vm.refused, r.units, r.unallocated, r.reinvest!.rest], [false, '7 whole units, \u20b99,10,000: \u20b940,000 less than the proposed funds take', null, 'Reduce by \u20b940,000']);
    assert.deepEqual(r.dests!.map((d) => [d.cell.amount, d.cell.pct, d.release, d.rest, d.units]), [['0.095', '104.40', 91_000_000, true, null]]);
    assert.equal(vm.line, 'More is being invested (\u20b940,000) than is being released. The plan needs a funding source. Listed holdings trade in whole units, which leaves \u20b960,000 less to invest than planned.');
    const mended = vmOf([withDestinationRest({ ...row, id: rid(1) } as never, 0, r.dests![0]!.release)!]);
    assert.deepEqual([mended.rows[0]!.units, mended.rows[0]!.dests![0]!.cell.pct, mended.line, mended.rows[0]!.reinvest!.rest], ['7 whole units, \u20b99,10,000', '100.00', WS.reconciled, null]);
    // two funds, 9,50,000 and 10,000: only the first can give up the 50,000 on its own
    const two = sale(97_000_000, [{ fund: GILT, share: amt(95_000_000) }, { fund: BOND, share: amt(1_000_000) }]);
    const both = vmOf([two]).rows[0]!;
    assert.deepEqual([both.reinvest!.rest, both.dests!.map((d) => d.rest)], ['Reduce by \u20b950,000', [true, false]]);
    assert.deepEqual((withDestinationRest({ ...two, id: rid(1) } as never, 0, both.dests![0]!.release) as { destinations: object[] }).destinations[0], { fund: GILT, share: amt(90_000_000) });
    // while another row is refused, the row says the same of itself
    const beside = vmOf([row, { action: 'New Addition', fund: GILT, client: 'cl_a', add: amt(0), rationale: '' }]);
    assert.deepEqual([beside.refused, beside.rows[0]!.units, beside.rows[0]!.reinvest!.rest, beside.line], [true, r.units, null, null]);
  });
  test('money typed for the whole takes the whole, and the fund and the addition say which sum that is', () => {
    const vm = vmOf([sale(97_000_000, [{ fund: GILT, share: amt(97_000_000) }])]);
    assert.deepEqual([vm.rows[0]!.units, vm.rows[0]!.dests!.map((d) => [d.cell.amount, d.cell.pct, d.units, d.rest]), vm.line], ['7 whole units, \u20b99,10,000', [['0.097', '100.00', '\u20b99,10,000', true]], WS.reconciled]);
    assert.equal(vm.rows[0]!.reinvest!.rest, null);
    const add = vmOf([sale(97_000_000), { action: 'New Addition', fund: GILT, client: 'cl_a', add: amt(97_000_000), rationale: '' }]);
    assert.deepEqual([add.rows[1]!.units, add.line], ['\u20b99,10,000', WS.reconciled]);
  });
  test('a purchase: the whole units its amount pays for, and their money; none is refused with what one is worth (D507), a sale of none too', () => {
    const top = { action: 'Top-Up', holdingIds: ['k1'], client: 'cl_a', add: amt(100_000_000), rationale: '' };
    assert.equal(vmOf([top]).rows[0]!.units, '7 whole units, \u20b99,10,000');
    assert.equal(vmOf([{ ...top, add: amt(91_000_000) }]).rows[0]!.units, '7 whole units'); // to the rupee
    const few = vmOf([{ ...top, add: amt(12_999_900) }]).rows[0]!;
    assert.deepEqual([few.refusal, few.units], ['Row 1: nothing would be bought: one unit is worth \u20b91,30,000.', null]);
    const etfOf = vmOf([sale(97_000_000, [{ fund: { kind: 'held', holdingIds: ['e1'] }, share: amt(20_000) }])]).rows[0]!; // 200 rupees of 250
    assert.deepEqual([etfOf.refusal, etfOf.units], ['Row 1: nothing would be bought of Sierra Index ETF: one unit is worth \u20b9250.', null]);
    // of the sale's 9,10,000 rupees 40 %, 3,64,000, into the ETF held: 1,456 units of 250
    assert.equal(vmOf([sale(97_000_000, [{ fund: { kind: 'held', holdingIds: ['e1'] }, share: pct(4000) }])]).rows[0]!.dests![0]!.units, '1,456 whole units');
    const none = vmOf([sale(6_000_000)]).rows[0]!;
    assert.deepEqual([none.refusal, none.units, none.reinvest!.released, none.reinvest!.empty], ['Row 1: nothing would be sold: one unit is worth \u20b91,30,000.', null, null, WS.nothingReleased]);
    // D511: a row with nothing typed yet is not refused
    const start = vmOf([sale(0)]);
    assert.deepEqual([start.refused, start.rows[0]!.refusal, start.rows[0]!.units, start.rows[0]!.reinvest!.empty, start.line], [false, null, null, WS.nothingReleased, WS.reconciled]);
    // a whole sale takes the fraction on file with it
    assert.equal(vmOf([{ action: 'Exit', holdingIds: ['e1'], client: 'cl_a', destinations: [], rationale: '' }]).rows[0]!.units, '1,000.500 units');
  });
  test('D510: what is bought is the money of its units, at the row, at a proposed fund and in the strip; what buys no unit is said once, in the plan\'s line', () => {
    // 2,00,000 rupees: 1 share, 2.00 % of the holding (3.08 typed)
    const top = { action: 'Top-Up', holdingIds: ['k1'], client: 'cl_a', add: amt(20_000_000), rationale: '' }, vm = vmOf([top]), r = vm.rows[0]!;
    assert.deepEqual([r.units, r.worked, r.share, r.amount], ['1 whole unit, \u20b91,30,000', '0.013', '2.00', { kind: 'qty', basis: 'amount', amount: '0.02', pct: '3.08' }]);
    assert.equal(vm.line, 'More is being invested (\u20b91,30,000) than is being released. The plan needs a funding source. \u20b970,000 of the purchases buys no whole unit and is not invested.');
    assert.deepEqual(vm.strip.slice(3).map((s) => s.full), ['0.013', '-0.013']);
    // while another row is refused it says the same of itself
    assert.equal(vmOf([top, { action: 'New Addition', fund: GILT, client: 'cl_a', add: amt(0), rationale: '' }]).rows[0]!.units, r.units);
    // 3,00,200 of the 9,10,000 of a sale into the ETF: 1,200 units, 3,00,000, and 200 over; 6,09,800 have no fund, 60,000 less than was typed
    const into = vmOf([sale(97_000_000, [{ fund: { kind: 'held', holdingIds: ['e1'] }, share: amt(30_020_000) }])]), d = into.rows[0]!.dests![0]!;
    assert.deepEqual([d.units, d.worked, d.share, d.cell.amount, d.cell.pct, into.rows[0]!.unallocated], ['1,200 whole units, \u20b93,00,000', '0.03', '32.97', '0.03002', '32.99', 'Unallocated 0.06 Crore']);
    assert.equal(into.line, '0.06 Crore of released proceeds are not yet allocated to a proposed fund. Listed holdings trade in whole units, which leaves \u20b960,000 less to invest than planned. \u20b9200 of the purchases buys no whole unit and stays as cash.');
    // a percent typed (2,00,200 rupees) shows the money of its units in the other box, as a sale's does: 0.013, to two decimals
    assert.deepEqual(vmOf([{ ...top, add: pct(308) }]).rows[0]!.amount, { kind: 'qty', basis: 'pct', amount: '0.01', pct: '3.08' });
    // of what another member holds: the units at the value of one there, in the table of the workbook too
    const other = vmOf([{ action: 'New Addition', fund: { kind: 'held', holdingIds: ['k1'] }, client: 'cl_b', add: amt(30_000_000), rationale: '' }]);
    assert.deepEqual([other.rows[0]!.units, other.rows[0]!.worked, other.unitsNote], ['2 whole units, \u20b92,60,000', '0.026', `${WS.units} ${WS.unitsWhole}`]);
    assert.deepEqual(other.moves, [{ client: 'Sample Client B', name: 'Kilo Industries Limited', folio: '', held: 0, perUnit: 130_000, sold: null, bought: 2, left: 2, note: 'whole units' }]);
  });
  test('D516: what buys no whole unit is cash only as far as the plan leaves any: five plans by hand, the line and the note under the holdings after the plan', () => {
    // 2,00,000 rupees typed for a share at 1,30,000: 70,000 over. The sale is of the PMS, worked in rupees, so it brings what is typed
    const top = { action: 'Top-Up', holdingIds: ['k1'], client: 'cl_a', add: amt(20_000_000), rationale: '' }, over = '\u20b970,000 of the purchases buys no whole unit';
    const said = (released: number, cash = false): (string | null)[] => {
      const s = stateOf([kilo, etf, pms], [sale(released, [], 'p1'), top] as never, { cash }), status = scenarioStatusOf(s, null);
      assert.ok(status.kind === 'outcome' && status.outcome.kind === 'applied' && status.outcome.totals.released === released);
      return [reviewVM(s).line, holdSheetVM(s.review!, s.scenario.plan, status.outcome).note];
    };
    const twice = (x: string): string[] => [x, x], left = '\u20b920,000 of the purchases buys no whole unit and stays as cash.';
    assert.deepEqual([said(15_000_025), said(15_000_025, true)], [twice(left), twice(left)]); // 20,000.25 left, 50,000 less than the plan as typed puts in
    assert.deepEqual([said(13_000_093), said(13_000_000)], [twice(WS.reconciled), twice(`${WS.reconciled} ${over} and is not invested.`)]); // 93 paise left; none
    assert.deepEqual(said(10_000_000), twice(`More is being invested (\u20b930,000) than is being released. The plan needs a funding source. ${over} and is not invested.`));
    // 2,50,000 released: 50,000 without a fund and the 70,000; kept as cash, the two are one sum, 1,20,000, and no second one is called cash
    assert.deepEqual([said(25_000_000), said(25_000_000, true)], [twice(`\u20b950,000 of released proceeds are not yet allocated to a proposed fund. ${over} and stays as cash.`),
      [`${over}.`, `The figures after the plan exclude the \u20b91,20,000 kept as cash. ${over}.`]]);
  });
  test('D516: over 2,000 generated plans, with the tick and without, the cash named is there and is named in one sum', () => {
    const found = { cash: 0, short: 0, none: 0, said: 0 };
    const applied = (s: AppState): Applied | null => { const x = scenarioStatusOf(s, null); return x.kind === 'outcome' && x.outcome.kind === 'applied' ? x.outcome : null; };
    for (let seed = 1; seed <= 1000; seed++) {
      // the plan as generated; then its sale beside a purchase of the ETF typed for a part of a unit more than the sale leaves
      const g = planByAmount(seed), sold = applied(stateOf(g.holdings, [g.rows[0]!])), etfHeld = g.holdings.find((h) => h.id === 'e0')! as unknown as { cmv: { v: number }; units: { v: number } };
      const more = Math.ceil((((seed * 37) % 97) / 100) * ((etfHeld.cmv.v * CR) / etfHeld.units.v)) + 1;
      const beyond = [g.rows[0]!, { action: 'Top-Up', holdingIds: ['e0'], client: A, add: amt(Math.max(0, sold?.totals.unallocated ?? 0) + more), rationale: '' }];
      for (const rows of [g.rows, beyond]) for (const cash of [false, true]) {
        const s = stateOf(g.holdings, rows as never, { cash }), o = applied(s);
        if (!o) continue;
        const left = o.totals.unallocated, at = `plan ${seed}${rows === beyond ? ', the ETF beside its sale' : ''}${cash ? ', the tick on' : ''}`;
        for (const text of [reviewVM(s).line ?? '', holdSheetVM(s.review!, s.scenario.plan, o).note]) {
          const kept = /exclude the (.+?) kept as cash\./.exec(text)?.[1], [, sum, end] = /(\u20b9[\d,]+) of the purchases buys no whole unit(.*?)\./.exec(text) ?? [], most = left > 0 ? Math.min(o.unspent, left) : o.unspent;
          assert.equal(sum, most > 10_000 ? rupeesText(most) : undefined, `${at}: ${text}`);
          if (kept !== undefined) assert.equal(kept, moneySaid(left, 'crore'), `${at}: ${text}`);
          if (sum === undefined) continue;
          assert.equal(end, left <= 0 ? ' and is not invested' : cash && left > o.unspent ? '' : ' and stays as cash', `${at}: ${text}`);
          found[left <= 0 ? 'none' : left < o.unspent ? 'short' : end === '' ? 'said' : 'cash']++;
        }
      }
    }
    assert.ok(Object.values(found).every((n) => n > 10), JSON.stringify(found)); // every form is reached
  });
  test('the export\'s checks: what whole units alone leave needs no tick (D510); a refused row, a sale and a proposed fund without an amount are named (D507, D511)', () => {
    const checks = (rows: object[], cash = false): string[] => {
      const holdings = [kilo, etf, pms], s = stateOf(holdings, rows as never, { cash }), status = scenarioStatusOf(s, null), outcome = status.kind === 'outcome' ? status.outcome : null;
      return rebalancingRefusal(status, outcome?.kind === 'applied' ? { outcome } : null, cash, 'crore', withoutAmount(s.scenario.plan, holdings)).map((x) => x.reason);
    };
    const all = (share: object): object => ({ action: 'Exit', holdingIds: ['p1'], client: 'cl_a', destinations: [{ fund: { kind: 'held', holdingIds: ['k1'] }, share }], rationale: '' });
    const tick = 'Tick "Keep the Unallocated Balance as cash" or add a proposed fund.';
    // 2.00 Crore are 153 shares, 1.989, and 1,10,000 over; 60 % of it are 92, 1.196, and 40,000 over: the 0.80 left is the analyst's
    assert.deepEqual([vmOf([all(pct(10000))]).line, checks([all(pct(10000))])], ['\u20b91,10,000 of the purchases buys no whole unit and stays as cash.', []]);
    assert.deepEqual([checks([all(pct(6000))]), checks([all(pct(6000))], true)], [[`not met: 0.80 Crore of released proceeds are not yet allocated to a proposed fund. ${tick}`], []]);
    // 10,00,000 typed are 10,40,000: an addition of 10,10,000 leaves 30,000, of the whole units alone; a fund of 9,50,000 leaves 90,000, 50,000 of them typed
    const add = { action: 'New Addition', fund: GILT, client: 'cl_a', add: amt(101_000_000), rationale: '' };
    assert.deepEqual([checks([sale(100_000_000), add]), checks([sale(100_000_000, [{ fund: GILT, share: amt(95_000_000) }])])], [[], [`not met: \u20b990,000 of released proceeds are not yet allocated to a proposed fund. ${tick}`]]);
    assert.deepEqual(checks([sale(6_000_000)]), ['not met: row 1: nothing would be sold: one unit is worth \u20b91,30,000', RB_NOT_APPLIED, RB_NOT_APPLIED]);
    assert.deepEqual(checks([sale(0), { ...sale(0, [], 'e1'), redeem: pct(0) }, { action: 'Retain', holdingIds: ['p1'], client: 'cl_a', rationale: '' }]), ['not met: Kilo Industries Limited and Sierra Index ETF have no amount yet. Enter an amount or a percentage, or choose Retain.']);
    assert.deepEqual([['A'], ['A', 'B', 'C'], ['A', 'B', 'C', 'D', 'E']].map((x) => noAmountLine(x).replace(/ yet\..*$/, '')), ['A has no amount', 'A, B and C have no amount', 'A, B, C and 2 more have no amount']);
    // a proposed fund at 0 beside one that takes the whole, or beside the tick; in one line with money that has no fund, so that a check is named once
    const beside = (share: object, to: object = GILT): object => sale(100_000_000, [{ fund: { kind: 'held', holdingIds: ['p1'] }, share }, { fund: to, share: amt(0) }]);
    const zero = 'Kilo Industries Limited: the proposed fund Echo Gilt Fund has no amount yet. Enter one, or remove the fund.';
    assert.deepEqual([checks([beside(pct(10000))]), checks([beside(pct(6000))], true)], [[`not met: ${zero}`], [`not met: ${zero}`]]);
    assert.deepEqual(checks([beside(pct(6000))]), [`not met: 0.04 Crore of released proceeds are not yet allocated to a proposed fund. ${tick} ${zero}`]);
    assert.deepEqual(checks([beside(pct(10000), { kind: 'held', holdingIds: ['e1'] })]), [`not met: ${zero.replace('Echo Gilt Fund', 'Sierra Index ETF')}`]);
    const more = Array.from({ length: 5 }, (_, i) => ({ of: 'X', fund: `F${i + 1}` }));
    assert.deepEqual([2, 5].map((n) => noFundAmountLine(more.slice(0, n))), ['The proposed funds F1 (from X) and F2 (from X) have no amount yet. Enter one for each, or remove the fund.',
      'The proposed funds F1 (from X), F2 (from X), F3 (from X) and 2 more have no amount yet. Enter one for each, or remove the fund.']);
  });
  test('the workbook\'s plan: on every row the percent is that of the amount beside it, never the one typed, and the amounts add up to the totals (1,500 generated plans)', () => {
    let printed = 0, otherThanTyped = 0;
    for (let seed = 1; seed <= 1500; seed++) {
      const g = planByAmount(seed), vm = reviewVM(stateOf(g.holdings, g.rows));
      if (vm.refused) continue;
      const sheet = rebalancingRows({ kind: 'plan', vm, asOnText: null }).map((r) => r.map((c) => (c === null ? null : (c as { v: unknown }).v))) as (number | string | null)[][];
      const value = (ids: readonly string[]): number => g.holdings.filter((h) => ids.includes(h.id)).reduce((sum, h) => sum + (h.cmv as { v: number }).v, 0);
      const is = (percent: number, of: number, amount: number, what: string): void => {
        printed++;
        assert.ok(Math.abs(amount - (of * percent) / 100) <= of * 0.00005 + 1e-9, `plan ${seed}, ${what}: ${percent} % of ${of} is not ${amount}`);
      };
      let at = 0, sold = 0, bought = 0;
      for (const row of g.rows) {
        const [amount, percent] = [sheet[at]![2] as number, sheet[at]![3] as number], sale = row.action === 'Partial Rebalance';
        const base = row.action === 'New Addition' ? value(g.holdings.filter((h) => h.clientId === row.client).map((h) => h.id)) : value((row as { holdingIds: string[] }).holdingIds);
        if (base > 0) is(percent, base, amount, row.action);
        if (sale && Math.abs(percent - (g.asked / 1e7 / base)) > 0.01) otherThanTyped++;
        const funds = sale ? row.destinations.length : 0;
        for (let j = 0; j < funds; j++) { is(sheet[at + j]![7] as number, amount, sheet[at + j]![6] as number, `proposed fund ${j + 1}`); bought += sheet[at + j]![6] as number; }
        if (sale) sold += amount; else bought += amount;
        at += Math.max(1, funds);
      }
      assert.deepEqual([(sheet[at]![2] as number).toFixed(9), (sheet[at]![6] as number).toFixed(9)], [sold.toFixed(9), bought.toFixed(9)], `plan ${seed}: the totals`);
    }
    assert.ok(printed > 1000 && otherThanTyped > 300, `${printed} percents, ${otherThanTyped} sales of another percent than typed`);
  });
  test('the notes: what trades in whole units, and a holding of one large unit, worked in rupees', () => {
    const vm = vmOf([sale(97_000_000), sale(123_456_789, [], 'p1')]);
    assert.deepEqual(vm.moves.map((m) => [m.name, m.held, m.perUnit, m.sold, m.left, m.note]), [
      ['Kilo Industries Limited', 50, 130_000, 7, 43, 'whole units'], ['Sigma Strategy', null, null, null, null, '0.001 unit is worth more than \u20b9100: worked in rupees'],
    ]);
    assert.deepEqual([vm.rows[1]!.units, vm.unitsNote], ['a few large units: worked in rupees', `${WS.units} ${WS.unitsWhole} ${WS.unitsLarge}`]);
  });
  test('the workbook: the true sums with every digit, the same line, the units and the sentence on whole ones', () => {
    const vm = vmOf([sale(97_000_000, [{ fund: GILT, share: amt(95_000_000) }]), { action: 'Exit', holdingIds: ['e1'], client: 'cl_a', destinations: [], rationale: '' }]);
    const sheet = rebalancingRows({ kind: 'plan', vm, asOnText: null }).map((r) => r.map((c) => (c === null ? null : (c as { v: unknown }).v)));
    // 0.091 and 0.0250125 sold (the ETF's 1,000.5 units), 0.095 bought
    // and the percent of that money: 7 of 50 shares are 14.00 %, more was typed; the fund's 0.095 are 104.40 % of the 0.091
    assert.deepEqual(sheet.slice(0, 3).map((r) => [r[1], r[2], r[3], r[5], r[6], r[7]]), [
      ['Kilo Industries Limited', 0.091, 14, 'Echo Gilt Fund', 0.095, 104.4], ['Sierra Index ETF', 0.0250125, 100, null, null, null], ['Total: Amount Being Rebalanced', 0.1160125, null, 'Total: Proposed for Redeployment', 0.095, null],
    ]);
    const figure = (label: string): unknown => sheet.find((r) => r[0] === label)?.[2];
    assert.deepEqual([figure('Total Portfolio CMV (Crore)'), figure('Amount Being Rebalanced (Crore)'), figure('Unallocated Balance (Crore)')], [2.6750125, 0.1160125, 0.0210125]);
    assert.ok(sheet.some((r) => r[0] === vm.line) && /which leaves \u20b960,000 less to invest than planned\.$/.test(vm.line!), vm.line!);
    const at = sheet.findIndex((r) => r[2] === 'Units held');
    assert.deepEqual(sheet.slice(at + 1), [
      ['Sample Client A', 'Kilo Industries Limited', 50, 130_000, 'F-1', 7, null, 43, 'whole units'], ['Sample Client A', 'Sierra Index ETF', 1000.5, 250, 'F-1', 1000.5, null, 0, null],
      ['Sample Client A', 'Echo Gilt Fund', null, null, '', null, null, null, 'units at the NAV of the day of purchase'], [REBALANCING_NOTE_WHOLE], [WS.unitsWhole],
    ]);
    assert.equal(REBALANCING_NOTE_WHOLE, 'Value per unit: the market value of the holding over its units in the portfolio file. A sale is worked in units: its amount is the units sold times the value per unit. A fund\'s units have three decimals, so its amount can differ from the one entered by less than the value of 0.001 unit.');
    // 40 shares at 1,30,337 rupees, 9,70,000 typed: 7 of them, 17.50 % (18.61 typed); 2 of 7 debentures, 28.57 % (35.09)
    const shares = cls(mk('k2', 'Kilo Industries Limited', A, 0.521348, 'Equity', { units: present(40, 'units', P), product: 'Direct Equity' }), 'EQUITY');
    const bonds = { ...shares, id: 'n1' as HoldingId, instrumentName: 'Tango Debenture', units: present(7, 'units', P), cmv: present(0.7, 'cr', P), instrument: { ...shares.instrument!, productClass: 'BOND' } } as Holding;
    const two = reviewVM(stateOf([shares, bonds], [sale(97_000_000, [], 'k2'), { ...sale(0, [], 'n1'), redeem: pct(3509) }] as never));
    assert.deepEqual(rebalancingRows({ kind: 'plan', vm: two, asOnText: null }).slice(0, 2).map((r) => [2, 3].map((i) => (r[i] as { v: unknown }).v)), [[0.0912359, 17.5], [0.2, 28.57]]);
  });
});

describe('W-138: the parsers (TC-18 parser table, every row; D99 P, B5)', () => {
  const CRORE: [string, number | 'X1'][] = [
    ['1,25,000.50', 125_000_500_000_000], ['125,000.50', 125_000_500_000_000], ['1,5', 'X1'], ['12,5', 'X1'], ['5.', 5_000_000_000],
    ['007.50', 7_500_000_000], [' 1.25 ', 1_250_000_000], ['1 25', 'X1'], ['-1', 'X1'], ['1e5', 'X1'], ['', 'X1'],
    ['1.123456789', 1_123_456_789], ['1.1234567891', 'X1'], ['99999999', 'X1'],
    // grouping that is neither Indian nor plain, and other near misses
    ['1,23,4567', 'X1'], ['12,34,567', 1_234_567_000_000_000], ['1,234,567', 1_234_567_000_000_000], ['1,2345', 'X1'], ['1234,567', 'X1'], ['1..2', 'X1'], ['+1', 'X1'], ['abc', 'X1'], ['1.2.3', 'X1'],
    ['0.000000001', 1], ['.5', 500_000_000], ['9007199.254740991', Number.MAX_SAFE_INTEGER], ['9007199.254740992', 'X1'],
  ];
  for (const [text, want] of CRORE) {
    test(`Crore ${JSON.stringify(text)} -> ${String(want)}`, () => {
      const r = parseAmount(text, 'crore');
      if (want === 'X1') assert.deepEqual(r, { ok: false, message: 'Type an amount in Crore, for example 1.25.' });
      else assert.deepEqual(r, { ok: true, value: want });
    });
  }
  test('Lakh: 7 decimals accepted, 8 refused (X1 names Lakh); 1 Lakh = 10,000,000 paise', () => {
    assert.deepEqual(parseAmount('1.1234567', 'lakh'), { ok: true, value: 11_234_567 });
    assert.deepEqual(parseAmount('1.12345678', 'lakh'), { ok: false, message: 'Type an amount in Lakh, for example 1.25.' });
    assert.deepEqual(parseAmount('12,34,567', 'lakh'), { ok: true, value: 12_345_670_000_000 });
  });
  test('percent: 33.33 -> 3333; 33.333 X2; 100.01 -> 10001 (the engine decides); 5 -> 500; commas, signs, exponents X2', () => {
    assert.deepEqual(parsePercent('33.33'), { ok: true, value: 3333 });
    assert.deepEqual(parsePercent('100.01'), { ok: true, value: 10001 });
    assert.deepEqual(parsePercent(' 5 '), { ok: true, value: 500 });
    assert.deepEqual(parsePercent('5.'), { ok: true, value: 500 });
    for (const t of ['33.333', '1,000', '-1', '1e2', '', 'x', '1 0']) assert.deepEqual(parsePercent(t), { ok: false, message: WS.x2 }, t);
    // D481: the sign after the figure, with a space or not
    for (const [t, bp] of [['25%', 2500], ['25 %', 2500], [' 33.33 % ', 3333], ['100%', 10000]] as const) assert.deepEqual(parsePercent(t), { ok: true, value: bp }, t);
    for (const t of ['%', ' % ', '25%%', '%25', '2 5%', '25% x', '33.333%']) assert.deepEqual(parsePercent(t), { ok: false, message: WS.x2 }, t);
  });
  test('100.01 % on Partial Rebalance is refused by the engine beside its row; on Top-Up it is applied', () => {
    const e = fundEntries(FAMILY, CLIENTS);
    const p = reviewVM(stateOf(FAMILY, [addRowInput(e[2]!, 'combined', 'Partial Rebalance', { basis: 'pct', bp: 10001 })!] as never));
    assert.equal(p.rows[0]!.refusal, `Row 1: ${REASON.redeemRange}.`);
    const t = reviewVM(stateOf(FAMILY, [addRowInput(e[2]!, 'combined', 'Top-Up', { basis: 'pct', bp: 10001 })!] as never));
    assert.equal(t.refused, false);
    assert.equal(t.rows[0]!.amount.kind === 'qty' && t.rows[0]!.amount.amount, '2.00');
  });
  test('B5: a stored amount is shown with all its digits and parses back to the same paise', () => {
    for (const p of [1_123_456_789, 1, 999_900_000, 5_000_000_000, 125_000_500_000_000, Number.MAX_SAFE_INTEGER]) {
      assert.deepEqual(parseAmount(fullText(p, 'crore'), 'crore'), { ok: true, value: p }, String(p));
    }
    assert.deepEqual([fullText(1_123_456_789, 'crore'), fullText(CR, 'crore'), fullText(11_234_567, 'lakh'), bpText(3333), bpText(10000)], ['1.123456789', '1.00', '1.1234567', '33.33', '100.00']);
  });
});

describe('W-138: the linked amount and percent (D481: a box typed in counts; the counting box\'s own figure typed back changes nothing)', () => {
  const e = fundEntries(FAMILY, CLIENTS);
  const s = stateOf(FAMILY, [addRowInput(e[1]!, 'combined', 'Top-Up', { basis: 'amount', paise: CR })!] as never);
  const cell = reviewVM(s).rows[0]!.amount;
  test('Top-Up 1.00 of 3.00 shows 33.33; 1.00 typed back is "same", 33.33 typed in the other box counts; a new figure changes the typed field', () => {
    assert.deepEqual(cell, { kind: 'qty', basis: 'amount', amount: '1.00', pct: '33.33' });
    assert.deepEqual(commitField(cell, 'pct', '33.33', 'crore'), { kind: 'change', q: { basis: 'pct', bp: 3333 } }, 'D481: "I can either enter percentage or amount"');
    assert.deepEqual(commitField(cell, 'amount', '1.00', 'crore'), { kind: 'same' });
    assert.deepEqual(commitField(cell, 'pct', '50', 'crore'), { kind: 'change', q: { basis: 'pct', bp: 5000 } });
    assert.deepEqual(commitField(cell, 'amount', '1.5', 'crore'), { kind: 'change', q: { basis: 'amount', paise: 1_500_000_000 } });
    assert.deepEqual(commitField(cell, 'amount', 'abc', 'crore'), { kind: 'error', message: x1('crore') });
    assert.deepEqual(commitField(cell, 'pct', '1.234', 'crore'), { kind: 'error', message: WS.x2 });
    assert.deepEqual(commitField(cell, 'amount', '', 'crore'), { kind: 'error', message: x1('crore') }, 'empty: no dispatch, X1');
  });
  test('the percent typed is stored as typed; the amount is shown from it (2.50 of 5.00 at 50 %)', () => {
    const v = reviewVM(stateOf(FAMILY, HAND())).rows[1]!.amount;
    assert.deepEqual(commitField(v, 'pct', '50.00', 'crore'), { kind: 'same' });
    assert.deepEqual(commitField(v, 'amount', '2.50', 'crore'), { kind: 'change', q: { basis: 'amount', paise: 2_500_000_000 } });
  });
  test('an empty worked-out box emptied again is left as it is; a filled one emptied is refused', () => {
    const add = { kind: 'add', basis: 'pct', amount: '', pct: '5.00' } as const; // a New Addition without its client
    assert.deepEqual(commitField(add, 'amount', '', 'crore'), { kind: 'same' });
    assert.deepEqual(commitField({ ...add, amount: '0.15' }, 'amount', '', 'crore'), { kind: 'error', message: x1('crore') });
  });
  test('the "+ Add fund" form: the box typed in last; a refused text with its message; nothing typed asks for either', () => {
    const q = (amount: string, pct: string, typed: 'amount' | 'pct') => formQuantity({ amount, pct, typed }, 'crore');
    assert.deepEqual(q('1.5', '30.00', 'amount'), { q: { basis: 'amount', paise: 1_500_000_000 } });
    assert.deepEqual(q('1.25', '25 %', 'pct'), { q: { basis: 'pct', bp: 2500 } });
    assert.deepEqual(q('abc', '', 'amount'), { field: 'amount', text: 'abc', message: 'Type an amount in Crore, for example 1.25.' });
    assert.deepEqual(q('', '33.333', 'pct'), { field: 'pct', text: '33.333', message: WS.x2 });
    for (const typed of ['amount', 'pct'] as const) assert.deepEqual(q('', ' ', typed), { field: 'amount', text: '', message: 'Type an amount or a percentage.' }, typed);
  });
});

describe('W-138: changing a row\'s action (D99, B4: one pure function, the 4 x 4 table)', () => {
  const ids = ['h1', 'h2'] as HoldingId[];
  const base = { holdingIds: ids, client: 'combined' as const, rationale: 'kept text' };
  const from: Record<string, ScenarioRow> = {
    Exit: { id: rid(1), action: 'Exit', ...base, destinations: [] },
    Retain: { id: rid(1), action: 'Retain', ...base },
    'Partial Rebalance': { id: rid(1), action: 'Partial Rebalance', ...base, redeem: { basis: 'amount', paise: 123 }, destinations: [] },
    'Top-Up': { id: rid(1), action: 'Top-Up', ...base, add: { basis: 'pct', bp: 2500 } },
  };
  const EXPECT: Record<string, Record<string, unknown>> = {
    Exit: { Exit: null, Retain: { action: 'Retain' }, 'Partial Rebalance': { action: 'Partial Rebalance', redeem: { basis: 'pct', bp: 10000 }, destinations: [] }, 'Top-Up': { action: 'Top-Up', add: { basis: 'amount', paise: 0 } } },
    Retain: { Exit: { action: 'Exit', destinations: [] }, Retain: null, 'Partial Rebalance': { action: 'Partial Rebalance', redeem: { basis: 'amount', paise: 0 }, destinations: [] }, 'Top-Up': { action: 'Top-Up', add: { basis: 'amount', paise: 0 } } },
    'Partial Rebalance': { Exit: { action: 'Exit', destinations: [] }, Retain: { action: 'Retain' }, 'Partial Rebalance': null, 'Top-Up': { action: 'Top-Up', add: { basis: 'amount', paise: 123 } } },
    'Top-Up': { Exit: { action: 'Exit', destinations: [] }, Retain: { action: 'Retain' }, 'Partial Rebalance': { action: 'Partial Rebalance', redeem: { basis: 'pct', bp: 2500 }, destinations: [] }, 'Top-Up': null },
  };
  for (const f of HELD_ACTIONS) {
    for (const t of HELD_ACTIONS) {
      test(`${f} -> ${t}`, () => {
        const want = EXPECT[f]![t];
        const got = changeAction(from[f]!, t);
        assert.deepEqual(got, want === null ? null : { ...base, ...(want as object) });
      });
    }
  }
  test('CR-0070: "When to sell" goes with a sale to the other kind of sale, and with nothing else; withWhen sets it, "" takes it off', () => {
    const exit = { id: rid(1), action: 'Exit', ...base, destinations: [], when: 'march' } as ScenarioRow;
    const partial = changeAction(exit, 'Partial Rebalance')!;
    assert.equal((partial as { when?: string }).when, 'march');
    assert.equal((changeAction({ ...partial, id: rid(1) } as ScenarioRow, 'Exit') as { when?: string }).when, 'march');
    for (const to of ['Retain', 'Top-Up'] as const) assert.equal('when' in changeAction(exit, to)!, false, to);
    const plain = { action: 'Exit', ...base, destinations: [] };
    assert.deepEqual(withWhen(exit, 'later'), { ...plain, when: 'later' });
    assert.deepEqual(withWhen(exit, ''), plain, 'the rule: each unit once it is long term');
    for (const same of ['march', 'soon', 'March']) assert.equal(withWhen(exit, same), null, same);
    assert.equal(withWhen({ id: rid(1), ...plain } as ScenarioRow, ''), null);
    assert.equal(withWhen({ id: rid(1), action: 'Top-Up', ...base, add: { basis: 'amount', paise: 5 } }, 'now'), null);
    const vm = reviewVM(stateOf(FAMILY, [
      { action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [], rationale: '', when: 'now' }, ...HAND().slice(1),
      { action: 'Retain', holdingIds: [], client: 'cl_a', rationale: '' }, newAdditionInput({ kind: 'typed', name: 'Echo Gilt Fund' }, 'cl_a'),
    ] as never));
    assert.deepEqual(vm.rows.map((r) => r.when), ['now', '', null, null, null]);
  });
  test('Exit -> Partial Rebalance at 100.00 % leaves the figures unchanged; -> Top-Up with no figure is refused beside the row', () => {
    const e = fundEntries(FAMILY, CLIENTS);
    const exitRow = { ...addRowInput(e[2]!, 'combined', 'Exit', null)!, id: rid(1) } as ScenarioRow;
    const before = reviewVM(stateOf(FAMILY, [exitRow] as never));
    const partial = reviewVM(stateOf(FAMILY, [changeAction(exitRow, 'Partial Rebalance')!] as never));
    assert.deepEqual(strip(partial), strip(before));
    assert.deepEqual(partial.rows[0]!.amount, { kind: 'qty', basis: 'pct', amount: '2.00', pct: '100.00' });
    const top = reviewVM(stateOf(FAMILY, [changeAction(exitRow, 'Top-Up')!] as never));
    assert.equal(top.rows[0]!.refusal, `Row 1: ${REASON.addBelowZero}.`);
  });
});

describe('W-138: the states (B7 order: kept-without-review before "Nothing to show yet")', () => {
  test('no review and no plan: the sentence of sections 2 and 3', () => {
    assert.deepEqual(worksheetVM(BLANK), { kind: 'none', lead: OBSERVATIONS_EMPTY });
    assert.equal(WS.empty, OBSERVATIONS_EMPTY);
  });
  const kept = (failed: string | null): AppState => {
    const s = stateOf(FAMILY, HAND());
    return {
      ...s, review: null,
      upload: { ...s.upload, loaded: { source: {} as never, base: { holdings: FAMILY } as never }, error: failed === null ? null : { kind: 'review-failed', message: failed } },
    };
  };
  test('kept, the review failed: K1, the rows named from the loaded file\'s holdings, no figure', () => {
    const vm = worksheetVM(kept('synthetic failure'));
    assert.equal(vm.kind, 'kept');
    if (vm.kind !== 'kept') return;
    assert.equal(vm.lead, WS.k1);
    assert.deepEqual(vm.rows.map((r) => [r.n, r.clientText, r.name, r.action]), [
      [1, 'Sample Client B', 'Charlie Large Cap Fund', 'Exit'], [2, 'All clients (combined)', 'Alpha Flexi Cap Fund', 'Partial Rebalance'],
      [3, 'Sample Client A', 'Bravo Corporate Bond Fund', 'Top-Up'],
    ]);
    assert.ok(!JSON.stringify(vm).match(/\d\.\d\d/), 'no figure');
  });
  test('kept, waiting for Accept (failed null): K2 (D100)', () => {
    const vm = worksheetVM(kept(null));
    assert.equal(vm.kind === 'kept' && vm.lead, "The plan is kept. Accept the file in section 1 to see the plan's figures.");
  });
  test('a refused plan: every refused row "Row <n>: <reason>.", counts kept, amounts and the strip dashed, Total Portfolio CMV shown (D101)', () => {
    const e = fundEntries(FAMILY, CLIENTS);
    const vm = reviewVM(stateOf(FAMILY, [
      addRowInput(e[2]!, 'combined', 'Exit', null)!,
      addRowInput(e[1]!, 'combined', 'Partial Rebalance', { basis: 'amount', paise: 4 * CR })!,
      addRowInput(e[2]!, 'combined', 'Retain', null)!,
    ] as never));
    assert.equal(vm.refused, true);
    assert.deepEqual(vm.rows.map((r) => r.refusal), [null, 'Row 2: the redemption is larger than the holding.', `Row 3: ${REASON.inRow(1)}.`]);
    assert.deepEqual(boxLine(vm), [
      'Exit|1 instrument|\u2014|\u2014', 'Retain|1 instrument|\u2014|\u2014', 'Partial Rebalance|1 instrument|\u2014|\u2014',
      'New Addition|0 instruments|\u2014|\u2014', 'Top-Up|0 instruments|\u2014|\u2014',
    ]);
    assert.deepEqual(strip(vm), ['Total Portfolio CMV=10.00', 'Amount Being Rebalanced=\u2014', '% of Portfolio Rebalanced=\u2014', 'Proposed for Redeployment=\u2014', 'Unallocated Balance=\u2014']);
    assert.equal(vm.line, null);
    assert.equal(vm.rows[1]!.ofText, 'of 3.00', 'the row shows what is held');
  });
  test('D101: the "+ Add fund" choice marks a fund already in the plan with its action(s)', () => {
    const s = stateOf(FAMILY, HAND());
    const vm = reviewVM(s);
    assert.deepEqual(vm.entries.map((x) => entryOptionText(x, vm.plan)), ['Alpha Flexi Cap Fund (Partial Rebalance)', 'Bravo Corporate Bond Fund (Top-Up)', 'Charlie Large Cap Fund (Exit)']);
  });
  test('a holding with no market value is its own entry; its Exit is refused in the engine\'s words', () => {
    const z = mk('z1', 'Delta Hybrid Fund', A, 0, 'Hybrid', { cmv: missing(STATUS.NOT_AVAILABLE, 'x') });
    const e = fundEntries([...FAMILY, z], CLIENTS);
    const own = e.find((x) => x.key === 'h|z1')!;
    const vm = reviewVM(stateOf([...FAMILY, z], [addRowInput(own, 'combined', 'Exit', null)!] as never));
    assert.equal(vm.rows[0]!.refusal, `Row 1: ${REASON.noValueRedeem}.`);
    assert.equal(vm.strip[0]!.text, '10.00');
  });
});

describe('W-138 fix (D116, V-142a F1): a row\'s refused texts are cleared when its other field, action or client changes', () => {
  test('withoutRowErrors drops both fields of that row only', () => {
    const errs = { 'ws-row-2-amount': 1, 'ws-row-2-pct': 2, 'ws-row-3-amount': 3, 'add-amount': 4 };
    assert.deepEqual(withoutRowErrors(errs, '2'), { 'ws-row-3-amount': 3, 'add-amount': 4 });
    assert.deepEqual(withoutRowErrors(errs, '9'), errs);
  });
});

// ================================================================================================================
// W-139: section 6, part 2: a redeemed row's proposed funds, the New Addition row and the fund picker. Every figure is worked
// out by hand (1 Crore = 1,000,000,000 paise), never from the code under test. The rules are the Moderator's decisions under
// the owner's delegation of 10 Dec 2026 (he can overturn them): D120 (a) to (c), D116, D115, SET 33 (D100 K3, L1, L2), TC-18
// C1 to C8, SET 32 (D96). The fund list is built by W-131's own worksheetFundList over a SYNTHETIC performance table (the
// ticket's names) and, for the count and the timing, over the real embedded blocks (4,763 entries on the 15 Dec 2026
// data; 4,706 on October's).
//
// E5: Exit h4 (B, 2.00): Delta 60 % = 2,000,000,000 x 6000 / 10000 = 1,200,000,000 (1.20); Bravo 40 % = 800,000,000 (0.80),
//     "Existing" (held by A in h3); strip 10.00 | 2.00 | 20.00% | 2.00 | 0.00, "Reconciled"; B gets a NEW Bravo holding of
//     800,000,000 on A's classification; A's h3 stays 3,000,000,000.
// Odd paisa: Exit of 1,000,000,001 paise at 50 % / 50 %: 500,000,000.5 each; the one left over goes to the earlier (largest
//     remainder, ties to the earlier): 500,000,001 + 500,000,000 = 1,000,000,001, conserved. Three-way 100 paise at 33.33 /
//     33.33 / 33.34 %: 33.33, 33.33, 33.34 -> 33, 33, 33 and the last paisa to the largest remainder (0.34): 33, 33, 34.
// E6: Partial h3 0.75 (750,000,000) and New Addition typed "Echo Gilt Fund" 0.50 for A: deployed 500,000,000, unallocated
//     250,000,000 (0.25); under the Partial row "Unallocated 0.75 Crore"; New Addition box 1 instrument 0.50 5.00%.
// Plan 3: Partial h1 25 % (4.00 x 25 % = 1.00) to Echo Regular 0.40 and typed "Echo Gilt Fund" 30 % (0.30), Top-Up h3 0.10,
//     New Addition Delta 0.50 for B: released 1.00; deployed 0.40 + 0.30 + 0.10 + 0.50 = 1.30; unallocated -0.30 ("More is
//     being invested (0.30 Crore) ..."); under the Partial row "Unallocated 0.30 Crore" (1.00 - 0.70).

import type { FundChoice, ScenarioPlan } from '../../../app/src/model/scenario.ts';
import { heldChoice, worksheetFundList, type FundListEntry } from '../../../app/src/views/worksheet-fund-list.ts';
import {
  choiceInfo, filterFundList, l1, l2, newAdditionInput, pickerVM, withDestinationAdded, withDestinationShare, withNewAdditionClient,
  withoutDestination, withQuantity, PICK_MAX,
} from '../../../app/src/views/worksheet-vm.ts';

const SYN_PERF = {
  MF: {
    'Delta Balanced Advantage Fund-Reg(G)': { type: 'Hybrid', sheet: 'Balanced Advantage' }, 'Echo Midcap Fund-Reg(G)': { type: 'Equity', sheet: 'Mid Cap Fund' },
    'Bravo Corporate Bond Fund': { type: 'Debt', sheet: 'Corporate Bond' }, 'Golf Mixed Fund-Reg(G)': { type: 'Equity', sheet: 'Debt Oriented' },
  },
  MF_DIRECT: { 'Echo Midcap Fund(G)-Direct Plan': { type: 'Equity', sheet: 'Mid Cap Fund' } },
};
const SYN_LT = { EQUITY_ANALYTICS: { 'Hotel Look Through Fund': {} } };
const listOf = (holdings: Holding[], perf: object = SYN_PERF): FundListEntry[] => worksheetFundList(perf as never, SYN_LT as never, holdings);
const LIST = listOf(FAMILY);
const readWith = (s: AppState, list: readonly FundListEntry[] | null) => ({ status: scenarioStatusOf(s, list), list });
const vm2 = (s: AppState, list: readonly FundListEntry[] | null = LIST): Review => {
  const vm = worksheetVMOf(s, readWith(s, list));
  assert.equal(vm.kind, 'review');
  return vm as Review;
};
const listed = (name: string, list = LIST): FundChoice => heldChoice(list.find((e) => e.choice.name === name)!);
const TYPED_GILT: FundChoice = { kind: 'typed', name: 'Echo Gilt Fund' };
type Qty = { basis: 'amount'; paise: number } | { basis: 'pct'; bp: number };
const pctOfRelease = (bp: number): Qty => ({ basis: 'pct', bp });
const amt = (paise: number): Qty => ({ basis: 'amount', paise });
const exitRow = (ids: string[], client: string, destinations: { fund: FundChoice; share: Qty }[]) => ({ action: 'Exit', holdingIds: ids, client, destinations, rationale: '' }) as never;
const partialRow = (ids: string[], client: string, redeem: Qty, destinations: { fund: FundChoice; share: Qty }[] = []) => ({ action: 'Partial Rebalance', holdingIds: ids, client, redeem, destinations, rationale: '' }) as never;
const naRow = (fund: FundChoice, client: string, paise: number) => ({ ...newAdditionInput(fund, client), add: amt(paise) }) as never;
const applied = (s: AppState, list: readonly FundListEntry[] | null = LIST) => {
  const st = scenarioStatusOf(s, list);
  assert.equal(st.kind, 'outcome');
  const out = (st as { outcome: ScenarioOutcome }).outcome;
  assert.equal(out.kind, 'applied', JSON.stringify(out));
  return out as Extract<ScenarioOutcome, { kind: 'applied' }>;
};

describe('W-139: proposed funds of a redeemed row (E5, the odd paisa, the three-way split)', () => {
  test('E5: Delta 60 % shown 1.20, Bravo 40 % shown 0.80 "Existing"; the strip reconciles; B gets a new Bravo holding, A\'s h3 unchanged', () => {
    const s = stateOf(FAMILY, [exitRow(['h4'], 'cl_b', [{ fund: listed('Delta Balanced Advantage Fund-Reg(G)'), share: pctOfRelease(6000) }, { fund: listed('Bravo Corporate Bond Fund'), share: pctOfRelease(4000) }])]);
    const vm = vm2(s);
    const r = vm.rows[0]!;
    assert.deepEqual(r.dests!.map((d) => [d.name, d.existing, d.cell.amount, d.cell.pct, d.category, d.product, d.asset, d.note]), [
      ['Delta Balanced Advantage Fund-Reg(G)', false, '1.20', '60.00', 'Balanced Advantage', 'Mutual Funds', 'Hybrid', null],
      ['Bravo Corporate Bond Fund', false, '0.80', '40.00', 'Sample Category', 'Mutual Funds', 'Debt', null],
    ]);
    assert.deepEqual(r.dests!.map((d) => d.heldBy), [null, 'held by Sample Client A'], 'D127 (4): only A holds Bravo: "held by", never "Existing" for B\'s row');
    assert.deepEqual(listed('Bravo Corporate Bond Fund'), { kind: 'held', holdingIds: ['h3'] }, 'a held entry is handed as its holdings (heldChoice)');
    assert.deepEqual(strip(vm), ['Total Portfolio CMV=10.00', 'Amount Being Rebalanced=2.00', '% of Portfolio Rebalanced=20.00%', 'Proposed for Redeployment=2.00', 'Unallocated Balance=0.00']);
    assert.equal(vm.line, 'Reconciled: the proposed amounts net to zero.');
    assert.equal(r.unallocated, null);
    const out = applied(s);
    const added = out.after.filter((h) => h.id.startsWith('hp'));
    assert.deepEqual(added.map((h) => [h.instrumentName, h.clientId, Math.round((h.cmv as { v: number }).v * CR), h.categoryLabel]), [
      ['Delta Balanced Advantage Fund-Reg(G)', 'cl_b', 1_200_000_000, 'Balanced Advantage'], ['Bravo Corporate Bond Fund', 'cl_b', 800_000_000, 'Sample Category'],
    ]);
    assert.equal(out.after.find((h) => h.id === 'h3'), h3, 'A\'s h3 is the same object, 3.00');
  });

  test('the odd paisa: 1,000,000,001 at 50 % / 50 % gives 500,000,001 + 500,000,000, conserved; 100 paise at 33.33 / 33.33 / 33.34 % gives 33, 33, 34', () => {
    const odd = mk('h6', 'India Odd Fund', A, 1.000000001);
    const s = stateOf([...FAMILY, odd], [exitRow(['h6'], 'cl_a', [{ fund: listed('Delta Balanced Advantage Fund-Reg(G)'), share: pctOfRelease(5000) }, { fund: listed('Echo Midcap Fund-Reg(G)'), share: pctOfRelease(5000) }])]);
    const out = applied(s, LIST);
    assert.deepEqual(out.changes.filter((c) => c.before === 0).map((c) => c.after), [500_000_001, 500_000_000]);
    assert.deepEqual([out.totals.released, out.totals.deployed, out.totals.unallocated], [1_000_000_001, 1_000_000_001, 0]);
    const vm = vm2(s);
    assert.deepEqual(vm.rows[0]!.dests!.map((d) => d.cell.amount), ['0.50', '0.50']);
    assert.equal(vm.line, WS.reconciled);
    const tiny = mk('h7', 'Juliet Tiny Fund', A, 0.0000001);
    const s3 = stateOf([...FAMILY, tiny], [exitRow(['h7'], 'cl_a', [3333, 3333, 3334].map((bp, k) => ({ fund: { kind: 'typed', name: `Kilo ${k}` } as FundChoice, share: pctOfRelease(bp) })))]);
    assert.deepEqual(applied(s3).changes.filter((c) => c.before === 0).map((c) => c.after), [33, 33, 34]);
  });

  test('by amount: the typed amount is the share, the percent shown of the release; less than the release leaves "Unallocated <x> Crore"', () => {
    const s = stateOf(FAMILY, [exitRow(['h4'], 'cl_b', [{ fund: listed('Echo Midcap Fund-Reg(G)'), share: amt(500_000_000) }, { fund: TYPED_GILT, share: amt(1_000_000_000) }])]);
    const vm = vm2(s);
    const r = vm.rows[0]!;
    assert.deepEqual(r.dests!.map((d) => [d.cell.basis, d.cell.amount, d.cell.pct, d.note]), [
      ['amount', '0.50', '25.00', null], ['amount', '1.00', '50.00', 'Not classified: typed by the analyst; no data'],
    ]);
    assert.deepEqual([r.dests![1]!.product, r.dests![1]!.asset, r.dests![1]!.category], ['Not classified', 'Not classified', '']);
    assert.equal(r.unallocated, 'Unallocated 0.50 Crore');
    assert.deepEqual(strip(vm).slice(1), ['Amount Being Rebalanced=2.00', '% of Portfolio Rebalanced=20.00%', 'Proposed for Redeployment=1.50', 'Unallocated Balance=0.50']);
  });

  test('a Partial Rebalance with cash kept: Partial h1 25 % (1.00) to Echo 0.40; the tick on: "kept as cash 0.60", no line; the row shows "Unallocated 0.60 Crore"', () => {
    const s = stateOf(FAMILY, [partialRow(['h1'], 'cl_a', pctOfRelease(2500), [{ fund: listed('Echo Midcap Fund-Reg(G)'), share: amt(400_000_000) }])], { cash: true });
    const vm = vm2(s);
    assert.deepEqual(strip(vm).slice(1), ['Amount Being Rebalanced=1.00', '% of Portfolio Rebalanced=10.00%', 'Proposed for Redeployment=0.40', 'Unallocated Balance kept as cash=0.60']);
    assert.equal(vm.line, null);
    assert.equal(vm.rows[0]!.unallocated, 'Unallocated 0.60 Crore');
    assert.equal(applied(s).totals.keptAsCash, 600_000_000);
  });

  test('a Top-Up as a destination: Exit h3 (A) to Alpha, "Existing": A\'s own h1 receives 3,000,000,000 (4.00 to 7.00), B\'s h2 unchanged', () => {
    const alpha = fundEntries(FAMILY, CLIENTS)[0]!;
    const s = stateOf(FAMILY, [exitRow(['h3'], 'cl_a', [{ fund: { kind: 'held', holdingIds: alpha.holdingIds }, share: pctOfRelease(10000) }])]);
    const vm = vm2(s);
    assert.deepEqual([vm.rows[0]!.dests![0]!.name, vm.rows[0]!.dests![0]!.existing, vm.rows[0]!.dests![0]!.cell.amount], ['Alpha Flexi Cap Fund', true, '3.00']);
    const out = applied(s);
    assert.deepEqual(out.changes.map((c) => [c.holdingId, c.before, c.after]), [['h1', 4 * CR, 7 * CR], ['h3', 3 * CR, 0]]);
    assert.equal(out.after.find((h) => h.id === 'h2'), h2);
  });

  test('the row operations: add (share 0), a share typed, remove; each is one whole row for plan-row-change; Retain and Top-Up rows take none', () => {
    const row = { id: rid(1), action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [], rationale: 'R' } as never as ScenarioRow;
    const a = withDestinationAdded(row, TYPED_GILT) as { destinations: unknown[]; rationale: string };
    assert.deepEqual(a.destinations, [{ fund: TYPED_GILT, share: { basis: 'amount', paise: 0 } }]);
    assert.equal(a.rationale, 'R');
    const withOne = { ...a, id: rid(1) } as never as ScenarioRow;
    assert.deepEqual((withDestinationShare(withOne, 0, pctOfRelease(2500)) as { destinations: { share: unknown }[] }).destinations[0]!.share, { basis: 'pct', bp: 2500 });
    assert.equal(withDestinationShare(withOne, 1, pctOfRelease(1)), null);
    assert.deepEqual((withoutDestination(withOne, 0) as { destinations: unknown[] }).destinations, []);
    assert.equal(withDestinationAdded({ id: rid(2), action: 'Retain', holdingIds: ['h1'], client: 'cl_a', rationale: '' } as never, TYPED_GILT), null);
  });

  test('Exit + Partial box amounts = totals.released; proposed funds + Top-Up + New Addition = totals.deployed (plan 3, hand-worked)', () => {
    const s = stateOf(FAMILY, [
      partialRow(['h1'], 'cl_a', pctOfRelease(2500), [{ fund: listed('Echo Midcap Fund-Reg(G)'), share: amt(400_000_000) }, { fund: TYPED_GILT, share: pctOfRelease(3000) }]),
      { action: 'Top-Up', holdingIds: ['h3'], client: 'cl_a', add: amt(100_000_000), rationale: '' } as never,
      naRow(listed('Delta Balanced Advantage Fund-Reg(G)'), 'cl_b', 500_000_000),
    ]);
    const out = applied(s);
    assert.deepEqual([out.totals.released, out.totals.deployed, out.totals.unallocated], [1_000_000_000, 1_300_000_000, -300_000_000]);
    const vm = vm2(s);
    const box = (a: string) => vm.boxes.find((b) => b.action === a)!;
    assert.deepEqual(boxLine(vm), [
      'Exit|0 instruments|0.00|0.00% of portfolio', 'Retain|0 instruments|0.00|0.00% of portfolio', 'Partial Rebalance|1 instrument|1.00|10.00% of portfolio',
      'New Addition|1 instrument|0.50|5.00% of portfolio', 'Top-Up|1 instrument|0.10|1.00% of portfolio',
    ]);
    assert.equal(moneyText(out.totals.released, 'crore'), box('Partial Rebalance').amountText);
    const dests = vm.rows[0]!.dests!.map((d) => d.cell.amount);
    assert.deepEqual(dests, ['0.40', '0.30']);
    assert.equal(400_000_000 + 300_000_000 + 100_000_000 + 500_000_000, out.totals.deployed);
    assert.equal(vm.rows[0]!.unallocated, 'Unallocated 0.30 Crore');
    assert.equal(vm.line, 'More is being invested (0.30 Crore) than is being released. The plan needs a funding source.');
  });
});

describe('W-139: the New Addition row (E6, money between clients, D120 (b))', () => {
  test('E6: Partial h3 0.75 and typed "Echo Gilt Fund" 0.50 for A: deployed 0.50, unallocated 0.25; "Unallocated 0.75 Crore" under the Partial row; the row "Not classified"', () => {
    const s = stateOf(FAMILY, [partialRow(['h3'], 'cl_a', amt(750_000_000)), naRow(TYPED_GILT, 'cl_a', 500_000_000)]);
    const vm = vm2(s);
    assert.deepEqual(strip(vm).slice(3), ['Proposed for Redeployment=0.50', 'Unallocated Balance=0.25']);
    assert.equal(vm.rows[0]!.unallocated, 'Unallocated 0.75 Crore');
    const na = vm.rows[1]!;
    assert.deepEqual([na.name, na.note, na.product, na.asset, na.amount, na.ofText, na.dests, na.clientSelect?.value],
      ['Echo Gilt Fund', 'Not classified: typed by the analyst; no data', 'Not classified', 'Not classified', { kind: 'add', basis: 'amount', amount: '0.50', pct: '7.14' }, null, null, 'cl_a']);
    assert.deepEqual(na.clientSelect!.options, [{ value: 'cl_a', label: 'Sample Client A' }, { value: 'cl_b', label: 'Sample Client B' }], 'the review\'s clients only, no "All clients (combined)"');
    assert.equal(boxLine(vm)[3], 'New Addition|1 instrument|0.50|5.00% of portfolio');
  });

  test('money between clients: Exit h4 of B (2.00) funds a New Addition of Delta for A (2.00): reconciled; B released 2,000,000,000, A received it', () => {
    const s = stateOf(FAMILY, [exitRow(['h4'], 'cl_b', []), naRow(listed('Delta Balanced Advantage Fund-Reg(G)'), 'cl_a', 2 * CR)]);
    const vm = vm2(s);
    assert.equal(vm.line, WS.reconciled);
    assert.deepEqual([vm.rows[1]!.category, vm.rows[1]!.product, vm.rows[1]!.asset, vm.rows[1]!.note], ['Balanced Advantage', 'Mutual Funds', 'Hybrid', null]);
    const out = applied(s);
    assert.deepEqual(out.byClient.map((c) => [c.clientId, c.released, c.received]), [['cl_a', 0, 2 * CR], ['cl_b', 2 * CR, 0]]);
  });

  test('D120 (b): a New Addition with no amount is kept with 0 and refused beside its row; with no client chosen "choose the client" (D125 (1))', () => {
    const s = stateOf(FAMILY, [newAdditionInput(TYPED_GILT, 'cl_a') as never, newAdditionInput(TYPED_GILT, '') as never]);
    const vm = vm2(s);
    assert.equal(vm.rows.length, 2, 'no row vanishes');
    assert.deepEqual(vm.rows.map((r) => r.refusal), [`Row 1: ${REASON.addBelowZero}.`, 'Row 2: choose the client.']);
    assert.deepEqual(vm.rows[0]!.amount, { kind: 'add', basis: 'amount', amount: '0.00', pct: '0.00' });
    assert.deepEqual(vm.rows[1]!.clientSelect, { options: [{ value: '', label: 'Choose the client' }, ...vm.clients], value: '', whole: null });
    // the typed amount through the same commit rule and parser as part 1
    const c = commitField(vm.rows[0]!.amount, 'amount', '0.5', 'crore');
    assert.deepEqual(c, { kind: 'change', q: { basis: 'amount', paise: 500_000_000 } });
    assert.deepEqual(commitField(vm.rows[0]!.amount, 'amount', '1,5', 'crore'), { kind: 'error', message: x1('crore') });
    assert.deepEqual(commitField(vm.rows[0]!.amount, 'amount', '0.00', 'crore'), { kind: 'same' });
    assert.deepEqual(commitField(vm.rows[0]!.amount, 'pct', '5', 'crore'), { kind: 'change', q: { basis: 'pct', bp: 500 } }, 'CR-0070: a percent too');
    const row0 = s.scenario.plan.rows[0]!;
    assert.deepEqual((withQuantity(row0, { basis: 'amount', paise: 7 }) as { add: unknown }).add, { basis: 'amount', paise: 7 });
    assert.deepEqual((withQuantity(row0, { basis: 'pct', bp: 500 }) as { add: unknown }).add, { basis: 'pct', bp: 500 });
    assert.deepEqual((withNewAdditionClient(row0, 'cl_b') as { client: string }).client, 'cl_b');
    assert.equal(withNewAdditionClient(row0, 'cl_a'), null);
  });

  test('item 4, the engine\'s words beside the row: already holds, below zero, the fund it leaves, a holding another row redeems', () => {
    const neg = mk('h8', 'Lima Negative Fund', B, -0.1);
    const fam = [...FAMILY, neg];
    const L = listOf(fam, { ...SYN_PERF, MF: { ...SYN_PERF.MF, 'Lima Negative Fund': { type: 'Equity', sheet: 'Mid Cap Fund' } } });
    const bravo = heldChoice(L.find((e) => e.choice.name === 'Bravo Corporate Bond Fund')!);
    const lima = heldChoice(L.find((e) => e.choice.name === 'Lima Negative Fund')!);
    const alpha = fundEntries(FAMILY, CLIENTS)[0]!;
    const vm = vm2(stateOf(fam, [
      naRow(bravo, 'cl_a', CR),
      naRow(lima, 'cl_b', CR),
      exitRow(['h3'], 'cl_a', [{ fund: bravo, share: pctOfRelease(1000) }]),
      partialRow(['h2'], 'cl_b', pctOfRelease(1000)),
      exitRow(['h4'], 'cl_b', [{ fund: { kind: 'held', holdingIds: alpha.holdingIds }, share: pctOfRelease(1000) }]),
    ]), L);
    assert.deepEqual(vm.rows.map((r) => r.refusal), [
      'Row 1: this client already holds the fund: use Top-Up.', "Row 2: the holding's market value is below zero, so it cannot be redeemed or added to.",
      'Row 3: money cannot go into the fund it leaves.', null, 'Row 5: the holding is already in the plan in row 4.',
    ]);
    assert.equal(vm.refused, true);
    assert.equal(vm.rows[4]!.unallocated, null, 'no row figure of the plan while it is refused');
  });
});

describe('W-139: the fund picker (item 3, L1 L2 L3, C2 to C5, D116)', () => {
  const ECHO_FAMILY = [...FAMILY, mk('h5', 'Echo Midcap Fund - Direct Plan - Growth', B, 1, 'Equity', { instrument: { productClass: 'MF', vendorKey: 'Echo Midcap Fund-Reg(G)', nameKey: 'echo', resolution: { method: 'vendor-key', confidence: 'exact' } } })];
  const EL = listOf(ECHO_FAMILY);
  const ctx = { holdings: ECHO_FAMILY, clients: CLIENTS };
  test('"echo midcap": two entries, Direct then Regular (the list\'s order), each with its plan; "held by" on the Direct entry only', () => {
    const p = pickerVM(EL, 'echo midcap', ctx);
    assert.equal(p.status, '2 funds match.');
    assert.deepEqual(p.results.map((r) => [r.name, r.meta]), [
      ['Echo Midcap Fund(G)-Direct Plan', 'Mutual Funds · Direct plan · Equity · held by Sample Client B'],
      ['Echo Midcap Fund-Reg(G)', 'Mutual Funds · Regular plan · Equity'],
    ]);
    assert.deepEqual(p.results[0]!.choice, { kind: 'held', holdingIds: ['h5'] }, 'heldChoice for a held entry');
    assert.equal(p.more, null);
    assert.deepEqual(p.typed?.choice, { kind: 'typed', name: 'echo midcap' });
    // W-136 P1: a New Addition of the REGULAR entry for B (who holds the Direct plan) is applied; of the Direct entry it is refused
    const reg = applied(stateOf(ECHO_FAMILY, [naRow(p.results[1]!.choice, 'cl_b', CR)]), EL);
    assert.equal(reg.after.at(-1)!.instrumentName, 'Echo Midcap Fund-Reg(G)');
    assert.equal(vm2(stateOf(ECHO_FAMILY, [naRow(p.results[0]!.choice, 'cl_b', CR)]), EL).rows[0]!.refusal, `Row 1: ${REASON.alreadyHolds}.`);
  });

  test('"Not classified: <reason>" as W-131 gives it; a look-through-only name has no product; a below-zero holder is "(<client>, value below zero)"', () => {
    const neg = mk('h8', 'Golf Mixed Fund-Reg(G)', B, -0.1);
    const fam = [...FAMILY, neg];
    const p = pickerVM(listOf(fam), '', { holdings: fam, clients: CLIENTS });
    assert.equal(p.status, '6 funds match.');
    const meta = Object.fromEntries(p.results.map((r) => [r.name, r.meta]));
    assert.equal(meta['Golf Mixed Fund-Reg(G)'], 'Mutual Funds · Regular plan · Not classified: the monitor sheet it is listed on holds funds of more than one asset class · (Sample Client B, value below zero)');
    assert.equal(meta['Hotel Look Through Fund'], 'Not classified: listed only in a look-through table, which gives no asset class or product');
    assert.equal(meta['Bravo Corporate Bond Fund'], 'Mutual Funds · Regular plan · Debt · held by Sample Client A', 'D127 (4): the asset class of a classified fund');
    const look = choiceInfo(listed('Hotel Look Through Fund'), new Map(), LIST);
    assert.deepEqual(look, { name: 'Hotel Look Through Fund', existing: false, heldBy: null, note: 'Not classified: listed only in a look-through table, which gives no asset class or product', category: '', product: 'Not classified', asset: 'Not classified' });
  });

  test('L3 (C4): not offered for an empty text or a listed name equal ignoring case and spaces; its text is the typed name; L1 and L2 with their singulars (C2)', () => {
    assert.equal(pickerVM(LIST, '   ', ctx).typed, null);
    assert.equal(pickerVM(LIST, 'BRAVO  corporate bondfund', ctx).typed, null);
    assert.deepEqual(pickerVM(LIST, '  Echo   Gilt Fund ', ctx).typed, { text: 'Echo Gilt Fund', choice: TYPED_GILT });
    assert.equal(pickerVM(LIST, 'delta', ctx).status, '1 fund matches.');
    const many: FundListEntry[] = Array.from({ length: 51 }, (_, k) => ({ ...LIST[1]!, choice: { ...LIST[1]!.choice, key: `Mike ${String(k).padStart(2, '0')} Fund`, name: `Mike ${String(k).padStart(2, '0')} Fund` } }));
    const p = pickerVM(many, 'mike', ctx);
    assert.deepEqual([p.status, p.results.length, p.more, p.results.at(-1)!.name], ['51 funds match.', PICK_MAX, '1 more fund matches: type more of the name.', 'Mike 49 Fund']);
    assert.equal(pickerVM([...many, { ...many[0]!, choice: { ...many[0]!.choice, key: 'Mike X Fund', name: 'Mike X Fund' } }], 'mike', ctx).more, '2 more funds match: type more of the name.');
    assert.deepEqual([l1(3), l2(0)], ['3 more funds match: type more of the name.', '0 funds match.']);
    assert.deepEqual(pickerVM(null, 'Oscar', ctx), { status: '0 funds match.', results: [], held: [], more: null, typed: { text: 'Oscar', choice: { kind: 'typed', name: 'Oscar' } } });
  });

  test('the real fund list: 4,763 entries; a Direct and a Regular twin are two entries; the filter takes under 5 ms a call after the first', () => {
    const real = nodeWiring().fundList!([], { blocks: {}, dates: {} }, {});
    assert.equal(real.length, 4763);
    const axis = filterFundList(real, 'axis midcap fund').map((i) => `${real[i]!.choice.name}|${real[i]!.choice.list}`);
    assert.ok(axis.includes('Axis Midcap Fund(G)-Direct Plan|MF_PERF_DIRECT') && axis.includes('Axis Midcap Fund-Reg(G)|MF_PERF'), axis.join('; '));
    filterFundList(real, 'a'); // the first call makes the lower-case copy
    const qs = ['h', 'hd', 'hdfc', 'hdfc m', 'hdfc mid', 'axis', 'parag parikh', 'kotak flexi', 'nippon small', 'mid cap'];
    const t0 = performance.now();
    for (const q of qs) filterFundList(real, q);
    const per = (performance.now() - t0) / qs.length;
    assert.ok(per < 5, `${per.toFixed(2)} ms a call`);
    const p = pickerVM(real, 'hdfc mid', { holdings: [], clients: CLIENTS });
    assert.ok(p.results.length > 0 && p.results.every((r) => /hdfc/i.test(r.name) && /mid/i.test(r.name)));
  });
});

describe('CR-0070: an amount or a percent, for every action; each percent box says what it is of (D467)', () => {
  // A: h1 4.00 + h3 3.00 = 7.00; B: h2 1.00 + h4 2.00 = 3.00
  const topUp = (ids: string[], client: string, add: Qty) => ({ action: 'Top-Up', holdingIds: ids, client, add, rationale: '' }) as never;
  const added = (fund: FundChoice, client: string, add: Qty) => ({ ...newAdditionInput(fund, client), add }) as never;
  const line = (r: Review['rows'][number]) => [r.amount.kind === 'retain' || r.amount.kind === 'exit' ? r.amount.kind : `${r.amount.amount} | ${r.amount.pct}`, r.pctOf?.label ?? null, r.pctOf?.text ?? null, r.ofText];

  test('a New Addition typed as 5 % of the portfolio: 0.35 of A\'s 7.00 and 0.15 of B\'s 3.00; the plan takes the same', () => {
    const s = stateOf(FAMILY, [added(TYPED_GILT, 'cl_a', pctOfRelease(500)), added(TYPED_GILT, 'cl_b', pctOfRelease(500))]);
    const vm = vm2(s);
    assert.deepEqual(vm.rows.map(line), [
      ['0.35 | 5.00', '% of the portfolio (this client)', 'of 7.00', null], ['0.15 | 5.00', '% of the portfolio (this client)', 'of 3.00', null],
    ]);
    assert.deepEqual([vm.rows[0]!.sortAmount, vm.rows[1]!.sortAmount], [350_000_000, 150_000_000]);
    assert.deepEqual(applied(s).changes.map((c) => c.after), [350_000_000, 150_000_000]);
    assert.equal(boxLine(vm)[3], 'New Addition|2 instruments|0.50|5.00% of portfolio');
  });

  test('without its client a New Addition keeps what was typed and the other box is empty', () => {
    const vm = vm2(stateOf(FAMILY, [added(TYPED_GILT, '', pctOfRelease(500)), added(TYPED_GILT, '', amt(CR))]));
    assert.deepEqual(vm.rows.map(line), [[' | 5.00', '% of the portfolio (this client)', null, null], ['1.00 | ', '% of the portfolio (this client)', null, null]]);
    assert.deepEqual(vm.rows.map((r) => r.sortAmount), [null, CR]);
    assert.equal(otherBox({ basis: 'amount', amount: '0.00', pct: '' }, null, 'pct', '5', 'crore'), '');
    assert.equal(otherBox({ basis: 'amount', amount: '0.00', pct: '' }, null, 'amount', '5', 'crore'), '');
  });

  test('the label and the base of every row: a sale and a Top-Up of the holding (D478), a proposed fund of the money released', () => {
    const vm = vm2(stateOf(FAMILY, [
      partialRow(['h3'], 'cl_a', pctOfRelease(2500), [{ fund: TYPED_GILT, share: pctOfRelease(4000) }]), topUp(['h1'], 'cl_a', pctOfRelease(1000)),
      { action: 'Retain', holdingIds: ['h4'], client: 'cl_b', rationale: '' } as never, exitRow(['h2'], 'cl_b', []),
    ]));
    assert.deepEqual(vm.rows.map(line), [
      ['0.75 | 25.00', '% of this holding', null, 'of 3.00'], ['0.40 | 10.00', '% of this holding', null, 'of 4.00'], ['retain', null, null, 'of 2.00'], ['exit', null, null, 'of 1.00'],
    ]);
    assert.deepEqual([vm.rows[0]!.dests![0]!.release, vm.rows[0]!.dests![0]!.cell], [750_000_000, { kind: 'qty', basis: 'pct', amount: '0.30', pct: '40.00' }]);
    assert.equal(WS.destShare, '% of the money released');
    // a review of one client: no word on whose portfolio
    const one = stateOf([h1, h3], [added(TYPED_GILT, 'cl_a', pctOfRelease(1000))]);
    assert.equal(vm2({ ...one, review: { ...one.review!, clients: CLIENTS.slice(0, 1) as never } }).rows[0]!.pctOf!.label, '% of the portfolio');
    assert.deepEqual([1, 2].map(portfolioShare), ['% of the portfolio', '% of the portfolio (this client)']);
  });

  test('addFormBase: what the add form\'s percent is of, for the fund and the client chosen', () => {
    const [alpha, bravo] = fundEntries(FAMILY, CLIENTS);
    assert.deepEqual([addFormBase(alpha!, 'combined'), addFormBase(alpha!, 'cl_a'), addFormBase(alpha!, 'cl_b'), addFormBase(bravo!, 'combined')], [5 * CR, 4 * CR, CR, 3 * CR]);
  });

  test('while one box is typed in the other shows what it comes to; a text that is no number, or the figure shown before, gives the figure shown before', () => {
    const stored = { basis: 'amount', amount: '1.00', pct: '20.00' } as const; // 1.00 of Alpha's 5.00
    const amountToPct: [string, string][] = [['1.25', '25.00'], ['0.0001', '0.00'], ['5', '100.00'], ['6', '120.00'], ['1.00', '20.00'], ['', '20.00'], ['1,5', '20.00'], ['abc', '20.00'], ['.', '20.00']];
    for (const [text, want] of amountToPct) assert.equal(otherBox(stored, 5 * CR, 'amount', text, 'crore'), want, `amount ${text}`);
    const pctToAmount: [string, string][] = [['25', '1.25'], ['33.33', '1.67'], ['100', '5.00'], ['20.00', '1.00'], ['20', '1.00'], ['', '1.00'], ['33.333', '1.00'], ['x', '1.00']];
    for (const [text, want] of pctToAmount) assert.equal(otherBox(stored, 5 * CR, 'pct', text, 'crore'), want, `percent ${text}`);
    // the add form starts empty, and in Lakh
    assert.deepEqual(['', '0.5', 'abc'].map((t) => otherBox(null, 5 * CR, 'amount', t, 'crore')), ['', '10.00', '']);
    assert.deepEqual(['', '10', '1.234'].map((t) => otherBox(null, 5 * CR, 'pct', t, 'lakh')), ['', '50.00', '']);
    assert.equal(otherBox(null, 0, 'amount', '1', 'crore'), '', 'a percent of nothing is no percent');
  });

  test('what the other box shows while typing is what it shows once the plan has it: every action, both boxes', () => {
    const rows = [partialRow(['h1', 'h2'], 'combined', amt(CR)), topUp(['h3'], 'cl_a', amt(CR)), added(TYPED_GILT, 'cl_b', amt(CR))];
    for (const [i, row] of rows.entries()) {
      for (const field of ['amount', 'pct'] as const) {
        for (const text of ['0.5', '1.333333333', '7', '12.34', '99.99', '0.01', '3']) {
          const s = stateOf(FAMILY, [row]);
          const r = vm2(s).rows[0]!;
          assert.ok(r.amount.kind === 'qty' || r.amount.kind === 'add');
          if (r.amount.kind !== 'qty' && r.amount.kind !== 'add') return;
          const c = commitField(r.amount, field, text, 'crore');
          if (c.kind !== 'change') continue; // a percent with more than two decimals
          const after = vm2(stateOf(FAMILY, [withQuantity(s.scenario.plan.rows[0]!, c.q) as never])).rows[0]!.amount as { basis: string; amount: string; pct: string };
          assert.equal(otherBox(r.amount, r.pctOf!.base, field, text, 'crore'), field === 'amount' ? after.pct : after.amount, `row ${i} ${field} ${text}`);
          assert.equal(after.basis, field, 'the one typed last is the plan\'s');
        }
      }
    }
  });
});

describe('W-139: D120 (a) the store\'s reading, (c) the marks per client, item 5 (K3)', () => {
  test('(a) part 1\'s held-fund plans: every figure the same with the real fund list as with none', () => {
    const real = nodeWiring().fundList!(FAMILY, { blocks: {}, dates: {} }, {});
    const e = fundEntries(FAMILY, CLIENTS);
    for (const rows of [HAND(), [addRowInput(e[2]!, 'combined', 'Exit', null)!, addRowInput(e[1]!, 'combined', 'Partial Rebalance', { basis: 'amount', paise: 4 * CR })!] as never]) {
      const s = stateOf(FAMILY, rows);
      const { list: _a, ...withList } = vm2(s, real);
      const { list: _b, ...without } = vm2(s, null);
      assert.deepEqual(withList, without);
    }
  });

  test('(c) Exit of A\'s part of Alpha only: the fund is not marked; A\'s option reads "<client> (<amount> <unit>, <action>)"; both parts in the plan: the fund is marked', () => {
    const alpha = fundEntries(FAMILY, CLIENTS)[0]!;
    const one: ScenarioPlan = { rows: [{ id: rid(1), action: 'Exit', holdingIds: ['h1'] as never, client: A, destinations: [], rationale: '' }], keepUnallocatedAsCash: false };
    assert.equal(entryOptionText(alpha, one), 'Alpha Flexi Cap Fund');
    assert.deepEqual(clientChoices(alpha, 'crore', one)!.map((c) => c.label), ['All clients (combined)', 'Sample Client A (4.00 Crore, Exit)', 'Sample Client B (1.00 Crore)']);
    const both: ScenarioPlan = { rows: [...one.rows, { id: rid(2), action: 'Retain', holdingIds: ['h2'] as never, client: B, rationale: '' }], keepUnallocatedAsCash: false };
    assert.equal(entryOptionText(alpha, both), 'Alpha Flexi Cap Fund (Exit, Retain)');
    assert.deepEqual(clientChoices(alpha, 'crore', both)!.map((c) => c.label), ['All clients (combined)', 'Sample Client A (4.00 Crore)', 'Sample Client B (1.00 Crore)']);
  });

  test('item 5 (D96 K, D100 K3): a listed fund that leaves the list stays in the plan and reads as a typed name with no data', () => {
    const deltaEntry = LIST.find((e) => e.choice.name === 'Delta Balanced Advantage Fund-Reg(G)')!;
    const delta = deltaEntry.choice;
    const s = stateOf(FAMILY, [naRow(delta, 'cl_a', CR), exitRow(['h4'], 'cl_b', [{ fund: delta, share: pctOfRelease(5000) }])]);
    const after = listOf(FAMILY, { MF: { 'Echo Midcap Fund-Reg(G)': SYN_PERF.MF['Echo Midcap Fund-Reg(G)'] } });
    const vm = vm2(s, after);
    const k3 = 'Not classified: not in the fund list in use now; kept as entered, with no data';
    assert.deepEqual([vm.rows[0]!.name, vm.rows[0]!.note, vm.rows[0]!.product, vm.rows[0]!.asset], ['Delta Balanced Advantage Fund-Reg(G)', k3, 'Not classified', 'Not classified']);
    assert.deepEqual([vm.rows[1]!.dests![0]!.note, vm.rows[1]!.dests![0]!.cell.amount], [k3, '1.00']);
    assert.equal(s.scenario.plan.rows[0]!.action === 'New Addition' && s.scenario.plan.rows[0]!.fund, delta, 'the stored plan is unchanged');
    const out = applied(s, after);
    const added = out.after.filter((h) => h.id.startsWith('hp'));
    assert.deepEqual(added.map((h) => [h.instrumentName, h.product, h.assetClass]), [['Delta Balanced Advantage Fund-Reg(G)', 'Not classified', null], ['Delta Balanced Advantage Fund-Reg(G)', 'Not classified', null]]);
    // with the list in use it is classified as the list gives it
    assert.deepEqual([vm2(s).rows[0]!.note, vm2(s).rows[0]!.asset], [null, 'Hybrid']);
  });

  test('kept without a review: a New Addition row is named by its fund and client, without figures', () => {
    const s = stateOf(FAMILY, [naRow(TYPED_GILT, 'cl_a', CR)]);
    const kept: AppState = { ...s, review: null, upload: { ...s.upload, loaded: { source: {} as never, base: { holdings: FAMILY } as never }, error: null } };
    const vm = worksheetVMOf(kept, readWith(kept, null));
    assert.equal(vm.kind, 'kept');
    assert.deepEqual(vm.kind === 'kept' && vm.rows.map((r) => [r.n, r.clientText, r.name, r.product, r.action]), [[1, 'Sample Client A', 'Echo Gilt Fund', 'Not classified', 'New Addition']]);
  });
});

describe('W-139 fix round (D125, D127 (4): the Moderator\'s decisions under the owner\'s delegation of 10 Dec 2026)', () => {
  test('D125 (1): an EMPTY client reads "choose the client"; a client id that is not in the review keeps the engine\'s sentence', () => {
    const vm = vm2(stateOf(FAMILY, [naRow(TYPED_GILT, '', CR), naRow(TYPED_GILT, 'cl_z', CR)]));
    assert.deepEqual(vm.rows.map((r) => r.refusal), ['Row 1: choose the client.', `Row 2: ${REASON.clientGone}.`]);
    assert.deepEqual(vm.rows[1]!.clientSelect!.options[0], { value: '', label: 'Choose the client' }, 'D125 (2)');
  });

  test('V-145b F1: "Existing" only when this row\'s clients hold the fund; one only another client holds reads "held by <client>"', () => {
    const alpha = fundEntries(FAMILY, CLIENTS)[0]!;
    // B's Exit of h4 into Alpha: B holds Alpha (h2): "Existing" (the money goes into h2)
    const own = vm2(stateOf(FAMILY, [exitRow(['h4'], 'cl_b', [{ fund: { kind: 'held', holdingIds: alpha.holdingIds }, share: pctOfRelease(10000) }])]));
    assert.deepEqual([own.rows[0]!.dests![0]!.existing, own.rows[0]!.dests![0]!.heldBy], [true, null]);
    // Alpha for both clients (combined) into Bravo, which only A holds: not every funder holds it: "held by Sample Client A"
    const mixed = vm2(stateOf(FAMILY, [partialRow(['h1', 'h2'], 'combined', pctOfRelease(1000), [{ fund: listed('Bravo Corporate Bond Fund'), share: pctOfRelease(10000) }])]));
    assert.deepEqual([mixed.rows[0]!.dests![0]!.existing, mixed.rows[0]!.dests![0]!.heldBy], [false, 'held by Sample Client A']);
    // a listed fund nobody holds: neither
    assert.deepEqual([mixed.rows[0]!.dests![0]!.name, vm2(stateOf(FAMILY, [exitRow(['h4'], 'cl_b', [{ fund: listed('Delta Balanced Advantage Fund-Reg(G)'), share: amt(1) }])])).rows[0]!.dests![0]!.heldBy], ['Bravo Corporate Bond Fund', null]);
  });

  test('V-145b F2: with the New Addition\'s client chosen, a fund it holds says "held: use Top-Up" BEFORE the pick; one it holds only as an excluded holding "held, excluded from this review", and a new line opens', () => {
    const ctx = { holdings: FAMILY, clients: CLIENTS };
    assert.equal(pickerVM(LIST, 'bravo', ctx, 'cl_a').results[0]!.meta, 'Mutual Funds · Regular plan · Debt · held by Sample Client A · held: use Top-Up');
    assert.equal(pickerVM(LIST, 'bravo', ctx, 'cl_b').results[0]!.meta, 'Mutual Funds · Regular plan · Debt · held by Sample Client A');
    assert.equal(pickerVM(LIST, 'bravo', ctx, '').results[0]!.meta, 'Mutual Funds · Regular plan · Debt · held by Sample Client A', 'no client chosen: no mark');
    const exc = mk('h9', 'Echo Midcap Fund-Reg(G)', A, 0.5, 'Equity', { inclusion: { status: 'excluded', reasons: [] } as never });
    const fam = [...FAMILY, exc];
    const L = listOf(fam);
    const p = pickerVM(L, 'echo midcap fund-reg', { holdings: fam, clients: CLIENTS }, 'cl_a');
    assert.equal(p.results[0]!.meta, 'Mutual Funds · Regular plan · Equity · held, excluded from this review');
    const out = applied(stateOf(fam, [naRow(p.results[0]!.choice, 'cl_a', CR)]), L);
    assert.deepEqual(out.after.filter((h) => h.id.startsWith('hp')).map((h) => [h.instrumentName, h.clientId]), [['Echo Midcap Fund-Reg(G)', 'cl_a']], 'a new line');
    assert.equal(out.after.find((h) => h.id === 'h9'), exc, 'the excluded holding beside it, unchanged');
  });
});

describe('W-139 fix 2 (V-145b F6; D127 (4))', () => {
  test('a fund the chosen client holds ONLY below zero: no "held: use Top-Up" (the engine refuses it); once below and once above zero: it stays', () => {
    const neg = mk('h8', 'Golf Mixed Fund-Reg(G)', B, -0.1);
    const pos = mk('h9', 'Golf Mixed Fund-Reg(G)', B, 0.3);
    const only = [...FAMILY, neg];
    assert.equal(pickerVM(listOf(only), 'golf', { holdings: only, clients: CLIENTS }, 'cl_b').results[0]!.meta,
      'Mutual Funds · Regular plan · Not classified: the monitor sheet it is listed on holds funds of more than one asset class · (Sample Client B, value below zero)');
    const both = [...FAMILY, neg, pos];
    assert.equal(pickerVM(listOf(both), 'golf', { holdings: both, clients: CLIENTS }, 'cl_b').results[0]!.meta,
      'Mutual Funds · Regular plan · Not classified: the monitor sheet it is listed on holds funds of more than one asset class · held by Sample Client B · held: use Top-Up');
  });
});
