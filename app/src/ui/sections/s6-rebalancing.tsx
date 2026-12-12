// Section 6, Rebalancing: the manual worksheet, part 1 (W-138; BR-3.6, U-35). The owner's rulings 29 to 32 (11 Dec 2026): a
// MANUAL worksheet "like what happens in the current live dashboard", facts only: no rule, no suggestion, no tax figure.
// The view-model (views/worksheet-vm.ts) gives everything shown; this file draws it (Worksheet, hookless, rendered by the
// Node tests) and keeps the section's own state in a thin wrapper (S6Rebalancing): the open "+ Add fund" form, each field's
// message, and where focus goes after an add or a remove (TC-18 B10). The store (ui/store.ts, plan-row-add / -change /
// -remove / plan-cash) and the engine (engine/scenario.ts) are used as merged, never changed. Choices here are the
// Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them): SET 33, TC-18 B1 to B11, SET 32.
// Not here (later pieces): where released money goes and New Addition (W-139), the holdings after the plan, the With
// Rebalancing mode (refused by the store), the warning under section 1's file slot and section 3's reason (W-138b).

import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import type { Quantity, ScenarioRowId } from '../../model/scenario.ts';
import type { HeldAction, WorksheetVM } from '../../views/worksheet-vm.ts';
import {
  addRowInput, changeAction, commitField, withoutRowErrors, entryOfRow, parseAmount, parsePercent, slugOf, withClient, withQuantity, withRationale, worksheetVM, WS,
} from '../../views/worksheet-vm.ts';
import { unitName } from '../../views/format.ts';
import { Group } from '../components/group.tsx';
import { WorksheetBoxes } from '../components/worksheet-boxes.tsx';
import { KeptPlanTable, WorksheetPlanTable, type WsFns, type WsUi } from '../components/worksheet-plan-table.tsx';
import { WorksheetStrip } from '../components/worksheet-strip.tsx';

export const NO_UI: WsUi = { open: null, fundKey: null, errors: {} };

/** The worksheet as drawn for a view-model and the section's state (hookless). */
export function Worksheet({ vm, ui, fns }: { vm: WorksheetVM; ui: WsUi; fns: WsFns }) {
  if (vm.kind === 'none') {
    return (
      <div class="empty-state">
        <p class="empty-lead" id="ws-empty">{vm.lead}</p>
      </div>
    );
  }
  if (vm.kind === 'kept') {
    return (
      <Group id="group-rebalancing" title={WS.title}>
        <p class="ws-kept" id="ws-kept">{vm.lead}</p>
        <KeptPlanTable rows={vm.rows} />
      </Group>
    );
  }
  return (
    <Group id="group-rebalancing" title={WS.title} note={`Amounts in ${unitName(vm.unit)}`}>
      <p class="field-help" id="ws-adviser">{WS.adviser}</p>
      <p class="field-help" id="ws-w1">{WS.w1}</p>
      <WorksheetBoxes boxes={vm.boxes} entries={vm.entries} plan={vm.plan} unit={vm.unit} ui={ui} fns={fns} />
      {vm.refused ? <p class="field-error" id="ws-r1">{WS.r1}</p> : null}
      <WorksheetPlanTable rows={vm.rows} ui={ui} fns={fns} />
      <WorksheetStrip items={vm.strip} line={vm.line} cash={vm.cash} onCash={fns.onCash} />
    </Group>
  );
}

