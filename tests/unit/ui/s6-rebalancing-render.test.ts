// covers: U-35 BR-3.6
// W-138: section 6, the manual worksheet, part 1, rendered in Node (tests/helpers/render-tsx.ts, the page's own compile):
// the hookless Worksheet of ui/sections/s6-rebalancing.tsx for each state, with every text the reader sees exact: before a
// review; a review with an empty plan; rows of each of the four held actions; a refused plan (R1 above the table, "Row <n>:
// <reason>." beside each refused row and tied to its inputs, the dash, Total Portfolio CMV still shown); the plan kept
// without a review (K1, K2); a field message. Accessibility on the markup: every input, select and textarea labelled, text
// fields inputmode decimal, no inline style, no "trim", no en or em dash but the missing marker alone in its element. The
// wordings and rules are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (SET 33, TC-18, SET 32), never
// the owner's rulings; the live labels are the live page's, word for word. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { ScenarioRow, ScenarioRowId } from '../../../app/src/model/scenario.ts';
import { createStore, scenarioStatusOf, type AppState } from '../../../app/src/ui/store.ts';
import { present } from '../../../app/src/engine/value.ts';
import { REASON } from '../../../app/src/engine/scenario.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { addRowInput, fundEntries, worksheetVM as worksheetVMOf, WS, x1, type WorksheetVM } from '../../../app/src/views/worksheet-vm.ts';

/** W-139 (D120 (a)): the view-model takes the store's reading; these held-fund plans hold no listed fund (list null). */
const worksheetVM = (s: AppState): WorksheetVM => worksheetVMOf(s, { status: scenarioStatusOf(s, null), list: null });

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's6-rebalancing.tsx');
const S2 = path.join(REPO, 'app', 'src', 'ui', 'sections', 's2-overview.tsx');
type Ui = { open: string | null; fundKey: string | null; errors: Record<string, { text: string; message: string }>; typed?: 'amount' | 'pct' };
type W = (p: { vm: WorksheetVM; ui: Ui; fns: unknown }) => unknown;
const mod = async () => loadTsx(FILE);
const noop = () => undefined;
const FNS = new Proxy({}, { get: () => noop });
const NO_UI: Ui = { open: null, fundKey: null, errors: {} };

const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const A = 'cl_a' as ClientId;
const B = 'cl_b' as ClientId;
const CLIENTS = [{ id: A, label: 'Sample Client A', displayLabel: null }, { id: B, label: 'Sample Client B', displayLabel: null }];
const CR = 1_000_000_000;
function mk(id: string, name: string, client: ClientId, cr: number, asset: Holding['assetClass'] = 'Equity'): Holding {
  return {
    id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name,
    instrument: { productClass: 'MF', vendorKey: name, nameKey: name.toLowerCase(), resolution: { method: 'vendor-key', confidence: 'exact' } },
    clientLabel: `Sample Client ${client.slice(3).toUpperCase()}`, clientId: client, distributorLabel: 'North',
    distributorId: 'di_north' as Holding['distributorId'], accountId: `ac_${client}` as Holding['accountId'],
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: 'Sample Category',
    assetLabel: asset, assetClass: asset, amcLabel: 'Sample AMC', liquidity: 'T+3', folios: ['F-1'], folioIds: [],
    purchaseDate: present(20000, 'date', P), units: present(100_000, 'units', P), invested: present(cr * 0.8, 'cr', P),
    cmv: present(cr, 'cr', P), fileGain: present(cr * 0.2, 'cr', P), xirr: present(10, 'pct', P), bmXirr: present(9, 'pct', P),
    holdingDays: present(400, 'days', P), mergeGaps: [], inclusion: { status: 'included' },
  };
}
const FAMILY = [mk('h1', 'Alpha Flexi Cap Fund', A, 4), mk('h2', 'Alpha Flexi Cap Fund', B, 1), mk('h3', 'Bravo Corporate Bond Fund', A, 3, 'Debt'), mk('h4', 'Charlie Large Cap Fund', B, 2)];
const E = fundEntries(FAMILY, CLIENTS);
const [ALPHA, BRAVO, CHARLIE] = [E[0]!, E[1]!, E[2]!];
const BLANK: AppState = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] }).get();
function stateOf(rows: unknown[], cash = false): AppState {
  const plan = { rows: rows.map((r, i) => ({ ...(r as object), id: `row:${i + 1}` as ScenarioRowId }) as ScenarioRow), keepUnallocatedAsCash: cash };
  return { ...BLANK, review: { holdings: FAMILY, clients: CLIENTS, displayUnit: 'crore' } as never, scenario: { plan, nextRow: rows.length + 1, audit: [] } };
}
const FOUR = () => [
  addRowInput(CHARLIE, 'combined', 'Exit', null), addRowInput(ALPHA, 'cl_b', 'Partial Rebalance', { basis: 'pct', bp: 5000 }),
  addRowInput(BRAVO, 'combined', 'Top-Up', { basis: 'amount', paise: CR }), addRowInput(ALPHA, 'cl_a', 'Retain', null),
];

/** Every element of the tree with its props (function components expanded, as render does). */
function elementsOf(node: unknown): { tag: string; props: Record<string, unknown> }[] {
  const out: { tag: string; props: Record<string, unknown> }[] = [];
  const walk = (n: unknown): void => {
    if (n === null || n === undefined || typeof n === 'boolean' || typeof n === 'string' || typeof n === 'number') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const v = n as { type: unknown; props: Record<string, unknown> };
    if (typeof v.type === 'function') return walk((v.type as (p: unknown) => unknown)(v.props));
    if (typeof v.type === 'string') out.push({ tag: v.type, props: v.props });
    walk(v.props.children);
  };
  walk(node);
  return out;
}
const textOf = (node: unknown): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  const v = node as { type: unknown; props: Record<string, unknown> };
  if (typeof v.type === 'function') return textOf((v.type as (p: unknown) => unknown)(v.props));
  return textOf(v.props.children);
};

/** The accessibility and lint checks every state passes. */
function checkMarkup(tree: unknown, label: string): void {
  const els = elementsOf(tree);
  const fors = new Map(els.filter((e) => e.tag === 'label').map((e) => [e.props.for as string, textOf(e)]));
  const ids = new Set(els.map((e) => e.props.id).filter((x) => typeof x === 'string'));
  for (const c of els.filter((e) => ['input', 'select', 'textarea'].includes(e.tag))) {
    const id = c.props.id as string;
    assert.ok(id && fors.get(id), `${label}: ${c.tag}#${id} has a label`);
    if (c.tag === 'input' && c.props.type === 'text') assert.equal(c.props.inputMode, 'decimal', `${label}: ${id} inputmode decimal`);
    for (const d of String(c.props['aria-describedby'] ?? '').split(' ').filter(Boolean)) assert.ok(ids.has(d), `${label}: ${id} describedby ${d} exists`);
  }
  assert.equal(els.filter((e) => e.props.style !== undefined).length, 0, `${label}: no inline style`);
  const r = render(tree);
  assert.doesNotMatch(r.text, /\btrim/i, `${label}: no "trim"`);
  assert.doesNotMatch(r.text, /\u2013/, `${label}: no en dash`);
  // the em dash is the missing-value marker only, alone in its element: every one in the text is an element of its own
  const dashes = (r.text.match(/\u2014/g) ?? []).length;
  const alone = els.filter((e) => typeof e.props.id === 'string' && textOf(e.props.children) === MISSING_MARKER).length;
  assert.equal(dashes, alone, `${label}: every em dash is the marker alone in its element`);
}

