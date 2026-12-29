// Section 6, the worksheet's five action boxes (W-138; the live page's boxes, index.html :10090-10104): each action's word,
// "<n> instrument(s)", its amount and "<x>% of portfolio"; the four held actions carry "+ Add fund", which opens a native form
// inside the box (a fund per entry, grouped as the live picker groups them; a client choice for a fund several clients hold;
// for Partial Rebalance and Top-Up an amount or a percent, with no default figure). Hookless: the section keeps the form's
// state (ui/sections/s6-rebalancing.tsx). W-139: the New Addition box's "+ Add new instrument" (:10102) opens the fund
// picker (worksheet-fund-picker.tsx) with the review's clients; D120 (c): a fund only partly in the plan is marked on the
// client's option, "<client> (<amount> <unit>, <action>)" (the Moderator's decision under the owner's delegation of 10 Dec
// 2026; he can overturn it).
// CR-0070 (the owner, 30 Dec 2026: "I can either enter percentage or amount"): the form's two boxes stand side by side; the one not
// typed in shows what the typed one comes to, and the one typed last is the one that counts.

import type { ScenarioPlan } from '../../model/scenario.ts';
import type { BoxVM, FundEntry, HeldAction } from '../../views/worksheet-vm.ts';
import { addFormBase, clientChoices, destAmountLabel, entryOptionText, otherBox, WS } from '../../views/worksheet-vm.ts';
import type { DisplayUnit } from '../../model/review.ts';
import type { WsFns, WsPick, WsUi } from './worksheet-plan-table.tsx';
import { FieldMessage, fillBox } from './worksheet-plan-table.tsx';
import { pickerVM } from '../../views/worksheet-vm.ts';
import { FundPicker } from './worksheet-fund-picker.tsx';
// W-192: a click (or Enter / Space) on a box's heading filters the plan table to that action (live REBAL_FILTER)
import type { ScenarioAction } from '../../model/scenario.ts';

/** `typed`: the box typed in last, which is the one that counts. */
export type AddForm = { fund: string; client: string; amount: string; pct: string; typed: 'amount' | 'pct' };

const typedOf = (form: HTMLFormElement): AddForm['typed'] => (form.dataset['typed'] === 'pct' ? 'pct' : 'amount');

const textIn = (form: HTMLFormElement, name: string): string => (form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null)?.value ?? '';

