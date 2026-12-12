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
import { createStore, type AppState } from '../../../app/src/ui/store.ts';
import { present } from '../../../app/src/engine/value.ts';
import { REASON } from '../../../app/src/engine/scenario.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { addRowInput, fundEntries, worksheetVM, WS, type WorksheetVM } from '../../../app/src/views/worksheet-vm.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's6-rebalancing.tsx');
const S2 = path.join(REPO, 'app', 'src', 'ui', 'sections', 's2-overview.tsx');
type Ui = { open: string | null; fundKey: string | null; errors: Record<string, { text: string; message: string }> };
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
    purchaseDate: present(20000, 'date', P), units: present(100, 'units', P), invested: present(cr * 0.8, 'cr', P),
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
      'New Addition 0 instruments 0.00 0.00% of portfolio',
      'Top-Up 0 instruments 0.00 0.00% of portfolio + Add fund',
      'No instruments selected. Use the + Add fund control on any action box above to build the plan.',
      'Total Portfolio CMV10.00 Amount Being Rebalanced0.00 % of Portfolio Rebalanced0.00% Proposed for Redeployment0.00 Unallocated Balance0.00',
      'Amount Being Rebalanced = Exit + Partial Rebalance',
      'Proposed for Redeployment = proposed funds + Top-Up + New Addition.',
      'Reconciled: the proposed amounts net to zero.',
      'Keep the Unallocated Balance as cash',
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
    assert.equal(r.byId.get('ws-row-1'), '1 Sample Client B Charlie Large Cap Fund Sample Category Mutual Funds Equity 2.00 100.00 Actionables, row 1, Charlie Large Cap Fund Exit Retain Partial Rebalance Top-Up Remove this row Rationale, row 1, Charlie Large Cap Fund');
    const val = (id: string) => els.find((e) => e.props.id === id)!.props.value;
    assert.deepEqual([val('ws-row-2-client'), val('ws-row-2-amount'), val('ws-row-2-pct'), r.byId.get('ws-row-2-of'), val('ws-row-2-action')], ['cl_b', '0.50', '50.00', 'of 1.00', 'Partial Rebalance']);
    assert.deepEqual([val('ws-row-3-amount'), val('ws-row-3-pct'), r.byId.get('ws-row-3-of'), val('ws-row-3-action')], ['1.00', '33.33', 'of 3.00', 'Top-Up']);
    assert.deepEqual([r.byId.get('ws-row-4-of'), val('ws-row-4-action'), els.some((e) => e.props.id === 'ws-row-4-amount')], ['of 4.00', 'Retain', false], 'Retain: no input');
    assert.deepEqual(els.filter((e) => e.props.id === 'ws-row-2-client')[0] && elementsOf(els.find((e) => e.props.id === 'ws-row-2-client')!.props.children).map(textOf),
      ['All clients (combined)', 'Sample Client A (4.00 Crore)', 'Sample Client B (1.00 Crore)']);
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
    for (const l of ['Client, row 2, Alpha Flexi Cap Fund', 'Amount, row 2, Alpha Flexi Cap Fund', '% Allocation, row 3, Bravo Corporate Bond Fund', 'Actionables, row 4, Alpha Flexi Cap Fund', 'Rationale, row 1, Charlie Large Cap Fund']) assert.ok(labels.includes(l), l);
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
    assert.deepEqual([pct.props.value, pct.props['aria-invalid'], pct.props['aria-describedby']], ['33.333', 'true', 'ws-row-1-pct-msg']);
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