/** Section 6 on the page: the worksheet with its own state (thin: every rule is in the view-model). */
export function S6Rebalancing({ store, state }: { store: Store; state: AppState }) {
  const [ui, setUi] = useState<WsUi>(NO_UI);
  const focusNext = useRef<string | null>(null);
  const vm = worksheetVM(state);
  useEffect(() => {
    const id = focusNext.current;
    if (id === null) return;
    focusNext.current = null;
    document.getElementById(id)?.focus();
  });
  const rowOf = (rowId: string) => state.scenario.plan.rows.find((r) => r.id === rowId) ?? null;
  const rowVM = (rowId: string) => (vm.kind === 'review' ? vm.rows.find((r) => r.rowId === rowId) ?? null : null);
  const setError = (key: string, e: { text: string; message: string } | null) => setUi((u) => {
    const errors = { ...u.errors };
    if (e) errors[key] = e;
    else delete errors[key];
    return { ...u, errors };
  });
  const change = (id: string, row: unknown) => {
    if (row !== null) store.dispatch({ type: 'plan-row-change', id, row: row as never });
  };
  // V-142a F1: a change of the row's other field, its action or its client clears the row's refused texts and messages
  const clearRow = (rowId: string) => {
    const r = rowVM(rowId);
    if (r) setUi((u) => ({ ...u, errors: withoutRowErrors(u.errors, r.key) }));
  };
  // A typed field: the shown text typed back changes nothing; text that is not a number keeps the stored value, with its message.
  const commit = (rowId: string, field: 'amount' | 'pct', text: string) => {
    const row = rowOf(rowId);
    const r = rowVM(rowId);
    if (!row || !r || r.amount.kind !== 'qty' || vm.kind !== 'review') return;
    const key = `ws-row-${r.key}-${field}`;
    const c = commitField(r.amount, field, text, vm.unit);
    if (c.kind === 'same') return setError(key, null);
    if (c.kind === 'error') return setError(key, { text, message: c.message });
    clearRow(rowId);
    change(rowId, withQuantity(row, c.q));
  };
  const fns: WsFns = {
    onOpen: (a) => {
      focusNext.current = `ws-add-${slugOf(a)}-fund`;
      setUi({ open: a, fundKey: null, errors: {} });
    },
    onCancel: () => {
      if (ui.open) focusNext.current = `ws-add-${slugOf(ui.open)}`;
      setUi(NO_UI);
    },
    onFund: (key) => setUi((u) => ({ ...u, fundKey: key })),
    onAdd: (a, form) => {
      if (vm.kind !== 'review') return;
      const entry = vm.entries.find((e) => e.key === form.fund);
      if (!entry) return;
      let q: Quantity | null = null;
      if (a === 'Partial Rebalance' || a === 'Top-Up') {
        const amount = form.amount.replace(/^\s+|\s+$/g, '');
        const pct = form.pct.replace(/^\s+|\s+$/g, '');
        const errors: WsUi['errors'] = {};
        if (amount !== '' && pct !== '') {
          setUi((u) => ({ ...u, errors: { 'add-pct': { text: form.pct, message: WS.both } } }));
          return;
        }
        if (pct !== '') {
          const p = parsePercent(form.pct);
          if (!p.ok) return setUi((u) => ({ ...u, errors: { ...errors, 'add-pct': { text: form.pct, message: p.message } } }));
          q = { basis: 'pct', bp: p.value };
        } else {
          const p = parseAmount(form.amount, vm.unit);
          if (!p.ok) return setUi((u) => ({ ...u, errors: { ...errors, 'add-amount': { text: form.amount, message: p.message } } }));
          q = { basis: 'amount', paise: p.value };
        }
      }
      const row = addRowInput(entry, form.client, a, q);
      if (!row) return;
      focusNext.current = `ws-row-${state.scenario.nextRow}-action`;
      setUi(NO_UI);
      store.dispatch({ type: 'plan-row-add', row });
    },
    onAction: (rowId, to) => {
      const row = rowOf(rowId);
      if (!row) return;
      clearRow(rowId);
      change(rowId, changeAction(row, to));
    },
    onClient: (rowId, choice) => {
      const row = rowOf(rowId);
      const entry = row && vm.kind === 'review' ? entryOfRow(row, vm.entries) : null;
      if (!row || !entry) return;
      clearRow(rowId);
      change(rowId, withClient(row, entry, choice));
    },
    onAmount: (rowId, text) => commit(rowId, 'amount', text),
    onPct: (rowId, text) => commit(rowId, 'pct', text),
    onRationale: (rowId, text) => {
      const row = rowOf(rowId);
      if (row) change(rowId, withRationale(row, text));
    },
    onRemove: (rowId) => {
      const rows = state.scenario.plan.rows;
      const at = rows.findIndex((r) => r.id === rowId);
      if (at < 0) return;
      const next = rows[at + 1];
      const removed = rows[at]!;
      focusNext.current = next ? `ws-row-${(next.id as ScenarioRowId).replace(/^row:/, '')}-action` : `ws-add-${slugOf(removed.action)}`;
      store.dispatch({ type: 'plan-row-remove', id: rowId });
    },
    onCash: (on) => store.dispatch({ type: 'plan-cash', on }),
  };
  return <Worksheet vm={vm} ui={ui} fns={fns} />;
}