describe('W-138 section 6 on screen (Node render)', () => {
  test('before a review: the one sentence of sections 2 and 3, nothing else', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: worksheetVM(BLANK), ui: NO_UI, fns: FNS });
    assert.equal(render(tree).text, 'Nothing to show yet: upload and accept a base file in section 1.');
    assert.equal(WS.empty, (await loadTsx(S2))['OVERVIEW_EMPTY']);
    checkMarkup(tree, 'none');
  });

  test('a review and an empty plan: heading, adviser line, W1, the five boxes, the empty table, the strip, W3, W8, Reconciled, the tick', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: worksheetVM(stateOf([])), ui: NO_UI, fns: FNS });
    const r = render(tree);
    assert.equal(r.text, [
      'Portfolio Rebalancing Amounts in Crore',
      'Actionables and proposed allocations are adviser inputs, not system-generated recommendations.',
      'This plan is in the deck and the workbook only in the With Rebalancing mode.',
      'Exit 0 instruments 0.00 0.00% of portfolio + Add fund',
      'Retain 0 instruments 0.00 0.00% of portfolio + Add fund',
      'Partial Rebalance 0 instruments 0.00 0.00% of portfolio + Add fund',
      'New Addition 0 instruments 0.00 0.00% of portfolio + Add new instrument', // W-139: the live control (:10102)
      'Top-Up 0 instruments 0.00 0.00% of portfolio + Add fund',
      'Total Portfolio CMV10.00 Amount Being Rebalanced0.00 % of Portfolio Rebalanced0.00% Proposed for Redeployment0.00 Unallocated Balance0.00',
      'Amount Being Rebalanced = Exit + Partial Rebalance',
      'Proposed for Redeployment = proposed funds + Top-Up + New Addition.',
      'Reconciled: the proposed amounts net to zero.',
      'Keep the Unallocated Balance as cash',
      // W-276 (CR-0053): the totals stand above the table
      'No instruments selected. Use the + Add fund control on any action box above to build the plan.',
    ].join(' '));
    assert.equal(r.byId.get('group-rebalancing-heading'), 'Portfolio Rebalancing');
    checkMarkup(tree, 'empty plan');
  });

  test('rows of each of the four actions: the live columns, the row numbers, the linked fields, "of <base>", the action select', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: worksheetVM(stateOf(FOUR())), ui: NO_UI, fns: FNS });
    const els = elementsOf(tree);
    const r = render(tree);
    assert.deepEqual(els.filter((e) => e.tag === 'th').map(textOf), ['Row', 'Client', 'Instrument Name', 'Category', 'Product Class', 'Asset Class', 'Amount', '% Allocation', 'Actionables', 'Rationale']);
    assert.equal(r.byId.get('ws-row-1'), '1 Sample Client B Charlie Large Cap Fund Sample Category Mutual Funds Equity 2.00 100.00 Actionables, row 1, Charlie Large Cap Fund Exit Retain Partial Rebalance Top-Up When to sell, row 1, Charlie Large Cap Fund As soon as long term Now In March, once long term Next financial year Remove this row Rationale, row 1, Charlie Large Cap Fund');
    const val = (id: string) => els.find((e) => e.props.id === id)!.props.value;
    assert.deepEqual([val('ws-row-2-client'), val('ws-row-2-amount'), val('ws-row-2-pct'), r.byId.get('ws-row-2-of'), val('ws-row-2-action')], ['cl_b', '0.50', '50.00', 'of 1.00', 'Partial Rebalance']);
    assert.deepEqual([val('ws-row-3-amount'), val('ws-row-3-pct'), r.byId.get('ws-row-3-of'), val('ws-row-3-action')], ['1.00', '33.33', 'of 3.00', 'Top-Up']);
    assert.deepEqual([r.byId.get('ws-row-4-of'), val('ws-row-4-action'), els.some((e) => e.props.id === 'ws-row-4-amount')], ['of 4.00', 'Retain', false], 'Retain: no input');
    assert.deepEqual(els.filter((e) => e.props.id === 'ws-row-2-client')[0] && elementsOf(els.find((e) => e.props.id === 'ws-row-2-client')!.props.children).map(textOf),
      ['All clients (2)', 'Sample Client A (4.00 Crore)', 'Sample Client B (1.00 Crore)']);
    assert.equal(r.byId.get('ws-row-2-client-name'), 'Sample Client B', 'CR-0073: the client chosen, whole, under the narrow list');
    assert.deepEqual(elementsOf(els.find((e) => e.props.id === 'ws-row-1-action')!.props.children).map(textOf), ['Exit', 'Retain', 'Partial Rebalance', 'Top-Up']);
    const ta = els.find((e) => e.props.id === 'ws-row-1-rationale')!;
    assert.equal(ta.props.placeholder, 'Add rationale');
    assert.equal(r.byId.get('ws-box-exit-count'), '1 instrument');
    assert.equal(r.byId.get('ws-box-retain-amount'), '4.00', 'Retain: the value of its holdings (it moves nothing)');
    assert.equal(r.byId.get('ws-box-retain-pct'), '40.00% of portfolio');
    assert.equal(r.byId.get('ws-strip-released'), '2.50');
    assert.equal(r.byId.get('ws-line'), '1.50 Crore of released proceeds are not yet allocated to a proposed fund.');
    // labels name the row (the ticket's form)
    const labels = els.filter((e) => e.tag === 'label').map(textOf);
    for (const l of ['Client, row 2, Alpha Flexi Cap Fund', 'Amount, row 2, Alpha Flexi Cap Fund', '% of this holding, row 2, Alpha Flexi Cap Fund', '% of this holding, row 3, Bravo Corporate Bond Fund', 'Actionables, row 4, Alpha Flexi Cap Fund', 'Rationale, row 1, Charlie Large Cap Fund']) assert.ok(labels.includes(l), l);
    assert.equal(els.filter((e) => e.tag === 'button' && textOf(e) === 'Remove this row').length, 4);
    checkMarkup(tree, 'four actions');
  });

  test('a refused plan: R1 above the table, "Row <n>: <reason>." beside its row and tied to its inputs, the dash, Total Portfolio CMV shown', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const vm = worksheetVM(stateOf([addRowInput(CHARLIE, 'combined', 'Exit', null), addRowInput(BRAVO, 'combined', 'Partial Rebalance', { basis: 'amount', paise: 4 * CR }), addRowInput(CHARLIE, 'combined', 'Top-Up', { basis: 'amount', paise: CR })]));
    const tree = h(Worksheet as never, { vm, ui: NO_UI, fns: FNS });
    const r = render(tree);
    const els = elementsOf(tree);
    assert.equal(r.byId.get('ws-r1'), 'No figure is shown for the plan until the rows marked below are corrected.');
    assert.ok(r.text.indexOf(WS.r1) < r.text.indexOf('Instrument Name'), 'R1 above the table');
    assert.equal(r.byId.get('ws-row-2-refusal'), 'Row 2: the redemption is larger than the holding.');
    assert.equal(r.byId.get('ws-row-3-refusal'), `Row 3: ${REASON.inRow(1)}.`);
    assert.equal(r.byId.get('ws-row-2-of'), 'of 3.00');
    for (const id of ['ws-row-2-amount', 'ws-row-2-pct', 'ws-row-2-action', 'ws-row-2-rationale']) {
      assert.match(String(els.find((e) => e.props.id === id)!.props['aria-describedby']), /\bws-row-2-refusal\b/, id);
    }
    assert.equal(els.find((e) => e.props.id === 'ws-row-1-action')!.props['aria-describedby'], undefined, 'row 1 is not refused');
    assert.deepEqual(['ws-box-exit-count', 'ws-box-exit-amount', 'ws-box-exit-pct', 'ws-box-top-up-count', 'ws-box-top-up-amount'].map((k) => r.byId.get(k)), ['1 instrument', '\u2014', '\u2014', '1 instrument', '\u2014']);
    assert.deepEqual(['ws-strip-total', 'ws-strip-released', 'ws-strip-pct', 'ws-strip-deployed', 'ws-strip-unallocated'].map((k) => r.byId.get(k)), ['10.00', '\u2014', '\u2014', '\u2014', '\u2014']);
    assert.equal(r.byId.has('ws-line'), false);
    checkMarkup(tree, 'refused');
  });

  test('the review not recalculated: K1 (failed) and K2 (waiting for Accept), the rows named, no figure, no control', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    for (const [failed, lead] of [['synthetic failure', WS.k1], [null, WS.k2]] as const) {
      const s = stateOf(FOUR());
      const kept: AppState = { ...s, review: null, upload: { ...s.upload, loaded: { source: {} as never, base: { holdings: FAMILY } as never }, error: failed === null ? null : { kind: 'review-failed', message: failed } } };
      const tree = h(Worksheet as never, { vm: worksheetVM(kept), ui: NO_UI, fns: FNS });
      const r = render(tree);
      assert.equal(r.text, [
        'Portfolio Rebalancing', lead,
        'Row Client Instrument Name Category Product Class Asset Class Actionables Rationale',
        '1 Sample Client B Charlie Large Cap Fund Sample Category Mutual Funds Equity Exit',
        '2 Sample Client B Alpha Flexi Cap Fund Sample Category Mutual Funds Equity Partial Rebalance',
        '3 Sample Client A Bravo Corporate Bond Fund Sample Category Mutual Funds Debt Top-Up',
        '4 Sample Client A Alpha Flexi Cap Fund Sample Category Mutual Funds Equity Retain',
      ].join(' '));
      assert.equal(elementsOf(tree).filter((e) => ['input', 'select', 'textarea', 'button'].includes(e.tag)).length, 0, 'no control');
      checkMarkup(tree, `kept ${String(failed)}`);
    }
    assert.equal(WS.k1, "The review could not be recalculated, so the plan's figures are not shown. The plan is kept: choosing a base file again, even the same file, empties it.");
  });

  test('the "+ Add fund" form: grouped funds marked with their action, the client choice, amount and % Allocation, Done and Cancel; a field message', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const ui: Ui = { open: 'Partial Rebalance', fundKey: ALPHA.key, errors: { 'add-amount': { text: '1,5', message: 'Type an amount in Crore, for example 1.25.' } } };
    const tree = h(Worksheet as never, { vm: worksheetVM(stateOf([addRowInput(CHARLIE, 'combined', 'Exit', null)])), ui, fns: FNS });
    const els = elementsOf(tree);
    const r = render(tree);
    assert.deepEqual(els.filter((e) => e.tag === 'optgroup').map((e) => e.props.label), ['Equity · Mutual Funds', 'Debt · Mutual Funds']);
    assert.deepEqual(elementsOf(els.find((e) => e.props.id === 'ws-add-partial-rebalance-fund')!.props.children).filter((e) => e.tag === 'option').map(textOf),
      ['Alpha Flexi Cap Fund', 'Charlie Large Cap Fund (Exit)', 'Bravo Corporate Bond Fund']);
    assert.deepEqual(elementsOf(els.find((e) => e.props.id === 'ws-add-partial-rebalance-client')!.props.children).map(textOf), ['All clients (combined)', 'Sample Client A (4.00 Crore)', 'Sample Client B (1.00 Crore)']);
    const amount = els.find((e) => e.props.id === 'ws-add-partial-rebalance-amount')!;
    assert.deepEqual([amount.props.value, amount.props['aria-invalid'], amount.props['aria-describedby']], ['1,5', 'true', 'ws-add-partial-rebalance-amount-msg']);
    assert.equal(r.byId.get('ws-add-partial-rebalance-amount-msg'), 'Type an amount in Crore, for example 1.25.');
    assert.deepEqual(['ws-add-partial-rebalance-done', 'ws-add-partial-rebalance-cancel'].map((k) => r.byId.get(k)), ['Done', 'Cancel']);
    assert.equal(els.find((e) => e.props.id === 'ws-add-partial-rebalance')!.props['aria-expanded'], 'true');
    checkMarkup(tree, 'add form');
    // Exit: no quantity fields
    const exitTree = h(Worksheet as never, { vm: worksheetVM(stateOf([])), ui: { open: 'Exit', fundKey: BRAVO.key, errors: {} }, fns: FNS });
    const ex = elementsOf(exitTree);
    assert.deepEqual([ex.some((e) => e.props.id === 'ws-add-exit-amount'), ex.some((e) => e.props.id === 'ws-add-exit-client')], [false, false]);
    checkMarkup(exitTree, 'add form exit');
  });

  test('a row field message keeps the refused text, marks the field invalid and ties the message to it', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const ui: Ui = { open: null, fundKey: null, errors: { 'ws-row-1-pct': { text: '33.333', message: WS.x2 } } };
    const tree = h(Worksheet as never, { vm: worksheetVM(stateOf([addRowInput(BRAVO, 'combined', 'Top-Up', { basis: 'amount', paise: CR })])), ui, fns: FNS });
    const pct = elementsOf(tree).find((e) => e.props.id === 'ws-row-1-pct')!;
    assert.deepEqual([pct.props.value, pct.props['aria-invalid'], pct.props['aria-describedby']], ['33.333', 'true', 'ws-worked ws-row-1-pct-msg']);
    assert.equal(render(tree).byId.get('ws-row-1-pct-msg'), 'Type a percent with at most two decimals, for example 33.33.');
    checkMarkup(tree, 'row message');
  });

  test('the cash tick on: the strip label reads "Unallocated Balance kept as cash"', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: worksheetVM(stateOf([addRowInput(CHARLIE, 'combined', 'Exit', null)], true)), ui: NO_UI, fns: FNS });
    assert.match(render(tree).text, /Unallocated Balance kept as cash2\.00/);
    assert.equal(elementsOf(tree).find((e) => e.props.id === 'ws-cash')!.props.checked, true);
    assert.equal(render(tree).byId.has('ws-line'), false, 'D116 (F3): no "not yet allocated" sentence with the tick on');
    const off = h(Worksheet as never, { vm: worksheetVM(stateOf([addRowInput(CHARLIE, 'combined', 'Exit', null)], false)), ui: NO_UI, fns: FNS });
    assert.equal(render(off).byId.get('ws-line'), '2.00 Crore of released proceeds are not yet allocated to a proposed fund.');
  });

  test('D116: a holding below zero is offered as "<fund> (<client>, value below zero)"; picked, the engine\'s sentence prints beside its row; an excluded one is not offered', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const neg = { ...mk('h5', 'Foxtrot Arbitrage Fund', B, -0.1, 'Hybrid') };
    const exc = { ...mk('h6', 'Alpha Flexi Cap Fund', A, 0.5), inclusion: { status: 'excluded', reasons: [] } } as never as Holding;
    const holdings = [...FAMILY, neg, exc];
    const entries = fundEntries(holdings, CLIENTS);
    const base = (rows: unknown[]): AppState => ({ ...stateOf(rows), review: { holdings, clients: CLIENTS, displayUnit: 'crore' } as never });
    const tree = h(Worksheet as never, { vm: worksheetVM(base([])), ui: { open: 'Exit', fundKey: null, errors: {} }, fns: FNS });
    const options = elementsOf(elementsOf(tree).find((e) => e.props.id === 'ws-add-exit-fund')!.props.children).filter((e) => e.tag === 'option').map(textOf);
    assert.deepEqual(options, ['Alpha Flexi Cap Fund', 'Charlie Large Cap Fund', 'Bravo Corporate Bond Fund', 'Foxtrot Arbitrage Fund (Sample Client B, value below zero)']);
    const own = entries.find((e) => e.key === 'h|h5')!;
    const picked = h(Worksheet as never, { vm: worksheetVM(base([addRowInput(own, 'combined', 'Exit', null)])), ui: NO_UI, fns: FNS });
    assert.equal(render(picked).byId.get('ws-row-1-refusal'), "Row 1: the holding's market value is below zero, so it cannot be redeemed or added to.");
    checkMarkup(picked, 'below zero');
  });

  test('V-142a F2: a review with no holding to offer: "+ Add fund" is disabled and opens no empty form', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const empty: AppState = { ...stateOf([]), review: { holdings: [], clients: CLIENTS, displayUnit: 'crore' } as never };
    const tree = h(Worksheet as never, { vm: worksheetVM(empty), ui: { open: 'Exit', fundKey: null, errors: {} }, fns: FNS });
    const els = elementsOf(tree);
    assert.deepEqual(['exit', 'retain', 'partial-rebalance', 'top-up'].map((k) => els.find((e) => e.props.id === `ws-add-${k}`)!.props.disabled), [true, true, true, true]);
    assert.equal(els.some((e) => e.tag === 'form'), false);
  });
});

