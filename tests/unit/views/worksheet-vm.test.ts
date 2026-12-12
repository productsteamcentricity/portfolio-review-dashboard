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
import { createStore, type AppState } from '../../../app/src/ui/store.ts';
import { applyScenario, REASON } from '../../../app/src/engine/scenario.ts';
import { present, missing } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { OBSERVATIONS_EMPTY } from '../../../app/src/views/observations-vm.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import {
  withoutRowErrors, addRowInput, bpText, changeAction, clientChoices, commitField, entryOptionText, fullText, fundEntries, HELD_ACTIONS, moneyText,
  parseAmount, parsePercent, worksheetVM, WS, x1, type WorksheetVM,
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

const BLANK: AppState = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] }).get();
const rid = (n: number) => `row:${n}` as ScenarioRowId;
/** A state with a synthetic review (the fields the worksheet reads) and a plan whose rows get ids row:1, row:2, ... */
function stateOf(holdings: Holding[], rows: Omit<ScenarioRow, 'id'>[], o: { cash?: boolean; unit?: 'crore' | 'lakh' } = {}): AppState {
  const plan = { rows: rows.map((r, i) => ({ ...r, id: rid(i + 1) }) as ScenarioRow), keepUnallocatedAsCash: o.cash ?? false };
  return { ...BLANK, review: { holdings, clients: CLIENTS, displayUnit: o.unit ?? 'crore' } as never, scenario: { plan, nextRow: rows.length + 1, audit: [] } };
}
type Review = Extract<WorksheetVM, { kind: 'review' }>;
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
  test('Exit 3,000,000,000 + 1,500,000,000; Partial 1.00 Cr -666,666,667 / -333,333,333 (Rs 66,66,666.67 and Rs 33,33,333.33)', () => {
    const ex = run('Exit', null);
    assert.deepEqual(ex.d, [-3_000_000_000, -1_500_000_000]);
    assert.deepEqual([ex.vm.rows[0]!.amount, ex.vm.boxes[0]!.amountText], [{ kind: 'exit', text: '4.50', pct: '100.00' }, '4.50']);
    const p = run('Partial Rebalance', { basis: 'amount', paise: CR });
    assert.deepEqual(p.d, [-666_666_667, -333_333_333]);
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

describe('W-138: the linked amount and percent (typing the shown value back changes nothing)', () => {
  const e = fundEntries(FAMILY, CLIENTS);
  const s = stateOf(FAMILY, [addRowInput(e[1]!, 'combined', 'Top-Up', { basis: 'amount', paise: CR })!] as never);
  const cell = reviewVM(s).rows[0]!.amount;
  test('Top-Up 1.00 of 3.00 shows 33.33; retyping 33.33 or 1.00 is "same"; a new figure changes the typed field', () => {
    assert.deepEqual(cell, { kind: 'qty', basis: 'amount', amount: '1.00', pct: '33.33' });
    assert.deepEqual(commitField(cell, 'pct', '33.33', 'crore'), { kind: 'same' }, 'no Rs 1,000 change behind an unchanged display');
    assert.deepEqual(commitField(cell, 'amount', '1.00', 'crore'), { kind: 'same' });
    assert.deepEqual(commitField(cell, 'pct', '50', 'crore'), { kind: 'change', q: { basis: 'pct', bp: 5000 } });
    assert.deepEqual(commitField(cell, 'amount', '1.5', 'crore'), { kind: 'change', q: { basis: 'amount', paise: 1_500_000_000 } });
    assert.deepEqual(commitField(cell, 'amount', 'abc', 'crore'), { kind: 'error', message: x1('crore') });
    assert.deepEqual(commitField(cell, 'pct', '1.234', 'crore'), { kind: 'error', message: WS.x2 });
    assert.deepEqual(commitField(cell, 'amount', '', 'crore'), { kind: 'error', message: x1('crore') }, 'empty: no dispatch, X1');
  });
  test('the percent typed is stored as typed; the amount is shown from it (2.50 of 5.00 at 50 %)', () => {
    const v = reviewVM(stateOf(FAMILY, HAND())).rows[1]!.amount;
    assert.deepEqual(commitField(v, 'amount', '2.50', 'crore'), { kind: 'same' });
    assert.deepEqual(commitField(v, 'pct', '50.00', 'crore'), { kind: 'same' });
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
