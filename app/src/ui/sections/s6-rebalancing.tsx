// Section 6, Rebalancing: the manual worksheet, part 1 (W-138; BR-3.6, U-35). The owner's rulings 29 to 32 (11 Dec 2026): a
// MANUAL worksheet "like what happens in the current live dashboard", facts only: no rule, no suggestion, no tax figure.
// The view-model (views/worksheet-vm.ts) gives everything shown; this file draws it (Worksheet, hookless, rendered by the
// Node tests) and keeps the section's own state in a thin wrapper (S6Rebalancing): the open "+ Add fund" form, each field's
// message, and where focus goes after an add or a remove (TC-18 B10). The store (ui/store.ts, plan-row-add / -change /
// -remove / plan-cash) and the engine (engine/scenario.ts) are used as merged, never changed. Choices here are the
// Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them): SET 33, TC-18 B1 to B11, SET 32.
// W-139 (part 2): a redeemed row's proposed funds and the New Addition row, both through the fund picker over the store's
// fund list; D120 (a): the section reads Store.scenarioStatus() and Store.fundList() (the plan read against the fund list
// in use now), never the selectors with no list. Not here (later pieces): the holdings after the plan, the With
// Rebalancing mode (refused by the store), the warning under section 1's file slot and section 3's reason (W-138b).

import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import type { FundChoice, Quantity, ScenarioRowId } from '../../model/scenario.ts';
import type { HeldAction, WorksheetVM } from '../../views/worksheet-vm.ts';
import {
  addRowInput, changeAction, commitField, formQuantity, withoutRowErrors, entryOfRow, slugOf, withClient, withQuantity, withRationale, worksheetVM, WS,
  newAdditionInput, withDestinationAdded, withDestinationShare, withNewAdditionClient, withoutDestination,
  withDestinationRest, linkMoved, withLinkedRow,
} from '../../views/worksheet-vm.ts';
import { withWhen, type AmountCell, type BoxField } from '../../views/worksheet-vm.ts'; // CR-0070
import { unitName } from '../../views/format.ts';
import { Group } from '../components/group.tsx';
import { WorksheetBoxes } from '../components/worksheet-boxes.tsx';
import { BoxWords, KeptPlanTable, WorksheetPlanTable, type WsFns, type WsPick, type WsUi } from '../components/worksheet-plan-table.tsx';
import { WorksheetStrip } from '../components/worksheet-strip.tsx';
// W-177: what the live page shows after a plan, below the plan table, and the drafted rationale of an added row
import { RebalancingAfter } from '../components/rebalancing-after.tsx';
import { afterPlanScreenVM, planOverlapChoice, type AfterPlanScreenVM } from '../../views/rebalancing-after-screen.ts';
import { draftRationale } from '../../views/rebalancing-after.ts';
import { mfAnalysis } from '../../engine/mf-analysis.ts';
import { mfaSources } from '../../data/mfa-sources.ts';
import { mfaAsOn } from '../../views/mfa-vm.ts';
import { mfMonitorAsOn } from './s4-analytics.tsx';
// W-178: the AI Analyst's draft, above the plan table, folded until opened
import type { ComponentChildren } from 'preact';
import { S6AiAnalyst } from './s6-ai-analyst.tsx';
// CR-0073: "Save plan" and "Load plan", above the AI Analyst: the plan as a file on the analyst's computer
import { PlanFileBar, type PlanFileFns, type PlanFileVM } from '../components/plan-file-bar.tsx';
import {
  joinPlan, NO_PLAN_FILE, PF, PLAN_FILE_MAX_BYTES, planFileAsks, planFileQuestion, planLoadedSaid, planNotLoaded, planReviewOf, planSavedSaid, readPlanFile,
  type PlanFile, type PlanFileUi, type PlanLoad, type PlanOnScreen,
} from '../../views/plan-file.ts';
import { profileNameOf } from '../../views/profile-choice.ts';
// W-192: the plan table's sort and its filter by an action box: screen state only, never in the plan or the audit
import { afterAction, nextSort, NO_PLAN_VIEW, planRowsShown, toggleFilter, type PlanView } from '../../views/plan-view.ts';
// CR-0066 (the owner's point 6 of 29 Dec 2026 and his rule of 30 Dec, by the Moderator's ticket): the block "Tax of this plan" under
// the plan's table. The ruling "no tax figure" above stands for the worksheet's own rows: no tax column, no suggestion.
import { planBreaksOfState, planStagesOfState, planTaxOfState } from '../store.ts';
import { PlanBreaksBlock } from '../components/plan-breaks.tsx'; // CR-0071
import { planTwoWays } from '../../views/plan-two-ways.ts'; // CR-0082
import { PlanTaxBlock } from '../components/plan-tax-block.tsx';