// ================================================================================================================
// W-139: section 6, part 2 on screen: a redeemed row's proposed funds (the live columns "Proposed Funds", "Category",
// "Product Class", "Asset Class", "Amount / %"; "Existing"; "Remove" naming the fund; the linked amount and "% of the money
// released" (CR-0070) as visible labels; "+ fund"; "Unallocated <x> Crore"), the New Addition row (an amount or a percent of
// the portfolio, the client choice), the fund picker (search box, polite status, buttons, L1, L3, Cancel), every refusal beside its
// row. The Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them): D120, D116, SET 33,
// TC-18 C1 to C8, SET 32. Synthetic names only.

import type { FundChoice } from '../../../app/src/model/scenario.ts';
import { heldChoice, worksheetFundList, type FundListEntry } from '../../../app/src/views/worksheet-fund-list.ts';
import { newAdditionInput } from '../../../app/src/views/worksheet-vm.ts';

const PERF2 = {
  MF: {
    'Delta Balanced Advantage Fund-Reg(G)': { type: 'Hybrid', sheet: 'Balanced Advantage' }, 'Echo Midcap Fund-Reg(G)': { type: 'Equity', sheet: 'Mid Cap Fund' },
    'Bravo Corporate Bond Fund': { type: 'Debt', sheet: 'Corporate Bond' }, 'Golf Mixed Fund-Reg(G)': { type: 'Equity', sheet: 'Debt Oriented' },
  },
  MF_DIRECT: { 'Echo Midcap Fund(G)-Direct Plan': { type: 'Equity', sheet: 'Mid Cap Fund' } },
};
const LIST2: FundListEntry[] = worksheetFundList(PERF2 as never, { EQUITY_ANALYTICS: { 'Hotel Look Through Fund': {} } } as never, FAMILY);
const pick2 = (name: string): FundChoice => heldChoice(LIST2.find((e) => e.choice.name === name)!);
const vmL = (s: AppState, list: readonly FundListEntry[] | null = LIST2): WorksheetVM => worksheetVMOf(s, { status: scenarioStatusOf(s, list), list });
const GILT: FundChoice = { kind: 'typed', name: 'Echo Gilt Fund' };
const optionsOf = (els: ReturnType<typeof elementsOf>, id: string) => elementsOf(els.find((e) => e.props.id === id)!.props.children).filter((e) => e.tag === 'option');

