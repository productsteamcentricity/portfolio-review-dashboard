// Section 6, the worksheet's plan table for HELD funds (W-138; the live columns, index.html :10129-10134, after the row
// number, TC-18 B6): Client (a select for a fund several clients hold), Instrument Name, Category, Product Class, Asset Class,
// Amount and % Allocation (Exit the whole value, read only, 100.00; Partial Rebalance and Top-Up two LINKED inputs, the typed
// one the plan's quantity, the other shown from it, "of <base>" under the amount; Retain no input), Actionables (the action
// select, D95 A and D99, with "Remove this row"), Rationale (free text, "Add rationale"). Each refused row has its engine
// reason beside it, "Row <n>: <reason>.", tied to the row's inputs by aria-describedby. Every control is a native one with a
// label; a text field commits on the native change event (one audit entry per committed change). Hookless.
// W-139 (part 2): under an Exit or Partial Rebalance row, its proposed funds (the live columns "Proposed Funds", "Category",
// "Product Class", "Asset Class", "Amount / %", :10132-10134) with "Existing" (:10191), "Remove" naming the fund, the linked
// amount and share ("% of the amount released from this row", :10194, a visible label), "+ fund" (:10197) opening the fund
// picker, and "Unallocated <x> <unit>" (:10231); a New Addition row named by its fund, its client chosen from the review's
// clients, an amount only and the dash in "% Allocation" (:10174). With proposed funds on a row, Retain and Top-Up are
// disabled in its action select (TC-18 C6: the model holds no proposed fund there). The Moderator's decisions under the
// owner's delegation of 10 Dec 2026 (he can overturn them): D120, D116, SET 33, TC-18, SET 32.

import type { AddForm } from './worksheet-boxes.tsx';
import type { DestVM, HeldAction, KeptRowVM, PickContext, RowVM } from '../../views/worksheet-vm.ts';
import type { FundListEntry } from '../../views/worksheet-fund-list.ts';
import type { DisplayUnit } from '../../model/review.ts';
import { cellLabel, COLUMNS, DEST_COLUMNS, destAmountLabel, HELD_ACTIONS, pickerVM, WS } from '../../views/worksheet-vm.ts';
import { MISSING_MARKER } from '../../config/formats.ts';
import { FundPicker, type PickerFns, type PickerUi } from './worksheet-fund-picker.tsx';
// W-192: the sort by a heading and the filter by an action box, screen state only (views/plan-view.ts)
import type { ScenarioAction } from '../../model/scenario.ts';
import {
  ariaSortOf, filterChipText, filterEmptyText, NO_PLAN_VIEW, planRowsShown, SORT_KEY_OF, type PlanSortKey, type PlanView,
} from '../../views/plan-view.ts';

/** The section's own state the hookless parts read: the open "+ Add fund" form, its picked fund, and each field's message
 * with the text that was refused (the stored value is kept). */
export type WsUi = {
  open: HeldAction | null; fundKey: string | null; errors: Readonly<Record<string, { text: string; message: string }>>;
  /** W-139: the open fund picker ('new' for the New Addition box, else the row id of "+ fund"), or none. */
  picker?: PickerUi | null;
};
/** W-139: what the picker and the proposed funds need from the view-model. */
export type WsPick = { list: readonly FundListEntry[] | null; ctx: PickContext; unit: DisplayUnit; clients: { value: string; label: string }[] };
export type WsFns = PickerFns & {
  onPickOpen: (target: string) => void;
  onDestAmount: (rowId: string, j: number, text: string) => void;
  onDestPct: (rowId: string, j: number, text: string) => void;
  onDestRemove: (rowId: string, j: number) => void;
  onOpen: (a: HeldAction) => void;
  onCancel: () => void;
  onFund: (key: string) => void;
  onAdd: (a: HeldAction, form: AddForm) => void;
  onAction: (rowId: string, to: HeldAction) => void;
  onClient: (rowId: string, choice: string) => void;
  onAmount: (rowId: string, text: string) => void;
  onPct: (rowId: string, text: string) => void;
  onRationale: (rowId: string, text: string) => void;
  onRemove: (rowId: string) => void;
  onCash: (on: boolean) => void;
  /** W-192: a click on a sortable heading, on an action box's heading, and on the filter's chip. */
  onSort: (key: PlanSortKey) => void;
  onFilter: (action: ScenarioAction) => void;
  onClearFilter: () => void;
};

