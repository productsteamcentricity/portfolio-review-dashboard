// covers: U-29 KI-086 KI-114 KI-068 OD-29
// W-179: the controls of section 6's Current vs Sample block, rendered in Node (tests/helpers/render-tsx.ts, the page's own
// compile) and driven through the store as the page drives them: a typed cell is committed on change only (KI-114) and
// marked when it differs from the base file's figure; "Reset to Actual" restores the Current allocations and the CMV;
// "Re-seed from rebalancing plan" takes the Sample allocations from the plan again; a typed Sample allocation is held
// against a later plan change (KI-068); typed cells are kept across a recompute (KI-086) and dropped with a new base file;
// the Unallocated returns start blank (OD-29); text that is not a number changes nothing. Public scheme names, invented
// clients.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { createStore, type Store } from '../../../app/src/ui/store.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { CVS, cvsEquityShare, type CvsVM, type CvsEdit } from '../../../app/src/views/cvs-vm.ts';
import { addRowInput, worksheetVM } from '../../../app/src/views/worksheet-vm.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's6-cvs.tsx');
type Block = (p: { vm: CvsVM; fns: { onEdit: (e: CvsEdit) => void } }) => unknown;
type VNode = { type: unknown; props: Record<string, unknown> & { children?: unknown } };

/** The elements of a rendered tree by id (function components expanded, as render-tsx does). */
function byId(node: unknown, out = new Map<string, VNode>()): Map<string, VNode> {
  if (node === null || node === undefined || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((n) => byId(n, out)); return out; }
  const v = node as VNode;
  if (typeof v.type === 'function') return byId((v.type as (p: unknown) => unknown)(v.props), out);
  if (typeof v.props.id === 'string') out.set(v.props.id, v);
  byId(v.props.children, out);
  return out;
}

const AS_ON = ymdToDay(2026, 9, 30)!;
const BOOK = baseWith([
  bookRow({ name: 'HDFC Large Cap Fund(G)', asset: 'Equity', mv: 60_000_000, client: 'Vela Client One' }),
  bookRow({ name: 'HDFC Short Term Fund(G)', asset: 'Debt', mv: 30_000_000, client: 'Vela Client One' }),
  bookRow({ name: 'Zzyzx Notional Balanced Hybrid Fund(G)', asset: 'Hybrid', mv: 10_000_000, client: 'Vela Client One' }),
]);
function newStore(): Store {
  const s = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  s.dispatch({ type: 'file-picked', fileName: 'cvs.xlsx', bytes: BOOK });
  s.dispatch({ type: 'as-on', day: AS_ON });
  s.dispatch({ type: 'accept' });
  return s;
}

