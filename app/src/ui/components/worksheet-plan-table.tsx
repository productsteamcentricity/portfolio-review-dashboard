// Section 6, the worksheet's plan table for HELD funds (W-138; the live columns, index.html :10129-10134, after the row
// number, TC-18 B6): Client (a select for a fund several clients hold), Instrument Name, Category, Product Class, Asset Class,
// Amount and % Allocation (Exit the whole value, read only, 100.00; Partial Rebalance and Top-Up two LINKED boxes, the typed
// one the plan's quantity, the other shown from it, "of <base>" under the amount; Retain no input), Actionables (the action
// select, D95 A and D99, with "Remove this row"), Rationale (free text, "Add rationale"). Each refused row has its engine
// reason beside it, "Row <n>: <reason>.", tied to the row's inputs by aria-describedby. Every control is a native one with a
// label; a text field commits on the native change event (one audit entry per committed change). Hookless.
// W-139 (part 2): under an Exit or Partial Rebalance row, its proposed funds (the live columns "Proposed Funds", "Category",
// "Product Class", "Asset Class", "Amount / %", :10132-10134) with "Existing" (:10191), "Remove" naming the fund, the linked
// amount and share (side by side, each with its visible label), "+ fund" (:10197) opening the fund picker, and "Unallocated
// <x> <unit>" (:10231); a New Addition row named by its fund, its client chosen from the review's clients. With proposed
// funds on a row, Retain and Top-Up are disabled in its action select (TC-18 C6: the model holds no proposed fund there).
// The Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them): D120, D116, SET 33, TC-18,
// SET 32.
// W-276 (CR-0053; the owner, 28 Dec 2026): that place under the row is headed "Reinvest in" with the money released, says "Not
// allocated" and offers "Choose fund" while no fund is chosen, then "+ Add another fund"; each fund can take what is left in one
// click; and a separate Top-Up or New Addition of the same client offers to be linked to an exit without a fund.
// CR-0070 (the owner, 30 Dec 2026: "I can either enter percentage or amount"): every quantity, a New Addition's too, has both
// boxes; the one not typed in shows at once what the typed one comes to (fillBox), and each percent box says what it is of (D467).
// D481: the box that counts is drawn as a box, the one worked out from it lighter with "=" before its figure (PairBox).
// The units an amount is worked in stand under it, read only: they leave while another figure is typed and come back worked from it.

import type { AddForm } from './worksheet-boxes.tsx';
import type { BoxField, DestVM, HeldAction, KeptRowVM, LinkedBoxes, PickContext, RowVM } from '../../views/worksheet-vm.ts';
import type { FundEntry } from '../../views/worksheet-vm.ts';
import type { FundListEntry } from '../../views/worksheet-fund-list.ts';
import type { DisplayUnit } from '../../model/review.ts';
import { cellLabel, COLUMNS, commitField, DEST_COLUMNS, destAmountLabel, HELD_ACTIONS, heldPicks, otherBox, pickerVM, WS } from '../../views/worksheet-vm.ts';
import { WHEN_LABEL, WHEN_OPTIONS } from '../../views/worksheet-vm.ts'; // CR-0070
import { FundPicker, type PickerFns, type PickerUi } from './worksheet-fund-picker.tsx';
// W-192: the sort by a heading and the filter by an action box, screen state only (views/plan-view.ts)
import type { ScenarioAction, ScenarioPlan } from '../../model/scenario.ts';
import {
  ariaSortOf, filterChipText, filterEmptyText, NO_PLAN_VIEW, planRowsShown, SORT_KEY_OF, type PlanSortKey, type PlanView,
} from '../../views/plan-view.ts';

/** The section's own state the hookless parts read: the open "+ Add fund" form, its picked fund, and each field's message
 * with the text that was refused (the stored value is kept). */