export function FieldMessage({ id, message }: { id: string; message: string | null }) {
  return message === null ? null : <p class="field-error" id={id}>{message}</p>;
}

const ids = (...xs: (string | null | false | undefined)[]): string | undefined => {
  const s = xs.filter((x): x is string => typeof x === 'string' && x !== '').join(' ');
  return s === '' ? undefined : s;
};

function DestRows({ r, base, refusalId, ui, fns, pick }: { r: RowVM; base: string; refusalId: string | null; ui: WsUi; fns: WsFns; pick: WsPick }) {
  const dests = r.dests ?? [];
  const open = ui.picker && ui.picker.target === r.rowId ? ui.picker : null;
  return (
    <tr class="ws-dest-row">
      <td colSpan={COLUMNS.length + 1}>
        {dests.length > 0
          ? (
            <table class="data ws-dests" id={`${base}-dests`}>
              <thead><tr>{DEST_COLUMNS.map((c) => <th key={c} scope="col" class={c === 'Amount / %' ? 'num' : undefined}>{c}</th>)}</tr></thead>
              <tbody>{dests.map((d) => <DestRow key={d.j} r={r} d={d} rowBase={base} base={`${base}-d${d.j}`} refusalId={refusalId} ui={ui} fns={fns} unit={pick.unit} />)}</tbody>
            </table>
          )
          : null}
        <button type="button" class="btn btn-small" id={`${base}-add-dest`} aria-expanded={open ? 'true' : 'false'} aria-describedby={ids(`${base}-n`, `${base}-name`)}
          onClick={() => fns.onPickOpen(r.rowId)}>{WS.addDest}</button>
        {open ? <FundPicker vm={pickerVM(pick.list, open.query, pick.ctx)} ui={open} clients={null} fns={fns} /> : null}
        {r.unallocated !== null ? <p class="ws-of" id={`${base}-unallocated`}>{r.unallocated}</p> : null}
      </td>
    </tr>
  );
}

function DestRow({ r, d, rowBase, base, refusalId, ui, fns, unit }: { r: RowVM; d: DestVM; rowBase: string; base: string; refusalId: string | null; ui: WsUi; fns: WsFns; unit: DisplayUnit }) {
  // V-145a F2 (D127 (4)): the inputs and "Remove" name their row too (its number and fund), so two rows with the same
  // proposed fund are told apart by a screen reader
  const row = `${rowBase}-n ${rowBase}-name`;
  const amountErr = ui.errors[`${base}-amount`];
  const pctErr = ui.errors[`${base}-pct`];
  return (
    <tr id={base}>
      <td>
        <span id={`${base}-name`}>{d.name}</span>
        {d.existing ? <> <span class="ws-badge" id={`${base}-existing`}>{WS.existing}</span></> : null}
        {d.heldBy !== null ? <p class="ws-of" id={`${base}-held`}>{d.heldBy}</p> : null}
        {d.note !== null ? <p class="ws-of" id={`${base}-note`}>{d.note}</p> : null}
        <button type="button" class="btn btn-small ws-remove" id={`${base}-remove`} aria-describedby={row} onClick={() => fns.onDestRemove(r.rowId, d.j)}>
          {WS.destRemove}<span class="sr-only"> {d.name}</span>
        </button>
      </td>
      <td>{d.category}</td>
      <td>{d.product}</td>
      <td>{d.asset}</td>
      <td class="num">
        <div class="field">
          <label for={`${base}-amount`}>{destAmountLabel(unit)}</label>
          <input type="text" inputMode="decimal" class="ws-num" id={`${base}-amount`} value={amountErr?.text ?? d.cell.amount}
            aria-invalid={amountErr ? 'true' : undefined} aria-describedby={ids(`${base}-name`, row, amountErr && `${base}-amount-msg`, refusalId)}
            onChange={(ev) => fns.onDestAmount(r.rowId, d.j, (ev.currentTarget as HTMLInputElement).value)} />
          <FieldMessage id={`${base}-amount-msg`} message={amountErr?.message ?? null} />
        </div>
        <div class="field">
          <label for={`${base}-pct`}>{WS.destShare}</label>
          <input type="text" inputMode="decimal" class="ws-num" id={`${base}-pct`} value={pctErr?.text ?? d.cell.pct}
            aria-invalid={pctErr ? 'true' : undefined} aria-describedby={ids(`${base}-name`, row, pctErr && `${base}-pct-msg`, refusalId)}
            onChange={(ev) => fns.onDestPct(r.rowId, d.j, (ev.currentTarget as HTMLInputElement).value)} />
          <FieldMessage id={`${base}-pct-msg`} message={pctErr?.message ?? null} />
        </div>
      </td>
    </tr>
  );
}