describe('W-179 section 6, Current vs Sample: the controls', async () => {
  const { CvsBlock } = (await loadTsx(FILE)) as { CvsBlock: Block };
  const page = (store: Store) => {
    const el = byId(CvsBlock({ vm: store.cvs(), fns: { onEdit: (edit) => store.dispatch({ type: 'cvs', edit }) } }));
    return {
      el, text: render(CvsBlock({ vm: store.cvs(), fns: { onEdit: () => {} } })),
      change: (id: string, value: string) => (el.get(id)!.props.onChange as (e: unknown) => void)({ currentTarget: { value } }),
      click: (id: string) => (el.get(id)!.props.onClick as () => void)(),
      value: (id: string) => el.get(id)!.props.value as string,
    };
  };
  const vmOf = (s: Store) => { const v = s.cvs(); if (!v.present) throw new Error(v.reason); return v; };

  test('a cell is committed on change only (no handler on a keystroke), marked when it differs from the base file; Reset to Actual', () => {
    const store = newStore();
    let p = page(store);
    assert.equal(p.value('cvs-0-0-currAlloc'), '30.00', 'Debt MF from the base file: 3 of 10 Cr');
    assert.equal(p.value('cvs-1-0-currAlloc'), '60.00');
    for (const [id, v] of p.el) if (v.type === 'input') assert.equal(v.props.onInput, undefined, `${id}: KI-114, nothing redraws while typing`);
    p.change('cvs-0-0-currAlloc', '25');
    p = page(store);
    assert.equal(p.value('cvs-0-0-currAlloc'), '25.00');
    assert.match(String(p.el.get('cvs-0-0-currAlloc')!.props.class), /cvs-edited/);
    assert.equal(p.el.get('cvs-0-0-currAlloc')!.props.title, CVS.override(30));
    assert.equal(p.text.byId.get('cvs-grand'), 'Grand Total 95.00% ⚠ — 100.00% —', 'off 100: the warning sign; the totals "—" while the Unallocated return is blank');
    assert.equal(p.text.byId.get('cvs-remaining'), `${CVS.remaining} 5.00% —`);
    p.change('cvs-cmv', '20');
    p.change('cvs-0-0-currAlloc', 'abc');
    assert.equal(vmOf(store).groups[0]!.rows[0]!.cells[0]!.value, 25, 'text that is not a number changes nothing');
    assert.equal(vmOf(store).cmvText, '20.00');
    p = page(store);
    p.click('cvs-reset');
    p = page(store);
    assert.equal(p.value('cvs-0-0-currAlloc'), '30.00');
    assert.equal(p.value('cvs-cmv'), '10.00', 'the CMV back to the base file');
    assert.equal(p.el.get('cvs-reset')!.props['aria-pressed'], 'true');
    assert.equal(p.el.get('cvs-reseed')!.props['aria-pressed'], 'false');
  });

  test('the Unallocated returns start blank and give the totals once typed; cleared, "—" again (OD-29)', () => {
    const store = newStore();
    let p = page(store);
    assert.equal(p.value('cvs-un-cr'), '');
    assert.equal(vmOf(store).grand.currRet, '—');
    p.change('cvs-un-cr', '8');
    p.change('cvs-un-pr', '8');
    // 30% x 6.75 + 60% x 14.00 + 10% x 8 = 2.025 + 8.4 + 0.8 = 11.225 -> 11.23% (toFixed of 0.11225 x 100)
    assert.equal(vmOf(store).grand.currRet, '11.23%');
    p = page(store);
    p.change('cvs-un-cr', '');
    assert.equal(vmOf(store).grand.currRet, '—');
    assert.notEqual(vmOf(store).grand.propRet, '—');
    assert.equal(vmOf(store).exportWarning, 'The Current vs Sample slide shows a dash for the current totals: no expected return is set for the unallocated share (Current vs Sample tab).');
  });

  test('the Sample column follows the plan; a typed Sample cell is held; Re-seed takes it back; kept across a recompute, dropped with a new base file', () => {
    const store = newStore();
    let p = page(store);
    assert.equal(p.value('cvs-1-0-propAlloc'), '60.00', 'no plan: the Sample equals the Current');
    p.change('cvs-0-0-propAlloc', '40');
    p.change('cvs-1-0-currRet', '13');
    const ws = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
    if (ws.kind !== 'review') throw new Error('no worksheet');
    store.dispatch({ type: 'plan-row-add', row: addRowInput(ws.entries.find((e) => e.name.startsWith('HDFC Large Cap'))!, 'combined', 'Exit', null)! });
    store.dispatch({ type: 'plan-cash', on: true });
    p = page(store);
    assert.equal(p.value('cvs-1-0-propAlloc'), '0.00', 'the exit reaches the Sample column (KI-068)');
    assert.equal(p.value('cvs-0-0-propAlloc'), '40.00', 'the typed Sample cell is held');
    store.dispatch({ type: 'family-label', label: 'Vela Family' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 29)! });
    store.dispatch({ type: 'as-on', day: AS_ON });
    p = page(store);
    assert.equal(p.value('cvs-1-0-currRet'), '13.00', 'KI-086: kept across a recompute');
    assert.equal(p.value('cvs-0-0-propAlloc'), '40.00');
    p.click('cvs-reseed');
    p = page(store);
    assert.equal(p.value('cvs-0-0-propAlloc'), '75.00', 'Re-seed: from the plan (3 of the 4 Cr left)');
    assert.equal(p.value('cvs-1-0-currRet'), '13.00', 'Re-seed takes back the Sample allocations only');
    assert.equal(p.el.get('cvs-reseed')!.props['aria-pressed'], 'true');
    store.dispatch({ type: 'file-picked', fileName: 'cvs.xlsx', bytes: BOOK });
    store.dispatch({ type: 'as-on', day: AS_ON });
    store.dispatch({ type: 'accept' });
    assert.equal(vmOf(store).groups[1]!.rows[0]!.cells[1]!.value, 14, 'a new base file starts from the house defaults');
  });

  test('a hybrid read from an uploaded statement is split by its own sleeve, never Unallocated (V-182 F3)', () => {
    const h = { instrumentName: 'Vela Balanced PMS', categoryLabel: 'Hybrid' };
    const lt = (equity: unknown, debt: unknown) => ({ provider: 'soa-upload', equity, debt }) as unknown as Parameters<typeof cvsEquityShare>[1];
    assert.equal(cvsEquityShare(h, lt({ weightPct: 62 }, { weightPct: 38 })), 0.62);
    assert.equal(cvsEquityShare(h, lt(null, { weightPct: 100 })), 0);
    assert.equal(cvsEquityShare(h, lt(null, null)), null);
  });

  test('without a review: the live tab\'s one line', () => {
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    assert.equal(page(store).text.byId.get('cvs-empty'), CVS.noReview);
  });
});