export type WsUi = {
  open: HeldAction | null; fundKey: string | null; errors: Readonly<Record<string, { text: string; message: string }>>;
  /** CR-0070: the box of the "+ Add fund" form typed in last, which is the one that counts; none before anything is typed. */
  typed?: BoxField | null;
  /** W-139: the open fund picker ('new' for the New Addition box, else the row id of "+ fund"), or none. */
  picker?: PickerUi | null;
  /** W-276: what a link did to the amount, under the exit it linked to, until that row changes (`serial`: the review it belongs to). */
  linked?: { serial: number; rowId: string; text: string } | null;
};
/** W-139: what the picker and the proposed funds need from the view-model. */
export type WsPick = { list: readonly FundListEntry[] | null; ctx: PickContext; unit: DisplayUnit; clients: { value: string; label: string }[]; /** W-276: the held funds and the plan, for the funds offered first under a redeemed row. */ entries: readonly FundEntry[]; plan: ScenarioPlan };
export type WsFns = PickerFns & {
  onPickOpen: (target: string) => void;
  onDestAmount: (rowId: string, j: number, text: string) => void;
  onDestPct: (rowId: string, j: number, text: string) => void;
  onDestRemove: (rowId: string, j: number) => void;
  /** W-276: proposed fund `j` takes the row's money that has no fund yet, or gives up what the units do not bring (D487); a separate row
   * becomes the exit's proposed fund. */
  onDestRest: (rowId: string, j: number) => void;
  onLink: (rowId: string, exitRowId: string) => void;
  onOpen: (a: HeldAction) => void;
  onCancel: () => void;
  onFund: (key: string) => void;
  /** CR-0070: a box of the "+ Add fund" form typed in. */
  onTyped: (field: BoxField) => void;
  onAdd: (a: HeldAction, form: AddForm) => void;
  onAction: (rowId: string, to: HeldAction) => void;
  /** CR-0070: a sale's "When to sell". */
  onWhen: (rowId: string, value: string) => void;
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

/** CR-0070: the other box of a pair, `id`, takes its text while this one is typed in. Written into the box, not into the section's
 * state: the plan changes when the typed box is left (one audit entry a change), so a keystroke draws nothing again, however
 * long the table is; the next drawing writes the plan's own figure into the box. */
export function fillBox(typedIn: HTMLInputElement, id: string, text: string): void {
  const other = typedIn.ownerDocument.getElementById(id);
  if (other) (other as HTMLInputElement).value = text;
}

/** The two boxes of one quantity, `<id>-amount` and `<id>-pct`, as the plan has them: `base` is what the percent is of, `units` those of the
 * amount, `errors` the section's refused texts, `refusalId` the row's refusal. */
type Pair = { id: string; boxes: LinkedBoxes; base: number | null; unit: DisplayUnit; units: string | null; errors: WsUi['errors']; refusalId: string | null };
/** D481: the boxes typed in since they were last left. */
const typedBoxes = new WeakSet<HTMLInputElement>();

/** A key typed in one box of a pair: it is the one that counts, the other shows what it comes to, and the units, those of the plan, leave.
 * Text that is no number leaves the pair as the plan has it. Written into the boxes (fillBox): no drawing before the box is left. */
function typedIn(ev: Event, p: Pair, field: BoxField): void {
  const t = ev.currentTarget as HTMLInputElement, doc = t.ownerDocument, id = `${p.id}-${field === 'amount' ? 'pct' : 'amount'}`;
  const c = commitField({ kind: 'qty', ...p.boxes }, field, t.value, p.unit), counts = c.kind === 'change' ? field : p.boxes.basis;
  typedBoxes.add(t);
  const pair = t.closest<HTMLElement>('[data-counts]');
  if (pair && pair.dataset['counts'] !== counts) pair.dataset['counts'] = counts;
  // a refused text of the other box goes when it is written over, its message with it, and stands again while this box holds no number
  const refused = p.errors[id], stands = refused !== undefined && c.kind === 'error';
  fillBox(t, id, stands ? refused.text : otherBox(p.boxes, p.base, field, t.value, p.unit));
  if (refused) {
    const msg = doc.getElementById(`${id}-msg`);
    if (msg) msg.hidden = !stands;
    if (stands) doc.getElementById(id)?.setAttribute('aria-invalid', 'true');
    else doc.getElementById(id)?.removeAttribute('aria-invalid');
  }
  if (p.units !== null) fillBox(t, `${p.id}-units`, c.kind === 'change' ? '' : p.units);
}

/** A box left: typed in, it is committed, also where its text is the one it showed (the browser then tells of no change); passed through, nothing. */
function leftBox(ev: Event, commit: (text: string) => void): void {
  const t = ev.currentTarget as HTMLInputElement;
  if (typedBoxes.delete(t)) commit(t.value);
}

/** The two words the boxes' descriptions point at, once for the section (D481), and the id of the one for a box. */
export const BoxWords = () => <div hidden><span id="ws-typed">{WS.typed}</span><span id="ws-worked">{WS.workedOut}</span></div>;
export const boxWord = (counts: boolean): string => (counts ? 'ws-typed' : 'ws-worked');

/** One box of a pair (D481): the one that counts as any box; the other, worked out from it, lighter with "=" before its figure (shell.css);
 * each says which it is to a screen reader. `describedBy`: what else describes it. */
function PairBox({ p, field, describedBy, onText }: { p: Pair; field: BoxField; describedBy: readonly (string | null | false)[]; onText: (text: string) => void }) {
  const id = `${p.id}-${field}`, err = p.errors[id];
  return (
    <>
      <span class={`ws-in ws-in-${field}`}>
        <input type="text" inputMode="decimal" class="ws-num" id={id} value={err?.text ?? p.boxes[field]}
          aria-invalid={err ? 'true' : undefined} aria-describedby={ids(boxWord(p.boxes.basis === field), ...describedBy, err && `${id}-msg`, p.refusalId)}
          onInput={(ev) => typedIn(ev, p, field)} onChange={(ev) => onText((ev.currentTarget as HTMLInputElement).value)} onBlur={(ev) => leftBox(ev, onText)} />
      </span>
      <FieldMessage id={`${id}-msg`} message={err?.message ?? null} />
    </>
  );
}

/** The units under an amount: an <output>, whose value is written at every drawing; silent, as the box's own text is read. */
function Units({ id, units }: { id: string; units: string | null }) {
  return units === null ? null : <output class="ws-units" id={`${id}-units`} for={`${id}-amount ${id}-pct`} aria-live="off" {...{ value: units }} />;
}

export const ids = (...xs: (string | null | false | undefined)[]): string | undefined => {
  const s = xs.filter((x): x is string => typeof x === 'string' && x !== '').join(' ');
  return s === '' ? undefined : s;
};

/** The picker under a redeemed row: the funds its clients hold first, then the fund list (W-276). */
function DestPicker({ rowId, ui, fns, pick }: { rowId: string; ui: PickerUi; fns: WsFns; pick: WsPick }) {
  const row = pick.plan.rows.find((r) => r.id === rowId);
  const byId = new Map(pick.ctx.holdings.map((h) => [h.id, h] as const));
  const held = row ? heldPicks(row, pick.plan, pick.entries, byId, pick.unit) : [];
  const many = row !== undefined && row.action !== 'New Addition' && new Set(row.holdingIds.map((id) => byId.get(id)?.clientId)).size > 1;
  return <FundPicker vm={pickerVM(pick.list, ui.query, pick.ctx, null, held)} ui={ui} clients={null} fns={fns} heldTitle={many ? WS.pickHeldMany : WS.pickHeld} />;
}

function DestRows({ r, base, refusalId, ui, fns, pick }: { r: RowVM; base: string; refusalId: string | null; ui: WsUi; fns: WsFns; pick: WsPick }) {
  const dests = r.dests ?? [];
  const open = ui.picker && ui.picker.target === r.rowId ? ui.picker : null;
  return (
    <tr class="ws-dest-row">
      <td colSpan={COLUMNS.length + 1}>
        <div class="ws-reinvest" id={`${base}-reinvest`} role="group" aria-labelledby={`${base}-reinvest-head`} aria-describedby={ids(`${base}-n`, `${base}-name`)}>
        <p class="ws-reinvest-line">
          <strong id={`${base}-reinvest-head`}>{WS.reinvest}</strong>
          {r.reinvest?.released ? <> <span class="ws-reinvest-released" id={`${base}-released`}>{r.reinvest.released}</span></> : null}
          {r.reinvest?.empty ? <> <span class="ws-reinvest-empty" id={`${base}-empty`}>{r.reinvest.empty}</span></> : null}
        </p>
        {dests.length > 0
          ? (
            <table class="data ws-dests" id={`${base}-dests`}>
              <thead><tr>{DEST_COLUMNS.map((c) => <th key={c} scope="col" class={c === 'Amount / %' ? 'num' : undefined}>{c}</th>)}</tr></thead>
              <tbody>{dests.map((d) => <DestRow key={d.j} r={r} d={d} rowBase={base} base={`${base}-d${d.j}`} refusalId={refusalId} ui={ui} fns={fns} unit={pick.unit} />)}</tbody>
            </table>
          )
          : null}
        {dests.length > 0 && ui.linked?.rowId === r.rowId ? <p class="ws-of" id={`${base}-linked`}>{ui.linked.text}</p> : null}
        <button type="button" class={dests.length === 0 ? 'btn btn-primary' : 'btn btn-small'} id={`${base}-add-dest`} aria-expanded={open ? 'true' : 'false'}
          aria-describedby={ids(`${base}-reinvest-head`, r.reinvest?.empty && `${base}-empty`, `${base}-n`, `${base}-name`)}
          onClick={() => fns.onPickOpen(r.rowId)}>{dests.length === 0 ? WS.chooseFund : WS.addDest}</button>
        {open ? <DestPicker rowId={r.rowId} ui={open} fns={fns} pick={pick} /> : null}
        {dests.length > 0 && r.unallocated !== null ? <p class="ws-unallocated" id={`${base}-unallocated`}>{r.unallocated}</p> : null}
        </div>
      </td>
    </tr>
  );
}

function DestRow({ r, d, rowBase, base, refusalId, ui, fns, unit }: { r: RowVM; d: DestVM; rowBase: string; base: string; refusalId: string | null; ui: WsUi; fns: WsFns; unit: DisplayUnit }) {
  // V-145a F2 (D127 (4)): the inputs and "Remove" name their row too (its number and fund), so two rows with the same
  // proposed fund are told apart by a screen reader
  const row = `${rowBase}-n ${rowBase}-name`;
  const pair: Pair = { id: base, boxes: d.cell, base: d.release, unit, units: d.units, errors: ui.errors, refusalId };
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
        <div class="ws-pair" data-counts={d.cell.basis}>
          <div class="field">
            <label for={`${base}-amount`}>{destAmountLabel(unit)}</label>
            <PairBox p={pair} field="amount" onText={(text) => fns.onDestAmount(r.rowId, d.j, text)}
              describedBy={[`${base}-name`, row, d.units !== null && `${base}-units`, d.j === 0 && ui.linked?.rowId === r.rowId && `${rowBase}-linked`]} />
            <Units id={base} units={d.units} />
          </div>
          <div class="field">
            <label for={`${base}-pct`}>{WS.destShare}</label>
            <PairBox p={pair} field="pct" onText={(text) => fns.onDestPct(r.rowId, d.j, text)} describedBy={[`${base}-name`, row]} />
          </div>
        </div>
        {r.reinvest?.rest && d.rest
          ? <button type="button" class="btn btn-small ws-rest" id={`${base}-rest`} aria-describedby={ids(`${base}-name`, row)} onClick={() => fns.onDestRest(r.rowId, d.j)}>{r.reinvest.rest}</button>
          : null}
      </td>
    </tr>
  );
}

