// The two client look-through slots of section 1 (plan M2.3, piece A15; uploads U-11 PMS/AIF statement, U-12 direct bonds):
// pick a file (its size checked before it is read into memory), the reader's report list by list or its refusal, and Remove.
// Disabled with the reason until a base file is accepted. Every word comes from views/client-upload-report.ts, printed as text
// nodes (escaped): no arithmetic here.

import { useEffect, useRef } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import { baseAccepted, clientPickIdentity, statementDateFallbackOf } from '../store.ts';
import type { ClientSlotVM, ClientUploadKind } from '../../views/client-upload-report.ts';
import { clientUploadSlotView, isTooLarge, readSoaDate } from '../../views/client-upload-report.ts';
import { Chip } from './group.tsx';
import { focusFirst } from '../focus.ts';

const ACCEPT = '.xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

/** W-63b C2: one pick, without hooks (tested in Node): the size is checked before the file is read into memory; the review the
 * pick was made for travels with it, so a pick that finishes after a new base file, Remove or a failed review is dropped. */
const latestPick = new WeakMap<object, Record<ClientUploadKind, number>>();
export async function pickClientFile(kind: ClientUploadKind, file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }, store: Pick<Store, 'get' | 'dispatch'>): Promise<void> {
  const at = clientPickIdentity(store.get());
  // W-63c: a per-slot pick number; a read that finishes after a later pick of the same slot is dropped (the latest pick wins)
  const n = latestPick.get(store) ?? { soa: 0, bonds: 0 };
  latestPick.set(store, n);
  const mine = ++n[kind];
  const isLatest = (): boolean => n[kind] === mine;
  if (isTooLarge(file.size)) {
    store.dispatch({ type: 'client-upload-failed', kind, fileName: file.name, size: file.size, why: 'too-large', at });
    return;
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    if (isLatest()) store.dispatch({ type: 'client-upload-failed', kind, fileName: file.name, size: file.size, why: 'unreadable', at });
    return;
  }
  if (isLatest()) store.dispatch({ type: 'client-upload-picked', kind, fileName: file.name, bytes, at });
}

export function ClientUploadSlot({ kind, state, store }: { kind: ClientUploadKind; state: AppState; store: Store }) {
  const cu = state.clientUploads;
  const vm = clientUploadSlotView(kind, cu[kind], {
    notice: cu.notice?.kind === kind ? cu.notice.text : null,
    baseAccepted: baseAccepted(state), merge: cu.merge, mergeError: cu.mergeError ?? null, lookthrough: state.lookthrough.result, lookthroughError: state.lookthrough.error,
    holdings: state.review?.holdings ?? [], soaDate: cu.soaDate, soaDateRefused: cu.soaDateRefused ?? null,
    soaDateFallback: statementDateFallbackOf(state), // W-95: what an empty box takes
  });
  const input = useRef<HTMLInputElement>(null);
  // A pick and Remove remount the input (a new key, KI-089); the focus goes to this slot's new input, not the body (L13).
  const seenKey = useRef(cu.inputKey);
  const mine = useRef(false);
  useEffect(() => {
    if (seenKey.current === cu.inputKey) return;
    seenKey.current = cu.inputKey;
    if (mine.current) focusFirst([input.current]);
    mine.current = false;
  }, [cu.inputKey]);
  const onPick = async (el: HTMLInputElement) => {
    const file = el.files?.[0];
    if (!file) return;
    mine.current = true;
    await pickClientFile(kind, file, store);
  };
  return (
    <ClientUploadSlotBody vm={vm} inputKey={`${state.inputKey}:${cu.inputKey}`} inputRef={input}
      onPick={(el) => { void onPick(el); }} onRemove={() => { mine.current = true; store.dispatch({ type: 'client-upload-remove', kind }); }}
      dateKey={String(cu.soaDateKey ?? 0)}
      onDate={(text) => { const r = readSoaDate(text); store.dispatch({ type: 'client-upload-date', day: r.day, refused: r.refused }); }} />
  );
}