describe('W-139 section 6 on screen, part 2 (Node render)', () => {
  test('E5 by share: the proposed funds under the Exit row, every label exact; Retain and Top-Up disabled while the row has proposed funds (C6)', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const s = stateOf([{ action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [{ fund: pick2('Delta Balanced Advantage Fund-Reg(G)'), share: { basis: 'pct', bp: 6000 } }, { fund: pick2('Bravo Corporate Bond Fund'), share: { basis: 'pct', bp: 4000 } }], rationale: '' }]);
    const tree = h(Worksheet as never, { vm: vmL(s), ui: NO_UI, fns: FNS });
    const els = elementsOf(tree);
    const r = render(tree);
    assert.deepEqual(elementsOf(els.find((e) => e.props.id === 'ws-row-1-dests')!.props.children).filter((e) => e.tag === 'th').map(textOf), ['Proposed Funds', 'Category', 'Product Class', 'Asset Class', 'Amount / %']);
    assert.equal(r.byId.get('ws-row-1-d0'), 'Delta Balanced Advantage Fund-Reg(G)Remove Delta Balanced Advantage Fund-Reg(G) Balanced Advantage Mutual Funds Hybrid Amount (Crore) % of the money released');
    assert.equal(r.byId.get('ws-row-1-d1'), 'Bravo Corporate Bond Fund held by Sample Client A Remove Bravo Corporate Bond Fund Sample Category Mutual Funds Debt Amount (Crore) % of the money released');
    const val = (id: string) => els.find((e) => e.props.id === id)!.props.value;
    assert.deepEqual(['ws-row-1-d0-amount', 'ws-row-1-d0-pct', 'ws-row-1-d1-amount', 'ws-row-1-d1-pct'].map(val), ['1.20', '60.00', '0.80', '40.00']);
    assert.equal(r.byId.get('ws-row-1-add-dest'), '+ Add another fund') /* W-276: live "+ fund" */;
    assert.equal(r.byId.has('ws-row-1-unallocated'), false, 'the proposed funds take the whole release');
    assert.equal(r.byId.get('ws-line'), 'Reconciled: the proposed amounts net to zero.');
    assert.deepEqual(optionsOf(els, 'ws-row-1-action').map((o) => [textOf(o), o.props.disabled ?? false]), [['Exit', false], ['Retain', true], ['Partial Rebalance', false], ['Top-Up', true]]);
    const labels = els.filter((e) => e.tag === 'label').map(textOf);
    assert.equal(labels.filter((l) => l === '% of the money released').length, 2, 'the share\'s visible label, not a title');
    assert.equal(els.filter((e) => e.props.title !== undefined).length, 0, 'no title attribute');
    checkMarkup(tree, 'E5');
  });

  test('by amount, a listed fund the client does not hold and a typed name: "Not classified: typed by the analyst; no data"; "Unallocated 0.50 Crore" under the row', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const s = stateOf([{ action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [{ fund: pick2('Echo Midcap Fund-Reg(G)'), share: { basis: 'amount', paise: CR / 2 } }, { fund: GILT, share: { basis: 'amount', paise: CR } }], rationale: '' }]);
    const tree = h(Worksheet as never, { vm: vmL(s), ui: NO_UI, fns: FNS });
    const r = render(tree);
    assert.equal(r.byId.get('ws-row-1-d1'), 'Echo Gilt Fund Not classified: typed by the analyst; no data Remove Echo Gilt Fund Not classified Not classified Amount (Crore) % of the money released Allocate the remaining 0.50 Crore'); // W-276
    assert.equal(r.byId.get('ws-row-1-d0-note'), undefined);
    assert.equal(r.byId.get('ws-row-1-unallocated'), 'Unallocated 0.50 Crore');
    const els = elementsOf(tree);
    assert.deepEqual(['ws-row-1-d0-amount', 'ws-row-1-d0-pct', 'ws-row-1-d1-amount', 'ws-row-1-d1-pct'].map((id) => els.find((e) => e.props.id === id)!.props.value), ['0.50', '25.00', '1.00', '50.00']);
    assert.match(String(els.find((e) => e.props.id === 'ws-row-1-d1-amount')!.props['aria-describedby']), /^ws-typed ws-row-1-d1-name ws-row-1-n ws-row-1-name$/);
    checkMarkup(tree, 'by amount');
  });

  test('a Partial Rebalance with cash kept and a New Addition: the row\'s "Unallocated", the New Addition\'s client choice, its amount and its percent of the portfolio, the box', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const s = stateOf([
      { action: 'Partial Rebalance', holdingIds: ['h3'], client: 'cl_a', redeem: { basis: 'amount', paise: 750_000_000 }, destinations: [], rationale: '' },
      { ...newAdditionInput(GILT, 'cl_a'), add: { basis: 'amount', paise: CR / 2 } },
    ], true);
    const tree = h(Worksheet as never, { vm: vmL(s), ui: NO_UI, fns: FNS });
    const r = render(tree);
    const els = elementsOf(tree);
    assert.deepEqual([r.byId.get('ws-row-1-released'), r.byId.get('ws-row-1-empty')], ['0.75 Crore released', 'Not allocated: kept as cash'], 'W-276: with no fund chosen');
    assert.equal(r.byId.get('ws-row-2'), '2 Client, row 2, Echo Gilt Fund Sample Client A Sample Client B Sample Client A Echo Gilt Fund Not classified: typed by the analyst; no data Not classified Not classified Amount, row 2, Echo Gilt Fund % of the portfolio (this client), row 2, Echo Gilt Fund of 7.00 New AdditionRemove this row Rationale, row 2, Echo Gilt Fund');
    assert.deepEqual(['ws-row-2-amount', 'ws-row-2-pct'].map((id) => els.find((e) => e.props.id === id)!.props.value), ['0.50', '7.14'], 'CR-0070: 0.50 of A\'s 7.00');
    assert.deepEqual(optionsOf(els, 'ws-row-2-client').map(textOf), ['Sample Client A', 'Sample Client B']);
    assert.equal(r.byId.get('ws-box-new-addition-count'), '1 instrument');
    assert.equal(r.byId.get('ws-box-new-addition-amount'), '0.50');
    assert.match(r.text, /Unallocated Balance kept as cash0\.25/);
    assert.equal(r.byId.has('ws-line'), false);
    checkMarkup(tree, 'partial and new addition');
  });

  test('each refusal beside its row: "use Top-Up", the fund it leaves, a holding another row redeems, no amount yet, no client chosen', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const s = stateOf([
      { ...newAdditionInput(pick2('Bravo Corporate Bond Fund'), 'cl_a'), add: { basis: 'amount', paise: CR } },
      { action: 'Exit', holdingIds: ['h3'], client: 'cl_a', destinations: [{ fund: pick2('Bravo Corporate Bond Fund'), share: { basis: 'pct', bp: 1000 } }], rationale: '' },
      { action: 'Partial Rebalance', holdingIds: ['h2'], client: 'cl_b', redeem: { basis: 'pct', bp: 1000 }, destinations: [], rationale: '' },
      { action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [{ fund: { kind: 'held', holdingIds: ['h1', 'h2'] }, share: { basis: 'pct', bp: 1000 } }], rationale: '' },
      newAdditionInput(GILT, 'cl_a'),
      { ...newAdditionInput(GILT, ''), add: { basis: 'amount', paise: CR } },
    ]);
    const tree = h(Worksheet as never, { vm: vmL(s), ui: NO_UI, fns: FNS });
    const r = render(tree);
    const els = elementsOf(tree);
    assert.equal(r.byId.get('ws-r1'), WS.r1);
    assert.deepEqual([1, 2, 4, 5, 6].map((n) => r.byId.get(`ws-row-${n}-refusal`)), [
      'Row 1: this client already holds the fund: use Top-Up.', 'Row 2: money cannot go into the fund it leaves.',
      'Row 4: the holding is already in the plan in row 3.', 'Row 5: an addition must be above zero.', 'Row 6: choose the client.', // D125 (1)
    ]);
    assert.equal(r.byId.has('ws-row-3-refusal'), false);
    for (const id of ['ws-row-2-d0-amount', 'ws-row-2-d0-pct', 'ws-row-5-amount', 'ws-row-5-pct', 'ws-row-6-client']) assert.match(String(els.find((e) => e.props.id === id)!.props['aria-describedby']), /-refusal\b/, id);
    assert.deepEqual(optionsOf(els, 'ws-row-6-client').map((o) => o.props.value), ['', 'cl_a', 'cl_b']);
    assert.equal(r.byId.has('ws-row-2-unallocated'), false, 'refused: no row figure of the plan');
    checkMarkup(tree, 'refusals');
  });

  test('the picker for a New Addition: "Client", "Search the fund list", the polite status, result buttons with plan and holders, L3 with the typed text, Cancel', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const ui = { ...NO_UI, picker: { target: 'new', query: 'echo', client: '' } };
    const tree = h(Worksheet as never, { vm: vmL(stateOf([])), ui, fns: FNS });
    const r = render(tree);
    const els = elementsOf(tree);
    assert.equal(els.find((e) => e.props.id === 'ws-add-new-addition')!.props['aria-expanded'], 'true');
    assert.equal(r.byId.get('ws-add-new-addition'), '+ Add new instrument');
    assert.deepEqual(optionsOf(els, 'ws-pick-client').map((o) => [o.props.value, textOf(o)]), [['', 'Choose the client'], ['cl_a', 'Sample Client A'], ['cl_b', 'Sample Client B']]);
    const labels = els.filter((e) => e.tag === 'label').map((e) => [e.props.for, textOf(e)]);
    assert.ok(labels.some(([f, t]) => f === 'ws-pick-search' && t === 'Search the fund list'));
    const status = els.find((e) => e.props.id === 'ws-pick-status')!;
    assert.deepEqual([textOf(status), status.props.role, status.props['aria-live']], ['2 funds match.', 'status', 'polite']);
    assert.deepEqual(els.filter((e) => e.tag === 'button' && String(e.props.id).startsWith('ws-pick-r')).map(textOf), [
      'Echo Midcap Fund(G)-Direct Plan Mutual Funds · Direct plan · Equity', 'Echo Midcap Fund-Reg(G) Mutual Funds · Regular plan · Equity',
    ]);
    assert.equal(r.byId.get('ws-pick-typed'), 'Use the typed name echo');
    assert.equal(r.byId.get('ws-pick-cancel'), 'Cancel');
    assert.equal(els.find((e) => e.props.id === 'ws-pick-search')!.props.type, 'search');
    assert.equal(els.filter((e) => e.props.role === 'combobox' || e.props.role === 'listbox').length, 0, 'a plain list of buttons, no combobox');
    checkMarkup(tree, 'picker new');
  });

  test('the picker of "Choose fund" under a row: no client choice; a one-client family preselects its client for a New Addition (no choice drawn)', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const s = stateOf([{ action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [], rationale: '' }]);
    const tree = h(Worksheet as never, { vm: vmL(s), ui: { ...NO_UI, picker: { target: 'row:1', query: '', client: '' } }, fns: FNS });
    const els = elementsOf(tree);
    const r = render(tree);
    assert.equal(els.find((e) => e.props.id === 'ws-row-1-add-dest')!.props['aria-expanded'], 'true');
    assert.equal(els.some((e) => e.props.id === 'ws-pick-client'), false);
    assert.equal(r.byId.get('ws-pick-status'), '7 funds match.', 'W-276: the 6 of the list and the one fund B holds that the list does not have');
    assert.equal(r.byId.has('ws-pick-typed'), false, 'no L3 for an empty text');
    assert.equal(r.byId.get('ws-row-1-released'), '2.00 Crore released');
    checkMarkup(tree, 'picker dest');
    const one: AppState = { ...stateOf([]), review: { holdings: FAMILY.filter((x) => x.clientId === A), clients: [CLIENTS[0]!], displayUnit: 'crore' } as never };
    const t1 = h(Worksheet as never, { vm: vmL(one), ui: { ...NO_UI, picker: { target: 'new', query: '', client: 'cl_a' } }, fns: FNS });
    assert.equal(elementsOf(t1).some((e) => e.props.id === 'ws-pick-client'), false);
    checkMarkup(t1, 'picker one client');
  });

  test('a fund that leaves the list after an upload: the row stays, read as a typed name with no data (K3)', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const delta = LIST2.find((e) => e.choice.name === 'Delta Balanced Advantage Fund-Reg(G)')!.choice;
    const s = stateOf([{ ...newAdditionInput(delta, 'cl_a'), add: { basis: 'amount', paise: CR } }]);
    const without = LIST2.filter((e) => e.choice.name !== 'Delta Balanced Advantage Fund-Reg(G)');
    const r = render(h(Worksheet as never, { vm: vmL(s, without), ui: NO_UI, fns: FNS }));
    assert.equal(r.byId.get('ws-row-1-note'), 'Not classified: not in the fund list in use now; kept as entered, with no data');
    assert.equal(r.byId.get('ws-row-1-name'), 'Delta Balanced Advantage Fund-Reg(G)');
    assert.equal(r.byId.get('ws-strip-deployed'), '1.00');
    const listed = render(h(Worksheet as never, { vm: vmL(s), ui: NO_UI, fns: FNS }));
    assert.equal(listed.byId.has('ws-row-1-note'), false);
  });
});

