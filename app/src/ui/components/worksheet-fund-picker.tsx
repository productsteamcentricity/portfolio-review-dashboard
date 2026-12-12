// Section 6, the worksheet's fund picker (W-139 item 3): one component for a redeemed row's proposed fund ("+ fund") and for
// the New Addition box ("+ Add new instrument"). A search box labelled "Search the fund list" over the store's fund list
// (Store.fundList, built on first use), a polite status (L2), at most 50 results as a plain list of buttons (D96: no ARIA
// combobox; each result reached by Tab and chosen by Enter or Space), L1 for the rest, and L3 "Use the typed name" with the
// typed text in its name. For the New Addition a "Client" choice of the review's clients comes first (D68 M3). Hookless: the
// section keeps the open picker, its text and its client (ui/sections/s6-rebalancing.tsx); the view-model gives every word
// (views/worksheet-vm.ts pickerVM). The choices are the Moderator's decisions under the owner's delegation of 10 Dec 2026
// (he can overturn them): D96, D100, TC-18 C2 to C5.

import type { FundChoice } from '../../model/scenario.ts';
import type { PickerVM } from '../../views/worksheet-vm.ts';
import { WS } from '../../views/worksheet-vm.ts';

/** The picker's own state, kept by the section: its target ('new' or a row id), the text typed and the client chosen. */
export type PickerUi = { target: string; query: string; client: string };
export type PickerFns = {
  onQuery: (text: string) => void;
  onPickClient: (client: string) => void;
  onPick: (choice: FundChoice) => void;
  onPickCancel: () => void;
};

export function FundPicker({ vm, ui, clients, fns }: { vm: PickerVM; ui: PickerUi; clients: { value: string; label: string }[] | null; fns: PickerFns }) {
  const id = 'ws-pick';
  return (
    <div class="ws-picker" id={id}>
      {clients
        ? (
          <div class="field">
            <label for={`${id}-client`}>{WS.client}</label>
            <select id={`${id}-client`} value={ui.client} onChange={(ev) => fns.onPickClient((ev.currentTarget as HTMLSelectElement).value)}>
              {clients.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
        )
        : null}
      <div class="field">
        <label for={`${id}-search`}>{WS.search}</label>
        <input type="search" id={`${id}-search`} class="ws-search" autocomplete="off" spellcheck={false} value={ui.query} aria-describedby={`${id}-status`}
          onInput={(ev) => fns.onQuery((ev.currentTarget as HTMLInputElement).value)} />
      </div>
      <p class="field-help" id={`${id}-status`} role="status" aria-live="polite">{vm.status}</p>
      {vm.results.length > 0
        ? (
          <ul class="ws-pick-list" id={`${id}-results`}>
            {vm.results.map((r) => (
              <li key={r.i}>
                <button type="button" class="ws-pick" id={`${id}-r${r.i}`} onClick={() => fns.onPick(r.choice)}>
                  <span class="ws-pick-name">{r.name}</span>{r.meta !== '' ? <> <span class="ws-pick-meta">{r.meta}</span></> : null}
                </button>
              </li>
            ))}
          </ul>
        )
        : null}
      {vm.more !== null ? <p class="field-help" id={`${id}-more`}>{vm.more}</p> : null}
      <div class="actions">
        {vm.typed !== null
          ? (
            <button type="button" class="btn btn-small" id={`${id}-typed`} onClick={() => fns.onPick(vm.typed!.choice)}>
              {WS.l3} <span class="ws-pick-meta">{vm.typed.text}</span>
            </button>
          )
          : null}
        <button type="button" class="btn btn-small" id={`${id}-cancel`} onClick={() => fns.onPickCancel()}>{WS.cancel}</button>
      </div>
    </div>
  );
}