/** The slot's markup, without hooks: every string is a text child (escaped), never markup. W-81: the statement slot's date box
 * (the markup of the as-on date's box, as-on-input.tsx; its own ids); `onDate` gets the box's text (read by readSoaDate).
 * W-81b: a refused text remounts the box (`dateKey`, so the text never stays) and shows the box's hint. */
export function ClientUploadSlotBody({ vm, inputKey, inputRef, onPick, onRemove, onDate, dateKey }: {
  vm: ClientSlotVM; inputKey: string; inputRef: { current: HTMLInputElement | null } | undefined;
  onPick: (el: HTMLInputElement) => void; onRemove: () => void; onDate?: (text: string) => void; dateKey?: string;
}) {
  const id = `client-${vm.kind}`;
  return (
    <div class={`${vm.cls} client-upload`} id={`${id}-slot`}>
      <div class="upload-row">
        <label class="field-label" for={`${id}-input`}>{vm.title}</label>
        <Chip tone={vm.tone}>{vm.chip}</Chip>
      </div>
      <p class="field-help" id={`${id}-help`}>{vm.help}</p>
      {vm.disabledReason ? <p class="muted" id={`${id}-disabled`}>{vm.disabledReason}</p> : null}
      <input key={inputKey} ref={inputRef} id={`${id}-input`} class="file-input" type="file" accept={ACCEPT}
        disabled={vm.disabledReason !== null} aria-describedby={vm.disabledReason ? `${id}-disabled ${id}-status` : `${id}-help ${id}-status`}
        onChange={(e) => { onPick(e.currentTarget as HTMLInputElement); }} />
      {vm.dateBox ? (
        <div class="field">
          <label for={`${id}-date`}>{vm.dateBox.label}</label>
          <input key={dateKey ?? '0'} id={`${id}-date`} type="date" value={vm.dateBox.value} disabled={vm.dateBox.disabledReason !== null}
            aria-describedby={vm.dateBox.disabledReason ? `${id}-date-disabled` : vm.dateBox.refused ? `${id}-date-refused ${id}-date-help` : `${id}-date-help`}
            onChange={(e) => { onDate?.((e.currentTarget as HTMLInputElement).value); }} />
          {vm.dateBox.refused ? <p class="problem" id={`${id}-date-refused`} role="status">{vm.dateBox.refused}</p> : null}
          <p class="field-help" id={`${id}-date-help`}>{vm.dateBox.help}</p>
          {vm.dateBox.disabledReason ? <p class="muted" id={`${id}-date-disabled`}>{vm.dateBox.disabledReason}</p> : null}
        </div>
      ) : null}
      {/* C1 (Gate B): the outcome (the chip's word, a refusal's sentence) is inside the status region, so it is announced */}
      <p id={`${id}-status`} role="status">{vm.status}{vm.refusal ? <span class="problem"> {vm.refusal.sentence}</span> : null}</p>
      {vm.refusal ? (
        <div class="client-upload-refusal" id={`${id}-refusal`}>
          {vm.refusal.details.length ? <ul class="plain-list">{vm.refusal.details.map((d, i) => <li key={`d${i}`}>{d}</li>)}</ul> : null}
          <p class="muted">{vm.refusal.kept}</p>
        </div>
      ) : null}
      {vm.notes.length ? (
        <div class="client-upload-notes" id={`${id}-notes`}>
          {vm.notes.map((n) => (
            <div key={n.id} class="client-upload-note" id={`${id}-note-${n.id}`}>
              <p class="client-upload-note-heading">{n.heading}</p>
              <ul class="plain-list">{n.lines.map((l, i) => <li key={`l${i}`}>{l}</li>)}</ul>
            </div>
          ))}
        </div>
      ) : null}
      <div class="actions">
        <button type="button" id={`${id}-remove`} class="btn" disabled={!vm.canRemove} onClick={onRemove}>
          Remove
        </button>
      </div>
    </div>
  );
}