export const NO_UI: WsUi = { open: null, fundKey: null, errors: {}, picker: null };
const withoutAddErrors = (errors: WsUi['errors']): WsUi['errors'] => Object.fromEntries(Object.entries(errors).filter(([k]) => !k.startsWith('add-')));
/** W-276: the actions that release money, so that have a "Reinvest in" place. */
const redeems = (a: HeldAction): boolean => a === 'Exit' || a === 'Partial Rebalance';
/** V-145a F4: closing the picker keeps the "+ Add fund" form; closing the form keeps the picker. */
const closePicker = (u: WsUi): WsUi => ({ ...u, picker: null });
const closeForm = (u: WsUi): WsUi => ({ ...u, open: null, fundKey: null, typed: null, errors: withoutAddErrors(u.errors) });

/** The worksheet as drawn for a view-model and the section's state (hookless). */
export function Worksheet({ vm, ui, fns, after = null, ai = null, file = null, view = NO_PLAN_VIEW, tax = null, breaks = null }: { vm: WorksheetVM; ui: WsUi; fns: WsFns; after?: AfterPlanScreenVM | null; ai?: ComponentChildren; file?: ComponentChildren; view?: PlanView; tax?: ComponentChildren; breaks?: ComponentChildren }) {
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
  const pick: WsPick = { list: vm.list, ctx: vm.pick, unit: vm.unit, clients: vm.clients, entries: vm.entries, plan: vm.plan };
  return (
    <Group id="group-rebalancing" title={WS.title} note={`Amounts in ${unitName(vm.unit)}`}>
      <p class="field-help" id="ws-adviser">{WS.adviser}</p>
      <p class="field-help" id="ws-w1">{WS.w1}</p>
      {file}
      {ai}
      <WorksheetBoxes boxes={vm.boxes} entries={vm.entries} plan={vm.plan} unit={vm.unit} ui={ui} fns={fns} pick={pick} filter={view.filter} />
      {/* W-276: the totals, with the Unallocated Balance, stand above the table, so they are in view while the money is allocated */}
      <WorksheetStrip items={vm.strip} line={vm.line} cash={vm.cash} onCash={fns.onCash} />
      {vm.refused ? <p class="field-error" id="ws-r1">{WS.r1}</p> : null}
      <WorksheetPlanTable rows={vm.rows} ui={ui} fns={fns} pick={pick} view={view} />
      {vm.unitsNote !== null ? <p class="field-help" id="ws-units-note">{vm.unitsNote}</p> : null}
      {vm.rows.length > 0 || ui.open !== null ? <BoxWords /> : null}
      {breaks}
      {tax}
      {after ? <RebalancingAfter vm={after} /> : null}
    </Group>
  );
}