function AddFundForm({ box, entries, plan, unit, ui, fns }: { box: BoxVM; entries: readonly FundEntry[]; plan: ScenarioPlan; unit: DisplayUnit; ui: WsUi; fns: WsFns }) {
  const action = box.action as HeldAction;
  const id = `ws-add-${box.slug}`;
  const picked = entries.find((e) => e.key === ui.fundKey) ?? entries[0] ?? null;
  const choices = picked ? clientChoices(picked, unit, plan) : null;
  /** The box typed in last fills the other, for the form's fund and its client; `client` where that select is about to change with the fund. */
  const fill = (form: HTMLFormElement | null, client = form ? textIn(form, 'client') || 'combined' : ''): void => {
    const typed = form ? typedOf(form) : 'amount';
    const from = form?.elements.namedItem(typed) as HTMLInputElement | null | undefined;
    const e = form ? entries.find((x) => x.key === textIn(form, 'fund')) : undefined;
    if (from && e) fillBox(from, `${id}-${typed === 'pct' ? 'amount' : 'pct'}`, otherBox(null, addFormBase(e, client), typed, from.value, unit));
  };
  const onTyped = (which: AddForm['typed']) => (ev: Event): void => {
    const form = (ev.currentTarget as HTMLInputElement).form;
    if (form) form.dataset['typed'] = which;
    fill(form);
  };
  const groups: { label: string; entries: FundEntry[] }[] = [];
  for (const e of entries) {
    const g = groups.find((x) => x.label === e.group);
    if (g) g.entries.push(e);
    else groups.push({ label: e.group, entries: [e] });
  }
  const needsQty = action === 'Partial Rebalance' || action === 'Top-Up';
  const amountErr = ui.errors['add-amount'];
  const pctErr = ui.errors['add-pct'];
  return (
    <form class="ws-add-form" id={`${id}-form`} onSubmit={(ev) => {
      ev.preventDefault();
      const form = ev.currentTarget as HTMLFormElement;
      fns.onAdd(action, { fund: textIn(form, 'fund'), client: textIn(form, 'client') || 'combined', amount: textIn(form, 'amount'), pct: textIn(form, 'pct'), typed: typedOf(form) });
    }}>
      <div class="field">
        <label for={`${id}-fund`}>Instrument Name</label>
        <select id={`${id}-fund`} name="fund" value={picked?.key ?? ''} onChange={(ev) => {
          const el = ev.currentTarget as HTMLSelectElement;
          fill(el.form, 'combined');
          fns.onFund(el.value);
        }}>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.entries.map((e) => <option key={e.key} value={e.key}>{entryOptionText(e, plan)}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      {choices
        ? (
          <div class="field">
            <label for={`${id}-client`}>Client</label>
            <select id={`${id}-client`} name="client" key={picked?.key} onChange={(ev) => fill((ev.currentTarget as HTMLSelectElement).form)}>
              {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
        )
        : null}
      {needsQty
        ? (
          <div class="ws-pair">
            <div class="field">
              <label for={`${id}-amount`}>{destAmountLabel(unit)}</label>
              <input type="text" inputMode="decimal" class="ws-num" id={`${id}-amount`} name="amount" value={amountErr ? amountErr.text : undefined} onInput={onTyped('amount')}
                aria-invalid={amountErr ? 'true' : undefined} aria-describedby={amountErr ? `${id}-amount-msg` : undefined} />
              <FieldMessage id={`${id}-amount-msg`} message={amountErr?.message ?? null} />
            </div>
            <div class="field">
              <label for={`${id}-pct`}>{WS.ofHolding}</label>
              <input type="text" inputMode="decimal" class="ws-num" id={`${id}-pct`} name="pct" value={pctErr ? pctErr.text : undefined} onInput={onTyped('pct')}
                aria-invalid={pctErr ? 'true' : undefined} aria-describedby={pctErr ? `${id}-pct-msg` : undefined} />
              <FieldMessage id={`${id}-pct-msg`} message={pctErr?.message ?? null} />
            </div>
          </div>
        )
        : null}
      <div class="actions">
        <button type="submit" class="btn btn-primary btn-small" id={`${id}-done`}>{WS.done}</button>
        <button type="button" class="btn btn-small" id={`${id}-cancel`} onClick={() => fns.onCancel()}>{WS.cancel}</button>
      </div>
    </form>
  );
}

export function WorksheetBoxes({ boxes, entries, plan, unit, ui, fns, pick, filter = null }: { boxes: readonly BoxVM[]; entries: readonly FundEntry[]; plan: ScenarioPlan; unit: DisplayUnit; ui: WsUi; fns: WsFns; pick: WsPick; filter?: ScenarioAction | null }) {
  const picker = ui.picker && ui.picker.target === 'new' ? ui.picker : null;
  return (
    <ul class="ws-boxes">
      {boxes.map((b) => (
        <li key={b.slug} class={`ws-box ws-box-${b.slug}${filter === b.action ? ' ws-box-on' : ''}`} id={`ws-box-${b.slug}`}>
          <h4 class="ws-box-head" id={`ws-box-${b.slug}-heading`}>
            <button type="button" class="ws-box-filter" id={`ws-box-${b.slug}-filter`} aria-pressed={filter === b.action ? 'true' : 'false'}
              onClick={() => fns.onFilter(b.action)}>{b.action}</button>
          </h4>
          <p class="ws-box-count" id={`ws-box-${b.slug}-count`}>{b.countText}</p>
          <p class="ws-box-amount" id={`ws-box-${b.slug}-amount`}>{b.amountText}</p>
          <p class="ws-box-pct" id={`ws-box-${b.slug}-pct`}>{b.pctText}</p>
          {b.addable
            ? (
              <>
                {/* V-142a F2 (D116): with no holding to offer the control is disabled (no new words; WORDING NEEDED) */}
                <button type="button" class="btn btn-small" id={`ws-add-${b.slug}`} aria-expanded={ui.open === b.action && entries.length > 0 ? 'true' : 'false'}
                  disabled={entries.length === 0} aria-describedby={`ws-box-${b.slug}-heading`} onClick={() => fns.onOpen(b.action as HeldAction)}>{WS.addFund}</button>
                {ui.open === b.action && entries.length > 0 ? <AddFundForm box={b} entries={entries} plan={plan} unit={unit} ui={ui} fns={fns} /> : null}
              </>
            )
            : null}
          {b.action === 'New Addition'
            ? (
              <>
                <button type="button" class="btn btn-small" id={`ws-add-${b.slug}`} aria-expanded={picker ? 'true' : 'false'}
                  disabled={pick.clients.length === 0} aria-describedby={`ws-box-${b.slug}-heading`} onClick={() => fns.onPickOpen('new')}>{WS.addNew}</button>
                {picker && pick.clients.length > 0
                  ? <FundPicker vm={pickerVM(pick.list, picker.query, pick.ctx, picker.client)} ui={picker} clients={pick.clients.length > 1 ? [{ value: '', label: WS.chooseClientOption }, ...pick.clients] : null} fns={fns} />
                  : null}
              </>
            )
            : null}
        </li>
      ))}
    </ul>
  );
}