describe('W-139 fix round on screen (D125 (3), D127 (4): the Moderator\'s decisions under the owner\'s delegation of 10 Dec 2026)', () => {
  test('D125 (3): while a row has proposed funds, the visible hint under the action select, tied to it; V-145a F2: each proposed fund\'s inputs and "Remove" name their row', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const s = stateOf([
      { action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [{ fund: GILT, share: { basis: 'amount', paise: CR / 2 } }], rationale: '' },
      { action: 'Exit', holdingIds: ['h3'], client: 'cl_a', destinations: [{ fund: GILT, share: { basis: 'amount', paise: CR / 2 } }], rationale: '' },
    ]);
    const tree = h(Worksheet as never, { vm: vmL(s), ui: NO_UI, fns: FNS });
    const els = elementsOf(tree);
    const r = render(tree);
    const prop = (id: string, k: string) => els.find((e) => e.props.id === id)!.props[k];
    assert.equal(r.byId.get('ws-row-1-hint'), 'Remove the proposed funds first to change this row to Retain or Top-Up.');
    assert.equal(prop('ws-row-1-action', 'aria-describedby'), 'ws-row-1-hint');
    for (const n of [1, 2]) {
      for (const [f, word] of [['amount', 'ws-typed'], ['pct', 'ws-worked']]) assert.equal(prop(`ws-row-${n}-d0-${f}`, 'aria-describedby'), `${word} ws-row-${n}-d0-name ws-row-${n}-n ws-row-${n}-name`);
      assert.equal(prop(`ws-row-${n}-d0-remove`, 'aria-describedby'), `ws-row-${n}-n ws-row-${n}-name`);
    }
    assert.notEqual(r.byId.get('ws-row-1-name'), r.byId.get('ws-row-2-name'), 'the two rows are told apart by their own fund');
    checkMarkup(tree, 'fix hint');
    const none = render(h(Worksheet as never, { vm: vmL(stateOf([{ action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [], rationale: '' }])), ui: NO_UI, fns: FNS }));
    assert.equal(none.byId.has('ws-row-1-hint'), false, 'no proposed funds: no hint');
  });

  test('V-145b F1 on screen: "Existing" for a fund this row\'s client holds; "held by <client>" for one only another client holds', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const s = stateOf([{ action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [{ fund: { kind: 'held', holdingIds: ['h1', 'h2'] }, share: { basis: 'pct', bp: 5000 } }, { fund: pick2('Bravo Corporate Bond Fund'), share: { basis: 'pct', bp: 5000 } }], rationale: '' }]);
    const r = render(h(Worksheet as never, { vm: vmL(s), ui: NO_UI, fns: FNS }));
    assert.deepEqual([r.byId.get('ws-row-1-d0-existing'), r.byId.has('ws-row-1-d0-held')], ['Existing', false]);
    assert.deepEqual([r.byId.has('ws-row-1-d1-existing'), r.byId.get('ws-row-1-d1-held')], [false, 'held by Sample Client A']);
  });

  test('the New Addition picker with its client chosen: "held: use Top-Up" on a fund that client holds, before the pick', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: vmL(stateOf([])), ui: { ...NO_UI, picker: { target: 'new', query: 'bravo', client: 'cl_a' } }, fns: FNS });
    assert.deepEqual(elementsOf(tree).filter((e) => e.tag === 'button' && String(e.props.id).startsWith('ws-pick-r')).map(textOf), ['Bravo Corporate Bond Fund Mutual Funds · Regular plan · Debt · held by Sample Client A · held: use Top-Up']);
    checkMarkup(tree, 'picker client');
  });

  test('V-145a F4: the picker and the "+ Add fund" form can be open together (neither drops the other\'s text)', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const ui = { open: 'Partial Rebalance', fundKey: null, errors: {}, picker: { target: 'new', query: 'del', client: 'cl_a' } };
    const els = elementsOf(h(Worksheet as never, { vm: vmL(stateOf([])), ui, fns: FNS }));
    assert.deepEqual([els.some((e) => e.props.id === 'ws-add-partial-rebalance-form'), els.find((e) => e.props.id === 'ws-pick-search')?.props.value], [true, 'del']);
  });
});