/** Section 6 on the page: the worksheet with its own state (thin: every rule is in the view-model). */
export function S6Rebalancing({ store, state }: { store: Store; state: AppState }) {
  const [ui, setUi] = useState<WsUi>(NO_UI);
  const [taxOpen, setTaxOpen] = useState(false); // CR-0066: the fold of the plan's sales under "Tax of this plan"
  const focusNext = useRef<string | null>(null);
  // W-192: the sort and the filter belong to one review: a new family (a new review serial) starts without them
  const [planView, setPlanView] = useState<{ serial: number; v: PlanView }>({ serial: state.reviewSerial, v: NO_PLAN_VIEW });
  const view = planView.serial === state.reviewSerial ? planView.v : NO_PLAN_VIEW;
  const setView = (f: (v: PlanView) => PlanView) => setPlanView((p) => ({ serial: state.reviewSerial, v: f(p.serial === state.reviewSerial ? p.v : NO_PLAN_VIEW) }));
  // D120 (a): the store's reading of the plan against the fund list in use now (the list is built on first use)
  const vm = worksheetVM(state, { status: store.scenarioStatus(), list: store.fundList() });
  useEffect(() => {
    const id = focusNext.current;
    if (id === null) return;
    focusNext.current = null;
    const el = document.getElementById(id);
    el?.focus();
    // W-139: a new row's or proposed fund's amount starts at 0.00: its text is selected, so typing replaces it
    if (el instanceof HTMLInputElement && el.type === 'text') el.select();
  });
  const holdingsById = () => new Map((state.review?.holdings ?? []).map((h) => [h.id, h] as const));
  const rowOf = (rowId: string) => state.scenario.plan.rows.find((r) => r.id === rowId) ?? null;
  const rowVM = (rowId: string) => (vm.kind === 'review' ? vm.rows.find((r) => r.rowId === rowId) ?? null : null);
  /** The refused text of one box of a pair (`id`); null: both boxes of the pair without one. The same state, so no drawing, when nothing changes. */
  const setError = (id: string, field: BoxField, e: { text: string; message: string } | null) => setUi((u) => {
    const key = `${id}-${field}`, was = u.errors[key], errors = { ...u.errors };
    if (e) {
      if (was?.text === e.text && was.message === e.message) return u;
      errors[key] = e;
    } else {
      if (!errors[`${id}-amount`] && !errors[`${id}-pct`]) return u;
      delete errors[`${id}-amount`];
      delete errors[`${id}-pct`];
    }
    return { ...u, errors };
  });
  const change = (id: string, row: unknown) => {
    if (row !== null) store.dispatch({ type: 'plan-row-change', id, row: row as never });
  };
  // V-142a F1: a change of the row's other field, its action or its client clears the row's refused texts and messages
  const clearRow = (rowId: string) => {
    const r = rowVM(rowId);
    if (r) setUi((u) => ({ ...u, errors: withoutRowErrors(u.errors, r.key), linked: u.linked?.rowId === rowId ? null : u.linked }));
  };
  // A box typed in and left (D481): its figure is the quantity (`put` gives the row with it); text that is not a number keeps the stored value,
  // with its message; the counting box's own figure typed back changes nothing.
  const commitBox = (rowId: string, id: string, cell: AmountCell, field: BoxField, text: string, put: (q: Quantity) => unknown) => {
    if (vm.kind !== 'review') return;
    const c = commitField(cell, field, text, vm.unit);
    if (c.kind !== 'change') return setError(id, field, c.kind === 'error' ? { text, message: c.message } : null);
    clearRow(rowId);
    change(rowId, put(c.q));
  };
  const commit = (rowId: string, field: BoxField, text: string) => {
    const row = rowOf(rowId);
    const r = rowVM(rowId);
    if (row && r) commitBox(rowId, `ws-row-${r.key}`, r.amount, field, text, (q) => withQuantity(row, q));
  };
  // W-139: a proposed fund's typed field, through the same commit rule and parser as the row's own fields
  const commitDest = (rowId: string, j: number, field: BoxField, text: string) => {
    const row = rowOf(rowId);
    const r = rowVM(rowId);
    const d = r?.dests?.[j];
    if (row && r && d) commitBox(rowId, `ws-row-${r.key}-d${j}`, d.cell, field, text, (q) => withDestinationShare(row, j, q));
  };
  const fns: WsFns = {
    onOpen: (a) => {
      focusNext.current = `ws-add-${slugOf(a)}-fund`;
      // V-145a F4 (D127 (4)): an open picker and its typed text stay
      setUi((u) => ({ ...u, open: a, fundKey: null, typed: null, errors: withoutAddErrors(u.errors) }));
    },
    // D481: the form's messages go as soon as it is typed in again; the same state, so no drawing, at the next keys
    onTyped: (field) => setUi((u) => {
      const errors = withoutAddErrors(u.errors);
      return u.typed === field && Object.keys(errors).length === Object.keys(u.errors).length ? u : { ...u, typed: field, errors };
    }),
    // CR-0070: what the percent is of changes with the fund, and its box with it, so the form's messages go
    onFund: (key) => setUi((u) => ({ ...u, fundKey: key, errors: withoutAddErrors(u.errors) })),
    onAdd: (a, form) => {
      if (vm.kind !== 'review') return;
      const entry = vm.entries.find((e) => e.key === form.fund);
      if (!entry) return;
      let q: Quantity | null = null;
      if (a === 'Partial Rebalance' || a === 'Top-Up') {
        // CR-0070: either box; the one typed last counts, the other only shows what it comes to
        const typed = formQuantity(form, vm.unit);
        if (!('q' in typed)) return setUi((u) => ({ ...u, errors: { ...withoutAddErrors(u.errors), [`add-${typed.field}`]: { text: typed.text, message: typed.message } } }));
        q = typed.q;
      }
      const added = addRowInput(entry, form.client, a, q);
      if (!added) return;
      // W-177 (live rbDraftFor): the rationale drafted from the fund's whole holding across clients; the analyst edits it
      const review = state.review;
      const draft = review ? draftRationale(review.holdings.filter((h) => entry.holdingIds.includes(h.id)), review, state.performance, mfAnalysis({ holdings: review.holdings, ...mfaSources(mfaAsOn(review)) })) : '';
      const row = { ...added, rationale: draft };
      setView((v) => afterAction(v, a));
      // W-276: after an Exit or a Partial Rebalance the next step is where the money goes ("Choose fund")
      focusNext.current = `ws-row-${state.scenario.nextRow}-${redeems(a) ? 'add-dest' : 'action'}`;
      setUi(closeForm);
      store.dispatch({ type: 'plan-row-add', row });
    },
    onAction: (rowId, to) => {
      const row = rowOf(rowId);
      if (!row) return;
      clearRow(rowId);
      setView((v) => afterAction(v, to));
      const r = rowVM(rowId);
      if (r && redeems(to)) focusNext.current = `ws-row-${r.key}-add-dest`;
      change(rowId, changeAction(row, to));
    },
    onWhen: (rowId, value) => {
      const row = rowOf(rowId);
      if (row) change(rowId, withWhen(row, value));
    },
    onClient: (rowId, choice) => {
      const row = rowOf(rowId);
      if (row && row.action === 'New Addition') {
        clearRow(rowId);
        return change(rowId, withNewAdditionClient(row, choice));
      }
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
      // W-192: the next row as the table shows it (sorted, filtered), else the plan's next row
      const shown = vm.kind === 'review' ? planRowsShown(vm.rows, view) : [];
      const atShown = shown.findIndex((r) => r.rowId === rowId);
      const next = atShown >= 0 ? (shown[atShown + 1] ? rows.find((r) => r.id === shown[atShown + 1]!.rowId) : undefined) : rows[at + 1];
      const removed = rows[at]!;
      focusNext.current = next ? `ws-row-${(next.id as ScenarioRowId).replace(/^row:/, '')}-action` : `ws-add-${slugOf(removed.action)}`;
      store.dispatch({ type: 'plan-row-remove', id: rowId });
    },
    onCash: (on) => store.dispatch({ type: 'plan-cash', on }),
    // W-139: the fund picker ("+ fund" of a redeemed row, or 'new' for the New Addition box)
    onPickOpen: (target) => {
      const clients = vm.kind === 'review' ? vm.clients : [];
      focusNext.current = 'ws-pick-search';
      // V-145a F4 (D127 (4)): an open "+ Add fund" form and its typed text stay
      setUi((u) => ({ ...u, picker: { target, query: '', client: clients.length === 1 ? clients[0]!.value : '' } }));
    },
    onQuery: (text) => setUi((u) => (u.picker ? { ...u, picker: { ...u.picker, query: text } } : u)),
    onPickClient: (client) => setUi((u) => (u.picker ? { ...u, picker: { ...u.picker, client } } : u)),
    onPick: (choice: FundChoice) => {
      const p = ui.picker;
      if (!p) return;
      if (p.target === 'new') {
        setView((v) => afterAction(v, 'New Addition'));
        focusNext.current = `ws-row-${state.scenario.nextRow}-amount`;
        setUi(closePicker);
        store.dispatch({ type: 'plan-row-add', row: newAdditionInput(choice, p.client) });
        return;
      }
      const row = rowOf(p.target);
      const r = rowVM(p.target);
      if (!row || !r || (row.action !== 'Exit' && row.action !== 'Partial Rebalance')) return;
      focusNext.current = `ws-row-${r.key}-d${row.destinations.length}-amount`;
      setUi(closePicker);
      change(p.target, withDestinationAdded(row, choice));
    },
    onCancel: () => {
      // the "+ Add fund" form's Cancel: the picker, if open, stays (V-145a F4)
      if (ui.open) focusNext.current = `ws-add-${slugOf(ui.open)}`;
      setUi(closeForm);
    },
    onPickCancel: () => {
      const p = ui.picker;
      if (p) focusNext.current = p.target === 'new' ? 'ws-add-new-addition' : `ws-row-${rowVM(p.target)?.key ?? ''}-add-dest`;
      setUi(closePicker);
    },
    onDestAmount: (rowId, j, text) => commitDest(rowId, j, 'amount', text),
    onDestPct: (rowId, j, text) => commitDest(rowId, j, 'pct', text),
    onSort: (key) => setView((v) => ({ ...v, sort: nextSort(v.sort, key) })),
    onFilter: (action) => setView((v) => toggleFilter(v, action)),
    onClearFilter: () => {
      if (view.filter !== null) focusNext.current = `ws-box-${slugOf(view.filter)}-filter`;
      setView((v) => ({ ...v, filter: null }));
    },
    // W-276: one click for the row's money that has no fund yet, and one to link a separate row to an exit
    onDestRest: (rowId, j) => {
      const row = rowOf(rowId);
      const r = rowVM(rowId);
      const release = r?.dests?.[j]?.release;
      if (!row || !r || release === undefined) return;
      clearRow(rowId);
      focusNext.current = `ws-row-${r.key}-d${j}-amount`;
      change(rowId, withDestinationRest(row, j, release));
    },
    onLink: (rowId, exitRowId) => {
      const row = rowOf(rowId);
      const exit = rowOf(exitRowId);
      const r = rowVM(exitRowId);
      if (!row || !exit || !r || vm.kind !== 'review') return;
      const linked = withLinkedRow(exit, row, holdingsById(), vm.unit);
      if (!linked) return;
      clearRow(rowId);
      clearRow(exitRowId);
      // the amount moved, though it reads the same: say so under the exit (read out with the amount, which takes focus)
      const moved = linkMoved(exit, row, holdingsById(), vm.unit);
      if (moved !== null) setUi((u) => ({ ...u, linked: { serial: state.reviewSerial, rowId: exitRowId, text: moved } }));
      setView((v) => afterAction(v, 'Exit'));
      focusNext.current = `ws-row-${r.key}-d0-amount`;
      // two entries in the audit, as by hand: the separate row removed, then the exit with its proposed fund
      store.dispatch({ type: 'plan-row-remove', id: rowId });
      change(exitRowId, linked);
    },
    onDestRemove: (rowId, j) => {
      const row = rowOf(rowId);
      const r = rowVM(rowId);
      if (!row || !r) return;
      clearRow(rowId);
      focusNext.current = `ws-row-${r.key}-add-dest`;
      change(rowId, withoutDestination(row, j));
    },
  };
  // CR-0073: the plan's file. A file is judged on the review and the plan of the moment (it is read in its own time, and the question may stand
  // while the plan changes); what is said of it belongs to one review, as the sort and the filter do.
  const [planFile, setPlanFile] = useState<{ serial: number; v: PlanFileUi }>({ serial: state.reviewSerial, v: NO_PLAN_FILE });
  const bar = planFile.serial === state.reviewSerial ? planFile.v : NO_PLAN_FILE;
  const sayOfFile = (v: PlanFileUi) => setPlanFile({ serial: store.get().reviewSerial, v });
  const joined = (file: PlanFile): { load: PlanLoad; now: PlanOnScreen } | null => {
    const s = store.get();
    return s.review ? { load: joinPlan(file, planReviewOf(s.review), store.fundList()), now: { rows: s.scenario.plan.rows.length, profile: profileNameOf(s.ipsProfile), tax: s.tax } } : null;
  };
  const take = ({ load, now }: { load: PlanLoad; now: PlanOnScreen }) => {
    store.loadPlan(load);
    setUi(NO_UI); // an open form, a picker and refused texts belong to the plan before
    setView(() => NO_PLAN_VIEW);
    sayOfFile(planLoadedSaid(load, now));
  };
  const offer = (text: string) => {
    const file = readPlanFile(text);
    if ('refused' in file) return sayOfFile(planNotLoaded(file.refused));
    const on = joined(file);
    if (!on) return;
    if (on.load.rows.length === 0) return sayOfFile(planNotLoaded(PF.none, on.load.left));
    if (!planFileAsks(on.load, on.now)) return take(on);
    focusNext.current = 'ws-file-ask';
    sayOfFile({ ...NO_PLAN_FILE, file });
  };
  const fileFns: PlanFileFns = {
    onSavePlan: () => {
      const name = store.savePlan();
      if (name !== null) sayOfFile(planSavedSaid(name, store.get().scenario.plan.rows.length, store.get().tax));
    },
    onPlanFile: (input) => {
      const picked = input.files?.[0];
      input.value = '';
      if (!picked) return;
      if (picked.size > PLAN_FILE_MAX_BYTES) return sayOfFile(planNotLoaded(PF.noPlan));
      picked.text().then(offer).catch(() => sayOfFile(planNotLoaded(PF.unread)));
    },
    onReplacePlan: () => {
      const on = bar.file ? joined(bar.file) : null;
      focusNext.current = 'ws-load-plan';
      if (on) take(on);
    },
    onKeepPlan: () => {
      focusNext.current = 'ws-load-plan';
      sayOfFile(NO_PLAN_FILE);
    },
  };
  const asked = bar.file ? joined(bar.file) : null;
  const fileVM: PlanFileVM = {
    canSave: state.scenario.plan.rows.length > 0, ask: asked && planFileQuestion(asked.load, asked.now), said: bar.said, bad: bar.bad, lines: asked ? asked.load.left : bar.lines,
  };
  const after = state.review && state.scenario.plan.rows.length > 0
    ? afterPlanScreenVM(state.afterPlan ?? null, state.review, { mfAsOn: mfMonitorAsOn(state.monitors), ...planOverlapChoice(state.scopeKey, state.overlap) })
    : null;
  // CR-0066: the tax of the plan as it stands: the store's own reading, the one the deck and the workbook print; worked once a plan
  // (planTaxOfReview keeps the last result), read at each draw
  const planTax = state.scenario.plan.rows.length > 0 ? planTaxOfState(state) : null;
  const tax = planTax ? <PlanTaxBlock vm={planTax} choice={state.tax} onChoice={(choice) => store.dispatch({ type: 'tax-choice', choice })} open={taxOpen} onOpen={setTaxOpen} ways={planTwoWays(planTax, planStagesOfState(state))} /> : null;
  // CR-0071: what the plan breaks, on the store's own reading, in both modes: the analyst sees it before he exports
  const broken = state.scenario.plan.rows.length > 0 ? planBreaksOfState(state) : null;
  return <Worksheet vm={vm} ui={ui.linked && ui.linked.serial !== state.reviewSerial ? { ...ui, linked: null } : ui} fns={fns} after={after} ai={<S6AiAnalyst store={store} state={state} />} file={<PlanFileBar vm={fileVM} fns={fileFns} />} view={view} tax={tax} breaks={broken ? <PlanBreaksBlock x={broken} /> : null} />;
}
