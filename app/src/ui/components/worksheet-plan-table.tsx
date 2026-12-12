// Section 6, the worksheet's plan table for HELD funds (W-138; the live columns, index.html :10129-10134, after the row
// number, TC-18 B6): Client (a select for a fund several clients hold), Instrument Name, Category, Product Class, Asset Class,
// Amount and % Allocation (Exit the whole value, read only, 100.00; Partial Rebalance and Top-Up two LINKED inputs, the typed
// one the plan's quantity, the other shown from it, "of <base>" under the amount; Retain no input), Actionables (the action
// select, D95 A and D99, with "Remove this row"), Rationale (free text, "Add rationale"). Each refused row has its engine
// reason beside it, "Row <n>: <reason>.", tied to the row's inputs by aria-describedby. Every control is a native one with a
// label; a text field commits on the native change event (one audit entry per committed change). Hookless.

import type { AddForm } from './worksheet-boxes.tsx';
import type { HeldAction, KeptRowVM, RowVM } from '../../views/worksheet-vm.ts';
import { cellLabel, COLUMNS, HELD_ACTIONS, WS } from '../../views/worksheet-vm.ts';

/** The section's own state the hookless parts read: the open "+ Add fund" form, its picked fund, and each field's message
 * with the text that was refused (the stored value is kept). */
export type WsUi = { open: HeldAction | null; fundKey: string | null; errors: Readonly<Record<string, { text: string; message: string }>> };
export type WsFns = {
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
};

export function FieldMessage({ id, message }: { id: string; message: string | null }) {
  return message === null ? null : <p class="field-error" id={id}>{message}</p>;
}

const ids = (...xs: (string | null | false | undefined)[]): string | undefined => {
  const s = xs.filter((x): x is string => typeof x === 'string' && x !== '').join(' ');
  return s === '' ? undefined : s;
};

function PlanRow({ r, ui, fns }: { r: RowVM; ui: WsUi; fns: WsFns }) {
  const base = `ws-row-${r.key}`;
  const refusalId = r.refusal !== null ? `${base}-refusal` : null;
  const amountErr = ui.errors[`${base}-amount`];
  const pctErr = ui.errors[`${base}-pct`];
  const held = r.action !== 'New Addition';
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
        <td id={`${base}-name`}>{r.name}</td>
        <td>{r.category}</td>
        <td>{r.product}</td>
        <td>{r.asset}</td>
        <td class="num">
          {r.amount.kind === 'exit' ? <span id={`${base}-amount`}>{r.amount.text}</span> : null}
          {r.amount.kind === 'qty'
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
                <select id={`${base}-action`} value={r.action} aria-describedby={ids(refusalId)}
                  onChange={(ev) => fns.onAction(r.rowId, (ev.currentTarget as HTMLSelectElement).value as HeldAction)}>
                  {HELD_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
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
    </>
  );
}

const Head = ({ columns }: { columns: readonly string[] }) => (
  <thead><tr>{columns.map((c) => <th key={c} scope="col" class={c === WS.rowHeading || c === 'Amount' || c === '% Allocation' ? 'num' : undefined}>{c}</th>)}</tr></thead>
);

export function WorksheetPlanTable({ rows, ui, fns }: { rows: readonly RowVM[]; ui: WsUi; fns: WsFns }) {
  if (rows.length === 0) return <p class="ws-empty" id="ws-no-rows">{WS.noRows}</p>;
  return (
    <div class="table-scroll">
      <table class="data ws-plan" id="ws-plan" aria-labelledby="group-rebalancing-heading">
        <Head columns={[WS.rowHeading, ...COLUMNS]} />
        <tbody>{rows.map((r) => <PlanRow key={r.rowId} r={r} ui={ui} fns={fns} />)}</tbody>
      </table>
    </div>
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