/** W-276: beside a separate Top-Up or New Addition, the exits it can be funded from; nothing is linked without the click. */
function LinkRow({ r, base, fns }: { r: RowVM; base: string; fns: WsFns }) {
  return (
    <tr class="ws-link-row">
      <td colSpan={COLUMNS.length + 1}>
        {r.links.map((l, k) => (
          <p key={l.exitRowId} class="ws-link">
            <span id={`${base}-link${k}-q`}>{l.question}</span>{' '}
            <button type="button" class="btn btn-small ws-link-btn" id={`${base}-link${k}`} aria-describedby={`${base}-link${k}-q ${base}-n ${base}-name`}
              onClick={() => fns.onLink(r.rowId, l.exitRowId)}>{WS.link}</button>
          </p>
        ))}
      </td>
    </tr>
  );
}

function PlanRow({ r, ui, fns, pick }: { r: RowVM; ui: WsUi; fns: WsFns; pick: WsPick }) {
  const base = `ws-row-${r.key}`;
  const refusalId = r.refusal !== null ? `${base}-refusal` : null;
  const held = r.action !== 'New Addition';
  const withDests = (r.dests ?? []).length > 0;
  /** The two boxes of the row, or null (an Exit's figures are read only, a Retain has none). */
  const boxes = r.amount.kind === 'qty' || r.amount.kind === 'add' ? r.amount : null;
  const pctOf = r.pctOf;
  const pair: Pair | null = boxes && pctOf ? { id: base, boxes, base: pctOf.base, unit: pick.unit, units: r.units, errors: ui.errors, refusalId } : null;
  return (
    <>
      <tr class={r.refusal !== null ? 'ws-refused' : undefined} data-key={base} data-counts={boxes?.basis}>
        <td class="num" id={`${base}-n`}>{r.n}</td>
        <td>
          {r.clientSelect
            ? (
              <>
                <label class="sr-only" for={`${base}-client`}>{cellLabel('Client', r.n, r.name)}</label>
                <select id={`${base}-client`} class="ws-client" value={r.clientSelect.value} aria-describedby={ids(refusalId)}
                  onChange={(ev) => fns.onClient(r.rowId, (ev.currentTarget as HTMLSelectElement).value)}>
                  {r.clientSelect.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                {r.clientSelect.whole !== null ? <p class="ws-of" id={`${base}-client-name`}>{r.clientSelect.whole}</p> : null}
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
          {pair
            ? (
              <>
                <label class="sr-only" for={`${base}-amount`}>{cellLabel('Amount', r.n, r.name)}</label>
                <PairBox p={pair} field="amount" onText={(text) => fns.onAmount(r.rowId, text)} describedBy={[r.units !== null && `${base}-units`, r.ofText !== null && `${base}-of`]} />
              </>
            )
            : null}
          <Units id={base} units={r.units} />
          {r.amount.kind !== 'exit' && r.ofText !== null ? <p class="ws-of" id={`${base}-of`}>{r.ofText}</p> : null}
        </td>
        <td class="num">
          {r.amount.kind === 'exit' ? <span id={`${base}-pct`}>{r.amount.pct}</span> : null}
          {pair && pctOf
            ? (
              <>
                <PairBox p={pair} field="pct" onText={(text) => fns.onPct(r.rowId, text)} describedBy={[pctOf.text !== null && `${base}-pct-of`]} />
                <label class="ws-of ws-of-label" for={`${base}-pct`}>{pctOf.label}<span class="sr-only">{`, row ${r.n}, ${r.name}`}</span></label>
                {pctOf.text !== null ? <p class="ws-of" id={`${base}-pct-of`}>{pctOf.text}</p> : null}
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
          {r.when !== null
            ? (
              <p class="ws-when">
                <label for={`${base}-when`}>{WHEN_LABEL}<span class="sr-only">{`, row ${r.n}, ${r.name}`}</span></label>
                <select id={`${base}-when`} value={r.when} onChange={(ev) => fns.onWhen(r.rowId, (ev.currentTarget as HTMLSelectElement).value)}>
                  {WHEN_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </p>
            )
            : null}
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
      {r.links.length > 0 ? <LinkRow r={r} base={base} fns={fns} /> : null}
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