describe('W-192 the plan table sorted by a heading and filtered by an action box (screen state only)', () => {
  test('headings are buttons with aria-sort on the sorted one; the rows in the sort\'s order with their own numbers; the boxes and the strip unchanged', async () => {
    const Worksheet = (await mod())['Worksheet'] as (p: unknown) => unknown;
    const vm = worksheetVM(stateOf(FOUR()));
    const plain = render(h(Worksheet as never, { vm, ui: NO_UI, fns: FNS }));
    const tree = h(Worksheet as never, { vm, ui: NO_UI, fns: FNS, view: { sort: { key: 'amount', dir: -1 }, filter: null } });
    const els = elementsOf(tree);
    const ths = els.filter((e) => e.tag === 'th');
    assert.deepEqual(ths.map(textOf), ['Row', 'Client', 'Instrument Name', 'Category', 'Product Class', 'Asset Class', 'Amount', '% Allocation', 'Actionables', 'Rationale'], 'the headings\' text unchanged');
    assert.deepEqual(ths.map((e) => e.props['aria-sort'] ?? null), [null, null, null, null, null, null, 'descending', null, null, null]);
    const sortButtons = els.filter((e) => e.tag === 'button' && String(e.props.id ?? '').startsWith('ws-sort-'));
    assert.equal(sortButtons.length, 9);
    for (const b of sortButtons) assert.equal(b.props.type, 'button', 'a native button: Enter and Space press it');
    // by hand: Exit 2.00 (row 1), Top-Up 1.00 (row 3), Partial Rebalance 0.50 (row 2), then Retain (row 4: its Amount cell is blank)
    const order = els.filter((e) => e.tag === 'tr' && typeof e.props['data-key'] === 'string').map((e) => e.props['data-key']);
    assert.deepEqual(order, ['ws-row-1', 'ws-row-3', 'ws-row-2', 'ws-row-4']);
    const r = render(tree);
    assert.equal(r.byId.get('ws-row-3')!.split(' ')[0], '3', 'a row keeps its own number');
    for (const id of ['ws-box-exit-amount', 'ws-box-retain-pct', 'ws-strip-released', 'ws-line']) assert.equal(r.byId.get(id), plain.byId.get(id), id);
    checkMarkup(tree, 'sorted');
  });

  test('a box\'s heading is a button (aria-pressed); the filter shows its rows, the chip clears it, the totals ignore it', async () => {
    const Worksheet = (await mod())['Worksheet'] as (p: unknown) => unknown;
    const vm = worksheetVM(stateOf(FOUR()));
    const plain = render(h(Worksheet as never, { vm, ui: NO_UI, fns: FNS }));
    const calls: string[] = [];
    const fns = new Proxy({}, { get: (_t, k) => (...a: unknown[]) => { calls.push(`${String(k)}:${a.map(String).join(',')}`); } });
    const tree = h(Worksheet as never, { vm, ui: NO_UI, fns, view: { sort: null, filter: 'Top-Up' } });
    const els = elementsOf(tree);
    const r = render(tree);
    const head = els.find((e) => e.props.id === 'ws-box-top-up-filter')!;
    assert.deepEqual([head.tag, head.props.type, head.props['aria-pressed'], textOf(head)], ['button', 'button', 'true', 'Top-Up']);
    assert.equal(els.find((e) => e.props.id === 'ws-box-exit-filter')!.props['aria-pressed'], 'false');
    assert.equal(r.byId.get('ws-box-top-up-heading'), 'Top-Up', 'the heading still names the box (the add button\'s description)');
    assert.deepEqual(els.filter((e) => e.tag === 'tr' && typeof e.props['data-key'] === 'string').map((e) => e.props['data-key']), ['ws-row-3']);
    assert.equal(textOf(els.find((e) => e.props.id === 'ws-filter-clear')!), 'Filtered to Top-Up, clear');
    for (const id of ['ws-box-exit-count', 'ws-box-retain-amount', 'ws-strip-total', 'ws-strip-released', 'ws-strip-unallocated', 'ws-line']) assert.equal(r.byId.get(id), plain.byId.get(id), `${id} ignores the filter`);
    (els.find((e) => e.props.id === 'ws-filter-clear')!.props.onClick as () => void)();
    (head.props.onClick as () => void)();
    (els.find((e) => e.props.id === 'ws-sort-name')!.props.onClick as () => void)();
    assert.deepEqual(calls, ['onClearFilter:', 'onFilter:Top-Up', 'onSort:name']);
    checkMarkup(tree, 'filtered');
    // a filter with no row of its action: the table says so
    const none = render(h(Worksheet as never, { vm: worksheetVM(stateOf(FOUR().slice(0, 2))), ui: NO_UI, fns: FNS, view: { sort: null, filter: 'Retain' } }));
    assert.equal(none.byId.get('ws-filter-empty'), 'No instruments assigned to Retain.');
  });
});

// ================================================================================================================
// CR-0070 (the owner, 30 Dec 2026: "I should also be able to enter the percentage, it should be either or, I can either enter
// percentage or amount"): two boxes for every quantity, side by side; the other box fills itself while one is typed in, with
// no drawing and no change of the plan before the box is left.

/** The page as a keystroke sees it: boxes and messages by id, as text only, in one pair (`pair`: the element that holds data-counts). */
function page(values: Record<string, string>) {
  const pair = { dataset: {} as Record<string, string> };
  const boxes = new Map(Object.entries(values).map(([id, value]) => {
    const attrs = new Map<string, string>();
    return [id, { id, value, name: id.replace(/^.*-/, ''), hidden: false, attrs, setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k), closest: () => pair } as Record<string, unknown>];
  }));
  const form = { elements: { namedItem: (n: string) => [...boxes.values()].find((b) => b.name === n) ?? null } };
  for (const b of boxes.values()) Object.assign(b, { form, ownerDocument: { getElementById: (id: string) => boxes.get(id) ?? null } });
  const fire = (els: ReturnType<typeof elementsOf>, id: string, on: 'onInput' | 'onBlur'): void => (els.find((e) => e.props.id === id)!.props[on] as (ev: unknown) => void)({ currentTarget: boxes.get(id) });
  const type = (els: ReturnType<typeof elementsOf>, id: string, text: string): void => { boxes.get(id)!.value = text; fire(els, id, 'onInput'); };
  /** A message's or a box's state: shown or not, and marked as refused or not. */
  const state = (id: string): unknown[] => [boxes.get(id)!.value, boxes.get(id)!.hidden, (boxes.get(id)!.attrs as Map<string, string>).get('aria-invalid')];
  return { value: (id: string) => boxes.get(id)!.value, box: (id: string) => boxes.get(id)!, state, form, pair, type, leave: (els: ReturnType<typeof elementsOf>, id: string) => fire(els, id, 'onBlur') };
}
const noCall = new Proxy({}, { get: (_t, name) => () => assert.fail(`${String(name)} called while typing`) });