function PlanRow({ r, ui, fns, pick }: { r: RowVM; ui: WsUi; fns: WsFns; pick: WsPick }) {
  const base = `ws-row-${r.key}`;
  const refusalId = r.refusal !== null ? `${base}-refusal` : null;
  const amountErr = ui.errors[`${base}-amount`];
  const pctErr = ui.errors[`${base}-pct`];
  const held = r.action !== 'New Addition';
  const withDests = (r.dests ?? []).length > 0;
  return (
    <>
      <tr class={r.refusal !== null ? 'ws-refused' : undefined} data-key={base}>
        <td class="num" id={`${base}-n`}>{r.n}</td>
        <td>
          {r.clientSelect
            ? (
              <>
                <label class="sr-only" for={`${base}-client`}>{cellLabel('Client', r.n, r.name)}</label>
                <select id={`${base}-client`} value={r.clientSelect.value} aria-describedby={ids(refusalId)}
                  onChange={(ev) => fns.onClient(r.rowId, (ev.currentTarget as HTMLSelectElement).value)}>
                  {r.clientSelect.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </>
            )
            : r.clientText}
        </td>
        <td>
          <span id={`${base}-name`}>{r.name}</span>
          {r.note !== null ? <p class="ws-of" id={`${base}-note`}>{r.note}</p> : null}
        </td>
        <td>{r.category}</td>
        <td>{r.product}</td>
        <td>{r.asset}</td>
        <td class="num">
          {r.amount.kind === 'exit' ? <span id={`${base}-amount`}>{r.amount.text}</span> : null}
          {r.amount.kind === 'qty' || r.amount.kind === 'add'
            ? (
              <>
                <label class="sr-only" for={`${base}-amount`}>{cellLabel('Amount', r.n, r.name)}</label>
                <input type="text" inputMode="decimal" class="ws-num" id={`${base}-amount`} value={amountErr?.text ?? r.amount.amount}
                  aria-invalid={amountErr ? 'true' : undefined} aria-describedby={ids(r.ofText !== null && `${base}-of`, amountErr && `${base}-amount-msg`, refusalId)}
                  onChange={(ev) => fns.onAmount(r.rowId, (ev.currentTarget as HTMLInputElement).value)} />
                <FieldMessage id={`${base}-amount-msg`} message={amountErr?.message ?? null} />
              </>
            )
            : null}
          {r.amount.kind !== 'exit' && r.ofText !== null ? <p class="ws-of" id={`${base}-of`}>{r.ofText}</p> : null}
        </td>
        <td class="num">
          {r.amount.kind === 'exit' ? <span id={`${base}-pct`}>{r.amount.pct}</span> : null}
          {r.amount.kind === 'add' ? <span id={`${base}-pct`}>{MISSING_MARKER}</span> : null}
          {r.amount.kind === 'qty'
            ? (
              <>
                <label class="sr-only" for={`${base}-pct`}>{cellLabel('% Allocation', r.n, r.name)}</label>
                <input type="text" inputMode="decimal" class="ws-num" id={`${base}-pct`} value={pctErr?.text ?? r.amount.pct}
                  aria-invalid={pctErr ? 'true' : undefined} aria-describedby={ids(pctErr && `${base}-pct-msg`, refusalId)}
                  onChange={(ev) => fns.onPct(r.rowId, (ev.currentTarget as HTMLInputElement).value)} />
                <FieldMessage id={`${base}-pct-msg`} message={pctErr?.message ?? null} />
              </>
            )
            : null}
        </td>
        <td>
          {held
            ? (
              <>
                <label class="sr-only" for={`${base}-action`}>{cellLabel('Actionables', r.n, r.name)}</label>
                <select id={`${base}-action`} value={r.action} aria-describedby={ids(withDests && `${base}-hint`, refusalId)}
                  onChange={(ev) => fns.onAction(r.rowId, (ev.currentTarget as HTMLSelectElement).value as HeldAction)}>
                  {HELD_ACTIONS.map((a) => <option key={a} value={a} disabled={withDests && (a === 'Retain' || a === 'Top-Up') ? true : undefined}>{a}</option>)}
                </select>
                {/* D125 (3): why Retain and Top-Up are disabled, visible and tied to the select */}
                {withDests ? <p class="field-help" id={`${base}-hint`}>{WS.removeDestsFirst}</p> : null}
              </>
            )
            : r.action}
          <button type="button" class="btn btn-small ws-remove" id={`${base}-remove`} aria-describedby={ids(`${base}-n`, `${base}-name`)}
            onClick={() => fns.onRemove(r.rowId)}>{WS.remove}</button>
        </td>
        <td>
          <label class="sr-only" for={`${base}-rationale`}>{cellLabel('Rationale', r.n, r.name)}</label>
          <textarea id={`${base}-rationale`} class="ws-rationale" rows={3} placeholder={WS.rationalePlaceholder} value={r.rationale}
            aria-describedby={ids(refusalId)} onChange={(ev) => fns.onRationale(r.rowId, (ev.currentTarget as HTMLTextAreaElement).value)} />
        </td>
      </tr>
      {r.refusal !== null
        ? (
          <tr class="ws-refusal-row">
            <td colSpan={COLUMNS.length + 1}><p class="field-error" id={refusalId!}>{r.refusal}</p></td>
          </tr>
        )
        : null}
      {r.dests !== null ? <DestRows r={r} base={base} refusalId={refusalId} ui={ui} fns={fns} pick={pick} /> : null}
    </>
  );
}

const Head = ({ columns }: { columns: readonly string[] }) => (
  <thead><tr>{columns.map((c) => <th key={c} scope="col" class={c === WS.rowHeading || c === 'Amount' || c === '% Allocation' ? 'num' : undefined}>{c}</th>)}</tr></thead>
);

/** W-192: the plan table's headings, each a button that sorts (live rbSortTh); aria-sort on the sorted one. The arrow is
 * drawn by the stylesheet from the class, so the heading's text stays the column's name. */
function SortHead({ view, fns }: { view: PlanView; fns: WsFns }) {
  return (
    <thead>
      <tr>
        <th scope="col" class="num">{WS.rowHeading}</th>
        {COLUMNS.map((c) => {
          const key = SORT_KEY_OF[c];
          const sort = ariaSortOf(view.sort, key);
          const num = c === 'Amount' || c === '% Allocation';
          return (
            <th key={c} scope="col" class={num ? 'num' : undefined} aria-sort={sort}>
              <button type="button" class={`ws-sort ws-sort-${sort === 'ascending' ? 'up' : sort === 'descending' ? 'down' : 'none'}`} id={`ws-sort-${key}`}
                onClick={() => fns.onSort(key)}>{c}</button>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

export function WorksheetPlanTable({ rows, ui, fns, pick, view = NO_PLAN_VIEW }: { rows: readonly RowVM[]; ui: WsUi; fns: WsFns; pick: WsPick; view?: PlanView }) {
  if (rows.length === 0) return <p class="ws-empty" id="ws-no-rows">{WS.noRows}</p>;
  const shown = planRowsShown(rows, view);
  return (
    <>
      {view.filter !== null
        ? <p class="ws-filter"><button type="button" class="ws-chip" id="ws-filter-clear" onClick={() => fns.onClearFilter()}>{filterChipText(view.filter)}</button></p>
        : null}
      <div class="table-scroll">
        <table class="data ws-plan" id="ws-plan" aria-labelledby="group-rebalancing-heading">
          <SortHead view={view} fns={fns} />
          <tbody>
            {shown.map((r) => <PlanRow key={r.rowId} r={r} ui={ui} fns={fns} pick={pick} />)}
            {shown.length === 0 && view.filter !== null
              ? <tr><td colSpan={COLUMNS.length + 1} class="ws-of" id="ws-filter-empty">{filterEmptyText(view.filter)}</td></tr>
              : null}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The plan kept without a review (K1, K2): its rows named, without figures and without controls. */
export function KeptPlanTable({ rows }: { rows: readonly KeptRowVM[] }) {
  const columns = [WS.rowHeading, 'Client', 'Instrument Name', 'Category', 'Product Class', 'Asset Class', 'Actionables', 'Rationale'];
  return (
    <div class="table-scroll">
      <table class="data ws-plan" id="ws-kept-plan" aria-labelledby="group-rebalancing-heading">
        <Head columns={columns} />
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-key={`ws-kept-${r.key}`}>
              <td class="num">{r.n}</td><td>{r.clientText}</td><td>{r.name}</td><td>{r.category}</td><td>{r.product}</td>
              <td>{r.asset}</td><td>{r.action}</td><td>{r.rationale}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