describe('CR-0070 on screen: an amount or a percent for every action (Node render)', () => {
  const ROWS = [
    { action: 'Partial Rebalance', holdingIds: ['h1', 'h2'], client: 'combined', redeem: { basis: 'amount', paise: CR }, destinations: [{ fund: GILT, share: { basis: 'pct', bp: 5000 } }], rationale: '' },
    { action: 'Top-Up', holdingIds: ['h3'], client: 'cl_a', add: { basis: 'pct', bp: 1000 }, rationale: '' },
    { ...newAdditionInput({ kind: 'typed', name: 'Foxtrot Gilt Fund' }, 'cl_b'), add: { basis: 'pct', bp: 500 } },
  ];
  test('"When to sell": one small choice in the line of an Exit and of a Partial Rebalance, "As soon as long term" until another is taken', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const calls: unknown[] = [];
    const tree = h(Worksheet as never, {
      vm: vmL(stateOf([{ action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [], rationale: '', when: 'march' }, ...ROWS])), ui: NO_UI, fns: { onWhen: (...a: unknown[]) => calls.push(a) },
    });
    const els = elementsOf(tree), whens = els.filter((e) => e.tag === 'select' && String(e.props.id).endsWith('-when'));
    assert.deepEqual(whens.map((e) => [e.props.id, e.props.value]), [['ws-row-1-when', 'march'], ['ws-row-2-when', '']]);
    assert.deepEqual(optionsOf(els, 'ws-row-2-when').map((o) => [o.props.value, textOf(o)]), [['', 'As soon as long term'], ['now', 'Now'], ['march', 'In March, once long term'], ['later', 'Next financial year']]);
    assert.deepEqual(els.filter((e) => e.tag === 'label' && String(e.props.for).endsWith('-when')).map(textOf), ['When to sell, row 1, Charlie Large Cap Fund', 'When to sell, row 2, Alpha Flexi Cap Fund']);
    (whens[1]!.props.onChange as (ev: unknown) => void)({ currentTarget: { value: 'later' } });
    assert.deepEqual(calls, [['row:2', 'later']]);
    checkMarkup(tree, 'when to sell');
  });
  const PAIRS: [string, string, string, string, string][] = [
    // box, what is typed, the other box, what it shows, the label of the percent
    ['ws-row-1-amount', '1.25', 'ws-row-1-pct', '25.00', '% of this holding'], ['ws-row-1-pct', '10', 'ws-row-1-amount', '0.50', '% of this holding'],
    ['ws-row-1-d0-amount', '0.25', 'ws-row-1-d0-pct', '25.00', '% of the money released'], ['ws-row-1-d0-pct', '30', 'ws-row-1-d0-amount', '0.30', '% of the money released'],
    ['ws-row-2-amount', '1.5', 'ws-row-2-pct', '50.00', '% of this holding'], ['ws-row-2-pct', '5', 'ws-row-2-amount', '0.15', '% of this holding'],
    ['ws-row-3-amount', '0.3', 'ws-row-3-pct', '10.00', '% of the portfolio (this client)'], ['ws-row-3-pct', '20', 'ws-row-3-amount', '0.60', '% of the portfolio (this client)'],
  ];

  test('every quantity has both boxes with a label that says what it is of; typing in one fills the other at once, and calls nothing', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: vmL(stateOf(ROWS)), ui: NO_UI, fns: noCall });
    const els = elementsOf(tree);
    const boxes = els.filter((e) => e.tag === 'input' && /-(amount|pct)$/.test(String(e.props.id)));
    assert.deepEqual(boxes.map((e) => e.props.id), PAIRS.map((p) => p[0]));
    const shown = Object.fromEntries(boxes.map((e) => [e.props.id as string, e.props.value as string]));
    assert.deepEqual(Object.values(shown), ['1.00', '20.00', '0.50', '50.00', '0.30', '10.00', '0.15', '5.00']);
    for (const [box, text, other, want, label] of PAIRS) {
      const p = page(shown);
      p.type(els, box, text);
      assert.equal(p.value(other), want, `${box} ${text}`);
      assert.equal(p.value(box), text, 'the typed text is left alone');
      p.type(els, box, 'abc');
      assert.equal(p.value(other), shown[other], 'text that is no number: the plan\'s own figure');
      const pctBox = box.replace(/amount$/, 'pct');
      assert.ok(textOf(els.find((e) => e.tag === 'label' && e.props.for === pctBox)).startsWith(label), `${pctBox}: ${label}`);
    }
    checkMarkup(tree, 'two boxes');
  });

  test('the units under an amount: read only, tied to both boxes; they leave while another figure is typed and come back with the plan\'s own', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const tree = h(Worksheet as never, { vm: vmL(stateOf(ROWS)), ui: NO_UI, fns: noCall });
    const els = elementsOf(tree);
    const outsOf = (x: ReturnType<typeof elementsOf>) => x.filter((e) => e.tag === 'output');
    const said = (x: ReturnType<typeof elementsOf>) => outsOf(x).map((e) => [e.props.id, e.props.value, e.props.for, e.props['aria-live']]);
    const outs = outsOf(els);
    // 1.00 of Alpha's 5.00 in 2,00,000 units; 0.30 of Bravo at 300 rupees a unit; nothing for the new funds
    assert.deepEqual(said(els), [
      ['ws-row-1-units', '40,000.000 units', 'ws-row-1-amount ws-row-1-pct', 'off'], ['ws-row-2-units', '10,000.000 units', 'ws-row-2-amount ws-row-2-pct', 'off'],
    ]);
    assert.ok(textOf(tree).includes(`${WS.units} ${WS.unitsNew}`), 'one note under the table');
    // Bravo whole, 40 % of its 3.00 into Alpha of the same client at 400 rupees a unit
    const exit = { action: 'Exit', holdingIds: ['h3'], client: 'cl_a', destinations: [{ fund: { kind: 'held', holdingIds: ['h1'] }, share: { basis: 'pct', bp: 4000 } }], rationale: '' };
    const whole = elementsOf(h(Worksheet as never, { vm: vmL(stateOf([exit])), ui: NO_UI, fns: noCall }));
    assert.deepEqual(said(whole), [
      ['ws-row-1-units', '1,00,000.000 units', 'ws-row-1-amount ws-row-1-pct', 'off'], ['ws-row-1-d0-units', '30,000.000 units', 'ws-row-1-d0-amount ws-row-1-d0-pct', 'off'],
    ]);
    assert.match(String(whole.find((e) => e.props.id === 'ws-row-1-d0-amount')!.props['aria-describedby']), / ws-row-1-d0-units$/);
    assert.match(String(els.find((e) => e.props.id === 'ws-row-1-amount')!.props['aria-describedby']), /^ws-typed ws-row-1-units ws-row-1-of$/);
    for (const [box, plan] of [['ws-row-1-amount', '1.00'], ['ws-row-2-pct', '10.00']] as const) {
      const units = box.replace(/(amount|pct)$/, 'units'), text = outs.find((e) => e.props.id === units)!.props.value as string;
      const p = page({ ...Object.fromEntries(els.filter((e) => e.tag === 'input').map((e) => [e.props.id as string, String(e.props.value ?? '')])), [units]: text });
      p.type(els, box, '0.4');
      assert.equal(p.value(units), '', `${box}: the units of the plan are not those of 0.4`);
      p.type(els, box, plan);
      assert.equal(p.value(units), text, `${box}: the plan's own figure typed back`);
      p.type(els, box, '0.4x');
      assert.equal(p.value(units), text, `${box}: no number, so the plan stands`);
    }
    checkMarkup(tree, 'units');
  });

  test('D487: what whole units bring less than the proposed funds take stands under the amount, and only a fund that can give it up has the one click', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    // 9,70,000 rupees of a 1,30,000 rupee share: 7 of them, 9,10,000; the funds take 9,50,000 and 10,000
    const kilo = { ...FAMILY[0]!, id: 'k1', instrumentName: 'Kilo Industries Limited', instrument: { ...FAMILY[0]!.instrument!, productClass: 'EQUITY', vendorKey: 'KILO' }, units: present(50, 'units', P), cmv: present(0.65, 'cr', P) };
    const fund = (name: string, paise: number) => ({ fund: { kind: 'typed', name }, share: { basis: 'amount', paise } });
    const s = stateOf([{ action: 'Partial Rebalance', holdingIds: ['k1'], client: 'cl_a', redeem: { basis: 'amount', paise: 97_000_000 }, destinations: [fund('Echo Gilt Fund', 95_000_000), fund('Kilo Bond Fund', 1_000_000)], rationale: '' }]);
    const tree = h(Worksheet as never, { vm: vmL({ ...s, review: { ...s.review!, holdings: [kilo] } } as never), ui: NO_UI, fns: noCall });
    const els = elementsOf(tree);
    const units = els.find((e) => e.props.id === 'ws-row-1-units')!;
    assert.deepEqual([units.tag, units.props.value], ['output', '7 whole units, \u20b99,10,000: \u20b950,000 less than the proposed funds take']);
    const rest = els.filter((e) => /-rest$/.test(String(e.props.id)));
    assert.deepEqual(rest.map((e) => [e.props.id, e.props.children]), [['ws-row-1-d0-rest', 'Reduce by \u20b950,000']]);
    assert.ok(textOf(tree).includes(`${WS.units} ${WS.unitsWhole} ${WS.unitsNew}`));
    checkMarkup(tree, 'whole units');
  });

  test('D481: which box counts is on the pair, for the eye, and in both boxes\' descriptions; it moves with the first key, and back while the text is no number', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const still = [{ action: 'Exit', holdingIds: ['h4'], client: 'cl_b', destinations: [], rationale: '' }, { action: 'Retain', holdingIds: ['h1', 'h2'], client: 'combined', rationale: '' }];
    const tree = h(Worksheet as never, { vm: vmL(stateOf([...ROWS, ...still])), ui: NO_UI, fns: noCall });
    const els = elementsOf(tree), r = render(tree);
    assert.deepEqual(els.filter((e) => e.props['data-counts'] !== undefined).map((e) => [e.props['data-key'] ?? e.props.class, e.props['data-counts']]),
      [['ws-row-1', 'amount'], ['ws-pair', 'pct'], ['ws-row-2', 'pct'], ['ws-row-3', 'pct']], 'an Exit and a Retain have no box');
    const word = (id: string) => r.byId.get(String(els.find((e) => e.props.id === id)!.props['aria-describedby']).split(' ')[0]!);
    assert.deepEqual(['ws-row-1', 'ws-row-1-d0', 'ws-row-2', 'ws-row-3'].map((id) => [word(`${id}-amount`), word(`${id}-pct`)]),
      [['typed', 'worked out'], ['worked out', 'typed'], ['worked out', 'typed'], ['worked out', 'typed']]);
    const p = page({ 'ws-row-1-amount': '1.00', 'ws-row-1-pct': '20.00' });
    for (const [text, counts] of [['2', 'pct'], ['2x', 'amount'], ['25', 'pct'], ['20.00', 'pct']] as const) {
      p.type(els, 'ws-row-1-pct', text);
      assert.equal(p.pair.dataset['counts'], counts, text);
    }
  });

  test('D481: a box typed in is committed when it is left, also with the figure it showed; one passed through is not', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const calls: unknown[][] = [];
    const fns = new Proxy({}, { get: (_t, name) => (...a: unknown[]) => { calls.push([name, ...a]); } });
    const els = elementsOf(h(Worksheet as never, { vm: vmL(stateOf(ROWS)), ui: NO_UI, fns }));
    const p = page({ 'ws-row-1-amount': '1.00', 'ws-row-1-pct': '20.00', 'ws-row-1-d0-amount': '0.50', 'ws-row-1-d0-pct': '50.00' });
    for (const id of ['ws-row-1-amount', 'ws-row-1-pct', 'ws-row-1-d0-amount', 'ws-row-1-d0-pct']) p.leave(els, id);
    assert.deepEqual(calls, [], 'passed through');
    p.type(els, 'ws-row-1-pct', '20.00');
    p.type(els, 'ws-row-1-d0-amount', '0.50');
    assert.deepEqual(calls, [], 'nothing before the box is left');
    p.leave(els, 'ws-row-1-pct');
    p.leave(els, 'ws-row-1-d0-amount');
    p.leave(els, 'ws-row-1-pct');
    assert.deepEqual(calls, [['onPct', 'row:1', '20.00'], ['onDestAmount', 'row:1', 0, '0.50']], 'once each');
  });

  test('D481: a refused text goes with its message when the other box writes over it, and stands again while the other holds no number', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const ui: Ui = { ...NO_UI, errors: { 'ws-row-1-amount': { text: 'abc', message: x1('crore') }, 'ws-row-1-d0-pct': { text: '1.234', message: WS.x2 } } };
    const els = elementsOf(h(Worksheet as never, { vm: vmL(stateOf(ROWS)), ui, fns: noCall }));
    for (const [bad, text, good, figure] of [['ws-row-1-amount', 'abc', 'ws-row-1-pct', '1.25'], ['ws-row-1-d0-pct', '1.234', 'ws-row-1-d0-amount', '25.00']] as const) {
      const p = page({ [bad]: text, [`${bad}-msg`]: '', [good]: '' });
      (p.box(bad).setAttribute as (k: string, v: string) => void)('aria-invalid', 'true');
      p.type(els, good, good.endsWith('pct') ? '25' : '0.25');
      assert.deepEqual([p.state(bad), p.state(`${bad}-msg`)[1]], [[figure, false, undefined], true], `${bad}: written over`);
      p.type(els, good, '25x');
      assert.deepEqual([p.state(bad), p.state(`${bad}-msg`)[1]], [[text, false, 'true'], false], `${bad}: refused as before`);
    }
  });

  test('side by side: a proposed fund\'s boxes and the add form\'s in one pair, a row\'s in the two columns next to each other', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const ui: Ui = { open: 'Top-Up', fundKey: ALPHA.key, errors: {} };
    const els = elementsOf(h(Worksheet as never, { vm: vmL(stateOf(ROWS)), ui, fns: FNS }));
    const pairs = els.filter((e) => e.props.class === 'ws-pair').map((e) => elementsOf(e.props.children).filter((x) => x.tag === 'input').map((x) => [x.props.id, x.props.class]));
    assert.deepEqual(pairs, [
      [['ws-add-top-up-amount', 'ws-num'], ['ws-add-top-up-pct', 'ws-num']], [['ws-row-1-d0-amount', 'ws-num'], ['ws-row-1-d0-pct', 'ws-num']],
    ]);
    for (const n of [2, 3]) {
      const cells = elementsOf(els.find((e) => e.props['data-key'] === `ws-row-${n}`)!.props.children).filter((e) => e.tag === 'td').map((e) => elementsOf(e.props.children).filter((x) => x.tag === 'input').map((x) => x.props.id));
      const at = cells.findIndex((c) => c.includes(`ws-row-${n}-amount`));
      assert.deepEqual(cells[at + 1], [`ws-row-${n}-pct`], 'the next cell');
    }
  });

  test('the add form: either box, the other fills itself, the one typed last is handed on and marked; another client or fund works it again', async () => {
    const Worksheet = (await mod())['Worksheet'] as W;
    const calls: unknown[][] = [];
    const fns = new Proxy({}, { get: (_t, name) => (...a: unknown[]) => { calls.push([name, ...a]); } });
    const amount = 'ws-add-top-up-amount', pct = 'ws-add-top-up-pct';
    /** The form as the section draws it once `typed` is the box typed in last. */
    const draw = (typed?: 'amount' | 'pct') => {
      const tree = h(Worksheet as never, { vm: vmL(stateOf([])), ui: { open: 'Top-Up', fundKey: ALPHA.key, errors: {}, ...(typed ? { typed } : {}) } as Ui, fns });
      checkMarkup(tree, `add form ${String(typed)}`);
      return elementsOf(tree);
    };
    const marks = () => [els.find((e) => e.props.class === 'ws-pair')!.props['data-counts'], ...[amount, pct].map((id) => els.find((e) => e.props.id === id)!.props['aria-describedby'])];
    let els = draw();
    assert.deepEqual(marks(), [undefined, undefined, undefined], 'nothing typed yet: no box is marked');
    assert.equal(textOf(els.find((e) => e.tag === 'label' && e.props.for === 'ws-add-top-up-pct')), '% of this holding');
    const p = page({ 'ws-add-top-up-fund': ALPHA.key, 'ws-add-top-up-client': 'combined', 'ws-add-top-up-amount': '', 'ws-add-top-up-pct': '' });
    const change = (id: string, value: string) => {
      p.type([{ tag: '', props: { id, onInput: () => undefined } }], id, value); // the select itself holds the new choice
      (els.find((e) => e.props.id === id)!.props.onChange as (ev: unknown) => void)({ currentTarget: { value, form: p.form } });
    };
    p.type(els, amount, '0.5');
    assert.equal(p.value(pct), '10.00', '0.50 of the 5.00 of all clients');
    els = draw('amount');
    assert.deepEqual(marks(), ['amount', 'ws-typed', 'ws-worked']);
    p.type(els, pct, '20');
    assert.equal(p.value(amount), '1.00');
    els = draw('pct');
    assert.deepEqual(marks(), ['pct', 'ws-worked', 'ws-typed']);
    change('ws-add-top-up-client', 'cl_b');
    assert.deepEqual([p.value(amount), p.value(pct)], ['0.20', '20'], '20 % of B\'s 1.00');
    change('ws-add-top-up-fund', BRAVO.key);
    assert.deepEqual([p.value(amount), p.value(pct)], ['0.60', '20'], '20 % of the 3.00 of Bravo');
    (els.find((e) => e.tag === 'form')!.props.onSubmit as (ev: unknown) => void)({ preventDefault: noop, currentTarget: p.form });
    assert.deepEqual(calls, [
      ['onTyped', 'amount'], ['onTyped', 'pct'], ['onFund', BRAVO.key], ['onAdd', 'Top-Up', { fund: BRAVO.key, client: 'cl_b', amount: '0.60', pct: '20', typed: 'pct' }],
    ]);
  });
});
